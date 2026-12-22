import type { EscalaDoMes, LinhaEscala, PreviaDaPreEscala } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi, trava } from './apoio';

// Dados fictícios (D7): a escala do mês vazia e a prévia da pré-escala do Pronto.
const MES = mesAtual();
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const ESCALA: EscalaDoMes = { escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false };
const EQUIPES = [{ id: 'q1', nome: 'Alfa' }, { id: 'q2', nome: 'Bravo' }, { id: 'q3', nome: 'Charlie' }, { id: 'q4', nome: 'Delta' }];
const previa = (extra: Partial<PreviaDaPreEscala> = {}): PreviaDaPreEscala => ({
  mes: MES, equipes: EQUIPES, equipeDetectada: { equipeId: 'q2', motivo: '' }, equipeNoMes: null, equipeUsada: { id: 'q2', nome: 'Bravo' }, entramNoTurno: 24, entramNoExpediente: 10,
  removidosQueNaoVoltam: 0, adjuntos: 0, funcaoDoAdjunto: null, naFuncaoPadrao: 0, acumulos: 0, semFuncao: { total: 0, semPadrao: 0 }, naoCouberam: [], adjuntoTrocado: [], avisos: [], ...extra,
});
const ROTA = `/api/escalas/e1/mes/${MES}/pre-escala`;

function api(p: PreviaDaPreEscala = previa(), extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
    [`GET ${ROTA}`]: { status: 200, corpo: p },
    ...extra,
  });
}
async function abrirDialogo() {
  abrir('/escala-do-mes');
  await userEvent.click(await screen.findByRole('button', { name: 'Gerar pré-escala' }));
  return screen.findByRole('dialog', { name: 'Gerar pré-escala' });
}

