// Voluntariado: ler a lista do mês e as marcações de um militar, e gravar os dias que mudaram (6.186).
import { AlteracaoDoVoluntariado, FaixaDeDisponibilidade, Mes, mesPorExtenso, type DiaDoVoluntariado } from 'contratos';
import { Hono, type Context } from 'hono';
import { exigirSessao, type AmbienteApi } from '../acesso.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { limitarPorConta } from '../limites.ts';
import { lerRegistro } from '../registro.ts';
import { MSG_BUSCA, MSG_MUITAS_BUSCAS } from '../visao/consulta.ts';
import { janelaDeEdicao, mensagemSemEscala, mensagemSemJanela, quemEdita } from './edicao.ts';
import { alterarDias, recusaPeloServico, travarMes } from './lancamento.ts';
import { lotadosNoMes, meuVoluntariado, militaresParaVer, temLotacaoNoMes, unidadeDoMilitarNoMes, voluntariadoDoMes, voluntariadoDoMilitar } from './leitura.ts';
import { livresNaFaixa, visaoDoMes } from './visao-do-mes.ts';

const MES_INVALIDO = 'Mês inválido: use o formato aaaa-mm.';
const DIA_PASSADO = 'Dia que passou não muda.';
// os textos que o militar lê quando não pode marcar (fixos: as telas e os testes os repetem)
const mensagemNaoLotado = (mes: string) => `Você não está lotado em nenhuma seção em ${mesPorExtenso(mes)}.`;

/** As recusas dos dias de uma gravação (6.186): de outro mês que não o do endereço (400), que já passou ou de depois do mês seguinte (409); null se pode. */
function recusaDosDias(c: Context<AmbienteApi>, dias: DiaDoVoluntariado[], mes: string): Response | null {
  const campos: Record<string, string> = {};
  dias.forEach((d, i) => {
    if (d.data.slice(0, 7) !== mes) campos[`dias.${i}`] = `Use um dia de ${mesPorExtenso(mes)}.`;
  });
  if (Object.keys(campos).length) return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
  const hoje = hojeRecife();
  if (dias.some((d) => d.data < hoje)) return c.json({ erro: DIA_PASSADO }, 409);
  return janelaDeEdicao(mes, hoje) ? null : c.json({ erro: mensagemSemJanela(mes, hoje) }, 409);
}

/** Sem poder ser escalado no mês: a frase certa (sem lotação na seção, ou lotado mas com uma situação que não permite escala); null se pode. */
async function semEscala(banco: Consulta, conta: { militarId: string; unidadeId: string }, mes: string): Promise<string | null> {
  if ((await lotadosNoMes(banco, conta.unidadeId, mes, conta.militarId)).length) return null;
  return (await temLotacaoNoMes(banco, conta.unidadeId, mes, conta.militarId)) ? mensagemSemEscala(banco, conta.militarId, mes, true) : mensagemNaoLotado(mes);
}

/** O militar da conta (a sessão) e a seção em que ele fica no mês; ou a resposta de erro: 404 se a conta não é de um militar, 409 se ele não está lotado. */
async function contaNoMes(c: Context<AmbienteApi>, banco: Consulta, mes: string): Promise<{ militarId: string; unidadeId: string } | Response> {
  const { rows } = await banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1 and ativo', [c.get('usuarioId')]);
  const militarId = rows[0]?.militar_id;
  if (!militarId) return c.json({ erro: 'Esta conta não é de um militar.' }, 404);
  const unidadeId = await unidadeDoMilitarNoMes(banco, militarId, mes);
  if (!unidadeId) return c.json({ erro: mensagemNaoLotado(mes) }, 409);
  return { militarId, unidadeId };
}

