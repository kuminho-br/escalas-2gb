// 6.301 (etapas 3 e 4 da migração da herança): as fusões no CBMPE e os nomes únicos.
// `planejarFusoes` só LÊ: monta, a partir do banco e das decisões do usuário, o que se junta, o que o CBMPE toma para si e o que se renomeia.
// `executarFusoes` grava o plano na transação que o chamador abriu; quem decide se a transação termina em `commit` ou em `rollback` (a prévia) é o script (`fundir-heranca.ts`).
// Nenhuma unidade real é citada aqui: as decisões entram por arquivo.
import { horarioDoTurno } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { hojeRecife } from '../datas.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';

export const CADASTROS = ['servico', 'escala', 'modelo_guarnicao', 'funcao'] as const;
export type Cadastro = (typeof CADASTROS)[number];

/** `unidade` é o rótulo do relatório da 6.299. Sem `novoNome`, o item fica como está (é o caso da adaptação que o usuário mantém com o nome dela). */
export type Decisoes = {
  mantem: { cadastro: Cadastro; unidade: string; nome: string; novoNome?: string }[];
  /** 6.304: os itens chamados `nome` entram no grupo do nome `em`, como se tivessem esse nome (ex.: "Chefe" em "Chefe de Guarnição"). Sem `unidade`, entram os de todas as unidades. */
  junta?: { cadastro: Cadastro; nome: string; em: string; unidade?: string }[];
};
export type Mantem = Decisoes['mantem'][number];
export type Junta = NonNullable<Decisoes['junta']>[number];
/** A junção que não se achou: `falta` diz o que não existe (nenhum item com o nome `em`, ou nenhum com o nome `nome` na unidade dada). */
export type JuntaNaoAchada = Junta & { falta: 'nome' | 'em' };
/** Quando é uma `Junta` (e não um `mantem`) que não se achou: `'em' in item`. */
export const ehJunta = (x: Mantem | JuntaNaoAchada): x is JuntaNaoAchada => 'em' in x;
export type Fusao = {
  cadastro: Cadastro;
  de: { id: string; unidade: string; nome: string };
  para: { id: string; unidade: string; nome: string };
  motivo: 'copia_do_fixo' | 'nome_repetido' | 'subida' | 'parte_da_escala' | 'juncao';
};
/** A tomada de posse pelo CBMPE (a raiz): a dona passa a ser a raiz, o id não muda. */
export type Posse = { cadastro: Cadastro; id: string; nome: string; de: string; para: string };
export type Renomeio = { cadastro: Cadastro; id: string; unidade: string; de: string; para: string };
export type Plano = { fusoes: Fusao[]; posses: Posse[]; renomeios: Renomeio[]; naoAchados: (Mantem | JuntaNaoAchada)[] };

/** Lê e confere o arquivo de decisões (o JSON já lido). */
export function lerDecisoes(bruto: unknown): Decisoes {
  const erro = (m: string) => new Error(`Arquivo de decisões inválido: ${m}`);
  if (!bruto || typeof bruto !== 'object' || !Array.isArray((bruto as { mantem?: unknown }).mantem)) throw erro('falta a lista "mantem".');
  // 6.305.1: a limpeza das alocações de teste serviu a uma gravação só; o campo não é lido em silêncio, qualquer que seja o valor
  if ('apagarAntesDe' in bruto) throw erro('"apagarAntesDe" não existe mais: a limpeza das alocações de teste foi feita uma vez só, em 24/12/2026.');
  const mantem = (bruto as { mantem: unknown[] }).mantem.map((m, i) => {
    const x = m as Partial<Mantem> | null;
    if (!x || typeof x !== 'object') throw erro(`o item ${i + 1} de "mantem" não é um objeto.`);
    if (!CADASTROS.includes(x.cadastro as Cadastro)) throw erro(`o item ${i + 1} de "mantem" tem cadastro inválido (use ${CADASTROS.join(', ')}).`);
    if (typeof x.unidade !== 'string' || !x.unidade.trim()) throw erro(`o item ${i + 1} de "mantem" não tem "unidade".`);
    if (typeof x.nome !== 'string' || !x.nome.trim()) throw erro(`o item ${i + 1} de "mantem" não tem "nome".`);
    if (x.novoNome !== undefined && (typeof x.novoNome !== 'string' || !x.novoNome.trim())) throw erro(`o item ${i + 1} de "mantem" tem "novoNome" vazio.`);
    return { cadastro: x.cadastro as Cadastro, unidade: x.unidade.trim(), nome: x.nome.trim(), ...(x.novoNome !== undefined ? { novoNome: x.novoNome.trim() } : {}) };
  });
  const resultado: Decisoes = { mantem };
  const bruta = (bruto as { junta?: unknown }).junta;
  if (bruta !== undefined) resultado.junta = lerJunta(bruta, erro);
  return resultado;
}

function lerJunta(bruta: unknown, erro: (m: string) => Error): NonNullable<Decisoes['junta']> {
  if (!Array.isArray(bruta)) throw erro('"junta" tem de ser uma lista.');
  return bruta.map((j, i) => {
    const x = j as Partial<Junta> | null;
    if (!x || typeof x !== 'object') throw erro(`o item ${i + 1} de "junta" não é um objeto.`);
    if (!CADASTROS.includes(x.cadastro as Cadastro)) throw erro(`o item ${i + 1} de "junta" tem cadastro inválido (use ${CADASTROS.join(', ')}).`);
    if (typeof x.nome !== 'string' || !x.nome.trim()) throw erro(`o item ${i + 1} de "junta" não tem "nome".`);
    if (typeof x.em !== 'string' || !x.em.trim()) throw erro(`o item ${i + 1} de "junta" não tem "em" (o nome em que se juntam).`);
    if (x.unidade !== undefined && (typeof x.unidade !== 'string' || !x.unidade.trim())) throw erro(`o item ${i + 1} de "junta" tem "unidade" vazia.`);
    return { cadastro: x.cadastro as Cadastro, nome: x.nome.trim(), em: x.em.trim(), ...(x.unidade !== undefined ? { unidade: x.unidade.trim() } : {}) };
  });
}

