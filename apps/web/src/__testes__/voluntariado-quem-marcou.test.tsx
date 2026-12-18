import type { FaixaDeDisponibilidade, MarcacaoDoVoluntariado, MeuVoluntariado, MilitarDoVoluntariado, VoluntariadoDoMes, VoluntariadoDoMilitar } from 'contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.262 (item 232): o calendário do Voluntariado desenha a marcação do militar em vinho cheio e a do escalante listrada; o bloco marcado em parte pinta só o pedaço do tempo marcado. Dados fictícios: hoje é 13/12/2026.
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
  faixas: [faixa(20, '08:00', '20:00'), faixa(21, '08:00', '20:00'), faixa(22, '08:00', '14:00'), faixa(23, '08:00', '20:00'), faixa(24, '08:00', '20:00')],
  marcacoes: [
    marca(20, '08:00', '20:00', 'militar'),
    marca(21, '08:00', '20:00', 'escalante', 'Cb FONSECA', '2026-12-18'),
    marca(22, '08:00', '14:00', 'militar'),
    marca(23, '08:00', '14:00', 'militar'),
    marca(23, '14:00', '20:00', 'escalante', 'Cb FONSECA', '2026-12-18'),
    marca(24, '08:00', '20:00', 'escalante'),
  ],
};
function api(dados: MeuVoluntariado = meu(DAS_MARCAS)) {
  return simularApi({ '/api/eu': { status: 200, corpo: COMUM }, [`GET /api/eu/voluntariado/${MES}`]: { status: 200, corpo: dados } });
}
const abrirTela = async () => {
  abrir(`/meu-voluntariado?mes=${MES}`);
  return screen.findByRole('group', { name: 'Calendário do voluntariado' });
};
const bloco = (cal: HTMLElement, n: number, de: string, ate: string) => within(cal).getByRole('button', { name: new RegExp(`^Dia ${n}, ${de} às ${ate}`) });
const pedacos = (b: HTMLElement) => [...b.querySelectorAll<HTMLElement>('[data-pintura]')];

afterEach(() => window.localStorage.clear());

