// A sessão ao vivo do quiz (6.118): abrir a sala, entrar (quem está de serviço no horário, na equipe da guarnição, menos quem montou o baralho), responder dentro do tempo medido aqui, avançar (só quem conduz) e o
// estado que as três telas leem a cada segundo (uma consulta só).
import {
  LETRAS_DO_QUIZ, MSG_AUTOR_NAO_COMPETE, MSG_CONDUTOR_NAO_COMPETE, MSG_SALA_ABERTA, MSG_SO_DE_SERVICO, NO_PLACAR, SEM_GUARNICAO,
  type AvancoDaSessao, type BaralhoDoQuiz, type EstadoDaSessao, type EstadoDoQuiz, type LetraDoQuiz, type RespostaDoQuiz, type SalaAberta, type TelaDoQuiz, type TipoDoCartao,
} from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { agoraRecife, hojeRecife } from '../datas.ts';
import { vigentesNaUnidade } from '../instrucoes/cronograma.ts';
import { deServicoNoHorario, guarnicaoNoHorario } from '../instrucoes/aplicacao.ts';
import { conduziuOBaralho, montouOBaralho } from './acervo.ts';
import { cuidaDaInstrucao, militarDaConta } from './acesso.ts';
import { bonusDaSequencia, pontosDoAcerto, tetoDoBaralho } from './pontos.ts';
import { limiteDaSala } from './validade.ts';

/** A folga para a resposta que saiu no tempo e chegou pela rede um pouco depois. */
const FOLGA_MS = 1000;