describe('gerar pré-escala', () => {
  it('o botão abre o diálogo com a equipe detectada e o resumo da prévia', async () => {
    api();
    const d = await abrirDialogo();
    expect(await within(d).findByText('Pelo mês anterior, o dia 1 é da equipe Bravo.')).toBeInTheDocument();
    expect(within(d).getByLabelText('Equipe do dia 1')).toHaveValue('q2');
    expect(within(d).getByText('Entram 24 militares no turno do Pronto e 10 no expediente.')).toBeInTheDocument();
    // a pré-escala só põe gente nos turnos: não fala mais de vagas vazias nem de quem ficou sem guarnição (6.40)
    expect(within(d).queryByText(/vaga obrigatória/)).toBeNull();
    expect(within(d).queryByText(/sem guarnição/)).toBeNull();
    expect(within(d).queryByRole('button', { name: 'Ver o que ficou de fora' })).toBeNull();
  });

  it('sem detecção, diz o motivo, pede a escolha e só deixa gravar depois dela (Review Focus 2)', async () => {
    const f = api(previa({ equipeDetectada: { equipeId: null, motivo: 'empate entre ALFA e BRAVO' }, equipeUsada: null, entramNoTurno: 0, entramNoExpediente: 0, avisos: ['Escolha a equipe do dia 1.'] }));
    const d = await abrirDialogo();
    expect(await within(d).findByText('Não deu para saber pelo mês anterior (empate entre ALFA e BRAVO). Escolha a equipe do dia 1.')).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Gravar pré-escala' })).toBeDisabled();
    await userEvent.selectOptions(within(d).getByLabelText('Equipe do dia 1'), 'q1');
    expect(within(d).getByRole('button', { name: 'Gravar pré-escala' })).toBeEnabled();
    expect(f).toBeDefined();
  });

  it('trocar a equipe refaz a prévia com ?equipe=', async () => {
    const f = api();
    const d = await abrirDialogo();
    await within(d).findByText('Entram 24 militares no turno do Pronto e 10 no expediente.');
    await userEvent.selectOptions(within(d).getByLabelText('Equipe do dia 1'), 'q3');
    await waitFor(() =>
      expect(f.mock.calls.some(([e]) => String(typeof e === 'string' ? e : e instanceof URL ? e.href : e.url).includes(`${ROTA}?unidade=u-1sb&equipe=q3`))).toBe(true),
    );
  });

  it('"Gravar pré-escala" manda a equipe, fecha o diálogo e conta os serviços gravados', async () => {
    const f = api(previa(), { [`POST ${ROTA}`]: { status: 201, corpo: { escala: ESCALA, gravadas: 22 } } });
    const d = await abrirDialogo();
    await within(d).findByText('Entram 24 militares no turno do Pronto e 10 no expediente.');
    await userEvent.click(within(d).getByRole('button', { name: 'Gravar pré-escala' }));
    await waitFor(() => expect(corpoEnviado(f, `POST ${ROTA}`)).toEqual({ equipeDia1Id: 'q2' }));
    expect(await screen.findByText('Pré-escala gravada: 22 serviços.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Gerar pré-escala' })).not.toBeInTheDocument());
  });

  it('dois cliques em "Gravar" mandam um pedido só', async () => {
    const { espera, soltar } = trava();
    const f = api(previa(), { [`POST ${ROTA}`]: { status: 201, corpo: { escala: ESCALA, gravadas: 22 }, espera } });
    const d = await abrirDialogo();
    await within(d).findByText('Entram 24 militares no turno do Pronto e 10 no expediente.');
    const gravar = within(d).getByRole('button', { name: 'Gravar pré-escala' });
    await userEvent.click(gravar);
    await userEvent.click(gravar);
    soltar();
    await waitFor(() => expect(chamadasA(f, `POST ${ROTA}`)).toBe(1));
  });

  it('o erro da API aparece no diálogo, que fica aberto', async () => {
    api(previa(), { [`POST ${ROTA}`]: { status: 400, corpo: { erro: 'Esta equipe não é do ciclo desta seção.' } } });
    const d = await abrirDialogo();
    await within(d).findByText('Entram 24 militares no turno do Pronto e 10 no expediente.');
    await userEvent.click(within(d).getByRole('button', { name: 'Gravar pré-escala' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent('Esta equipe não é do ciclo desta seção.');
    expect(screen.getByRole('dialog', { name: 'Gerar pré-escala' })).toBeInTheDocument();
  });

  it('mostra os removidos que não voltam e os avisos da API, entre eles o do expediente sem serviço', async () => {
    api(previa({
      removidosQueNaoVoltam: 2, semExpediente: 'Sem o serviço Expediente na unidade: o expediente não foi gerado.',
      avisos: ['A equipe Charlie não tem militares do Pronto na seção; nenhum serviço foi gerado para os dias dela.', 'Sem o serviço Expediente na unidade: o expediente não foi gerado.'],
    }));
    const d = await abrirDialogo();
    expect(await within(d).findByText('2 removidos não voltam.')).toBeInTheDocument();
    expect(within(d).getByText(/A equipe Charlie não tem militares/)).toBeInTheDocument();
    expect(within(d).getByText('Sem o serviço Expediente na unidade: o expediente não foi gerado.')).toBeInTheDocument();
  });

  it('com o adjunto de dia, a prévia diz em quantos dias ele sai, com o nome da função cadastrada (6.163)', async () => {
    api(previa({ adjuntos: 30, funcaoDoAdjunto: 'Graduado de dia' }));
    const d = await abrirDialogo();
    expect(await within(d).findByText('30 dias com o graduado de dia.')).toBeInTheDocument();
  });

  it('sem a função do adjunto, a linha não aparece: o aviso da API já diz (6.163)', async () => {
    const SEM = 'Sem a função do adjunto de dia nas Configurações da escala: ninguém foi posto nela.';
    api(previa({ adjuntos: 0, funcaoDoAdjunto: null, avisos: [SEM] }));
    const d = await abrirDialogo();
    expect(await within(d).findByText(SEM)).toBeInTheDocument();
    expect(within(d).queryByText(/dias? com o/)).toBeNull();
  });

  it('com o Pronto do mês já gravado, a frase diz a equipe do mês (gerar de novo não troca de equipe)', async () => {
    api(previa({ equipeNoMes: { id: 'q1', nome: 'Alfa' }, equipeUsada: { id: 'q1', nome: 'Alfa' } }));
    const d = await abrirDialogo();
    expect(await within(d).findByText('O Pronto deste mês já começa com a equipe Alfa no dia 1.')).toBeInTheDocument();
    expect(within(d).getByLabelText('Equipe do dia 1')).toHaveValue('q1');
  });

  it('trocar a equipe mantém a seleção e o resumo na tela enquanto a prévia nova carrega (achado da revisão final)', async () => {
    const rotas: Parameters<typeof simularApi>[0] = {
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
      [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
      [`GET ${ROTA}`]: { status: 200, corpo: previa() },
    };
    simularApi(rotas);
    const d = await abrirDialogo();
    await within(d).findByText('Entram 24 militares no turno do Pronto e 10 no expediente.');
    rotas[`GET ${ROTA}`] = { status: 200, corpo: previa(), espera: new Promise(() => {}) };
    await userEvent.selectOptions(within(d).getByLabelText('Equipe do dia 1'), 'q3');
    expect(within(d).getByLabelText('Equipe do dia 1')).toHaveValue('q3');
    expect(within(d).getByText('Entram 24 militares no turno do Pronto e 10 no expediente.')).toBeInTheDocument();
    expect(within(d).getByText('Atualizando…')).toBeInTheDocument();
  });
});


// 6.182: a prévia com a função padrão
const COM_PADRAO = (extra: Partial<PreviaDaPreEscala> = {}) =>
  previa({ entramNoTurno: 248, entramNoExpediente: 40, adjuntos: 16, funcaoDoAdjunto: 'Adjunto de dia', naFuncaoPadrao: 183, semFuncao: { total: 65, semPadrao: 8 }, ...extra });

describe('gerar pré-escala com a função padrão (6.182)', () => {
  it('a conta diz serviços (e não militares), quantos entram na função padrão e quantos sem função, com o botão para a janela', async () => {
    api(COM_PADRAO());
    const d = await abrirDialogo();
    expect(await within(d).findByText('Entram 248 serviços no turno do Pronto e 40 no expediente.')).toBeInTheDocument();
    expect(within(d).getByText(/Na função padrão: 183\. Sem função: 65, 8 deles de quem está sem padrão\./)).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Funções padrão' })).toBeInTheDocument();
    expect(within(d).getByText(/cada um na sua função padrão/)).toBeInTheDocument();
    expect(within(d).queryByText(/militares no turno/)).toBeNull();
    // o adjunto de dia continua contando (6.163)
    expect(within(d).getByText('16 dias com o adjunto de dia.')).toBeInTheDocument();
  });

  it('sem ninguém sem padrão, a conta não fala de "deles de quem está sem padrão"', async () => {
    api(COM_PADRAO({ semFuncao: { total: 24, semPadrao: 0 } }));
    const d = await abrirDialogo();
    expect(await within(d).findByText(/Na função padrão: 183\. Sem função: 24\./)).toBeInTheDocument();
    expect(within(d).queryByText(/deles de quem/)).toBeNull();
  });

  it('o quadro âmbar traz um item por motivo, com a primeira frase em negrito e os serviços; o "Adjunto trocado" lista os trechos', async () => {
    api(COM_PADRAO({
      naoCouberam: [
        { motivo: 'sem_o_turno', texto: 'O Salvamento não tem o turno B. Cb LUIZ FERNANDO, Sd GALVÃO e Sd SIQUEIRA entram sem função nesse turno.', servicos: 24 },
        { motivo: 'cnh', texto: 'Sem a CNH. Cb DANTAS está como Motorista do Resgate, que pede CNH C, e no cadastro tem B.', servicos: 16 },
      ],
      adjuntoTrocado: ['Dias 18 a 22: o 1º Sgt PRADO, adjunto padrão da DELTA, está afastado (Dispensa médica). O adjunto é o 2º Sgt FALCÃO.'],
    }));
    const d = await abrirDialogo();
    const quadro = await within(d).findByRole('status', { name: /Entram sem função, por estes motivos/ });
    const itens = within(quadro).getAllByRole('listitem');
    expect(itens).toHaveLength(3);
    expect(within(itens[0]!).getByText('O Salvamento não tem o turno B.').tagName).toBe('B');
    expect(itens[0]).toHaveTextContent('Cb LUIZ FERNANDO, Sd GALVÃO e Sd SIQUEIRA entram sem função nesse turno. (24 serviços)');
    expect(within(itens[1]!).getByText('Sem a CNH.').tagName).toBe('B');
    expect(itens[1]).toHaveTextContent('(16 serviços)');
    expect(within(quadro).getByRole('heading', { name: 'Adjunto trocado' })).toBeInTheDocument();
    // o trecho do adjunto trocado é texto simples (só os motivos têm o título em negrito)
    expect(within(itens[2]!).queryByRole('strong')).toBeNull();
    expect(itens[2]!.querySelector('b')).toBeNull();
    expect(itens[2]).toHaveTextContent('Dias 18 a 22: o 1º Sgt PRADO, adjunto padrão da DELTA, está afastado (Dispensa médica). O adjunto é o 2º Sgt FALCÃO.');
  });

  it('sem motivos nem adjunto trocado, o quadro não aparece', async () => {
    api(COM_PADRAO());
    const d = await abrirDialogo();
    await within(d).findByText('Entram 248 serviços no turno do Pronto e 40 no expediente.');
    expect(within(d).queryByText('Entram sem função, por estes motivos')).toBeNull();
    expect(within(d).queryByText('Adjunto trocado')).toBeNull();
  });

  it('o botão "Funções padrão" da conta fecha a prévia e abre a janela das funções padrão', async () => {
    api(COM_PADRAO(), {
      [`GET /api/escalas/e1/mes/${MES}/funcoes-padrao`]: { status: 200, corpo: { mes: MES, origem: 'copiado', copiadoDe: null, guarnicoes: [], equipes: [] } },
    });
    const d = await abrirDialogo();
    await userEvent.click(await within(d).findByRole('button', { name: 'Funções padrão' }));
    expect(await screen.findByRole('dialog', { name: 'Funções padrão' })).toBeInTheDocument();
    // com duas janelas abertas a de baixo ficaria só escondida (aria-hidden): confere também os elementos ocultos
    expect(screen.queryByRole('dialog', { name: 'Gerar pré-escala', hidden: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Gravar pré-escala', hidden: true })).toBeNull();
  });

  it('sem funções padrão no mês (a prévia de sempre), o texto e a conta ficam como eram', async () => {
    api(previa());
    const d = await abrirDialogo();
    expect(await within(d).findByText('Entram 24 militares no turno do Pronto e 10 no expediente.')).toBeInTheDocument();
    expect(within(d).queryByText(/Na função padrão/)).toBeNull();
    expect(within(d).queryByRole('button', { name: 'Funções padrão' })).toBeNull();
  });
});

// 6.192: os acúmulos das funções padrão na prévia e no aviso da gravação
describe('a pré-escala com acúmulos (6.192)', () => {
  const abrirPrevia = async () => {
    abrir(`/escala-do-mes?mes=${MES}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar pré-escala' }));
    return screen.findByRole('dialog', { name: 'Gerar pré-escala' });
  };

  it('conta os acúmulos e separa o que não coube como acúmulo do que entra sem função', async () => {
    api(COM_PADRAO({
      acumulos: 12,
      naoCouberam: [
        { motivo: 'cnh', texto: 'Sem a CNH. SD PINTO está como Motorista do ABT, que pede CNH D, e no cadastro não tem CNH.', servicos: 4 },
        { motivo: 'vaga_ocupada', acumulo: true, texto: 'Vaga já ocupada. Dia 9, turno A: Chefe do ABT já tem o CB LIMA, posto à mão. SD DIAS fica sem o acúmulo.', servicos: 1 },
      ],
    }));
    const d = await abrirPrevia();
    expect(await within(d).findByText('12 acúmulos das funções padrão.')).toBeInTheDocument();
    const semFuncao = within(d).getByRole('heading', { name: 'Entram sem função, por estes motivos' }).nextElementSibling as HTMLElement;
    const semAcumulo = within(d).getByRole('heading', { name: 'Ficam sem o acúmulo, por estes motivos' }).nextElementSibling as HTMLElement;
    expect(within(semFuncao).getAllByRole('listitem')).toHaveLength(1);
    expect(semFuncao).toHaveTextContent('Sem a CNH.');
    expect(within(semAcumulo).getAllByRole('listitem')).toHaveLength(1);
    expect(semAcumulo).toHaveTextContent('SD DIAS fica sem o acúmulo. (1 acúmulo)');
    expect(semFuncao).toHaveTextContent('(4 serviços)');
  });

  it('só o acúmulo não coube: o quadro traz só ele; um acúmulo vai no singular; o aviso da gravação conta os dois', async () => {
    api(COM_PADRAO({ acumulos: 1, naoCouberam: [{ motivo: 'sem_o_turno', acumulo: true, texto: 'SALV não tem o turno B. SD ROCHA fica sem o acúmulo nesse turno.', servicos: 8 }] }), { [`POST ${ROTA}`]: { status: 201, corpo: { escala: ESCALA, gravadas: 22, acumulos: 3 } } });
    const d = await abrirPrevia();
    expect(await within(d).findByText('1 acúmulo das funções padrão.')).toBeInTheDocument();
    expect(within(d).queryByRole('heading', { name: 'Entram sem função, por estes motivos' })).toBeNull();
    expect(within(d).getByRole('status', { name: 'Ficam sem o acúmulo, por estes motivos' })).toHaveTextContent('(8 acúmulos)');
    await userEvent.click(within(d).getByRole('button', { name: 'Gravar pré-escala' }));
    expect(await screen.findByText('Pré-escala gravada: 22 serviços e 3 acúmulos.')).toBeInTheDocument();
  });
});
