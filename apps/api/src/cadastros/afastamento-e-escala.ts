// 6.107: o afastamento lançado (ou estendido) depois da escala tira o militar dos serviços do período que ainda não começaram, em qualquer unidade e escala, pela remoção devolvível de
// sempre. A escala publicada entra em retificação, e quem escala na unidade que lançou o serviço recebe a pendência da vaga aberta (uma missão da 6.102.4). O que já começou, hoje
// inclusive (o critério da trava do passado, na hora de Recife), fica.
import { type Destino, type ServicoQueSai } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { agoraRecife } from '../datas.ts';
import { remover } from '../escala/alocacoes.ts';
import { estadoParaAlterar, marcarRetificacao } from '../escala/estado.ts';
import { jaComecou } from '../escala/passado.ts';
import { militaresDoDestino } from '../missoes/destinos.ts';
import { gravarMissao } from '../missoes/gravar.ts';
import { postoCurto } from '../oficiais/participantes.ts';
import { servicosDosPapeisSql } from './servico-do-papel.ts';

export type Periodo = { inicio: string; fim: string };

type Linha = ServicoQueSai & { unidadeId: string };

const LIMITE_DO_TEXTO = 200;
const ddmm = (data: string) => `${data.slice(8)}/${data.slice(5, 7)}`;
const lista = (itens: string[]) => (itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : (itens[0] ?? ''));

type Agora = ReturnType<typeof agoraRecife>;

/**
 * Os serviços do militar com data no período cujo turno ainda não começou em `agora`, numa consulta só; `exceto`: o período que o afastamento já tinha (ao estender, só os dias novos
 * entram). O turno que começa na véspera e passa da meia-noite é do dia em que começa. `travar`: prende as alocações até o fim da transação.
 */
async function ler(c: Consulta, militarId: string, p: Periodo, agora: Agora, exceto: Periodo | undefined, travar: boolean, soExpediente = false): Promise<Linha[]> {
  const { rows } = await c.query<{ id: string; data: string; inicio: string; servico: string; turno: string; unidade_id: string; unidade: string; escala_id: string | null; estado: ServicoQueSai['estado']; administrativo: boolean }>(
    // 6.300: o Expediente é o Serviço Administrativo da unidade do lançamento (a da alocação), e não o nome
    `select a.id, to_char(a.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, s.nome as servico, t.letra as turno, a.unidade_id, u.sigla as unidade, a.escala_id,
            (s.id = ${servicosDosPapeisSql('administrativo', 'a.unidade_id')}) as administrativo,
            case when a.escala_id is null then null else coalesce(k.estado, 'rascunho') end as estado
       from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id join unidade u on u.id = a.unidade_id
       left join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date
      where a.militar_id = $1 and a.data >= greatest($2::date, $4::date) and a.data <= $3::date and ($5::date is null or a.data not between $5::date and $6::date)
      order by a.data, t.inicio, s.nome, t.letra, a.id${travar ? ' for update of a' : ''}`,
    [militarId, p.inicio, p.fim, agora.dia, exceto?.inicio ?? null, exceto?.fim ?? null],
  );
  return rows
    .filter((r) => !jaComecou(r.data, r.inicio, agora))
    // 6.175: ao manter os serviços só o Expediente sem escala sai (RN-19)
    .filter((r) => !soExpediente || (r.escala_id === null && r.administrativo))
    .map((r) => ({ alocacaoId: r.id, data: r.data, servico: r.servico, turno: r.turno, unidade: r.unidade, unidadeId: r.unidade_id, escalaId: r.escala_id, estado: r.estado, administrativo: r.administrativo }));
}

const soOQueSai = ({ unidadeId: _u, ...s }: Linha): ServicoQueSai => s;

/** O que sairia se o afastamento fosse lançado no período (a janela mostra antes de gravar). */
export async function servicosNoAfastamento(c: Consulta, militarId: string, inicio: string, fim: string, agora: Agora = agoraRecife()): Promise<ServicoQueSai[]> {
  return (await ler(c, militarId, { inicio, fim }, agora, undefined, false)).map(soOQueSai);
}

type Quem = { posto: string; nome: string; tipo: string };

/**
 * Tira o militar dos serviços do período que ainda não começaram (fora de `exceto`), na transação de quem lança o afastamento: a remoção devolvível, a retificação das escalas publicadas e
 * a pendência de quem escala. Devolve o que saiu, com o estado que cada escala tinha.
 */