export class DaSala extends Error {
  constructor(mensagem: string, readonly status: 400 | 403 | 404 | 409) {
    super(mensagem);
  }
}
const naoAchada = () => new DaSala('Sala não encontrada.', 404);
const horaDe = (minutos: number) => `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;

export const MSG_SO_QUEM_CUIDA = 'Só quem cuida da Instrução encerra a sala aberta de outra pessoa.';

/**
 * Abre a sala do baralho na unidade dele. O horário é o do registro da instrução no dia, quando há; senão, o de agora. A sala já aberta é encerrada antes se foi esquecida, ou se quem abre pede
 * "substituir" e é quem a conduz ou quem cuida da Instrução (`cuida`).
 */
export async function abrirSessao(tx: Consulta, baralho: BaralhoDoQuiz, usuarioId: string, instrucaoId: string | null, agora: Date, troca: { substituir: boolean; cuida: boolean }): Promise<string> {
  if (!baralho.cartoes) throw new DaSala('Este baralho ainda não tem perguntas.', 409);
  const { dia, minutos } = agoraRecife(agora);
  let horario = horaDe(minutos);
  if (instrucaoId) {
    if (!(await vigentesNaUnidade(tx, baralho.unidadeId, dia)).some((i) => i.id === instrucaoId)) throw new DaSala('Instrução não encontrada.', 404);
    const registrado = (await tx.query<{ horario: string }>("select to_char(horario, 'HH24:MI') as horario from instrucao_aplicacao where instrucao_id = $1 and unidade_id = $2 and data = $3::date", [instrucaoId, baralho.unidadeId, dia])).rows[0];
    if (registrado) horario = registrado.horario;
  }
  const aberta = (await tx.query<{ id: string; criada_em: Date | string; conduz_usuario_id: string | null }>("select id, criada_em, conduz_usuario_id from quiz_sessao where unidade_id = $1 and estado <> 'encerrada'", [baralho.unidadeId])).rows[0];
  if (aberta) {
    if (new Date(aberta.criada_em) > limiteDaSala(agora)) {
      if (!troca.substituir) throw new DaSala(MSG_SALA_ABERTA, 409);
      if (aberta.conduz_usuario_id !== usuarioId && !troca.cuida) throw new DaSala(MSG_SO_QUEM_CUIDA, 403);
    }
    await encerrarDeVez(tx, aberta.id, agora);
  }
  return (
    await tx.query<{ id: string }>(
      'insert into quiz_sessao (baralho_id, unidade_id, instrucao_id, conduz_usuario_id, data, horario, criada_em) values ($1, $2, $3, $4, $5::date, $6::time, $7) returning id',
      [baralho.id, baralho.unidadeId, instrucaoId, usuarioId, dia, horario, agora],
    )
  ).rows[0]!.id;
}

type LinhaDaSala = { estado: EstadoDaSessao; unidade_id: string; baralho_id: string; data: string; horario: string; cartao_atual_id: string | null; liberada_em: Date | string | null; conduz_usuario_id: string | null };

async function prender(tx: Consulta, id: string, como: 'update' | 'share'): Promise<LinhaDaSala> {
  const s = (
    await tx.query<LinhaDaSala>(
      `select estado, unidade_id, baralho_id, to_char(data, 'YYYY-MM-DD') as data, to_char(horario, 'HH24:MI') as horario, cartao_atual_id, liberada_em, conduz_usuario_id
         from quiz_sessao where id = $1 for ${como}`,
      [id],
    )
  ).rows[0];
  if (!s) throw naoAchada();
  return s;
}

export async function entrar(tx: Consulta, sessaoId: string, usuarioId: string): Promise<void> {
  const s = await prender(tx, sessaoId, 'share');
  if (s.estado === 'encerrada') throw new DaSala('Esta sala já foi encerrada.', 409);
  const militarId = await militarDaConta(tx, usuarioId);
  if (militarId && (await montouOBaralho(tx, s.baralho_id, militarId))) throw new DaSala(MSG_AUTOR_NAO_COMPETE, 403);
  // 6.288: o condutor da sala nunca joga nela, nem antes da primeira pergunta (a marca da sala dele só nasce com ela)
  if (s.conduz_usuario_id === usuarioId) throw new DaSala(MSG_CONDUTOR_NAO_COMPETE, 403);
  if (militarId && (await conduziuOBaralho(tx, s.baralho_id, militarId))) throw new DaSala(MSG_CONDUTOR_NAO_COMPETE, 403);
  if (!militarId || !(await deServicoNoHorario(tx, s.unidade_id, s.data, s.horario)).some((p) => p.militarId === militarId)) throw new DaSala(MSG_SO_DE_SERVICO, 403);
  const equipe = (await guarnicaoNoHorario(tx, s.unidade_id, militarId, s.data, s.horario)) ?? SEM_GUARNICAO;
  await tx.query('insert into quiz_jogador (sessao_id, militar_id, equipe) values ($1, $2, $3) on conflict (sessao_id, militar_id) do nothing', [sessaoId, militarId, equipe]);
}

export async function responder(tx: Consulta, sessaoId: string, usuarioId: string, d: RespostaDoQuiz, agora: Date): Promise<void> {
  // compartilhada: a passagem para "respostas" (exclusiva) espera as respostas que já entraram
  const s = await prender(tx, sessaoId, 'share');
  const militarId = await militarDaConta(tx, usuarioId);
  if (!militarId || !(await tx.query('select 1 from quiz_jogador where sessao_id = $1 and militar_id = $2', [sessaoId, militarId])).rows.length) throw new DaSala('Entre na sala antes de responder.', 403);
  if (s.estado !== 'pergunta_no_ar' || s.cartao_atual_id !== d.cartaoId) throw new DaSala('Esta pergunta já fechou.', 409);
  const k = (await tx.query<{ a: string; b: string; c: string | null; d: string | null; certa: LetraDoQuiz; tempo_segundos: number }>('select a, b, c, d, certa, tempo_segundos from quiz_cartao where id = $1', [d.cartaoId])).rows[0]!;
  if (!k[d.alternativa.toLowerCase() as 'a' | 'b' | 'c' | 'd']) throw new DaSala('Esta alternativa não existe nesta pergunta.', 400);
  const ms = Math.max(0, agora.getTime() - new Date(s.liberada_em!).getTime());
  if (ms > k.tempo_segundos * 1000 + FOLGA_MS) throw new DaSala('O tempo acabou.', 409);
  const gravou = await tx.query(
    'insert into quiz_resposta (sessao_id, cartao_id, militar_id, alternativa, acertou, milissegundos, em) values ($1, $2, $3, $4, $5, $6, $7) on conflict (sessao_id, cartao_id, militar_id) do nothing returning id',
    [sessaoId, d.cartaoId, militarId, d.alternativa, d.alternativa === k.certa, Math.round(ms), agora],
  );
  if (!gravou.rows.length) throw new DaSala('Você já respondeu.', 409);
}

/** Fecha a pergunta no ar: pontua cada jogador (a sequência zera no erro e em quem não respondeu, que ganha a linha sem alternativa). */
async function fecharPergunta(tx: Consulta, sessaoId: string, cartaoId: string, agora: Date): Promise<void> {
  const tempo = (await tx.query<{ tempo_segundos: number }>('select tempo_segundos from quiz_cartao where id = $1', [cartaoId])).rows[0]!.tempo_segundos;
  const { rows } = await tx.query<{ militar_id: string; sequencia: number; respondeu: boolean; acertou: boolean | null; milissegundos: number | null }>(
    `select j.militar_id, j.sequencia, r.militar_id is not null as respondeu, r.acertou, r.milissegundos
       from quiz_jogador j left join quiz_resposta r on r.sessao_id = j.sessao_id and r.militar_id = j.militar_id and r.cartao_id = $2
      where j.sessao_id = $1`,
    [sessaoId, cartaoId],
  );
  for (const j of rows) {
    const sequencia = j.acertou ? j.sequencia + 1 : 0;
    const ganhou = j.acertou ? pontosDoAcerto(j.milissegundos!, tempo) + bonusDaSequencia(sequencia) : 0;
    await tx.query('update quiz_jogador set pontos = pontos + $3, sequencia = $4 where sessao_id = $1 and militar_id = $2', [sessaoId, j.militar_id, ganhou, sequencia]);
    if (j.respondeu) await tx.query('update quiz_resposta set pontos = $4 where sessao_id = $1 and cartao_id = $2 and militar_id = $3', [sessaoId, cartaoId, j.militar_id, ganhou]);
    else await tx.query('insert into quiz_resposta (sessao_id, cartao_id, militar_id, acertou, em) values ($1, $2, $3, false, $4)', [sessaoId, cartaoId, j.militar_id, agora]);
  }
}

/** Encerra a sala sem passar pelo pódio: a pergunta no ar fecha antes, para o que foi respondido contar. */
async function encerrarDeVez(tx: Consulta, sessaoId: string, agora: Date): Promise<void> {
  const s = await prender(tx, sessaoId, 'update');
  if (s.estado === 'encerrada') return;
  if (s.estado === 'pergunta_no_ar') await fecharPergunta(tx, sessaoId, s.cartao_atual_id!, agora);
  await tx.query("update quiz_sessao set estado = 'encerrada', cartao_atual_id = null, liberada_em = null, encerrada_em = $2 where id = $1", [sessaoId, agora]);
}

async function proximoCartao(tx: Consulta, baralhoId: string, depoisDe: string | null): Promise<string | null> {
  const { rows } = await tx.query<{ id: string }>(
    `select id from quiz_cartao where baralho_id = $1 and retirado_em is null and ($2::uuid is null or (ordem, id) > (select ordem, id from quiz_cartao where id = $2)) order by ordem, id limit 1`,
    [baralhoId, depoisDe],
  );
  return rows[0]?.id ?? null;
}

export async function avancar(tx: Consulta, sessaoId: string, usuarioId: string, d: AvancoDaSessao, agora: Date): Promise<void> {
  const s = await prender(tx, sessaoId, 'update');
  if (s.conduz_usuario_id !== usuarioId) throw new DaSala('Só quem conduz muda a sala.', 403);
  if (s.estado !== d.de || s.cartao_atual_id !== d.cartaoId) throw new DaSala('A sala já mudou.', 409);
  if (s.estado === 'encerrada') throw new DaSala('Esta sala já foi encerrada.', 409);
  if (s.estado === 'pergunta_no_ar') await fecharPergunta(tx, sessaoId, s.cartao_atual_id!, agora);
  const para = async (estado: EstadoDaSessao, cartao: string | null) =>
    // 6.288: a primeira ida a "pergunta no ar" marca a sala (`coalesce`: as seguintes não mudam a marca); é ela que faz do condutor quem "conduziu" o baralho
    tx.query("update quiz_sessao set estado = $2, cartao_atual_id = $3, liberada_em = $4, encerrada_em = $5, primeira_pergunta_em = case when $2::text = 'pergunta_no_ar' then coalesce(primeira_pergunta_em, $4) else primeira_pergunta_em end where id = $1", [
      sessaoId, estado, cartao, estado === 'pergunta_no_ar' ? agora : null, estado === 'encerrada' ? agora : null,
    ]);
  if (d.encerrar) {
    // antes da primeira pergunta (ou já no pódio) encerra; no meio, vai ao pódio
    await para(s.estado === 'sala_aberta' || s.estado === 'podio' ? 'encerrada' : 'podio', null);
    return;
  }
  if (s.estado === 'pergunta_no_ar') return void (await para('respostas', s.cartao_atual_id));
  if (s.estado === 'respostas') return void (await para('placar', s.cartao_atual_id));
  if (s.estado === 'podio') return void (await para('encerrada', null));
  const proximo = await proximoCartao(tx, s.baralho_id, s.estado === 'sala_aberta' ? null : s.cartao_atual_id);
  await para(proximo ? 'pergunta_no_ar' : 'podio', proximo);
}

type Jogador = { militarId: string; nome: string; equipe: string; pontos: number; sequencia: number; acertos: number; perguntas: number; alternativa: LetraDoQuiz | null; acertou: boolean | null; ganhou: number | null };
type LinhaDoEstado = {
  estado: EstadoDaSessao; sigla: string; baralho: string; data: string; unidade_id: string; conduzo: boolean | null; liberada_em: Date | string | null; cartao_atual_id: string | null;
  total: number; numero: number; pergunta: string | null; tipo: TipoDoCartao; a: string; b: string; c: string | null; d: string | null; certa: LetraDoQuiz; tempo_segundos: number; meu: string | null; jogadores: Jogador[];
};

const DEPOIS_DO_TEMPO: EstadoDaSessao[] = ['respostas', 'placar'];
const NO_FIM: EstadoDaSessao[] = ['podio', 'encerrada'];

/**
 * O estado da sala para uma das telas, numa consulta só (trinta celulares leem a cada segundo). Quem não conduz nem está na sala só a vê projetada, e se cuida da Instrução da unidade.
 */
export async function lerEstado(c: Consulta, sessaoId: string, usuarioId: string, para: TelaDoQuiz, agora: Date, hoje = hojeRecife(agora)): Promise<EstadoDoQuiz> {
  const r = (
    await c.query<LinhaDoEstado>(
      `select s.estado, u.sigla, b.nome as baralho, to_char(s.data, 'YYYY-MM-DD') as data, s.unidade_id, s.conduz_usuario_id = $2 as conduzo, s.liberada_em, s.cartao_atual_id,
              (select count(*)::int from quiz_cartao x where x.baralho_id = s.baralho_id and x.retirado_em is null) as total,
              (select count(*)::int from quiz_cartao x where x.baralho_id = s.baralho_id and x.retirado_em is null and (x.ordem, x.id) <= (k.ordem, k.id)) as numero,
              k.pergunta, k.tipo, k.a, k.b, k.c, k.d, k.certa, k.tempo_segundos, (select militar_id from usuario where id = $2) as meu,
              (select coalesce(json_agg(x order by x.pontos desc, x.ordem desc, x.nome), '[]'::json) from (
                 select j.militar_id as "militarId", p.sigla || ' ' || m.nome_guerra as nome, p.ordem, j.equipe, j.pontos, j.sequencia, f.acertos, f.perguntas,
                        a.alternativa, a.acertou, a.pontos as ganhou
                   from quiz_jogador j join militar m on m.id = j.militar_id join posto_grad p on p.id = m.posto_grad_id
                   -- só as perguntas que já fecharam: com a pergunta no ar, a resposta certa não aparece nem pelos acertos
                   left join lateral (select count(*)::int as perguntas, count(*) filter (where q.acertou)::int as acertos from quiz_resposta q
                      where q.sessao_id = j.sessao_id and q.militar_id = j.militar_id and not (s.estado = 'pergunta_no_ar' and q.cartao_id = s.cartao_atual_id)) f on true
                   left join quiz_resposta a on a.sessao_id = j.sessao_id and a.militar_id = j.militar_id and a.cartao_id = s.cartao_atual_id
                  where j.sessao_id = s.id) x) as jogadores
         from quiz_sessao s join quiz_baralho b on b.id = s.baralho_id join unidade u on u.id = s.unidade_id left join quiz_cartao k on k.id = s.cartao_atual_id
        where s.id = $1`,
      [sessaoId, usuarioId],
    )
  ).rows[0];
  if (!r) throw naoAchada();
  const jogadores = r.jogadores;
  const minha = jogadores.findIndex((j) => j.militarId === r.meu);
  const conduzo = r.conduzo === true;
  if (!conduzo && minha < 0 && !(para === 'projetar' && (await cuidaDaInstrucao(c, usuarioId, r.unidade_id, hoje)))) throw new DaSala('Entre na sala para acompanhar.', 403);

  const aberta = r.estado === 'pergunta_no_ar';
  const fechou = DEPOIS_DO_TEMPO.includes(r.estado);
  const fim = NO_FIM.includes(r.estado);
  const daTela = para !== 'militar';
  const posicoes = jogadores.map((j, i) => ({ posicao: i + 1, nome: j.nome, pontos: j.pontos, emLinha: j.sequencia >= 3 }));
  const equipes = [...new Set(jogadores.map((j) => j.equipe))]
    .sort((x, y) => Number(x === SEM_GUARNICAO) - Number(y === SEM_GUARNICAO) || x.localeCompare(y, 'pt-BR'))
    .map((nome) => {
      const dela = jogadores.filter((j) => j.equipe === nome);
      return { nome, jogadores: dela.length, pressao: Math.round(dela.reduce((n, j) => n + j.pontos, 0) / dela.length) };
    });
  const textos = { A: r.a, B: r.b, C: r.c, D: r.d };
  const eu = minha < 0 ? null : jogadores[minha]!;
  return {
    id: sessaoId, estado: r.estado, baralho: r.baralho, unidadeSigla: r.sigla, data: r.data, conduzo,
    numero: r.cartao_atual_id ? r.numero : null, total: r.total,
    cartao: r.cartao_atual_id
      ? {
          id: r.cartao_atual_id, pergunta: r.pergunta!, tipo: r.tipo,
          alternativas: LETRAS_DO_QUIZ.flatMap((letra) => (textos[letra] ? [{ letra, texto: textos[letra]! }] : [])),
          tempoSegundos: r.tempo_segundos,
          restanteMs: aberta ? Math.max(0, r.tempo_segundos * 1000 - (agora.getTime() - new Date(r.liberada_em!).getTime())) : 0,
          certa: fechou ? r.certa : null,
        }
      : null,
    jogadores: jogadores.length,
    responderam: jogadores.filter((j) => j.alternativa).length,
    divisao: fechou ? (Object.fromEntries(LETRAS_DO_QUIZ.map((l) => [l, jogadores.filter((j) => j.alternativa === l).length])) as Record<LetraDoQuiz, number>) : null,
    sala: daTela ? jogadores.map((j) => ({ nome: j.nome, equipe: j.equipe })) : [],
    placar: daTela && (fechou || fim) ? posicoes.slice(0, NO_PLACAR) : [],
    equipes: daTela ? equipes : [],
    teto: tetoDoBaralho(r.total),
    podio: fim ? posicoes.slice(0, 3) : [],
    eu: eu
      ? {
          equipe: eu.equipe, pontos: eu.pontos, posicao: minha + 1, acertos: eu.acertos, perguntas: eu.perguntas, sequencia: eu.sequencia, respondida: eu.alternativa,
          ultima: fechou && eu.acertou !== null ? { respondeu: eu.alternativa !== null, acertou: eu.acertou, pontos: eu.ganhou ?? 0 } : null,
        }
      : null,
  };
}

/** As salas abertas que a conta vê: as que ela conduz, as em que entrou e as da unidade em que está de serviço no horário. */
export async function salasAbertas(c: Consulta, usuarioId: string, agora: Date): Promise<SalaAberta[]> {
  const militarId = await militarDaConta(c, usuarioId);
  const { rows } = await c.query<{ id: string; estado: EstadoDaSessao; unidade_id: string; sigla: string; baralho: string; data: string; horario: string; conduzo: boolean | null; entrei: boolean }>(
    `select s.id, s.estado, s.unidade_id, u.sigla, b.nome as baralho, to_char(s.data, 'YYYY-MM-DD') as data, to_char(s.horario, 'HH24:MI') as horario, s.conduz_usuario_id = $1 as conduzo,
            exists (select 1 from quiz_jogador j where j.sessao_id = s.id and j.militar_id = $2) as entrei
       from quiz_sessao s join unidade u on u.id = s.unidade_id join quiz_baralho b on b.id = s.baralho_id
      where s.estado <> 'encerrada' and s.criada_em > $3 order by s.criada_em desc`,
    [usuarioId, militarId, limiteDaSala(agora)],
  );
  const salas: SalaAberta[] = [];
  for (const s of rows) {
    const conduzo = s.conduzo === true;
    const minha = conduzo || s.entrei || (!!militarId && (await deServicoNoHorario(c, s.unidade_id, s.data, s.horario)).some((p) => p.militarId === militarId));
    if (minha) salas.push({ id: s.id, baralho: s.baralho, unidadeSigla: s.sigla, estado: s.estado, conduzo, entrei: s.entrei });
  }
  return salas;
}
