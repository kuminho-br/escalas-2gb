import type { LinhaEscala, Servico } from 'contratos';
import { mesPorExtenso, somarMeses } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { dataBr, mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi, responderConfirmacao } from './apoio';

// 6.98.7, Tarefa 4: a mudança de cima nas fichas e nas listas. Dados fictícios.
const MES = mesAtual();
const PROX = somarMeses(MES, 1);
const DIA = `${MES}-02`;
const servico = (s: Partial<Servico> = {}): Servico => ({ id: 's1', nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', tiraDoExpediente: false, semEscala: false, consideraVoluntariado: false, ativo: true, fixo: false, turnos: [], herdadoDe: null, ...s });
const abaixo = (ultima: Partial<NonNullable<NonNullable<Servico['abaixo']>['ultimaMudanca']>> = {}, unidades = [{ sigla: '1ª SB', guardadaDesde: null as string | null }, { sigla: '2ª SB', guardadaDesde: null as string | null }]): Servico['abaixo'] => ({
  unidades, ultimaMudanca: { id: 'm1', oQue: ['os turnos', 'os dados'], feitaEm: DIA, forcada: false, podeForcar: true, ...ultima },
});
const COPIA = servico({ id: 'c1', adaptacao: { origemId: 's9', origemNome: 'Pronto', de: '2º GB', desde: MES, ate: null } });
const MUDANCA = { avisoId: 'a1', de: '2º GB', oQue: ['os turnos'], feitaEm: DIA, forcada: false };

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [] }, 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [] }, ...extra });
}