export async function removerServicosDoAfastamento(
  tx: Consulta, militarId: string, inicio: string, fim: string, usuarioId: string, tipoAfastamentoId: string, exceto?: Periodo, agora: Agora = agoraRecife(), soExpediente = false,
): Promise<ServicoQueSai[]> {
  const linhas = await ler(tx, militarId, { inicio, fim }, agora, exceto, true, soExpediente);
  if (!linhas.length) return [];
  // uma passagem de estado (publicar, republicar) em curso espera a remoção, e o estado devolvido é o lido já com a trava
  const escalas = new Map<string, { escalaId: string; unidadeId: string; mes: string }>();
  for (const l of linhas) if (l.escalaId) escalas.set(`${l.escalaId}|${l.unidadeId}|${l.data.slice(0, 7)}`, { escalaId: l.escalaId, unidadeId: l.unidadeId, mes: l.data.slice(0, 7) });
  for (const [chave, e] of escalas) {
    const { estado } = await estadoParaAlterar(tx, e.escalaId, e.mes, e.unidadeId);
    for (const l of linhas) if (`${l.escalaId}|${l.unidadeId}|${l.data.slice(0, 7)}` === chave) l.estado = estado;
  }
  const q = (await tx.query<{ posto: string; nome_guerra: string; tipo: string }>(
    'select p.sigla as posto, m.nome_guerra, t.nome as tipo from militar m join posto_grad p on p.id = m.posto_grad_id join tipo_afastamento t on t.id = $2 where m.id = $1',
    [militarId, tipoAfastamentoId],
  )).rows[0]!;
  const quem: Quem = { posto: postoCurto(q.posto), nome: q.nome_guerra, tipo: q.tipo };
  for (const l of linhas) await remover(tx, l.alocacaoId, usuarioId);
  await marcarRetificacao(tx, [...escalas.values()]);
  await avisarQuemEscala(tx, militarId, linhas, usuarioId, agora.dia, quem);
  return linhas.map(soOQueSai);
}

/**
 * 6.175: o que o afastamento faz quando quem lança escolhe manter os serviços: o Expediente sem escala sai do mesmo jeito (RN-19: o expediente nunca cai em dia de afastamento; ele não é um
 * serviço que se escolhe manter). Não deixa vaga, então não há pendência; os outros serviços ficam.
 */
export const removerSoOExpedienteDoAfastamento = (tx: Consulta, militarId: string, inicio: string, fim: string, usuarioId: string, tipoAfastamentoId: string, exceto?: Periodo, agora: Agora = agoraRecife()): Promise<ServicoQueSai[]> =>
  removerServicosDoAfastamento(tx, militarId, inicio, fim, usuarioId, tipoAfastamentoId, exceto, agora, true);

type Item = { data: string; servico: string; letras: string[] };

/**
 * A pendência da vaga aberta: uma missão "uma vez basta" por unidade que lançou o serviço, com os dias juntos quando cabem em 200 caracteres (senão uma por dia), com prazo no primeiro
 * dia dela. Vai aos auxiliares administrativos da unidade; sem nenhum, aos gestores dela; nunca a quem está saindo. O Expediente sem escala não deixa vaga: não gera.
 */
async function avisarQuemEscala(tx: Consulta, militarId: string, linhas: Linha[], usuarioId: string, hoje: string, quem: Quem): Promise<void> {
  const vagas = linhas.filter((l) => l.escalaId !== null || !l.administrativo);
  if (!vagas.length) return;
  const texto = (itens: Item[]) =>
    `Vaga aberta: ${quem.posto} ${quem.nome} saiu ${lista(itens.map((i) => `do ${i.servico} ${lista(i.letras)} de ${ddmm(i.data)}`))} por afastamento (${quem.tipo}). Escale outro militar.`;
  for (const unidadeId of new Set(vagas.map((l) => l.unidadeId))) {
    const itens: Item[] = [];
    for (const l of vagas.filter((v) => v.unidadeId === unidadeId)) {
      const ja = itens.find((i) => i.data === l.data && i.servico === l.servico);
      if (ja) ja.letras.push(l.turno);
      else itens.push({ data: l.data, servico: l.servico, letras: [l.turno] });
    }
    let grupos = [itens];
    if (texto(itens).length > LIMITE_DO_TEXTO) {
      grupos = [...new Set(itens.map((i) => i.data))].flatMap((data) => {
        const doDia = itens.filter((i) => i.data === data);
        return texto(doDia).length > LIMITE_DO_TEXTO ? doDia.map((i) => [i]) : [doDia];
      });
    }
    const destino = await quemRecebe(tx, unidadeId, hoje, militarId);
    if (!destino) continue;
    for (const g of grupos) {
      await gravarMissao(tx, { unidadeId, autorId: usuarioId, texto: texto(g).slice(0, LIMITE_DO_TEXTO), prazo: g[0]!.data, modo: 'uma_vez', destino: destino.destino, militares: destino.militares, criadaEm: new Date() });
    }
  }
}

async function quemRecebe(c: Consulta, unidadeId: string, hoje: string, queSai: string): Promise<{ destino: Destino; militares: string[] } | null> {
  for (const papel of ['escalante', 'gestor'] as const) {
    const destino: Destino = { tipo: 'nivel', unidadeId, papel, soAUnidade: true };
    const militares = (await militaresDoDestino(c, destino, hoje)).filter((m) => m !== queSai);
    if (militares.length) return { destino, militares };
  }
  return null;
}