describe('quem marcou cada horário, no calendário (6.262)', () => {
  it('a marcação do militar sai em vinho cheio e a do escalante, listrada na diagonal', async () => {
    api();
    const cal = await abrirTela();
    const [doMilitar] = pedacos(bloco(cal, 20, '08h', '20h'));
    expect(doMilitar).toHaveAttribute('data-pintura', 'militar');
    expect(doMilitar).toHaveClass('bg-vinho');
    expect(doMilitar!.className).not.toMatch(/repeating-linear-gradient/);
    const [doEscalante] = pedacos(bloco(cal, 21, '08h', '20h'));
    expect(doEscalante).toHaveAttribute('data-pintura', 'escalante');
    expect(doEscalante!.className).toMatch(/repeating-linear-gradient/);
    expect(doEscalante).not.toHaveClass('bg-vinho');
  });

  it('o bloco marcado em parte pinta só o pedaço do tempo marcado: 08h às 14h no bloco das 08h às 20h é a metade da esquerda', async () => {
    api();
    const cal = await abrirTela();
    const metade = pedacos(bloco(cal, 22, '08h', '20h'));
    expect(metade).toHaveLength(1);
    expect(metade[0]!.style.left).toBe('0%');
    expect(metade[0]!.style.width).toBe('50%');
    expect(metade[0]).toHaveAttribute('data-pintura', 'militar');
  });

  it('o bloco com um pedaço de cada um pinta cada pedaço com o seu desenho, na proporção', async () => {
    api();
    const cal = await abrirTela();
    const dois = pedacos(bloco(cal, 23, '08h', '20h'));
    expect(dois.map((p) => [p.dataset.pintura, p.style.left, p.style.width])).toEqual([['militar', '0%', '50%'], ['escalante', '50%', '50%']]);
  });

  it('o nome do bloco do escalante diz quem marcou e quando; sem saber quem, diz "pelo escalante"; o do militar não muda', async () => {
    api();
    const cal = await abrirTela();
    expect(bloco(cal, 21, '08h', '20h')).toHaveAccessibleName('Dia 21, 08h às 20h: marcado por Cb FONSECA em 18/12');
    expect(bloco(cal, 21, '08h', '20h')).toHaveAttribute('title', '08h às 20h: marcado por Cb FONSECA em 18/12');
    // a dica que aparece ao passar o mouse ou focar com o teclado também diz quem marcou
    expect(within(bloco(cal, 21, '08h', '20h')).getByRole('tooltip', { hidden: true })).toHaveTextContent('08h às 20h: marcado por Cb FONSECA em 18/12');
    expect(bloco(cal, 24, '08h', '20h')).toHaveAccessibleName('Dia 24, 08h às 20h: marcado pelo escalante');
    expect(bloco(cal, 20, '08h', '20h')).toHaveAccessibleName('Dia 20, 08h às 20h');
    expect(bloco(cal, 20, '08h', '20h')).toHaveAttribute('title', '08h às 20h');
  });

  it('a legenda mostra "Marcado pelo escalante" com a amostra listrada, depois de "Marcado"', async () => {
    api();
    await abrirTela();
    const marcado = screen.getByText('Marcado');
    const doEscalante = screen.getByText('Marcado pelo escalante');
    expect(marcado.compareDocumentPosition(doEscalante) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(doEscalante.querySelector('span[aria-hidden]')!.className).toMatch(/repeating-linear-gradient/);
  });

  it('o militar que marca um bloco agora o vê cheio, antes de salvar', async () => {
    api();
    const cal = await abrirTela();
    await userEvent.click(bloco(cal, 5, '08h', '20h'));
    const [novo] = pedacos(bloco(cal, 5, '08h', '20h'));
    expect(novo).toHaveAttribute('data-pintura', 'militar');
    expect(novo).toHaveClass('bg-vinho');
  });
});

describe('quem marcou, em mês só para ver e na virada do dia (6.262)', () => {
  it('só para ver, o toque no bloco do escalante diz quem marcou e quando; o do militar segue sem botão', async () => {
    api(meu({ ...DAS_MARCAS, editavel: null, podeMarcar: false, podeEditar: false }));
    const cal = await abrirTela();
    expect(within(cal).getByRole('img', { name: 'Dia 20, 08h às 20h: marcado' })).toBeInTheDocument();
    await userEvent.click(within(cal).getByRole('button', { name: 'Dia 21, 08h às 20h: marcado; marcado por Cb FONSECA em 18/12' }));
    expect(screen.getByRole('status', { name: 'Aviso do calendário' })).toHaveTextContent('Marcado por Cb FONSECA em 18/12.');
  });

  it('o bloco das 20h à meia-noite, com 20h às 22h marcadas, pinta a metade da esquerda (o das 00h às 08h é outro bloco, do dia seguinte)', async () => {
    api(meu({ faixas: [faixa(25, '20:00', '22:00'), faixa(26, '00:00', '04:00')], marcacoes: [marca(25, '20:00', '22:00', 'escalante', 'Cb FONSECA', '2026-12-18'), marca(26, '00:00', '04:00', 'militar')] }));
    const cal = await abrirTela();
    expect(pedacos(bloco(cal, 25, '20h', '00h')).map((p) => [p.dataset.pintura, p.style.left, p.style.width])).toEqual([['escalante', '0%', '50%']]);
    expect(pedacos(bloco(cal, 26, '00h', '08h')).map((p) => [p.dataset.pintura, p.style.left, p.style.width])).toEqual([['militar', '0%', '50%']]);
    expect(pedacos(bloco(cal, 25, '08h', '20h'))).toHaveLength(0);
  });
});

describe('o cadeado do serviço sobre as duas marcações (6.262)', () => {
  it('o cadeado leva um fundo vinho próprio: aparece mesmo onde o bloco travado está sem pintura ou listrado', async () => {
    api(meu({
      faixas: [faixa(27, '08:00', '10:00'), faixa(28, '08:00', '20:00')],
      marcacoes: [marca(27, '08:00', '10:00', 'militar'), marca(28, '08:00', '20:00', 'escalante', 'Cb FONSECA', '2026-12-18')],
      servicos: [27, 28].map((n) => ({ data: dia(n), inicio: '08:00', fim: '20:00', servico: 'PJES', cor: '#6E56A8', rotulo: 'PJES 08h–20h', consideraVoluntariado: true })),
    }));
    const cal = await abrirTela();
    for (const n of [27, 28]) {
      const b = bloco(cal, n, '08h', '20h');
      expect(b).toHaveAccessibleName(expect.stringContaining('marcado e travado'));
      const cadeado = b.querySelector<HTMLElement>('[data-cadeado]')!;
      expect(cadeado).toHaveClass('bg-vinho');
    }
    // o pedaço marcado do bloco travado também só pinta o que está marcado
    expect(pedacos(bloco(cal, 27, '08h', '20h')).map((p) => [p.dataset.pintura, p.style.width])).toEqual([['militar', '16.6667%']]);
  });
});

describe('quem marcou, na tela do escalante (6.262)', () => {
  it('o que o escalante acabou de marcar e ainda não salvou já aparece listrado', async () => {
    const SECAO = { unidadeId: 'u-1sb', sigla: '1ª SB' };
    const militar: MilitarDoVoluntariado = { militarId: 'm3', posto: 'SD', nomeGuerra: 'ANDRADE', matricula: '100023-1', equipe: 'Alfa', jornada: 'pronto', voluntarioPjes: true, lancado: false, dias: 0, peloMilitar: false, correcoes: 0, secao: SECAO };
    const lista: VoluntariadoDoMes = { mes: MES, secoes: [SECAO], militares: [militar] };
    const doMilitar: VoluntariadoDoMilitar = {
      militarId: 'm3', mes: MES, faixas: [faixa(6, '08:00', '14:00')], marcacoes: [marca(6, '08:00', '14:00', 'militar')], doMesAnterior: [], blocos: BLOCOS, folgas: null, servicos: [],
      editavel: { de: dia(1), ate: dia(31) }, podeEditar: true, motivoDaEdicao: null, militar: { posto: 'Sd', nomeGuerra: 'ANDRADE', matricula: '100023-1', lotacao: '1ª SB' },
    };
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [`GET /api/unidades/u-1sb/voluntariado/${MES}`]: { status: 200, corpo: lista }, [`GET /api/militares/m3/voluntariado/${MES}`]: { status: 200, corpo: doMilitar } });
    abrir('/voluntariado?militar=m3');
    await screen.findByRole('heading', { name: 'SD ANDRADE' });
    const cal = screen.getByRole('group', { name: 'Calendário do voluntariado' });
    await userEvent.click(bloco(cal, 5, '08h', '20h'));
    const novo = pedacos(bloco(cal, 5, '08h', '20h'));
    expect(novo.map((p) => p.dataset.pintura)).toEqual(['escalante']);
    expect(novo[0]!.className).toMatch(/repeating-linear-gradient/);
    // o que o militar já tinha marcado segue cheio, e o resto do bloco do dia 6 que o escalante completa sai listrado
    await userEvent.click(bloco(cal, 6, '08h', '20h'));
    expect(pedacos(bloco(cal, 6, '08h', '20h')).map((p) => [p.dataset.pintura, p.style.left, p.style.width])).toEqual([['militar', '0%', '50%'], ['escalante', '50%', '50%']]);
  });
});
