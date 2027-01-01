// O mural de ofertas de permuta (6.140.2): o militar publica um serviço com o motivo, quem pode trocar responde com um serviço seu e quem publicou escolhe. A escolha cria a permuta de sempre, já com o
// aceite das duas partes, esperando o gestor. Quem vê e o que se pode oferecer saem da mesma conferência das listas da 6.140.1.
import type { MinhaOferta, MinhaResposta, Mural, OfertaNoMural, Permuta, RespostaRecebida, ServicoDoMilitar, SituacaoDaOferta, SituacaoDaResposta } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { comMemoria } from '../escala/elegibilidade.ts';
import { aceitar, registrar, servicoQuePodeSair, servicosQuePodemTrocar } from './permutas.ts';

export const MSG_JA_TEM_OFERTA = 'Este serviço já tem uma oferta no mural.';
const MSG_NAO_EXISTE = 'Esta oferta não existe mais. Atualize a tela.';
const MSG_PROPRIA = 'Você não responde à própria oferta.';
const MSG_JA_RESPONDEU = 'Você já respondeu a esta oferta.';
const MSG_FECHADA_COM_OUTRO = 'A oferta foi fechada com outro militar.';
const MSG_JA_FECHADA = 'Esta oferta já foi fechada.';
const MSG_RETIRADA = 'A oferta foi retirada.';
const MSG_VENCIDA = 'O dia deste serviço já passou.';
export const MSG_MURAL_SERVICO_PASSADO = 'Serviço que já passou não vai ao mural.';
const MSG_NAO_SERVE = 'Este serviço não pode trocar com o da oferta.';
const MSG_RESPOSTA_MUDOU = 'A escala mudou desde a resposta. Escolha outra.';

const repetido = (e: unknown) => (e as { code?: string } | null)?.code === '23505';

type Servico = ServicoDoMilitar & { militarId: string };

/** Os serviços das alocações pedidas, com a cor e a vaga, como as telas os mostram. */
async function servicosDe(c: Consulta, ids: string[]): Promise<Map<string, Servico>> {
  if (!ids.length) return new Map();
  const { rows } = await c.query<Omit<Servico, 'avisos'>>(
    `select a.id as "alocacaoId", a.militar_id as "militarId", to_char(a.data, 'YYYY-MM-DD') as data, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim,
            s.nome as servico, s.cor, case when f.nome is not null and g.nome is not null then f.nome || ' da ' || g.nome end as vaga
       from alocacao a join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id left join modelo_guarnicao g on g.id = a.modelo_id left join funcao f on f.id = a.funcao_id
      where a.id = any($1::uuid[])`,
    [ids],
  );
  return new Map(rows.map((r) => [r.alocacaoId, { ...r, avisos: [] }]));
}

const semDono = ({ militarId: _m, ...s }: Servico): ServicoDoMilitar => s;

async function nomesDe(c: Consulta, militarIds: string[]): Promise<Map<string, string>> {
  if (!militarIds.length) return new Map();
  const { rows } = await c.query<{ id: string; nome: string }>("select m.id, p.sigla || ' ' || m.nome_guerra as nome from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = any($1::uuid[])", [militarIds]);
  return new Map(rows.map((r) => [r.id, r.nome]));
}

/** Quem pode trocar com o serviço da oferta, entre os escolhidos; se o próprio serviço da oferta já não pode sair (entrou numa permuta, passou, ganhou acúmulo), ninguém. */
async function podemTrocar(tx: Consulta, alocacaoId: string, hoje: string, soEstes?: (r: { id: string; militar_id: string }) => boolean) {
  try {
    return (await servicosQuePodemTrocar(tx, alocacaoId, hoje, soEstes)).servicos;
  } catch (e) {
    if (e instanceof Recusa) return [];
    throw e;
  }
}

export async function publicar(tx: Consulta, alocacaoId: string, motivo: string, militarId: string, hoje: string): Promise<{ id: string }> {
  // a chave do serviço passado vale para o pedido pela lista; a oferta do mural é para quem ainda vai tirar o serviço (6.325)
  const minha = await servicoQuePodeSair(tx, alocacaoId, hoje, MSG_MURAL_SERVICO_PASSADO);
  if (minha.militar_id !== militarId) throw new Recusa('Este serviço não é seu.');
  // a oferta aberta de quem já não tem o serviço (o "Trocar" da Grade) sai para o dono de agora poder publicar
  await tx.query("update oferta_de_permuta set situacao = 'retirada', fechada_em = now() where alocacao_id = $1 and situacao = 'aberta' and publicada_por <> $2", [alocacaoId, militarId]);
  try {
    return (await tx.query<{ id: string }>('insert into oferta_de_permuta (alocacao_id, motivo, publicada_por) values ($1, $2, $3) returning id', [alocacaoId, motivo, militarId])).rows[0]!;
  } catch (e) {
    if (repetido(e)) throw new Recusa(MSG_JA_TEM_OFERTA);
    throw e;
  }
}