export function rotasVoluntariado(dep: { banco: Banco; auth: Auth; limiteDeBuscas?: number }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();

  /** Grava os dias, se nenhum serviço do militar impede; devolve a recusa, ou null. */
  async function gravarDias(c: Context<AmbienteApi>, militarId: string, mes: string, dias: DiaDoVoluntariado[], proprio: boolean): Promise<Response | null> {
    try {
      const recusa = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await travarMes(tx, militarId, mes);
        const frase = await recusaPeloServico(tx, militarId, mes, dias, proprio);
        if (!frase) await alterarDias(tx, militarId, mes, dias, c.get('usuarioId'), proprio);
        return frase;
      });
      return recusa ? c.json({ erro: recusa }, 409) : null;
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  }
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:u/voluntariado/*', '/militares/:id/voluntariado/*', '/eu/voluntariado/*', '/voluntariado/militares']) r.use(caminho, sessao);

  // "Ver o voluntariado de" (6.186): para toda conta, pelo nome ou a matrícula, com o mesmo limite por minuto da consulta de militares
  const limiteDaBusca = limitarPorConta({ max: dep.limiteDeBuscas ?? 30, janelaMs: 60_000, mensagem: MSG_MUITAS_BUSCAS });
  r.get('/voluntariado/militares', limiteDaBusca, async (c) => {
    const texto = (c.req.query('texto') ?? '').trim();
    if (texto.length < 3) return c.json({ erro: MSG_BUSCA }, 400);
    return c.json(await militaresParaVer(c.get('banco'), c.get('usuarioId'), texto, hojeRecife()));
  });

  r.get('/unidades/:u/voluntariado/:mes', async (c) => {
    const negado = await exigirLeituraDaEscala(c, c.req.param('u'));
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    return c.json(await voluntariadoDoMes(dep.banco, c.req.param('u'), mes));
  });

  /** A Visão do mês (6.319): as faixas e, em cada dia, quantos voluntários estão livres em cada uma. Só leitura, de quem lê a lista. */
  r.get('/unidades/:u/voluntariado/:mes/visao', async (c) => {
    const negado = await exigirLeituraDaEscala(c, c.req.param('u'));
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    return c.json(await visaoDoMes(dep.banco, c.req.param('u'), mes));
  });

  /** Quem está livre numa faixa de um dia do mês (6.319), lido na hora do toque numa célula da visão. A faixa não precisa ser uma das colunas. */
  r.get('/unidades/:u/voluntariado/:mes/visao/livres', async (c) => {
    const negado = await exigirLeituraDaEscala(c, c.req.param('u'));
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const faixa = FaixaDeDisponibilidade.safeParse({ data: c.req.query('data'), inicio: c.req.query('inicio'), fim: c.req.query('fim') });
    if (!faixa.success || faixa.data.data.slice(0, 7) !== mes) return c.json({ erro: 'Use um dia do mês e um horário válido.' }, 400);
    return c.json(await livresNaFaixa(dep.banco, c.req.param('u'), faixa.data));
  });

  r.get('/militares/:id/voluntariado/:mes', async (c) => {
    const id = c.req.param('id');
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const unidadeId = await unidadeDoMilitarNoMes(dep.banco, id, mes);
    if (!unidadeId) return c.json({ erro: 'Militar não encontrado.' }, 404);
    // todos veem o de todos (6.186): basta a sessão; `podeEditar` diz o que a conta pode mudar
    return c.json(await voluntariadoDoMilitar(dep.banco, unidadeId, id, mes, c.get('usuarioId')));
  });

  /** Grava só os dias que mudaram no voluntariado de um militar (6.186) e devolve o voluntariado dele no mês. */
  r.patch('/militares/:id/voluntariado/:mes', async (c) => {
    const id = c.req.param('id');
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const unidadeId = await unidadeDoMilitarNoMes(dep.banco, id, mes);
    if (!unidadeId) return c.json({ erro: 'Militar não encontrado.' }, 404);
    const quem = await quemEdita(dep.banco, c.get('usuarioId'), id, hojeRecife());
    if (!quem.podeEditar) return c.json({ erro: quem.motivo }, 403);
    const corpo = await lerCorpo(c, AlteracaoDoVoluntariado);
    if (!corpo.ok) return corpo.resposta;
    const foraDaJanela = recusaDosDias(c, corpo.dados.dias, mes);
    if (foraDaJanela) return foraDaJanela;
    // quem está na seção no mês com situação que não permite escala não tem voluntariado a gravar (6.191); a lotação não é conferida: o voluntariado é do militar, e quem não está na seção grava
    if (!(await lotadosNoMes(dep.banco, unidadeId, mes, id)).length && (await temLotacaoNoMes(dep.banco, unidadeId, mes, id))) return c.json({ erro: await mensagemSemEscala(dep.banco, id, mes, quem.motivo === null) }, 409);
    // sem linha de motivo (acima e aqui), quem grava é o próprio militar
    const recusa = (await gravarDias(c, id, mes, corpo.dados.dias, quem.motivo === null));
    return recusa ?? c.json(await voluntariadoDoMilitar(dep.banco, unidadeId, id, mes, c.get('usuarioId')));
  });

  /** O que outra pessoa mudou no voluntariado do militar e o que um serviço apagou, do mais novo para o mais velho. Toda conta lê, como o voluntariado (6.186). */
  r.get('/militares/:id/voluntariado/:mes/registro', async (c) => {
    const id = c.req.param('id');
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const unidadeId = await unidadeDoMilitarNoMes(dep.banco, id, mes);
    if (!unidadeId) return c.json({ erro: 'Militar não encontrado.' }, 404);
    return c.json(await lerRegistro(dep.banco, { militarId: id, mes, tipo: ['voluntariado_corrigido', 'voluntariado_apagado'] }));
  });

  /** O próprio voluntariado do militar no mês: as marcações, os blocos da seção dele, os serviços e a janela que se edita. */
  r.get('/eu/voluntariado/:mes', async (c) => {
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const conta = await contaNoMes(c, dep.banco, mes);
    if (conta instanceof Response) return conta;
    const mesAtual = hojeRecife().slice(0, 7);
    // mês passado só se lê; de hoje em diante, quem não está lotado na seção no mês não tem o que marcar
    const semGet = mes >= mesAtual ? await semEscala(dep.banco, conta, mes) : null;
    if (semGet) return c.json({ erro: semGet }, 409);
    return c.json(await meuVoluntariado(dep.banco, conta.militarId, conta.unidadeId, mes, c.get('usuarioId')));
  });

  /** O militar grava só os dias que mudaram no próprio voluntariado (6.186). */
  r.patch('/eu/voluntariado/:mes', async (c) => {
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const corpo = await lerCorpo(c, AlteracaoDoVoluntariado);
    if (!corpo.ok) return corpo.resposta;
    const foraDaJanela = recusaDosDias(c, corpo.dados.dias, mes);
    if (foraDaJanela) return foraDaJanela;
    const conta = await contaNoMes(c, dep.banco, mes);
    if (conta instanceof Response) return conta;
    const semPatch = await semEscala(dep.banco, conta, mes);
    if (semPatch) return c.json({ erro: semPatch }, 409);
    const recusa = await gravarDias(c, conta.militarId, mes, corpo.dados.dias, true);
    return recusa ?? c.json(await meuVoluntariado(dep.banco, conta.militarId, conta.unidadeId, mes, c.get('usuarioId')));
  });

  return r;
}
