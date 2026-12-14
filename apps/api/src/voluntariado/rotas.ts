// Voluntariado: ler a lista do mês e as marcações de um militar, e gravar (os dias que mudaram, 6.186; ou o mês inteiro, nas telas de antes).
import { AlteracaoDoVoluntariado, ColetaDoVoluntariado, LancamentoDeVoluntariado, Mes, mesParaData, mesPorExtenso, type DiaDoVoluntariado, type FaixaDeDisponibilidade } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, GESTAO, exigirPapel, exigirSessao, type AmbienteApi } from '../acesso.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { limitarPorConta } from '../limites.ts';
import { lerRegistro, mesmasFaixas, registrar } from '../registro.ts';
import { MSG_BUSCA, MSG_MUITAS_BUSCAS } from '../visao/consulta.ts';
import { mensagemNaoLotado, mensagemSemEscala, mensagemSoAPartirDe, mudarColeta } from './coleta.ts';
import { janelaDeEdicao, mensagemSemJanela, quemEdita } from './edicao.ts';
import { alterarDias, diasQueMudam, lancar, recusaPeloServico, travarMes } from './lancamento.ts';
import { faixasDoMes, lotadosNoMes, meuVoluntariado, militaresParaVer, temLotacaoNoMes, unidadeDoMilitarNoMes, voluntariadoDoMes, voluntariadoDoMilitar } from './leitura.ts';

const MES_INVALIDO = 'Mês inválido: use o formato aaaa-mm.';
const DIA_PASSADO = 'Dia que passou não muda.';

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

/** As faixas fora do mês pedido: o texto por faixa, no formato do `campos` das respostas 400. */
function faixasForaDoMes(faixas: FaixaDeDisponibilidade[], mes: string): Record<string, string> {
  const campos: Record<string, string> = {};
  faixas.forEach((f, i) => {
    if (f.data.slice(0, 7) !== mes) campos[`faixas.${i}`] = `Use um dia de ${mesPorExtenso(mes)}.`;
  });
  return campos;
}