/**
 * O mural como o militar o vê. Só lê, e várias ofertas perguntam as mesmas coisas (o mês da unidade, os parâmetros, quem está de férias): cada pergunta igual vai ao banco uma vez só. Com `soOfertas`
 * (a tela inicial, que só conta o que ele pode atender), as ofertas e as respostas dele não são calculadas.
 */
export async function lerMural(c: Consulta, militarId: string, hoje: string, soOfertas = false): Promise<Mural> {
  const lida = comMemoria(c);
  return {
    ofertas: await muralDoMilitar(lida, militarId, hoje),
    minhas: soOfertas ? [] : await minhasOfertas(lida, militarId, hoje),
    respostas: soOfertas ? [] : await minhasRespostas(lida, militarId, hoje),
  };
}

/** As ofertas abertas de outros militares que o militar pode atender e ainda não respondeu, com os serviços dele que servem. */
export async function muralDoMilitar(banco: Consulta, militarId: string, hoje: string): Promise<OfertaNoMural[]> {
  const c = comMemoria(banco);
  const { rows } = await c.query<{ id: string; motivo: string; alocacao_id: string; publicada_por: string }>(
    `select o.id, o.motivo, o.alocacao_id, o.publicada_por
       from oferta_de_permuta o join alocacao a on a.id = o.alocacao_id
      where o.situacao = 'aberta' and a.militar_id = o.publicada_por and o.publicada_por <> $1 and a.data >= $2::date
        and not exists (select 1 from resposta_a_oferta r where r.oferta_id = o.id and r.militar_id = $1)
        -- só vale a pena conferir a oferta de uma unidade e um mês em que o militar tem serviço
        and exists (select 1 from alocacao m where m.militar_id = $1 and m.unidade_id = a.unidade_id and m.data >= $2::date and date_trunc('month', m.data) in (date_trunc('month', a.data), date_trunc('month', a.data) + interval '1 month'))
      order by a.data, o.publicada_em`,
    [militarId, hoje],
  );
  const nomes = await nomesDe(c, rows.map((r) => r.publicada_por));
  const servicos = await servicosDe(c, rows.map((r) => r.alocacao_id));
  const ofertas: OfertaNoMural[] = [];
  for (const o of rows) {
    const meus = await podemTrocar(c, o.alocacao_id, hoje, (r) => r.militar_id === militarId);
    if (!meus.length) continue;
    ofertas.push({ id: o.id, de: { militarId: o.publicada_por, nome: nomes.get(o.publicada_por)! }, motivo: o.motivo, servico: semDono(servicos.get(o.alocacao_id)!), meus: meus.map(({ militar: _m, ...s }) => s) });
  }
  return ofertas;
}

