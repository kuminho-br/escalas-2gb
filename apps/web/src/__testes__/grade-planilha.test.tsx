import type { GradeDoMes, LinhaDaGrade, UnidadeDaConsulta } from 'contratos';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { nomeDaPlanilhaDaGrade } from '@/api/grade';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.275: o botão "Baixar planilha" da Grade geral: as alocações do mês aberto em .xlsx, para backup (só exportar). Dezembro de 2026; nomes fictícios.
fixarHoje();

const MES = '2026-12';
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const linha = (nomeGuerra: string): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0,
  diarias: 0, horasTiradas: 0, horasPedidas: 0,
});
const GRADE: GradeDoMes = { mes: MES, dias: DIAS, grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [linha('ALFA1')] }] };
const unidade = (id: string, sigla: string, maeId: string | null): UnidadeDaConsulta => ({ id, sigla, nivel: 4, maeId });
const COM_FILHAS = [unidade('u-1sb', '1ª SB', 'u-gb'), unidade('u-pb', 'PB', 'u-1sb')];
const CONSULTA: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: [{ id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null }] };

const EXPORTAR = `POST /api/unidades/u-1sb/grade/${MES}/exportar`;
function api(extra: Parameters<typeof simularApi>[0] = {}, eu: EuDaApi = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: GRADE },
    'GET /api/consulta/unidades': { status: 200, corpo: COM_FILHAS },
    [EXPORTAR]: { status: 200, corpo: {} },
    ...extra,
  });
}
const botao = () => screen.findByRole('button', { name: /Baixar planilha|Baixando/ });

let baixados: string[];
beforeEach(() => {
  baixados = [];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:fake'), revokeObjectURL: vi.fn() }));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    baixados.push(this.download);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('o nome do arquivo da planilha', () => {
  it('alocacoes-<sigla>-<aaaa-mm>.xlsx, com a sigla sem acento, espaço nem barra, como a API a nomeia', () => {
    expect(nomeDaPlanilhaDaGrade('1ª SB', MES)).toBe('alocacoes-1aSB-2026-12.xlsx');
    expect(nomeDaPlanilhaDaGrade('DInter/1', MES)).toBe('alocacoes-DInter1-2026-12.xlsx');
    expect(nomeDaPlanilhaDaGrade('2º GB', '2027-01')).toBe('alocacoes-2oGB-2027-01.xlsx');
  });
});

describe('o botão "Baixar planilha" da Grade geral (6.275)', () => {
  it('pede o mês aberto, sem as unidades de baixo, e baixa o arquivo com o nome da unidade e do mês', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await botao());
    await waitFor(() => expect(baixados).toEqual(['alocacoes-1aSB-2026-12.xlsx']));
    expect(chamadasA(f, EXPORTAR)).toBe(1);
    expect(corpoEnviado(f, EXPORTAR)).toEqual({ abaixo: false });
  });

  it('enquanto baixa, o botão fica desligado, com "Baixando…"; terminado, volta', async () => {
    let solta!: () => void;
    const espera = new Promise<void>((r) => { solta = r; });
    api({ [EXPORTAR]: { status: 200, corpo: {}, espera } });
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await botao());
    const baixando = await screen.findByRole('button', { name: 'Baixando…' });
    expect(baixando).toBeDisabled();
    solta();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Baixar planilha' })).toBeEnabled());
  });

  it('com "Unidades subordinadas" ligada, pede abaixo: true', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Unidades subordinadas' }));
    await userEvent.click(await botao());
    await waitFor(() => expect(chamadasA(f, EXPORTAR)).toBe(1));
    expect(corpoEnviado(f, EXPORTAR)).toEqual({ abaixo: true });
  });

  it('pede o mês que está aberto, e não o de hoje', async () => {
    const f = api({ 'POST /api/unidades/u-1sb/grade/2027-02/exportar': { status: 200, corpo: {} }, 'GET /api/unidades/u-1sb/grade/2027-02': { status: 200, corpo: { ...GRADE, mes: '2027-02' } } });
    abrir('/grade?mes=2027-02');
    await userEvent.click(await botao());
    await waitFor(() => expect(baixados).toEqual(['alocacoes-1aSB-2027-02.xlsx']));
    expect(chamadasA(f, 'POST /api/unidades/u-1sb/grade/2027-02/exportar')).toBe(1);
    expect(chamadasA(f, EXPORTAR)).toBe(0);
  });

  it('a unidade só de consulta vê o botão (quem vê a Grade geral baixa)', async () => {
    api({}, CONSULTA);
    abrir(`/grade?mes=${MES}`);
    expect(await botao()).toBeInTheDocument();
  });

  it('o erro da API aparece como alerta, e some quando o pedido recomeça', async () => {
    api({ [EXPORTAR]: { status: 409, corpo: { erro: 'Não foi possível montar a planilha.' } } });
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await botao());
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível montar a planilha.');
    expect(baixados).toEqual([]);
    expect(screen.getByRole('button', { name: 'Baixar planilha' })).toBeEnabled();
    // a API volta a responder: a segunda tentativa baixa, e o aviso some
    api();
    await userEvent.click(screen.getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(baixados).toEqual(['alocacoes-1aSB-2026-12.xlsx']));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('o erro some ao trocar de mês e ao ligar ou desligar "Unidades subordinadas": ele é da Grade que estava na tela', async () => {
    api({
      [EXPORTAR]: { status: 409, corpo: { erro: 'Não foi possível montar a planilha.' } },
      'GET /api/unidades/u-1sb/grade/2027-01': { status: 200, corpo: { ...GRADE, mes: '2027-01' } },
    });
    abrir(`/grade?mes=${MES}`);
    const falhar = async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'Baixar planilha' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível montar a planilha.');
    };
    // ligar "Unidades subordinadas" tira o aviso, e desligar também
    await falhar();
    await userEvent.click(screen.getByRole('button', { name: 'Unidades subordinadas' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await falhar();
    await userEvent.click(screen.getByRole('button', { name: 'Unidades subordinadas' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    // trocar de mês também; e voltar ao mês de antes não traz o aviso de volta
    await falhar();
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await screen.findByRole('button', { name: 'Baixar planilha' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('o pedido que falha depois de o mês mudar não põe o aviso no mês novo', async () => {
    let falha!: () => void;
    const espera = new Promise<void>((r) => { falha = r; });
    api({
      [EXPORTAR]: { status: 409, corpo: { erro: 'Não foi possível montar a planilha.' }, espera },
      'GET /api/unidades/u-1sb/grade/2027-01': { status: 200, corpo: { ...GRADE, mes: '2027-01' } },
    });
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Baixar planilha' }));
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await screen.findByRole('button', { name: /Baixar planilha|Baixando/ });
    falha();
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a falha de rede também aparece, com a frase de sempre', async () => {
    api({ [EXPORTAR]: 'rede' });
    abrir(`/grade?mes=${MES}`);
    await userEvent.click(await botao());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(baixados).toEqual([]);
  });
});