/** Sem poder ser escalado no mês: a frase certa (sem lotação na seção, ou lotado mas com uma situação que não permite escala); null se pode. */
async function semEscala(banco: Consulta, conta: { militarId: string; unidadeId: string }, mes: string): Promise<string | null> {
  if ((await lotadosNoMes(banco, conta.unidadeId, mes, conta.militarId)).length) return null;
  return (await temLotacaoNoMes(banco, conta.unidadeId, mes, conta.militarId)) ? mensagemSemEscala(mes) : mensagemNaoLotado(mes);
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

  r.get('/militares/:id/voluntariado/:mes', async (c) => {
    const id = c.req.param('id');
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const unidadeId = await unidadeDoMilitarNoMes(dep.banco, id, mes);
    if (!unidadeId) return c.json({ erro: 'Militar não encontrado.' }, 404);
    // todos veem o de todos (6.186): basta a sessão; `podeEditar` diz o que a conta pode mudar
    return c.json(await voluntariadoDoMilitar(dep.banco, unidadeId, id, mes, c.get('usuarioId')));
  });

  /** Lança o mês inteiro do militar (substitui o que havia) e devolve a lista do mês para a tela passar ao próximo. */
  r.put('/militares/:id/voluntariado/:mes', async (c) => {
    const id = c.req.param('id');
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const unidadeId = await unidadeDoMilitarNoMes(dep.banco, id, mes);
    if (!unidadeId) return c.json({ erro: 'Militar não encontrado.' }, 404);
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, LancamentoDeVoluntariado);
    if (!corpo.ok) return corpo.resposta;
    const campos = faixasForaDoMes(corpo.dados.faixas, mes);
    if (Object.keys(campos).length) return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
    if (!(await lotadosNoMes(dep.banco, unidadeId, mes, id)).length) return c.json({ erro: `Este militar não está lotado na seção em ${mesPorExtenso(mes)}.` }, 409);
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await travarMes(tx, id, mes);
        // o mês que o próprio militar preencheu só é corrigido com registro (e só se a correção muda alguma faixa); o que o escalante lançou ele mesmo segue sem registro
        const peloMilitar = (await tx.query<{ pelo_militar: boolean }>('select pelo_militar from voluntariado_lancamento where militar_id = $1 and mes = $2::date', [id, mesParaData(mes)])).rows[0]?.pelo_militar === true;
        const antes = peloMilitar ? await faixasDoMes(tx, id, mes) : [];
        await lancar(tx, id, mes, corpo.dados.faixas, c.get('usuarioId'));
        if (!peloMilitar) return;
        const depois = await faixasDoMes(tx, id, mes);
        if (!mesmasFaixas(antes, depois)) await registrar(tx, { usuarioId: c.get('usuarioId'), unidadeId, tipo: 'voluntariado_corrigido', militarId: id, mes, antes, depois });
      });
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
    return c.json(await voluntariadoDoMes(dep.banco, unidadeId, mes));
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
    // sem linha de motivo, quem grava é o próprio militar
    const recusa = recusaDosDias(c, corpo.dados.dias, mes) ?? (await gravarDias(c, id, mes, corpo.dados.dias, quem.motivo === null));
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

  /** O gestor (ou o administrador) abre e fecha a coleta do mês da unidade; devolve a lista do mês. */
  r.put('/unidades/:u/voluntariado/:mes/coleta', async (c) => {
    const unidadeId = c.req.param('u');
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const corpo = await lerCorpo(c, ColetaDoVoluntariado);
    if (!corpo.ok) return corpo.resposta;
    const mesAtual = hojeRecife().slice(0, 7);
    // abrir mês que passou não vale; fechar vale sempre (uma coleta esquecida precisa poder ser fechada)
    if (corpo.dados.aberta && mes < mesAtual) return c.json({ erro: `A coleta só abre a partir de ${mesPorExtenso(mesAtual)}.` }, 409);
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) => mudarColeta(tx, unidadeId, mes, corpo.dados.aberta, c.get('usuarioId')));
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
    return c.json(await voluntariadoDoMes(dep.banco, unidadeId, mes));
  });

  /** O próprio voluntariado do militar no mês: as marcações, os blocos da seção dele e se a coleta está aberta. */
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

  /** O militar manda o próprio mês inteiro (as telas de antes da 6.186.1): sem coleta, com a mesma janela e as mesmas travas nos dias que mudam. */
  r.put('/eu/voluntariado/:mes', async (c) => {
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const corpo = await lerCorpo(c, LancamentoDeVoluntariado);
    if (!corpo.ok) return corpo.resposta;
    const campos = faixasForaDoMes(corpo.dados.faixas, mes);
    if (Object.keys(campos).length) return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
    const mesAtual = hojeRecife().slice(0, 7);
    if (mes < mesAtual) return c.json({ erro: mensagemSoAPartirDe(mesAtual) }, 409);
    const conta = await contaNoMes(c, dep.banco, mes);
    if (conta instanceof Response) return conta;
    const semPut = await semEscala(dep.banco, conta, mes);
    if (semPut) return c.json({ erro: semPut }, 409);
    const hoje = hojeRecife();
    if (!janelaDeEdicao(mes, hoje)) return c.json({ erro: mensagemSemJanela(mes, hoje) }, 409);
    try {
      const recusa = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await travarMes(tx, conta.militarId, mes);
        const dias = diasQueMudam(await faixasDoMes(tx, conta.militarId, mes), corpo.dados.faixas);
        // a tela de hoje grava o mês inteiro e não mostra os serviços: a recusa diz o dia (o PATCH grava dia a dia e não precisa)
        let frase: string | null = null;
        for (const d of dias) {
          const motivo = d.data < hoje ? DIA_PASSADO : await recusaPeloServico(tx, conta.militarId, mes, [d], true);
          if (motivo) {
            frase = `Dia ${Number(d.data.slice(8))}: ${motivo}`;
            break;
          }
        }
        if (!frase) await lancar(tx, conta.militarId, mes, corpo.dados.faixas, c.get('usuarioId'), 'militar');
        return frase;
      });
      if (recusa) return c.json({ erro: recusa }, 409);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
    return c.json(await meuVoluntariado(dep.banco, conta.militarId, conta.unidadeId, mes, c.get('usuarioId')));
  });

  return r;
}