describe('a ficha da dona (6.98.7)', () => {
  it('a dona vê quem adaptou e força com confirmação', async () => {
    const f = api({ 'GET /api/servicos/s1': { status: 200, corpo: servico({ abaixo: abaixo() }) }, 'POST /api/mudancas/m1/forcar': { status: 200, corpo: { id: 'm1' } } });
    abrir('/servicos/s1');
    expect(await screen.findByText('Adaptado por 1ª SB e 2ª SB.')).toBeInTheDocument();
    expect(screen.getByText(`A mudança de ${dataBr(DIA)} (os turnos e os dados) foi avisada a elas. As adaptações continuam valendo.`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Forçar a mudança' }));
    expect(await screen.findByText(`O item fica travado para as unidades de baixo, e as adaptações ficam guardadas a partir de ${mesPorExtenso(PROX)}. Os meses já lançados não mudam. Elas só voltam a usar a adaptação depois que a trava sair.`)).toBeInTheDocument();
    await responderConfirmacao('Forçar');
    await waitFor(() => expect(chamadasA(f, 'POST /api/mudancas/m1/forcar')).toBe(1));
  });

  it('sem podeForcar não aparece Forçar; a forçada diz desde quando as adaptações estão guardadas', async () => {
    api({ 'GET /api/servicos/s1': { status: 200, corpo: servico({ abaixo: abaixo({ podeForcar: false }, [{ sigla: '1ª SB', guardadaDesde: null }]) }) } });
    abrir('/servicos/s1');
    expect(await screen.findByText('Adaptado por 1ª SB.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Forçar a mudança' })).toBeNull();
  });

  it('a mudança forçada e a unidade guardada', async () => {
    api({ 'GET /api/servicos/s1': { status: 200, corpo: servico({ abaixo: abaixo({ forcada: true, podeForcar: false }, [{ sigla: '1ª SB', guardadaDesde: PROX }, { sigla: '2ª SB', guardadaDesde: null }, { sigla: '3ª SB', guardadaDesde: PROX }]) }) } });
    abrir('/servicos/s1');
    expect(await screen.findByText('Adaptado por 1ª SB (guardada), 2ª SB e 3ª SB (guardada).')).toBeInTheDocument();
    expect(screen.getByText(`A mudança de ${dataBr(DIA)} foi forçada. As adaptações estão guardadas a partir de ${mesPorExtenso(PROX)}.`)).toBeInTheDocument();
  });
});

describe('a ficha da cópia (6.98.7)', () => {
  it('vê o aviso e marca ciente', async () => {
    const f = api({ 'GET /api/servicos/c1': { status: 200, corpo: { ...COPIA, mudancaDeCima: MUDANCA } }, 'POST /api/avisos-de-mudanca/a1/ciente': { status: 200, corpo: { id: 'a1' } } });
    abrir('/servicos/c1');
    expect(await screen.findByText(`2º GB mudou o Pronto em ${dataBr(DIA)} (os turnos). A sua adaptação continua valendo.`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ciente' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/avisos-de-mudanca/a1/ciente')).toBe(1));
  });

  it('guardada com trava não oferece voltar', async () => {
    api({ 'GET /api/servicos/c1': { status: 200, corpo: { ...COPIA, mudancaDeCima: { ...MUDANCA, forcada: true }, guardada: { por: '2º GB', aPartirDe: PROX }, guardadaPorMudanca: { desde: PROX, travadaPor: '2º GB', podeVoltar: false } } } });
    abrir('/servicos/c1');
    expect(await screen.findByText(`2º GB forçou a mudança no Pronto em ${dataBr(DIA)} (os turnos).`)).toBeInTheDocument();
    expect(screen.getByText(`A sua adaptação está guardada a partir de ${mesPorExtenso(PROX)}. Vale o Pronto de 2º GB.`)).toBeInTheDocument();
    expect(screen.getByText('Para voltar a usar a adaptação, a trava de 2º GB precisa sair.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voltar a usar a adaptação' })).toBeNull();
    // o aviso da guarda pela mudança toma o lugar do da trava (6.98.6)
    expect(screen.queryByText(/^Guardada a partir de/)).toBeNull();
  });

  it('guardada sem trava volta a usar a partir do mês, e o erro aparece no campo', async () => {
    const f = api({ 'GET /api/servicos/c1': { status: 200, corpo: { ...COPIA, guardadaPorMudanca: { desde: PROX, travadaPor: null, podeVoltar: true } } }, 'POST /api/servicos/c1/voltar-a-usar-adaptacao': { status: 409, corpo: { erro: 'Já há escala lançada com o cadastro de cima.' } } });
    abrir('/servicos/c1');
    await userEvent.click(await screen.findByRole('button', { name: 'Voltar a usar a adaptação' }));
    const janela = await screen.findByRole('dialog', { name: 'Voltar a usar a adaptação' });
    const campo = within(janela).getByLabelText('A partir de') as HTMLSelectElement;
    expect(campo.value).toBe(PROX);
    await userEvent.click(within(janela).getByRole('button', { name: 'Voltar a usar' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Já há escala lançada com o cadastro de cima.');
    expect(corpoEnviado(f, 'POST /api/servicos/c1/voltar-a-usar-adaptacao')).toEqual({ desde: PROX });
  });
});

describe('as frases não se contradizem (6.98.7)', () => {
  it('na cópia guardada, a mudança só avisada não diz que a adaptação continua valendo', async () => {
    api({ 'GET /api/servicos/c1': { status: 200, corpo: { ...COPIA, mudancaDeCima: MUDANCA, guardadaPorMudanca: { desde: PROX, travadaPor: '2º GB', podeVoltar: false } } } });
    abrir('/servicos/c1');
    expect(await screen.findByText(`2º GB mudou o Pronto em ${dataBr(DIA)} (os turnos).`)).toBeInTheDocument();
    expect(screen.queryByText(/continua valendo/)).toBeNull();
  });

  it('na cópia suspensa pela trava, também não', async () => {
    api({ 'GET /api/servicos/c1': { status: 200, corpo: { ...COPIA, mudancaDeCima: MUDANCA, guardada: { por: '2º GB', aPartirDe: PROX } } } });
    abrir('/servicos/c1');
    expect(await screen.findByText(`2º GB mudou o Pronto em ${dataBr(DIA)} (os turnos).`)).toBeInTheDocument();
    expect(screen.queryByText(/continua valendo/)).toBeNull();
  });

  it('na dona, com unidade guardada ou o item travado, não diz que as adaptações continuam valendo', async () => {
    api({ 'GET /api/servicos/s1': { status: 200, corpo: servico({ abaixo: abaixo({}, [{ sigla: '1ª SB', guardadaDesde: PROX }]) }) } });
    abrir('/servicos/s1');
    expect(await screen.findByText(`A mudança de ${dataBr(DIA)} (os turnos e os dados) foi avisada a elas.`)).toBeInTheDocument();
    expect(screen.queryByText(/continuam valendo/)).toBeNull();
  });

  it('o item travado na dona', async () => {
    api({ 'GET /api/servicos/s1': { status: 200, corpo: servico({ abaixo: abaixo(), trava: { unidadeId: 'u-1sb', travadoPor: null, travaPropria: true, temaTravado: false, podeTravar: true } }) } });
    abrir('/servicos/s1');
    expect(await screen.findByText(`A mudança de ${dataBr(DIA)} (os turnos e os dados) foi avisada a elas.`)).toBeInTheDocument();
  });
});

describe('a lista (6.98.7)', () => {
  it('mostra mudou em cima ao lado de adaptado', async () => {
    const linha: LinhaEscala = { id: 'e1', nome: 'Rotina', ativa: true, servicos: [], montaBlocosVoluntariado: true, distribuicao: 'pre_escala', adaptacao: { origemId: 'x', origemNome: 'X', de: '2º GB', desde: MES, ate: null }, mudouEmCima: true };
    api({ 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [linha] } });
    abrir('/escalas');
    const item = (await screen.findByText('Rotina')).closest('li')!;
    expect(within(item).getByText('mudou em cima')).toBeInTheDocument();
    expect(within(item).getByText('adaptado de 2º GB')).toBeInTheDocument();
  });
});