/** `fixo`: o serviço cumpre um papel (6.307.3: o "fixo" é o do papel, e não mais o de certo nome) */
type Item = { id: string; unidadeId: string; nome: string; chave: string; caminho: string; nivel: number; nasceu: string; fixo: boolean };
const chaveDe = (nome: string) => nome.trim().toLowerCase();
/** `a` é a mesma unidade de `b` ou está acima dela. */
const acimaOuIgual = (a: { caminho: string }, b: { caminho: string }) => a.caminho === b.caminho || b.caminho.startsWith(`${a.caminho}.`);
const naMesmaLinha = (a: { caminho: string }, b: { caminho: string }) => acimaOuIgual(a, b) || acimaOuIgual(b, a);
/** O que sobra numa fusão: o item da unidade mais alta; no empate, o mais antigo (a primeira gravação na auditoria; sem ela, o mais antigo de todos); por fim o id, para o resultado não variar. */
const sobreviveAntes = (a: Item, b: Item) => a.nivel - b.nivel || a.nasceu.localeCompare(b.nasceu) || a.id.localeCompare(b.id);
const ORDEM_DO_PLANO: Cadastro[] = ['servico', 'escala', 'modelo_guarnicao', 'funcao'];

/**
 * O plano das fusões, só de leitura. As regras, nesta ordem:
 *  1. a cópia de um serviço fixo se junta ao fixo de mesmo nome do CBMPE (`copia_do_fixo`);
 *  2. em cada cadastro, todos os itens de um nome que se repete na linha de alguma unidade se juntam num só (os de `mantem` ficam de fora). O item que sobra vai para o CBMPE (tomada de posse),
 *     que está acima de todos: por isso o item do mesmo nome de qualquer outra unidade também entra (`subida`, se não repetia na linha dele);
 *  3. a escala que sobe leva consigo os serviços e as guarnições dos vínculos dela que são de unidades abaixo do CBMPE (`parte_da_escala` se já há um de mesmo nome lá em cima; senão, só a posse);
 *  4. os itens de `mantem` com `novoNome` são renomeados.
 */
