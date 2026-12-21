import type { FaixaDeDisponibilidade, MarcacaoDoVoluntariado, MeuVoluntariado } from 'contratos';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { ROLAGEM_PX, rolouDemais, TOQUE_LONGO_MS } from '@/lib/toque-longo';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.289 (item 250): no celular, o toque curto no bloco continua marcando e desmarcando; segurar o dedo 500 ms mostra quem marcou ("Marcado por Cb FONSECA em 18/12."), sem marcar nem desmarcar.
// Dados fictícios: hoje é 13/12/2026, o mês é janeiro de 2027.
fixarHoje('2026-12-13');
const MES = '2027-01';
const BLOCOS = [{ inicio: '00:00', fim: '08:00' }, { inicio: '08:00', fim: '20:00' }, { inicio: '20:00', fim: '24:00' }];
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const faixa = (n: number, inicio: string, fim: string): FaixaDeDisponibilidade => ({ data: dia(n), inicio, fim });
const marca = (n: number, inicio: string, fim: string, por: 'militar' | 'escalante', quem: string | null = null, em: string | null = null): MarcacaoDoVoluntariado => ({ data: dia(n), inicio, fim, por, quem, em });
const UNIDADE = EU_EXEMPLO.unidades[0]!;
const COMUM: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [UNIDADE], lotacao: UNIDADE };
const meu = (extra: Partial<MeuVoluntariado> = {}): MeuVoluntariado => ({
  militarId: 'm-eu', mes: MES, faixas: [], marcacoes: [], doMesAnterior: [], blocos: BLOCOS, folgas: null, servicos: [], editavel: { de: dia(1), ate: dia(31) }, podeEditar: true, motivoDaEdicao: null,
  militar: { posto: 'Sd', nomeGuerra: 'FICTICIO', matricula: '100200-1', lotacao: '1ª SB / 2º GB' }, podeMarcar: true, motivo: null, voluntarioPjes: true, lotacao: '1ª SB', ...extra,
});
const DAS_MARCAS = {
  faixas: [faixa(20, '08:00', '20:00'), faixa(21, '08:00', '20:00')],
  marcacoes: [marca(20, '08:00', '20:00', 'militar'), marca(21, '08:00', '20:00', 'escalante', 'Cb FONSECA', '2026-12-18')],
};
function api() {
  return simularApi({ '/api/eu': { status: 200, corpo: COMUM }, [`GET /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu(DAS_MARCAS) } });
}
const abrirTela = async () => {
  abrir(`/meu-voluntariado?mes=${MES}`);
  return screen.findByRole('group', { name: 'Calendário do voluntariado' });
};
const bloco = (cal: HTMLElement, n: number, de: string, ate: string) => within(cal).getByRole('button', { name: new RegExp(`^Dia ${n}, ${de} às ${ate}`) });
const recado = () => screen.queryByRole('status', { name: 'Aviso do calendário' });
const dedo = (x = 10, y = 10) => ({ pointerType: 'touch', button: 0, clientX: x, clientY: y });
const passar = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
});

describe('o toque longo no bloco do Voluntariado (6.289)', () => {
  it('os limites: 500 ms e 8 px', () => {
    expect([TOQUE_LONGO_MS, ROLAGEM_PX]).toEqual([500, 8]);
    expect(rolouDemais({ x: 0, y: 0 }, { x: 8, y: 0 })).toBe(false);
    expect(rolouDemais({ x: 0, y: 0 }, { x: 6, y: 6 })).toBe(true);
  });

  it('segurar o dedo 500 ms mostra quem marcou e não muda o bloco; soltar apaga a frase e o clique que vem depois não marca nem desmarca', async () => {
    api();
    const cal = await abrirTela();
    const b = bloco(cal, 21, '08h', '20h');
    expect(b).toHaveAttribute('aria-pressed', 'true');
    vi.useFakeTimers();
    fireEvent.pointerDown(b, dedo());
    passar(TOQUE_LONGO_MS - 1);
    expect(recado()).toBeNull();
    passar(1);
    expect(recado()).toHaveTextContent('Marcado por Cb FONSECA em 18/12.');
    expect(b).toHaveAttribute('aria-pressed', 'true');
    // soltar o dedo: a frase some; o navegador ainda dispara o clique, que não marca nem desmarca
    fireEvent.pointerUp(b, dedo());
    fireEvent.click(b, { detail: 1 });
    expect(recado()).toBeNull();
    expect(b).toHaveAttribute('aria-pressed', 'true');
    // o toque curto seguinte volta a valer: o clique desmarca
    fireEvent.pointerDown(b, dedo());
    passar(200);
    fireEvent.pointerUp(b, dedo());
    fireEvent.click(b);
    expect(b).toHaveAttribute('aria-pressed', 'false');
  });

  it('o toque curto continua marcando e desmarcando, sem frase', async () => {
    api();
    const cal = await abrirTela();
    const b = bloco(cal, 20, '08h', '20h');
    expect(b).toHaveAttribute('aria-pressed', 'true');
    vi.useFakeTimers();
    fireEvent.pointerDown(b, dedo());
    passar(200);
    fireEvent.pointerUp(b, dedo());
    fireEvent.click(b);
    expect(b).toHaveAttribute('aria-pressed', 'false');
    expect(recado()).toBeNull();
    passar(TOQUE_LONGO_MS);
    expect(recado()).toBeNull();
  });

  it('mexer o dedo mais de 8 px antes dos 500 ms é rolagem: nada aparece; o cancelamento do ponteiro também desarma', async () => {
    api();
    const cal = await abrirTela();
    const b = bloco(cal, 21, '08h', '20h');
    vi.useFakeTimers();
    fireEvent.pointerDown(b, dedo(10, 10));
    fireEvent.pointerMove(b, dedo(10, 20));
    passar(TOQUE_LONGO_MS + 100);
    expect(recado()).toBeNull();
    // um tremor de 3 px não cancela
    fireEvent.pointerDown(b, dedo(10, 10));
    fireEvent.pointerMove(b, dedo(12, 12));
    passar(TOQUE_LONGO_MS);
    expect(recado()).toHaveTextContent('Marcado por Cb FONSECA em 18/12.');
    fireEvent.pointerUp(b, dedo());
    // o navegador que cancela o ponteiro (rolou a página) antes do tempo
    fireEvent.pointerDown(b, dedo());
    passar(300);
    fireEvent.pointerCancel(b, dedo());
    passar(TOQUE_LONGO_MS);
    expect(recado()).toBeNull();
    expect(b).toHaveAttribute('aria-pressed', 'true');
  });

  it('o bloco sem frase de quem marcou (o do próprio militar, ou sem marca) não mostra nada no toque longo e também não marca nem desmarca', async () => {
    api();
    const cal = await abrirTela();
    for (const [n, esperado] of [[20, 'true'], [5, 'false']] as const) {
      const b = bloco(cal, n, '08h', '20h');
      vi.useFakeTimers();
      fireEvent.pointerDown(b, dedo());
      passar(TOQUE_LONGO_MS + 100);
      expect(recado()).toBeNull();
      fireEvent.pointerUp(b, dedo());
      fireEvent.click(b, { detail: 1 });
      expect(b).toHaveAttribute('aria-pressed', esperado);
      vi.useRealTimers();
    }
  });

  it('com o mouse nada muda: apertar marca na hora (o arrasto) e não há frase por segurar', async () => {
    api();
    const cal = await abrirTela();
    const b = bloco(cal, 5, '08h', '20h');
    expect(b).toHaveAttribute('aria-pressed', 'false');
    vi.useFakeTimers();
    fireEvent.pointerDown(b, { pointerType: 'mouse', button: 0 });
    expect(b).toHaveAttribute('aria-pressed', 'true');
    passar(TOQUE_LONGO_MS + 100);
    expect(recado()).toBeNull();
    fireEvent.pointerUp(b, { pointerType: 'mouse', button: 0 });
  });

  it('o menu do navegador do toque longo não abre por cima do bloco que mostrou a frase; fora disso, o menu é do navegador', async () => {
    api();
    const cal = await abrirTela();
    const b = bloco(cal, 21, '08h', '20h');
    // sem toque, o menu do mouse (o botão direito) é do navegador
    expect(fireEvent.contextMenu(b)).toBe(true);
    vi.useFakeTimers();
    fireEvent.pointerDown(b, dedo());
    passar(TOQUE_LONGO_MS);
    expect(recado()).not.toBeNull();
    expect(fireEvent.contextMenu(b)).toBe(false);
  });

  it('o navegador que não manda o clique depois do toque longo (a tela de toque do Windows, o long-tap do Android) não engole o Enter do teclado que vem depois', async () => {
    api();
    const cal = await abrirTela();
    const b = bloco(cal, 20, '08h', '20h');
    expect(b).toHaveAttribute('aria-pressed', 'true');
    vi.useFakeTimers();
    fireEvent.pointerDown(b, dedo());
    passar(TOQUE_LONGO_MS + 100);
    fireEvent.pointerUp(b, dedo());
    // sem clique de ponteiro: o Enter (o clique do teclado, `detail` 0) marca ou desmarca como sempre
    fireEvent.click(b);
    expect(b).toHaveAttribute('aria-pressed', 'false');
  });

  it('o cancelamento do ponteiro depois de a frase aparecer (o dedo começou a rolar) apaga a frase, e o próximo clique marca', async () => {
    api();
    const cal = await abrirTela();
    const b = bloco(cal, 21, '08h', '20h');
    vi.useFakeTimers();
    fireEvent.pointerDown(b, dedo());
    passar(TOQUE_LONGO_MS);
    expect(recado()).not.toBeNull();
    fireEvent.pointerCancel(b, dedo());
    expect(recado()).toBeNull();
    fireEvent.pointerDown(b, dedo());
    passar(100);
    fireEvent.pointerUp(b, dedo());
    fireEvent.click(b, { detail: 1 });
    expect(b).toHaveAttribute('aria-pressed', 'false');
  });

  it('o menu do navegador também é barrado enquanto o dedo está armado (o Android o manda por volta dos 500 ms) e no bloco sem frase depois do disparo', async () => {
    api();
    const cal = await abrirTela();
    vi.useFakeTimers();
    const semFrase = bloco(cal, 20, '08h', '20h');
    fireEvent.pointerDown(semFrase, dedo());
    expect(fireEvent.contextMenu(semFrase)).toBe(false);
    passar(TOQUE_LONGO_MS);
    expect(recado()).toBeNull();
    expect(fireEvent.contextMenu(semFrase)).toBe(false);
    fireEvent.pointerUp(semFrase, dedo());
  });

  it('um segundo dedo desarma o toque longo (a pinça não é toque longo)', async () => {
    api();
    const cal = await abrirTela();
    const b = bloco(cal, 21, '08h', '20h');
    vi.useFakeTimers();
    fireEvent.pointerDown(b, { ...dedo(), pointerId: 1 });
    fireEvent.pointerDown(b, { ...dedo(40, 40), pointerId: 2 });
    passar(TOQUE_LONGO_MS + 100);
    expect(recado()).toBeNull();
  });

  it('o bloco travado ou ocupado não arma o toque longo: o toque de 600 ms continua dando o recado do serviço no clique', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: COMUM },
      [`GET /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu({ ...DAS_MARCAS, servicos: [{ data: dia(16), inicio: '08:00', fim: '20:00', servico: 'Pronto', cor: '#2F8F5B', rotulo: 'Pronto 08h–20h', consideraVoluntariado: false }] }) },
    });
    const cal = await abrirTela();
    const ocupado = within(cal).getByRole('button', { name: /^Dia 16, 08h às 20h: ocupado/ });
    vi.useFakeTimers();
    fireEvent.pointerDown(ocupado, dedo());
    passar(TOQUE_LONGO_MS + 100);
    expect(recado()).toBeNull();
    fireEvent.pointerUp(ocupado, dedo());
    fireEvent.click(ocupado, { detail: 1 });
    expect(recado()).toHaveTextContent('Você já está escalado: Pronto 08h–20h. Este horário não se marca.');
  });

  it('desmontar a tela no meio do toque limpa o temporizador', async () => {
    api();
    const cal = await abrirTela();
    const b = bloco(cal, 21, '08h', '20h');
    vi.useFakeTimers();
    const armar = vi.spyOn(window, 'setTimeout');
    const limpar = vi.spyOn(window, 'clearTimeout');
    fireEvent.pointerDown(b, dedo());
    const daVez = armar.mock.calls.findIndex(([, ms]) => ms === TOQUE_LONGO_MS);
    expect(daVez).toBeGreaterThanOrEqual(0);
    const idDoToque = armar.mock.results[daVez]!.value;
    cleanup();
    expect(limpar).toHaveBeenCalledWith(idDoToque);
  });
});