/** As ofertas que o militar publicou, com as respostas que ainda valem. */
export async function minhasOfertas(c: Consulta, militarId: string, hoje: string): Promise<MinhaOferta[]> {
  const { rows } = await c.query<{ id: string; motivo: string; alocacao_id: string; situacao: 'aberta' | 'fechada' | 'retirada' }>(
    `select o.id, o.motivo, o.alocacao_id, o.situacao
       from oferta_de_permuta o join alocacao a on a.id = o.alocacao_id
      -- a aberta cujo serviço saiu das mãos do militar não é mais dele; a fechada muda de dono quando o gestor autoriza, e continua na lista
      where o.publicada_por = $1 and (o.situacao <> 'aberta' or a.militar_id = o.publicada_por)
      order by o.publicada_em desc`,
    [militarId],
  );
  const respostas = (
    await c.query<{ id: string; oferta_id: string; militar_id: string; alocacao_id: string; escolhida: boolean }>(
      'select r.id, r.oferta_id, r.militar_id, r.alocacao_id, r.escolhida from resposta_a_oferta r where r.oferta_id = any($1::uuid[]) order by r.respondida_em',
      [rows.map((r) => r.id)],
    )
  ).rows;
  const servicos = await servicosDe(c, [...rows.map((r) => r.alocacao_id), ...respostas.map((r) => r.alocacao_id)]);
  const nomes = await nomesDe(c, respostas.map((r) => r.militar_id));
  const recebida = (r: (typeof respostas)[number], avisos: string[] = []): RespostaRecebida => ({ id: r.id, militar: { id: r.militar_id, nome: nomes.get(r.militar_id)! }, servico: { ...semDono(servicos.get(r.alocacao_id)!), avisos } });
  const ofertas: MinhaOferta[] = [];
  for (const o of rows) {
    const servico = servicos.get(o.alocacao_id)!;
    const situacao: SituacaoDaOferta = o.situacao === 'aberta' && servico.data < hoje ? 'vencida' : o.situacao;
    const delas = respostas.filter((r) => r.oferta_id === o.id);
    let validas: RespostaRecebida[] = [];
    let alcance: number | null = null;
    if (situacao === 'aberta') {
      const doDono = delas.filter((r) => servicos.get(r.alocacao_id)!.militarId === r.militar_id);
      const passam = doDono.length ? await podemTrocar(c, o.alocacao_id, hoje, (x) => doDono.some((r) => r.alocacao_id === x.id)) : [];
      const porId = new Map(passam.map((s) => [s.alocacaoId, s]));
      validas = doDono.filter((r) => porId.has(r.alocacao_id)).map((r) => recebida(r, porId.get(r.alocacao_id)!.avisos));
      if (!validas.length) alcance = new Set((await podemTrocar(c, o.alocacao_id, hoje)).map((s) => s.militar.id)).size;
    }
    const escolhida = delas.find((r) => r.escolhida);
    ofertas.push({ id: o.id, situacao, motivo: o.motivo, servico: semDono(servico), respostas: validas, alcance, escolhida: escolhida ? recebida(escolhida) : null });
  }
  return ofertas;
}

/** As respostas que o militar deu, com o que aconteceu com cada oferta. */
export async function minhasRespostas(c: Consulta, militarId: string, hoje: string): Promise<MinhaResposta[]> {
  const { rows } = await c.query<{ id: string; oferta_id: string; escolhida: boolean; meu: string; dele: string; motivo: string; situacao: 'aberta' | 'fechada' | 'retirada'; publicada_por: string }>(
    `select r.id, r.oferta_id, r.escolhida, r.alocacao_id as meu, o.alocacao_id as dele, o.motivo, o.situacao, o.publicada_por
       from resposta_a_oferta r join oferta_de_permuta o on o.id = r.oferta_id
       join alocacao dele on dele.id = o.alocacao_id join alocacao meu on meu.id = r.alocacao_id
      -- a oferta aberta só vale enquanto os dois serviços continuam com quem os pôs (o "Trocar" da Grade os tira); a fechada e a retirada são a história do que aconteceu e ficam
      where r.militar_id = $1 and (o.situacao <> 'aberta' or (dele.militar_id = o.publicada_por and meu.militar_id = r.militar_id))
      order by r.respondida_em desc`,
    [militarId],
  );
  const servicos = await servicosDe(c, rows.flatMap((r) => [r.meu, r.dele]));
  const nomes = await nomesDe(c, rows.map((r) => r.publicada_por));
  return rows.map((r) => {
    const dele = servicos.get(r.dele)!;
    const situacao: SituacaoDaResposta = r.situacao === 'fechada' ? (r.escolhida ? 'escolhida' : 'fechada_com_outro') : r.situacao === 'retirada' ? 'retirada' : dele.data < hoje ? 'vencida' : 'enviada';
    return { id: r.id, ofertaId: r.oferta_id, situacao, de: { militarId: r.publicada_por, nome: nomes.get(r.publicada_por)! }, motivo: r.motivo, servico: semDono(dele), meu: semDono(servicos.get(r.meu)!) };
  });
}

type Oferta = { id: string; alocacao_id: string; motivo: string; publicada_por: string; situacao: 'aberta' | 'fechada' | 'retirada'; dono: string; data: string };

/** A oferta travada até o fim da transação: duas escolhas, ou uma resposta enquanto ela fecha, esperam uma à outra. */
async function travarOferta(tx: Consulta, ofertaId: string): Promise<Oferta> {
  const o = (
    await tx.query<Oferta>(
      `select o.id, o.alocacao_id, o.motivo, o.publicada_por, o.situacao, a.militar_id as dono, to_char(a.data, 'YYYY-MM-DD') as data
         from oferta_de_permuta o join alocacao a on a.id = o.alocacao_id where o.id = $1 for update of o`,
      [ofertaId],
    )
  ).rows[0];
  if (!o) throw new Recusa(MSG_NAO_EXISTE);
  return o;
}

export async function publicadorDaOferta(c: Consulta, ofertaId: string): Promise<string | null> {
  return (await c.query<{ publicada_por: string }>('select publicada_por from oferta_de_permuta where id = $1', [ofertaId])).rows[0]?.publicada_por ?? null;
}