export async function planejarFusoes(c: Consulta, decisoes: Decisoes): Promise<Plano> {
  const hoje = hojeRecife();
  const idsUnidade = (await c.query<{ id: string }>('select id from unidade')).rows.map((r) => r.id);
  const rotulo = await rotulosDoBanco(c, hoje, idsUnidade);
  const de = (id: string) => rotulo.get(id) ?? '(unidade sem rótulo)';
  const { id: raiz, caminho: caminhoDaRaiz } = (await c.query<{ id: string; caminho: string }>('select id, caminho::text as caminho from unidade where mae_id is null')).rows[0]!;

  const itens = {} as Record<Cadastro, Item[]>;
  // o banco de antes da 0128 não tem a tabela dos papéis: nele nenhum serviço é "fixo" (o script da 6.301 roda também ali)
  const temPapeis = (await c.query<{ t: boolean }>("select to_regclass('servico_do_papel') is not null as t")).rows[0]!.t;
  for (const cad of CADASTROS) {
    const { rows } = await c.query<{ id: string; unidade_id: string; nome: string; caminho: string; nivel: number; nasceu: string; fixo: boolean }>(
      `select t.id, t.unidade_id, btrim(t.nome) as nome, u.caminho::text as caminho, nlevel(u.caminho)::int as nivel,
              coalesce((select min(a.em) from auditoria a where a.tabela = $1 and a.registro_id = t.id::text and a.acao = 'insert')::text, '') as nasceu,
              ${cad === 'servico' && temPapeis ? 'exists (select 1 from servico_do_papel p where p.servico_id = t.id)' : 'false'} as fixo
         from ${cad} t join unidade u on u.id = t.unidade_id order by u.caminho, t.id`,
      [cad],
    );
    itens[cad] = rows.map((r) => ({ id: r.id, unidadeId: r.unidade_id, nome: r.nome, chave: chaveDe(r.nome), caminho: r.caminho, nivel: r.nivel, nasceu: r.nasceu, fixo: r.fixo }));
  }

  // as decisões "mantém": o item é o da unidade e do nome dados (a grafia exata, se for a única; senão, pelo nome sem maiúsculas)
  const mantidos = new Set<string>();
  const aRenomear: { cadastro: Cadastro; item: Item; novoNome: string }[] = [];
  const naoAchados: (Mantem | JuntaNaoAchada)[] = [];
  for (const m of decisoes.mantem) {
    const candidatos = itens[m.cadastro].filter((i) => de(i.unidadeId) === m.unidade && i.chave === chaveDe(m.nome));
    const exatos = candidatos.filter((i) => i.nome === m.nome.trim());
    const achado = exatos.length === 1 ? exatos[0] : candidatos.length === 1 ? candidatos[0] : undefined;
    if (!achado) {
      naoAchados.push(m);
      continue;
    }
    mantidos.add(`${m.cadastro}:${achado.id}`);
    if (m.novoNome) aRenomear.push({ cadastro: m.cadastro, item: achado, novoNome: m.novoNome });
  }

  // 6.304, as decisões "junta": os itens chamados `nome` passam a valer como se se chamassem `em` (a chave do grupo); os de `mantem` ficam de fora. Se nenhum item que sobra no grupo se chama `em`, a junção não se acha
  const juntados = new Set<string>();
  /** a grafia de cada grupo de junção (a do item que de fato se chama `em`), para renomear o que sobra com outro nome */
  const grafiaDaJuncao = new Map<string, string>();
  for (const j of decisoes.junta ?? []) {
    const chaveEm = chaveDe(j.em);
    const doGrupo = itens[j.cadastro].filter((i) => !mantidos.has(`${j.cadastro}:${i.id}`));
    const donos = doGrupo.filter((i) => i.chave === chaveEm && !juntados.has(`${j.cadastro}:${i.id}`));
    if (!donos.length) {
      naoAchados.push({ ...j, falta: 'em' });
      continue;
    }
    grafiaDaJuncao.set(`${j.cadastro}:${chaveEm}`, [...donos].sort(sobreviveAntes)[0]!.nome);
    let quantos = 0;
    for (const i of doGrupo) {
      if (i.chave !== chaveDe(j.nome) || juntados.has(`${j.cadastro}:${i.id}`)) continue;
      if (j.unidade !== undefined && de(i.unidadeId) !== j.unidade) continue;
      juntados.add(`${j.cadastro}:${i.id}`);
      i.chave = chaveEm;
      quantos++;
    }
    // uma junção que não pega nenhum item (grafia errada, rótulo de unidade errado) não passa em silêncio
    if (!quantos) naoAchados.push({ ...j, falta: 'nome' });
  }

  const forcados: Record<Cadastro, Set<string>> = { servico: new Set(), escala: new Set(), modelo_guarnicao: new Set(), funcao: new Set() };
  /** quem muda de lugar: o id vai para a raiz */
  const sobemParaARaiz: Record<Cadastro, Set<string>> = { servico: new Set(), escala: new Set(), modelo_guarnicao: new Set(), funcao: new Set() };
  const fusoes: Fusao[] = [];
  const posses: Posse[] = [];
  const nomeDe = (i: Item) => ({ id: i.id, unidade: de(i.unidadeId), nome: i.nome });

  const processar = (cad: Cadastro) => {
    const candidatos = itens[cad].filter((i) => !mantidos.has(`${cad}:${i.id}`));
    const porChave = new Map<string, Item[]>();
    for (const i of candidatos) porChave.set(i.chave, [...(porChave.get(i.chave) ?? []), i]);
    const sobrevivente = [] as Item[];
    for (const grupo of porChave.values()) {
      const forca = grupo.some((i) => forcados[cad].has(i.id) && i.unidadeId !== raiz);
      const repete = grupo.some((a, ia) => grupo.some((b, ib) => ia < ib && naMesmaLinha(a, b)));
      const juntou = grupo.some((i) => juntados.has(`${cad}:${i.id}`));
      if (grupo.length === 1) {
        if (forca) sobrevivente.push(grupo[0]!);
        continue;
      }
      if (!repete && !forca && !juntou) continue;
      const ordenado = [...grupo].sort(sobreviveAntes);
      const fica = ordenado[0]!;
      sobrevivente.push(fica);
      // a junção: o que sobra com outro nome passa a se chamar como o grupo
      const grafia = juntou ? grafiaDaJuncao.get(`${cad}:${fica.chave}`) : undefined;
      if (grafia !== undefined && fica.nome !== grafia) aRenomear.push({ cadastro: cad, item: fica, novoNome: grafia });
      for (const x of ordenado.slice(1)) {
        const motivo: Fusao['motivo'] =
          cad === 'servico' && x.fixo && x.unidadeId !== raiz && fica.fixo && fica.unidadeId === raiz ? 'copia_do_fixo'
          : juntados.has(`${cad}:${x.id}`) || juntados.has(`${cad}:${fica.id}`) ? 'juncao'
          : forcados[cad].has(x.id) ? 'parte_da_escala'
          : grupo.some((o) => o.id !== x.id && naMesmaLinha(o, x)) ? 'nome_repetido'
          : 'subida';
        fusoes.push({ cadastro: cad, de: nomeDe(x), para: nomeDe(fica), motivo });
      }
    }
    for (const fica of sobrevivente) {
      sobemParaARaiz[cad].add(fica.id);
      if (fica.unidadeId !== raiz) posses.push({ cadastro: cad, id: fica.id, nome: fica.nome, de: de(fica.unidadeId), para: de(raiz) });
    }
  };

  // as escalas primeiro: a que sobe leva as partes dela
  processar('escala');
  const escalasQueSobem = posses.filter((p) => p.cadastro === 'escala').map((p) => p.id);
  if (escalasQueSobem.length) {
    const { rows } = await c.query<{ cadastro: Cadastro; id: string }>(
      `select 'servico' as cadastro, es.servico_id as id from escala_servico es where es.escala_id = any($1::uuid[])
       union
       select 'modelo_guarnicao', eg.modelo_id from escala_modelo_guarnicao eg join escala_vinculo_versao v on v.id = eg.versao_id where v.escala_id = any($1::uuid[])`,
      [escalasQueSobem],
    );
    for (const r of rows) {
      const item = itens[r.cadastro].find((i) => i.id === r.id);
      if (item && item.unidadeId !== raiz && !mantidos.has(`${r.cadastro}:${r.id}`)) forcados[r.cadastro].add(r.id);
    }
  }
  processar('servico');
  processar('modelo_guarnicao');
  processar('funcao');

  // os nomes trocados: onde cada item fica depois das fusões e das posses (quem sobe fica na raiz), para saber se o nome novo ainda se repete na linha
  const fundidos = new Set(fusoes.map((f) => f.de.id));
  const renomeios: Renomeio[] = [];
  const lotacao = await rotuloDaLotacao(c, aRenomear.map((r) => r.item.unidadeId), hoje);
  for (const r of aRenomear) {
    const depois = itens[r.cadastro]
      .filter((i) => i.id !== r.item.id && !fundidos.has(i.id))
      .map((i) => (sobemParaARaiz[r.cadastro].has(i.id) ? { ...i, caminho: caminhoDaRaiz } : i));
    const repete = (nome: string) => depois.some((i) => i.chave === chaveDe(nome) && naMesmaLinha(i, r.item));
    const sufixo = (lotacao.get(r.item.unidadeId) ?? de(r.item.unidadeId)).replace(/\s+/g, '');
    const para = repete(r.novoNome) ? `${r.novoNome} ${sufixo}` : r.novoNome;
    renomeios.push({ cadastro: r.cadastro, id: r.item.id, unidade: de(r.item.unidadeId), de: r.item.nome, para });
  }

  const porCadastro = (a: Cadastro, b: Cadastro) => ORDEM_DO_PLANO.indexOf(a) - ORDEM_DO_PLANO.indexOf(b);
  fusoes.sort((a, b) => porCadastro(a.cadastro, b.cadastro) || a.de.unidade.localeCompare(b.de.unidade) || a.de.nome.localeCompare(b.de.nome) || a.de.id.localeCompare(b.de.id));
  posses.sort((a, b) => porCadastro(a.cadastro, b.cadastro) || a.de.localeCompare(b.de) || a.nome.localeCompare(b.nome) || a.id.localeCompare(b.id));
  renomeios.sort((a, b) => porCadastro(a.cadastro, b.cadastro) || a.unidade.localeCompare(b.unidade) || a.de.localeCompare(b.de));
  return { fusoes, posses, renomeios, naoAchados };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
// A execução
// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

export type Contagem = { cadastro: string; tabela: string; registros: number };
export type Recusa = { item: string; tabela: string; motivo: string };
export type DeixaDeEstar = { escala: string; unidade: string; tipo: 'serviço' | 'guarnição'; item: string };
/** O lançamento do ESE que uma guarnição fundida passa para a que sobra (6.303): `item` e `de` são a fundida e a unidade dela; `paraNome` e `para`, a que sobra. */
export type LancamentoDoEse = { item: string; de: string; para: string; paraNome: string; lancamento: string };
export type Execucao = { reapontados: Contagem[]; apagados: Contagem[]; recusas: Recusa[]; deixaDeEstar: DeixaDeEstar[]; lancamentosDoEse: LancamentoDoEse[]; papeisIguaisAoDeCima: number };
export const MSG_LANCAMENTOS_DIFERENTES = 'as duas guarnições estão marcadas com lançamentos diferentes do ESE; marque o mesmo lançamento nas duas, ou mantenha a de baixo como própria';

const aspas = (nome: string) => `"${nome.replace(/"/g, '""')}"`;
/** Os vínculos: a linha que ficaria repetida no item que sobra é apagada, porque o vínculo já existe lá. */
const VINCULOS = new Set(['escala_servico', 'escala_modelo_guarnicao', 'composicao', 'modelo_guarnicao_funcao_ese', 'alocacao_acumulo', 'alocacao_acumulo_retirado', 'funcao_padrao_acumulo']);
/** Na fusão de uma escala, vale a configuração do item que sobra: estas tabelas do item fundido são apagadas, e não reapontadas. */
const CONFIGURACAO_DA_ESCALA = ['escala_modelo_guarnicao', 'escala_vinculo_versao', 'escala_servico', 'ordem_escala_versao'];
/** O serviço antes da escala: a fusão do serviço leva o vínculo dele para a escala fundida, e só então a alocação passa para a escala que sobra (o gatilho da alocação exige o serviço na escala). */
const ORDEM_DA_EXECUCAO: Cadastro[] = ['servico', 'escala', 'modelo_guarnicao', 'funcao'];
/** Tabelas de vínculo que têm valores: a linha repetida só é apagada se os valores forem os mesmos; se forem diferentes, a fusão recusa (a chave do par e as colunas de valor). */
const COM_VALORES: Record<string, { chave: string[]; valores: string[] }> = {
  composicao: { chave: ['modelo_versao_id', 'funcao_id'], valores: ['minimo', 'maximo', 'cnh_exigida'] },
  modelo_guarnicao_funcao_ese: { chave: ['modelo_id', 'funcao_id'], valores: ['ese_funcao_id'] },
};

const unico = (e: unknown) => {
  const x = e as { code?: string; message?: string };
  return x.code === '23505' || x.code === '23P01' || /duplicate key|unique constraint/i.test(x.message ?? '');
};
const primeiraLinha = (e: unknown) => ((e as Error).message ?? String(e)).split('\n')[0]!.trim();
const mesBr = (d: string) => `${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** O que a escala fundida deixa de ter; para a guarnição, `modeloId` e `escalaId` (a que sobra) deixam conferir no fim se ela já não está lá (a guarnição também pode ter se juntado a outra). */
type DeixaDeEstarInterno = DeixaDeEstar & { modeloId?: string; escalaId?: string };
type Local = { reap: Map<string, number>; apag: Map<string, number>; recusas: Recusa[]; deixaDeEstar: DeixaDeEstarInterno[]; lancamentos: LancamentoDoEse[] };
const somar = (m: Map<string, number>, cadastro: string, tabela: string, n: number) => {
  if (n > 0) m.set(`${cadastro}|${tabela}`, (m.get(`${cadastro}|${tabela}`) ?? 0) + n);
};

/** Roda `fn` num ponto de salvamento: se falhar, desfaz só ele e devolve o erro (a transação continua utilizável). */
let pontos = 0;
async function tentar(c: Consulta, fn: () => Promise<void>): Promise<Error | null> {
  const ponto = `fusao_${++pontos}`;
  await c.exec(`savepoint ${ponto}`);
  try {
    await fn();
    await c.exec(`release savepoint ${ponto}`);
    return null;
  } catch (e) {
    await c.exec(`rollback to savepoint ${ponto}`);
    await c.exec(`release savepoint ${ponto}`);
    return e as Error;
  }
}

type Chave = { tabela: string; coluna: string };
/** As chaves estrangeiras de uma coluna só para `tabela`, vindas do catálogo do banco (nenhuma lista à mão); a própria `adapta_id` fica de fora. */
async function chavesPara(c: Consulta, tabela: string): Promise<Chave[]> {
  const { rows } = await c.query<Chave>(
    `select (select relname from pg_class where oid = k.conrelid) as tabela, a.attname as coluna
       from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
      where k.contype = 'f' and array_length(k.conkey, 1) = 1 and k.confrelid = to_regclass($1) and k.conrelid <> k.confrelid
      order by 1, 2`,
    [tabela],
  );
  return rows;
}

export async function executarFusoes(c: Consulta, plano: Pick<Plano, 'fusoes' | 'posses' | 'renomeios'>): Promise<Execucao> {
  const reap = new Map<string, number>();
  const apag = new Map<string, number>();
  const recusas: Recusa[] = [];
  const deixaDeEstar: DeixaDeEstarInterno[] = [];
  const lancamentosDoEse: LancamentoDoEse[] = [];
  /** as guarnições fundidas (feitas): a que se foi e a que ficou em seu lugar */
  const guarnicaoFundida = new Map<string, string>();

  const chaves = {} as Record<Cadastro, Chave[]>;
  for (const cad of CADASTROS) chaves[cad] = await chavesPara(c, cad);
  const chavesDoTurno = await chavesPara(c, 'turno');

  /** Reaponta `tabela.coluna` de `de` para `para`. O vínculo repetido é apagado; qualquer outro conflito vira recusa. */
  /** `tambem`: outras atribuições do mesmo `update` (a guarnição que muda leva o modelo dela junto, para o gatilho enxergar o par coerente). */
  async function reapontar(l: Local, cadastro: Cadastro, item: string, tabela: string, coluna: string, de: string, para: string, extra = '', tambem = ''): Promise<void> {
    let feitos = 0;
    const atribuicoes = `${aspas(coluna)} = $1${tambem ? `, ${tambem}` : ''}`;
    const erro = await tentar(c, async () => {
      feitos = (await c.query(`update ${aspas(tabela)} set ${atribuicoes} where ${aspas(coluna)} = $2${extra} returning 1`, [para, de])).rows.length;
    });
    if (!erro) return somar(l.reap, cadastro, tabela, feitos);
    if (!(unico(erro) && VINCULOS.has(tabela))) {
      l.recusas.push({ item, tabela, motivo: unico(erro) ? 'o item que sobra já tem um registro no mesmo lugar, e não há regra para juntar os dois' : primeiraLinha(erro) });
      return;
    }
    // linha a linha: a que ficaria repetida é apagada
    const { rows } = await c.query<{ pos: string }>(`select ctid::text as pos from ${aspas(tabela)} where ${aspas(coluna)} = $1${extra}`, [de]);
    for (const { pos } of rows) {
      let moveu = false;
      const e2 = await tentar(c, async () => {
        await c.query(`update ${aspas(tabela)} set ${atribuicoes} where ctid = $2::tid`, [para, pos]);
        moveu = true;
      });
      if (!e2) somar(l.reap, cadastro, tabela, moveu ? 1 : 0);
      else if (unico(e2)) {
        const regra = COM_VALORES[tabela];
        if (regra) {
          const outras = regra.chave.filter((k) => k !== coluna);
          const sql = `select (${regra.valores.map((v) => `a.${aspas(v)}`).join(', ')}) is not distinct from (${regra.valores.map((v) => `b.${aspas(v)}`).join(', ')}) as igual
                         from ${aspas(tabela)} a join ${aspas(tabela)} b on b.ctid <> a.ctid and b.${aspas(coluna)} = $2${outras.map((k) => ` and b.${aspas(k)} = a.${aspas(k)}`).join('')} where a.ctid = $1::tid`;
          const twin = (await c.query<{ igual: boolean }>(sql, [pos, para])).rows[0];
          if (!twin?.igual) {
            l.recusas.push({ item, tabela, motivo: 'o item que sobra já tem um registro no mesmo lugar, mas com valores diferentes, e a fusão não escolhe por você' });
            continue;
          }
        }
        await c.query(`delete from ${aspas(tabela)} where ctid = $1::tid`, [pos]);
        somar(l.apag, cadastro, tabela, 1);
      } else l.recusas.push({ item, tabela, motivo: primeiraLinha(e2) });
    }
  }

  /** As tabelas e as colunas que apontam para a guarnição cadastrada (9.1.2), pelo catálogo; vazio no banco de antes da 0138 (a tabela `guarnicao` ainda não existe, ou é a do modelo de antes da 0137). */
  const colunasDaGuarnicao = (await c.query<{ ok: boolean }>("select to_regclass('guarnicao') is not null and to_regclass('modelo_guarnicao') is not null as ok")).rows[0]!.ok ? await chavesPara(c, 'guarnicao') : [];
  const soUuid = (id: string) => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error(`id inesperado: ${id}`);
    return id;
  };

  /**
   * 9.1.2: as guarnições cadastradas do modelo fundido acompanham a fusão, antes da troca genérica do modelo nas outras tabelas (senão a linha ficaria com o modelo que sobra e a guarnição do que saiu, e o gatilho
   * do modelo da guarnição recusaria). A de nome igual, na mesma unidade, de quem sobra, recebe as linhas (guarnição e modelo no mesmo update) e a fundida sai; com a baixa aberta nas duas, fica aberta a mais antiga,
   * e a outra é encerrada agora (a auditoria registra). A que não tem par só muda de modelo.
   */
  async function fundirGuarnicoes(l: Local, item: string, f: Fusao): Promise<void> {
    if (!colunasDaGuarnicao.length) return;
    // quem era adaptação do fundido passa a ser do que sobra antes de as linhas mudarem de guarnição: a conferência do gatilho olha a cadeia das adaptações (a troca de baixo repete, sem efeito)
    const adaptacoes = await tentar(c, async () => {
      await c.query('update modelo_guarnicao set adapta_id = null where id = $1 and adapta_id = $2', [f.para.id, f.de.id]);
      await c.query('update modelo_guarnicao set adapta_id = $1 where adapta_id = $2', [f.para.id, f.de.id]);
    });
    if (adaptacoes) {
      l.recusas.push({ item, tabela: 'modelo_guarnicao', motivo: primeiraLinha(adaptacoes) });
      return;
    }
    // o par é a guarnição de mesmo nome na mesma unidade; e, na junção de modelos de nomes diferentes (6.304), a de nome automático correspondente ("<modelo>" com "<modelo>", "<modelo> 2" com "<modelo> 2"),
    // senão a unidade ficaria com duas guarnições ativas do mesmo modelo e nenhuma tela para escolher entre elas
    const nomesDosModelos = (await c.query<{ id: string; nome: string }>('select id::text as id, nome from modelo_guarnicao where id = any($1::uuid[])', [[f.de.id, f.para.id]])).rows;
    const nomeDoFundido = nomesDosModelos.find((x) => x.id === f.de.id)!.nome;
    const nomeDoQueFica = nomesDosModelos.find((x) => x.id === f.para.id)!.nome;
    const doFundido = (
      await c.query<{ id: string; par: string | null }>(
        `select g.id::text as id,
                (select p.id::text from guarnicao p
                  where p.modelo_id = $2 and p.unidade_id = g.unidade_id
                    and (p.nome = g.nome or (left(g.nome, length($3)) = $3 and substr(g.nome, length($3) + 1) ~ '^( [0-9]+)?$' and p.nome = $4 || substr(g.nome, length($3) + 1)))
                  order by (p.nome = g.nome) desc, p.id limit 1) as par
           from guarnicao g where g.modelo_id = $1 order by g.criada_em, g.id`,
        [f.de.id, f.para.id, nomeDoFundido, nomeDoQueFica],
      )
    ).rows;
    for (const g of doFundido) {
      if (!g.par) {
        const erro = await tentar(c, async () => {
          await c.query('update guarnicao set modelo_id = $1 where id = $2', [f.para.id, g.id]);
        });
        if (erro) l.recusas.push({ item, tabela: 'guarnicao', motivo: primeiraLinha(erro) });
        else somar(l.reap, 'modelo_guarnicao', 'guarnicao', 1);
        continue;
      }
      const abertas = (await c.query<{ id: string }>('select id::text as id from guarnicao_baixa where guarnicao_id = any($1::uuid[]) and voltou_em is null order by desde, id', [[g.id, g.par]])).rows;
      if (abertas.length > 1) {
        for (const nova of abertas.slice(1)) {
          const erro = await tentar(c, async () => {
            await c.query('update guarnicao_baixa set voltou_em = greatest(now(), desde) where id = $1', [nova.id]);
          });
          if (erro) l.recusas.push({ item, tabela: 'guarnicao_baixa', motivo: primeiraLinha(erro) });
        }
      }
      for (const k of colunasDaGuarnicao) {
        const colunaDoModelo = k.coluna.replace('guarnicao', 'modelo');
        const mudaOModelo = `${aspas(colunaDoModelo)} = case when ${aspas(colunaDoModelo)} = '${soUuid(f.de.id)}'::uuid then '${soUuid(f.para.id)}'::uuid else ${aspas(colunaDoModelo)} end`;
        await reapontar(l, 'modelo_guarnicao', item, k.tabela, k.coluna, g.id, g.par, '', mudaOModelo);
      }
      if (!l.recusas.length) {
        const erro = await tentar(c, async () => {
          await c.query('delete from guarnicao where id = $1', [g.id]);
        });
        if (erro) l.recusas.push({ item, tabela: 'guarnicao', motivo: `não saiu: ${primeiraLinha(erro)}` });
        else somar(l.apag, 'modelo_guarnicao', 'guarnicao', 1);
      }
    }
  }

  const apagarDoItem = async (l: Local, cadastro: Cadastro, item: string, tabela: string, sql: string, params: unknown[]) => {
    let n = 0;
    const erro = await tentar(c, async () => {
      n = (await c.query(`${sql} returning 1`, params)).rows.length;
    });
    if (erro) l.recusas.push({ item, tabela, motivo: primeiraLinha(erro) });
    else somar(l.apag, cadastro, tabela, n);
  };

  async function fundir(f: Fusao): Promise<void> {
    const cad = f.cadastro;
    const item = `${f.de.nome} (${f.de.unidade})`;
    const l: Local = { reap: new Map(), apag: new Map(), recusas: [], deixaDeEstar: [], lancamentos: [] };
    const ponto = `item_${++pontos}`;
    await c.exec(`savepoint ${ponto}`);
    const pular = new Set<string>();

    if (cad === 'escala') {
      // o que o item fundido tinha na escala e o que sobra não tem: deixa de estar nela
      const servicos = (
        await c.query<{ nome: string; unidade: string }>(
          `select btrim(s.nome) as nome, s.unidade_id::text as unidade from escala_servico es join servico s on s.id = es.servico_id
            where es.escala_id = $1 and es.servico_id not in (select servico_id from escala_servico where escala_id = $2) order by es.ordem`,
          [f.de.id, f.para.id],
        )
      ).rows;
      const guarnicoes = (
        await c.query<{ id: string; nome: string; unidade: string }>(
          `select distinct g.id::text as id, btrim(g.nome) as nome, g.unidade_id::text as unidade from escala_modelo_guarnicao eg join escala_vinculo_versao v on v.id = eg.versao_id join modelo_guarnicao g on g.id = eg.modelo_id
            where v.escala_id = $1 and eg.modelo_id not in (select eg2.modelo_id from escala_modelo_guarnicao eg2 join escala_vinculo_versao v2 on v2.id = eg2.versao_id where v2.escala_id = $2) order by 2, 1`,
          [f.de.id, f.para.id],
        )
      ).rows;
      for (const s of servicos) l.deixaDeEstar.push({ escala: `${f.de.nome} (${f.de.unidade})`, unidade: f.de.unidade, tipo: 'serviço', item: s.nome });
      for (const g of guarnicoes) l.deixaDeEstar.push({ escala: `${f.de.nome} (${f.de.unidade})`, unidade: f.de.unidade, tipo: 'guarnição', item: g.nome, modeloId: g.id, escalaId: f.para.id });
      await apagarDoItem(l, cad, item, 'escala_modelo_guarnicao', 'delete from escala_modelo_guarnicao where versao_id in (select id from escala_vinculo_versao where escala_id = $1)', [f.de.id]);
      await apagarDoItem(l, cad, item, 'escala_vinculo_versao', 'delete from escala_vinculo_versao where escala_id = $1', [f.de.id]);
      await apagarDoItem(l, cad, item, 'escala_servico', 'delete from escala_servico where escala_id = $1', [f.de.id]);
      await apagarDoItem(l, cad, item, 'ordem_escala_versao', 'delete from ordem_escala_versao where escala_id = $1', [f.de.id]);
      for (const t of CONFIGURACAO_DA_ESCALA) pular.add(t);
      // `funcao_padrao_acumulo` aponta para a escala só pela chave composta da `funcao_padrao`: as linhas dela saem, a `funcao_padrao` muda de escala e as linhas voltam (spec, seção 9, etapa 3)
      pular.add('funcao_padrao');
      await c.exec('create temp table if not exists fusao_acumulos on commit drop as select * from funcao_padrao_acumulo with no data');
      await c.exec('truncate fusao_acumulos');
      await c.query('insert into fusao_acumulos select * from funcao_padrao_acumulo where escala_id = $1', [f.de.id]);
      await c.query('delete from funcao_padrao_acumulo where escala_id = $1', [f.de.id]);
      await reapontar(l, cad, item, 'funcao_padrao', 'escala_id', f.de.id, f.para.id);
      await c.query('update fusao_acumulos set escala_id = $1', [f.para.id]);
      const volta = await tentar(c, async () => {
        const n = (await c.query('insert into funcao_padrao_acumulo select * from fusao_acumulos returning 1')).rows.length;
        somar(l.reap, cad, 'funcao_padrao_acumulo', n);
      });
      if (volta) l.recusas.push({ item, tabela: 'funcao_padrao_acumulo', motivo: primeiraLinha(volta) });
    }

    if (cad === 'servico') {
      // o vínculo com a escala vem primeiro: o gatilho da alocação só aceita o serviço que faz parte da escala
      await reapontar(l, cad, item, 'escala_servico', 'servico_id', f.de.id, f.para.id);
      pular.add('escala_servico');
      // o turno do item fundido passa para o turno de mesma letra do que sobra, e só se o horário for o mesmo (a fusão não muda o horário do passado)
      const turnos = (
        await c.query<{ id: string; letra: string; inicio: string; fim: string; novo: string | null; n_inicio: string | null; n_fim: string | null }>(
          `select t.id, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, n.id as novo, to_char(n.inicio, 'HH24:MI') as n_inicio, to_char(n.fim, 'HH24:MI') as n_fim
             from turno t left join turno n on n.servico_id = $2 and n.letra = t.letra where t.servico_id = $1 order by t.letra`,
          [f.de.id, f.para.id],
        )
      ).rows;
      const turnoOk = new Map<string, string>();
      for (const t of turnos) {
        if (!t.novo) l.recusas.push({ item, tabela: 'turno', motivo: `o turno ${t.letra} não existe no serviço que sobra` });
        else if (t.inicio !== t.n_inicio || t.fim !== t.n_fim) l.recusas.push({ item, tabela: 'turno', motivo: `o turno ${t.letra} tem outro horário (${horarioDoTurno(t.inicio, t.fim)} aqui, ${horarioDoTurno(t.n_inicio!, t.n_fim!)} no que sobra)` });
        else turnoOk.set(t.id, t.novo);
      }
      // as cotas do mesmo mês na seção: a fusão recusa e mostra os dois números, sem somar
      const cotas = (
        await c.query<{ mes: string; nesta: number; nele: number }>(
          `select to_char(a.mes, 'YYYY-MM-DD') as mes, a.quantidade as nesta, b.quantidade as nele from cota a join cota b on b.servico_id = $2 and b.unidade_id = a.unidade_id and b.mes = a.mes where a.servico_id = $1 order by a.mes`,
          [f.de.id, f.para.id],
        )
      ).rows;
      for (const k of cotas) l.recusas.push({ item, tabela: 'cota', motivo: `a seção tem cota em ${mesBr(k.mes)} nos dois serviços: ${k.nesta} neste e ${k.nele} no que sobra` });
      if (!l.recusas.length) {
        // as tabelas que têm serviço e turno juntos (alocação, remoção, permuta) mudam os dois na mesma instrução, para o gatilho enxergar o par coerente
        const doServico = chaves.servico;
        for (const ct of chavesDoTurno) {
          const cs = doServico.find((s) => s.tabela === ct.tabela);
          if (!cs) continue;
          for (const [antigo, novo] of turnoOk) {
            let feitos = 0;
            const erro = await tentar(c, async () => {
              feitos = (await c.query(`update ${aspas(ct.tabela)} set ${aspas(cs.coluna)} = $1, ${aspas(ct.coluna)} = $2 where ${aspas(cs.coluna)} = $3 and ${aspas(ct.coluna)} = $4 returning 1`, [f.para.id, novo, f.de.id, antigo])).rows.length;
            });
            if (erro) l.recusas.push({ item, tabela: ct.tabela, motivo: unico(erro) ? 'o item que sobra já tem um registro no mesmo lugar, e não há regra para juntar os dois' : primeiraLinha(erro) });
            else somar(l.reap, cad, ct.tabela, feitos);
          }
        }
        // o que sobrar apontando para algum turno do fundido (tabela sem serviço) segue o turno
        for (const ct of chavesDoTurno) {
          if (doServico.some((s) => s.tabela === ct.tabela)) continue;
          for (const [antigo, novo] of turnoOk) await reapontar(l, cad, item, ct.tabela, ct.coluna, antigo, novo);
        }
        await apagarDoItem(l, cad, item, 'turno', 'delete from turno where servico_id = $1', [f.de.id]);
      }
      pular.add('turno');
    }

    if (cad === 'modelo_guarnicao') {
      // o lançamento do ESE (6.303): a que sobra sem lançamento recebe o da fundida; os dois iguais ou a fundida sem lançamento: nada muda; lançamentos diferentes: recusa. Vem antes de reapontar as funções do ESE,
      // que o gatilho só aceita se forem do lançamento da guarnição
      const marcas = (
        await c.query<{ id: string; lancamento: string | null; nome: string | null }>(
          'select g.id::text as id, g.ese_lancamento_id::text as lancamento, i.nome from modelo_guarnicao g left join ese_item i on i.id = g.ese_lancamento_id where g.id = any($1::uuid[])',
          [[f.de.id, f.para.id]],
        )
      ).rows;
      const deMarca = marcas.find((m) => m.id === f.de.id);
      const paraMarca = marcas.find((m) => m.id === f.para.id);
      if (deMarca?.lancamento && paraMarca && paraMarca.lancamento !== deMarca.lancamento) {
        if (paraMarca.lancamento) l.recusas.push({ item, tabela: 'modelo_guarnicao', motivo: MSG_LANCAMENTOS_DIFERENTES });
        else {
          const erro = await tentar(c, async () => {
            await c.query('update modelo_guarnicao set ese_lancamento_id = $1 where id = $2', [deMarca.lancamento, f.para.id]);
          });
          if (erro) l.recusas.push({ item, tabela: 'modelo_guarnicao', motivo: primeiraLinha(erro) });
          else l.lancamentos.push({ item: f.de.nome, de: f.de.unidade, para: f.para.unidade, paraNome: f.para.nome, lancamento: deMarca.nome! });
        }
      }
      // as funções do ESE da fundida que já não são do lançamento (a tela troca o lançamento sem apagar as linhas, que só deixam de valer) saem antes de reapontar: o gatilho as recusaria
      if (!l.recusas.length) {
        await apagarDoItem(
          l, cad, item, 'modelo_guarnicao_funcao_ese',
          `delete from modelo_guarnicao_funcao_ese x where x.modelo_id = $1 and (select e.pai_id from ese_item e where e.id = x.ese_funcao_id) is distinct from (select ese_lancamento_id from modelo_guarnicao where id = $2)`,
          [f.de.id, f.para.id],
        );
      }
      // vale a configuração do item que sobra: as versões da guarnição fundida (e a composição delas) saem
      await apagarDoItem(l, cad, item, 'composicao', 'delete from composicao where modelo_versao_id in (select id from modelo_guarnicao_versao where modelo_id = $1)', [f.de.id]);
      await apagarDoItem(l, cad, item, 'modelo_guarnicao_versao', 'delete from modelo_guarnicao_versao where modelo_id = $1', [f.de.id]);
      pular.add('modelo_guarnicao_versao');
      // 9.1.2: as guarnições cadastradas vão antes da troca do modelo nas outras tabelas
      if (!l.recusas.length) await fundirGuarnicoes(l, item, f);
      pular.add('guarnicao');
    }

    if (!l.recusas.length) {
      for (const k of chaves[cad]) {
        if (pular.has(k.tabela)) continue;
        await reapontar(l, cad, item, k.tabela, k.coluna, f.de.id, f.para.id);
      }
      // quem era adaptação do fundido passa a ser do que sobra; o que sobra nunca é adaptação dele mesmo (só serviço, escala e guarnição têm `adapta_id`)
      if (cad !== 'funcao') {
        const e1 = await tentar(c, async () => {
          await c.query(`update ${cad} set adapta_id = null where id = $1 and adapta_id = $2`, [f.para.id, f.de.id]);
          await c.query(`update ${cad} set adapta_id = $1 where adapta_id = $2`, [f.para.id, f.de.id]);
        });
        if (e1) l.recusas.push({ item, tabela: cad, motivo: primeiraLinha(e1) });
      }
    }
    if (!l.recusas.length) {
      const e3 = await tentar(c, async () => {
        await c.query(`delete from ${cad} where id = $1`, [f.de.id]);
      });
      if (e3) l.recusas.push({ item, tabela: cad, motivo: `não saiu: ${primeiraLinha(e3)}` });
    }

    if (l.recusas.length) await c.exec(`rollback to savepoint ${ponto}`);
    await c.exec(`release savepoint ${ponto}`);
    if (!l.recusas.length) {
      for (const [k, n] of l.reap) reap.set(k, (reap.get(k) ?? 0) + n);
      for (const [k, n] of l.apag) apag.set(k, (apag.get(k) ?? 0) + n);
      if (cad === 'modelo_guarnicao') guarnicaoFundida.set(f.de.id, f.para.id);
      lancamentosDoEse.push(...l.lancamentos);
    }
    recusas.push(...l.recusas);
    // o que deixaria de estar só vale se a fusão foi feita
    if (!l.recusas.length) deixaDeEstar.push(...l.deixaDeEstar);
  }

  for (const cad of ORDEM_DA_EXECUCAO) for (const f of plano.fusoes.filter((x) => x.cadastro === cad)) await fundir(f);

  // as posses: a dona passa a ser a raiz (o nome já não repete lá: o que tinha o mesmo nome foi fundido)
  const raiz = (await c.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  for (const p of plano.posses) {
    const erro = await tentar(c, async () => {
      await c.query(`update ${p.cadastro} set unidade_id = $1 where id = $2`, [raiz, p.id]);
    });
    if (erro) recusas.push({ item: `${p.nome} (${p.de})`, tabela: p.cadastro, motivo: `a posse não passou: ${primeiraLinha(erro)}` });
  }
  for (const r of plano.renomeios) {
    const erro = await tentar(c, async () => {
      await c.query(`update ${r.cadastro} set nome = $1 where id = $2`, [r.para, r.id]);
    });
    if (erro) recusas.push({ item: `${r.de} (${r.unidade})`, tabela: r.cadastro, motivo: `o nome não mudou: ${primeiraLinha(erro)}` });
  }

  // a 0128 (6.300), se já existe (o gatilho `servico_registra_papel` dela só dispara ao criar serviço ou mudar o nome; a fusão não cria serviço, e o nome novo de um serviço mantido nunca é o de um papel, porque ele repetiria o do CBMPE): a linha que ficou igual à da unidade de cima sai (a tabela só guarda onde o resultado difere do de cima)
  let papeisIguaisAoDeCima = 0;
  if ((await c.query("select to_regclass('servico_do_papel') as t")).rows[0]!.t !== null) {
    papeisIguaisAoDeCima = (
      await c.query(
        `delete from servico_do_papel p using unidade up
          where up.id = p.unidade_id
            and (select q.servico_id from servico_do_papel q join unidade uq on uq.id = q.unidade_id
                  where q.papel = p.papel and uq.caminho @> up.caminho and uq.id <> up.id order by nlevel(uq.caminho) desc limit 1) = p.servico_id
         returning 1`,
      )
    ).rows.length;
  }

  // "deixa de ter a guarnição" só vale se, no fim, a escala que sobra não tem a guarnição (ou a que a fundiu): a guarnição fundida da escala fundida pode ser a mesma que a que sobra já tem
  const noFim = (id: string) => {
    for (let n = 0; guarnicaoFundida.has(id) && n < 50; n++) id = guarnicaoFundida.get(id)!;
    return id;
  };
  const deixaDeEstarFinal: DeixaDeEstar[] = [];
  for (const { modeloId, escalaId, ...d } of deixaDeEstar) {
    if (modeloId && escalaId) {
      const ja = (await c.query('select 1 from escala_modelo_guarnicao eg join escala_vinculo_versao v on v.id = eg.versao_id where v.escala_id = $1 and eg.modelo_id = $2 limit 1', [escalaId, noFim(modeloId)])).rows.length;
      if (ja) continue;
    }
    deixaDeEstarFinal.push(d);
  }

  const lista = (m: Map<string, number>): Contagem[] => [...m].map(([k, registros]) => ({ cadastro: k.split('|')[0]!, tabela: k.split('|')[1]!, registros })).sort((a, b) => a.cadastro.localeCompare(b.cadastro) || a.tabela.localeCompare(b.tabela));
  return { reapontados: lista(reap), apagados: lista(apag), recusas, deixaDeEstar: deixaDeEstarFinal, lancamentosDoEse, papeisIguaisAoDeCima };
}
