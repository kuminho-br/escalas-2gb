// 6.299 (etapa 0 da migração da herança e da especialização): o levantamento do que existe hoje, só de leitura, para o usuário decidir na etapa 2 o que mantém e o que funde no original.
// Cada parte é uma leitura (a de nomes repetidos, uma por cadastro). Nada é gravado: `levantarEmLeitura` abre a transação com `set transaction read only`, e o banco recusa qualquer escrita.
// Os textos do relatório estão em `relatorio.ts`; aqui só há dados, com os nomes de unidade como o usuário os conhece (o rótulo das exportações).
import type { Banco, Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';

export type TurnoDaCopia = { letra: string; inicio: string; fim: string; igualAoDoCbmpe: boolean; noCbmpe: { inicio: string; fim: string } | null };
export type CopiaDeFixo = { unidade: string; servico: string; id: string; ativo: boolean; cotas: number; alocacoes: number; escalas: number; turnos: TurnoDaCopia[] };
export type Adaptacao = {
  id: string;
  tipo: 'servico' | 'modelo_guarnicao' | 'escala';
  unidade: string;
  nome: string;
  original: string;
  unidadeDoOriginal: string;
  desde: string;
  ate: string | null;
  /** as alocações do serviço, as alocações da escala ou as alocações lançadas na guarnição */
  uso: number;
  ativo: boolean;
};
export type CadastroComNome = 'servico' | 'escala' | 'modelo_guarnicao' | 'funcao' | 'equipe';
/** `quantos` é o total na linha da árvore (na unidade e nas de cima); `naUnidade` e `acima` o dividem. */
export type NomeRepetido = { cadastro: CadastroComNome; unidade: string; nome: string; quantos: number; naUnidade: number; acima: number };
export type TravaDeItem = { unidade: string; assunto: string; item: string; desde: string };
export type Reapontamento = { cadastro: 'servico' | 'escala' | 'modelo_guarnicao'; tabela: string; registros: number };
export type Levantamento = {
  /** o dia da leitura (aaaa-mm-dd) */
  geradoEm: string;
  /** o esquema lido: `public` (o banco real) ou `laboratorio` (o espelho) */
  esquema: string;
  copiasDosFixos: CopiaDeFixo[];
  adaptacoes: Adaptacao[];
  nomesRepetidos: NomeRepetido[];
  travasDeItem: TravaDeItem[];
  reapontamentos: Reapontamento[];
};

const CADASTROS_COM_NOME: CadastroComNome[] = ['servico', 'escala', 'modelo_guarnicao', 'funcao', 'equipe'];
const aspas = (nome: string) => `"${nome.replace(/"/g, '""')}"`;

/** Aponta a transação para o esquema dado (`public`, o real, ou `laboratorio`, o espelho). O nome é conferido: só nome de esquema, e que exista (o que não existe deixaria o `search_path` cair no `public`, e o arquivo sairia com dados reais, sem aviso). */
export async function abrirEsquema(tx: Consulta, esquema: string): Promise<void> {
  if (!/^[a-z_][a-z0-9_]*$/.test(esquema)) throw new Error(`O esquema "${esquema}" não é um nome de esquema válido.`);
  if (!(await tx.query('select 1 from pg_namespace where nspname = $1', [esquema])).rows.length) throw new Error(`O esquema "${esquema}" não existe neste banco.`);
  await tx.exec(`set local search_path to ${esquema}, public`);
}

/** Abre a transação de leitura no esquema dado: o banco recusa qualquer escrita dentro dela. */
export async function emLeitura<T>(banco: Banco, esquema: string, fn: (tx: Consulta) => Promise<T>): Promise<T> {
  if (!/^[a-z_][a-z0-9_]*$/.test(esquema)) throw new Error(`O esquema "${esquema}" não é um nome de esquema válido.`);
  return banco.transacao(async (tx) => {
    await tx.exec('set transaction read only');
    await abrirEsquema(tx, esquema);
    return fn(tx);
  });
}

/** Lê tudo numa transação de leitura, no esquema dado. */
export const levantarEmLeitura = (banco: Banco, esquema = 'public'): Promise<Levantamento> => emLeitura(banco, esquema, (tx) => levantarHeranca(tx, esquema));

/** O levantamento, sobre a consulta dada (que já enxerga o esquema certo). Uma leitura por parte; só `select`. */
export async function levantarHeranca(c: Consulta, esquema = 'public'): Promise<Levantamento> {
  const hoje = hojeRecife();
  const rotulo = await rotulosDoBanco(c, hoje, (await c.query<{ id: string }>('select id from unidade')).rows.map((r) => r.id));
  const de = (unidadeId: string) => rotulo.get(unidadeId) ?? unidadeId;

  // --- as cópias dos serviços fixos fora do CBMPE (a raiz da árvore é a unidade sem mãe)
  const copiasBrutas = (
    await c.query<{ id: string; unidade_id: string; nome: string; ativo: boolean; cotas: number; alocacoes: number; escalas: number }>(
      `select s.id, s.unidade_id, btrim(s.nome) as nome, s.ativo,
              (select count(*) from cota k where k.servico_id = s.id)::int as cotas,
              (select count(*) from alocacao a where a.servico_id = s.id)::int as alocacoes,
              (select count(distinct es.escala_id) from escala_servico es where es.servico_id = s.id)::int as escalas
         from servico s join unidade u on u.id = s.unidade_id
        where exists (select 1 from servico_do_papel p where p.servico_id = s.id) and u.mae_id is not null
        order by u.caminho, lower(btrim(s.nome)), btrim(s.nome) collate "C", s.id`,
    )
  ).rows;
  const turnosDasCopias = new Map<string, TurnoDaCopia[]>();
  if (copiasBrutas.length) {
    const { rows } = await c.query<{ servico_id: string; letra: string; inicio: string; fim: string; no_inicio: string | null; no_fim: string | null }>(
      `select t.servico_id, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim,
              to_char(r.inicio, 'HH24:MI') as no_inicio, to_char(r.fim, 'HH24:MI') as no_fim
         from turno t join servico s on s.id = t.servico_id
         left join lateral (
           select rt.inicio, rt.fim from servico rs join unidade ru on ru.id = rs.unidade_id and ru.mae_id is null join turno rt on rt.servico_id = rs.id and rt.letra = t.letra
            where exists (select 1 from servico_do_papel rp where rp.servico_id = rs.id) and lower(btrim(rs.nome)) = lower(btrim(s.nome)) order by rs.id limit 1
         ) r on true
        where t.servico_id = any($1::uuid[]) order by t.servico_id, t.letra`,
      [copiasBrutas.map((x) => x.id)],
    );
    for (const r of rows) {
      const noCbmpe = r.no_inicio && r.no_fim ? { inicio: r.no_inicio, fim: r.no_fim } : null;
      const turno: TurnoDaCopia = { letra: r.letra, inicio: r.inicio, fim: r.fim, igualAoDoCbmpe: !!noCbmpe && noCbmpe.inicio === r.inicio && noCbmpe.fim === r.fim, noCbmpe };
      turnosDasCopias.set(r.servico_id, [...(turnosDasCopias.get(r.servico_id) ?? []), turno]);
    }
  }
  const copiasDosFixos: CopiaDeFixo[] = copiasBrutas.map((x) => ({
    unidade: de(x.unidade_id), servico: x.nome, id: x.id, ativo: x.ativo, cotas: x.cotas, alocacoes: x.alocacoes, escalas: x.escalas, turnos: turnosDasCopias.get(x.id) ?? [],
  }));

  // --- as adaptações de hoje (adapta_id), com a vigência e o uso
  const adaptacoesBrutas = (
    await c.query<{ id: string; tipo: Adaptacao['tipo']; unidade_id: string; nome: string; original: string; unidade_original: string; desde: string; ate: string | null; uso: number; ativo: boolean }>(
      `select * from (
         select x.id, 'servico' as tipo, x.unidade_id, btrim(x.nome) as nome, btrim(o.nome) as original, o.unidade_id as unidade_original,
                to_char(x.adaptacao_desde, 'YYYY-MM-DD') as desde, to_char(x.adaptacao_ate, 'YYYY-MM-DD') as ate,
                (select count(*) from alocacao a where a.servico_id = x.id)::int as uso, x.ativo
           from servico x join servico o on o.id = x.adapta_id where x.adapta_id is not null
         union all
         select x.id, 'escala', x.unidade_id, btrim(x.nome), btrim(o.nome), o.unidade_id,
                to_char(x.adaptacao_desde, 'YYYY-MM-DD'), to_char(x.adaptacao_ate, 'YYYY-MM-DD'),
                (select count(*) from alocacao a where a.escala_id = x.id)::int, x.ativa
           from escala x join escala o on o.id = x.adapta_id where x.adapta_id is not null
         union all
         select x.id, 'modelo_guarnicao', x.unidade_id, btrim(x.nome), btrim(o.nome), o.unidade_id,
                to_char(x.adaptacao_desde, 'YYYY-MM-DD'), to_char(x.adaptacao_ate, 'YYYY-MM-DD'),
                (select count(*) from alocacao a where a.modelo_id = x.id)::int,
                coalesce((select v.ativa from modelo_guarnicao_versao v where v.modelo_id = x.id and v.vigencia_desde <= $1::date order by v.vigencia_desde desc limit 1), false)
           from modelo_guarnicao x join modelo_guarnicao o on o.id = x.adapta_id where x.adapta_id is not null
       ) t order by t.tipo, t.desde, t.nome, t.id`,
      // a guarnição vale pela versão vigente hoje, como a herança a lê; sem versão, não vale
      [hoje],
    )
  ).rows;
  const adaptacoes: Adaptacao[] = adaptacoesBrutas.map((x) => ({
    id: x.id, tipo: x.tipo, unidade: de(x.unidade_id), nome: x.nome, original: x.original, unidadeDoOriginal: de(x.unidade_original), desde: x.desde, ate: x.ate, uso: x.uso, ativo: x.ativo,
  }));

  // --- os nomes repetidos na mesma linha da árvore: na unidade e nas de cima (a comparação é a da herança de hoje, lower(btrim())); inativos e adaptações contam
  const nomesRepetidos: NomeRepetido[] = [];
  for (const cadastro of CADASTROS_COM_NOME) {
    const { rows } = await c.query<{ unidade_id: string; nome: string; naUnidade: number; acima: number }>(
      `with itens as (select t.unidade_id, lower(btrim(t.nome)) as chave, btrim(t.nome) as nome, u.caminho from ${cadastro} t join unidade u on u.id = t.unidade_id),
            porUnidade as (select unidade_id, chave, min(nome collate "C") as nome, count(*)::int as proprios, (array_agg(caminho))[1] as caminho from itens group by unidade_id, chave)
       select p.unidade_id, p.nome, p.proprios as "naUnidade",
              (select count(*)::int from itens j where j.chave = p.chave and j.unidade_id <> p.unidade_id and j.caminho @> p.caminho) as acima
         from porUnidade p
        where p.proprios + (select count(*) from itens j where j.chave = p.chave and j.unidade_id <> p.unidade_id and j.caminho @> p.caminho) > 1
        order by p.caminho, p.chave`,
    );
    for (const r of rows) nomesRepetidos.push({ cadastro, unidade: de(r.unidade_id), nome: r.nome, quantos: r.naUnidade + r.acima, naUnidade: r.naUnidade, acima: r.acima });
  }

  // --- as travas de item ativas (somem com o bloqueio do item)
  const travasDeItem = (
    await c.query<{ unidade_id: string; assunto: string; item: string; desde: string }>(
      `select t.unidade_id, t.assunto, coalesce(btrim(s.nome), btrim(g.nome), btrim(e.nome), t.item_id::text) as item, to_char(t.marcada_em at time zone 'America/Recife', 'YYYY-MM-DD') as desde
         from trava t
         left join servico s on t.assunto = 'servicos' and s.id = t.item_id
         left join modelo_guarnicao g on t.assunto = 'guarnicoes' and g.id = t.item_id
         left join escala e on t.assunto = 'escalas' and e.id = t.item_id
        where t.item_id is not null and t.retirada_em is null
        order by t.marcada_em, t.id`,
    )
  ).rows.map((r) => ({ unidade: de(r.unidade_id), assunto: r.assunto, item: r.item, desde: r.desde }));

  // --- quantos registros cada fusão reapontaria: as tabelas vêm das chaves estrangeiras do banco para o cadastro (menos a própria adapta_id), e os ids são os das cópias e das adaptações
  const candidatos: Record<Reapontamento['cadastro'], string[]> = {
    servico: [...copiasDosFixos.map((x) => x.id), ...adaptacoesBrutas.filter((x) => x.tipo === 'servico').map((x) => x.id)],
    escala: adaptacoesBrutas.filter((x) => x.tipo === 'escala').map((x) => x.id),
    modelo_guarnicao: adaptacoesBrutas.filter((x) => x.tipo === 'modelo_guarnicao').map((x) => x.id),
  };
  const reapontamentos: Reapontamento[] = [];
  for (const cadastro of ['servico', 'escala', 'modelo_guarnicao'] as const) {
    if (!candidatos[cadastro].length) continue;
    const { rows: chaves } = await c.query<{ tabela: string; coluna: string }>(
      `select (select relname from pg_class where oid = k.conrelid) as tabela, a.attname as coluna
         from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
        where k.contype = 'f' and array_length(k.conkey, 1) = 1 and k.confrelid = to_regclass($1) and k.conrelid <> k.confrelid
        order by 1, 2`,
      [cadastro],
    );
    for (const { tabela, coluna } of chaves) {
      const { rows } = await c.query<{ n: number }>(`select count(*)::int as n from ${aspas(tabela)} where ${aspas(coluna)} = any($1::uuid[])`, [candidatos[cadastro]]);
      const antes = reapontamentos.find((r) => r.cadastro === cadastro && r.tabela === tabela);
      // duas colunas da mesma tabela que apontam para o cadastro somam na mesma linha
      if (antes) antes.registros += rows[0]!.n;
      else reapontamentos.push({ cadastro, tabela, registros: rows[0]!.n });
    }
  }

  return { geradoEm: hoje, esquema, copiasDosFixos, adaptacoes, nomesRepetidos, travasDeItem, reapontamentos };
}