/** A oferta ainda aceita uma ação? `fechada` é a frase de quando o par já foi fechado (quem escolhe e quem responde leem frases diferentes). */
function exigirAberta(o: Oferta, hoje: string, fechada: string): void {
  if (o.situacao === 'fechada') throw new Recusa(fechada);
  if (o.situacao === 'retirada' || o.dono !== o.publicada_por) throw new Recusa(MSG_RETIRADA);
  if (o.data < hoje) throw new Recusa(MSG_VENCIDA);
}

export async function responder(tx: Consulta, ofertaId: string, alocacaoId: string, militarId: string, hoje: string): Promise<{ id: string }> {
  const o = await travarOferta(tx, ofertaId);
  if (o.publicada_por === militarId) throw new Recusa(MSG_PROPRIA);
  exigirAberta(o, hoje, MSG_FECHADA_COM_OUTRO);
  if ((await tx.query('select 1 from resposta_a_oferta where oferta_id = $1 and militar_id = $2', [ofertaId, militarId])).rows.length) throw new Recusa(MSG_JA_RESPONDEU);
  if (!(await podemTrocar(tx, o.alocacao_id, hoje, (r) => r.id === alocacaoId && r.militar_id === militarId)).length) throw new Recusa(MSG_NAO_SERVE);
  try {
    return (await tx.query<{ id: string }>('insert into resposta_a_oferta (oferta_id, militar_id, alocacao_id) values ($1, $2, $3) returning id', [ofertaId, militarId, alocacaoId])).rows[0]!;
  } catch (e) {
    if (repetido(e)) throw new Recusa(MSG_JA_RESPONDEU);
    throw e;
  }
}

/**
 * Quem publicou escolhe uma resposta: a permuta nasce com o motivo dele, já aceita pelas duas partes (ele publicou, o outro respondeu), esperando o gestor. A conferência roda de novo; recusada, nada é
 * gravado. As outras respostas ficam como estão e são lidas como "fechada com outro militar".
 */
export async function escolher(tx: Consulta, ofertaId: string, respostaId: string, militarId: string, hoje: string, usuarioId: string): Promise<Permuta> {
  const o = await travarOferta(tx, ofertaId);
  if (o.publicada_por !== militarId) throw new Recusa('Só quem publicou escolhe.');
  exigirAberta(o, hoje, MSG_JA_FECHADA);
  const r = (
    await tx.query<{ alocacao_id: string; militar_id: string; dono: string }>(
      'select r.alocacao_id, r.militar_id, a.militar_id as dono from resposta_a_oferta r join alocacao a on a.id = r.alocacao_id where r.id = $1 and r.oferta_id = $2',
      [respostaId, ofertaId],
    )
  ).rows[0];
  if (!r || r.dono !== r.militar_id) throw new Recusa(MSG_RESPOSTA_MUDOU);
  const registrada = await registrar(tx, { alocacaoA: o.alocacao_id, alocacaoB: r.alocacao_id, motivo: o.motivo }, usuarioId, 'militar');
  // o registro trava os dois serviços: se um deles mudou de dono nesse meio tempo, a permuta seria de quem nunca aceitou
  if (registrada.itens.map((i) => i.deixa.militarId).sort().join() !== [o.publicada_por, r.militar_id].sort().join()) throw new Recusa(MSG_RESPOSTA_MUDOU);
  const permuta = await aceitar(tx, registrada.id);
  await tx.query("update oferta_de_permuta set situacao = 'fechada', fechada_em = now(), permuta_id = $2 where id = $1", [ofertaId, permuta.id]);
  try {
    await tx.query('update resposta_a_oferta set escolhida = true where id = $1', [respostaId]);
  } catch (e) {
    // a trava do banco (uma só escolhida por oferta): quem chegou depois lê a mesma frase de quem encontra a oferta já fechada
    if (repetido(e)) throw new Recusa(MSG_JA_FECHADA);
    throw e;
  }
  return permuta;
}

export async function retirar(tx: Consulta, ofertaId: string, militarId: string): Promise<void> {
  const o = await travarOferta(tx, ofertaId);
  if (o.publicada_por !== militarId) throw new Recusa('Só quem publicou retira.');
  if (o.situacao === 'fechada') throw new Recusa(MSG_JA_FECHADA);
  if (o.situacao === 'retirada') throw new Recusa(MSG_RETIRADA);
  await tx.query("update oferta_de_permuta set situacao = 'retirada', fechada_em = now() where id = $1", [ofertaId]);
}
