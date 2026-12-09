import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.110 (item 131): clicar no número do dia marca a coluna e abre o resumo do que a Grade mostra. Dezembro de 2026 (o dia 3 é quinta). Dados fictícios.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const dias = Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), diaDaSemana: (2 + i) % 7, feriado: null }));
const SERVICO = {
  pronto: { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const },
  saldo: { id: 's-saldo', nome: 'Saldo', cor: '#2B7BB9', tipo: 'ordinario' as const },
  expediente: { id: 's-expediente', nome: 'Expediente', cor: '#8A94A1', tipo: 'ordinario' as const },
  jes: { id: 's-jes', nome: 'JES', cor: '#6E56A8', tipo: 'pjes' as const },
};
let n = 0;
const bloco = (s: keyof typeof SERVICO, letra = 'A', inicio = '08:00'): BlocoDaGrade => ({ alocacaoId: `a${++n}`, servico: SERVICO[s], letra, inicio, fim: '20:00' });
const linha = (nomeGuerra: string, extra: Partial<LinhaDaGrade> = {}): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [],
  motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, ...extra,
});
const GRADE: GradeDoMes = {
  mes: '2026-12',
  dias,
  grupos: [
    {
      chave: 'eq', nome: 'Alfa', linhas: [
        linha('CABO', { posto: 'CB', motorista: true, cnh: ['A', 'D'], dias: { [dia(3)]: [bloco('pronto')], [dia(4)]: [bloco('jes')] } }),
        linha('BRAGA', { dias: { [dia(3)]: [bloco('pronto', 'B', '20:00'), bloco('saldo')] } }),
        linha('FOLGA', { afastamentos: [{ tipo: 'Férias', inicio: dia(2), fim: dia(5), inicioReal: dia(2), fimReal: dia(5) }] }),
      ],
    },
    { chave: 'adm', nome: 'ADM', linhas: [linha('LIMA', { jornada: 'adm', dias: { [dia(3)]: [bloco('expediente')] } }), linha('JOTA', { jornada: 'adm', dias: { [dia(3)]: [bloco('jes')] } })] },
  ],
};

function api() {
  return simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, 'GET /api/unidades/u-1sb/grade/2026-12': { status: 200, corpo: GRADE } });
}
const botaoDoDia = (d: number) => screen.findByRole('button', { name: `Marcar o dia ${d}` });
const marcados = () => new Set([...document.querySelectorAll('[data-coluna-marcada]')].map((c) => c.getAttribute('data-coluna')));
const resumo = (titulo = 'Quinta-feira, 3 de dezembro') => screen.findByRole('dialog', { name: titulo });
const abrirNoDia = async (d = 3, titulo?: string, caminho = '/grade?mes=2026-12') => {
  api();
  const router = abrir(caminho);
  await userEvent.click(await botaoDoDia(d));
  return { router, r: await resumo(titulo) };
};
const fechou = async () => {
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(marcados().size).toBe(0);
};
const paragrafo = (texto: string) => (_: string, el: Element | null) => el?.tagName === 'P' && el.textContent === texto;
const original = window.matchMedia;

afterEach(() => {
  window.matchMedia = original;
  localStorage.clear();
});

describe('o resumo do dia na Grade (6.110)', () => {
  it('clicar no dia marca a coluna e abre o resumo com o título, o total, os tipos com o detalhe, os motoristas, os afastados e o link', async () => {
    const { r } = await abrirNoDia();
    expect(marcados()).toEqual(new Set([dia(3)]));
    const d = within(r);
    expect(d.getByText(paragrafo('4 militares escalados'))).toBeInTheDocument();
    const tipos = d.getAllByRole('group').map((g) => [g.getAttribute('aria-label'), g.textContent]);
    expect(tipos.map(([nome]) => nome)).toEqual(['Ordinário: 3', 'PJES: 1']);
    expect(within(d.getByRole('group', { name: 'Ordinário: 3' })).getAllByRole('listitem').map((i) => i.textContent)).toEqual(['Expediente 1', 'Pronto 2', 'Saldo 1']);
    const motoristas = within(d.getByRole('list', { name: 'Motoristas' })).getAllByRole('listitem');
    expect(motoristas).toHaveLength(1);
    for (const t of ['CB CABO', 'CNH A, D', 'Pronto A', '08:00']) expect(motoristas[0]).toHaveTextContent(t);
    expect(d.getByText('1 afastado no dia')).toBeInTheDocument();
    expect(d.getByRole('link', { name: 'Abrir o Efetivo do dia' })).toHaveAttribute('href', `/efetivo-por-dia?data=${dia(3)}`);
  });

  it('no último dia do mês, o resumo avisa que a madrugada do dia 1º fica de fora; nos outros dias, não (6.143)', async () => {
    const aviso = 'A madrugada do dia 1º fica de fora: ela está no mês seguinte.';
    const { r } = await abrirNoDia(31, 'Quinta-feira, 31 de dezembro');
    expect(within(r).getByText(aviso)).toBeInTheDocument();
    await userEvent.click(within(r).getByRole('button', { name: 'Dia anterior' }));
    expect(within(await resumo('Quarta-feira, 30 de dezembro')).queryByText(aviso)).toBeNull();
  });

  it('clicar de novo no dia fecha e desmarca', async () => {
    await abrirNoDia();
    await userEvent.click(screen.getByRole('button', { name: 'Marcar o dia 3', hidden: true }));
    await fechou();
  });

  it('Esc fecha e desmarca, e o foco volta ao número do dia', async () => {
    await abrirNoDia();
    await userEvent.keyboard('{Escape}');
    await fechou();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Marcar o dia 3' })).toHaveFocus());
  });

  it('clicar fora fecha e desmarca', async () => {
    await abrirNoDia();
    await userEvent.click(screen.getByRole('heading', { name: 'Grade geral' }));
    await fechou();
  });

  it('clicar em outro dia troca o resumo e a coluna', async () => {
    await abrirNoDia();
    await userEvent.click(screen.getByRole('button', { name: 'Marcar o dia 4', hidden: true }));
    const r = await resumo('Sexta-feira, 4 de dezembro');
    expect(within(r).getByText(paragrafo('1 militar escalado'))).toBeInTheDocument();
    expect(marcados()).toEqual(new Set([dia(4)]));
  });

  it('as setas ‹ › e as teclas ← → trocam de dia com o resumo aberto', async () => {
    await abrirNoDia();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Próximo dia' }));
    await resumo('Sexta-feira, 4 de dezembro');
    await userEvent.keyboard('{ArrowRight}');
    const sabado = await resumo('Sábado, 5 de dezembro');
    expect(within(sabado).getByText(paragrafo('0 militares escalados'))).toBeInTheDocument();
    expect(marcados()).toEqual(new Set([dia(5)]));
    await userEvent.keyboard('{ArrowLeft}');
    await userEvent.click(within(await resumo('Sexta-feira, 4 de dezembro')).getByRole('button', { name: 'Dia anterior' }));
    await resumo();
    expect(marcados()).toEqual(new Set([dia(3)]));
  });

  it('não sai do mês: no último dia a seta da direita fica desligada, no primeiro a da esquerda (Review Focus 5)', async () => {
    const { r } = await abrirNoDia(31, 'Quinta-feira, 31 de dezembro');
    expect(within(r).getByRole('button', { name: 'Próximo dia' })).toBeDisabled();
    await userEvent.keyboard('{ArrowRight}');
    await resumo('Quinta-feira, 31 de dezembro');
    await userEvent.click(screen.getByRole('button', { name: 'Marcar o dia 1', hidden: true }));
    const primeiro = await resumo('Terça-feira, 1 de dezembro');
    expect(within(primeiro).getByRole('button', { name: 'Dia anterior' })).toBeDisabled();
    await userEvent.keyboard('{ArrowLeft}');
    await resumo('Terça-feira, 1 de dezembro');
  });

  // na conferência a 768 px o resumo virava para cima e cobria a legenda: a altura dele é a que cabe debaixo do número do dia
  it('fica debaixo do número do dia: a altura é a que cabe ali, com a rolagem por dentro', async () => {
    const original = HTMLElement.prototype.getBoundingClientRect;
    const medida = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-dia-do-resumo') ? ({ top: 360, bottom: 400, left: 0, right: 40, x: 0, y: 360, width: 40, height: 40 } as DOMRect) : original.call(this);
    });
    try {
      const { r } = await abrirNoDia();
      expect(r.style.maxHeight).toBe(`${window.innerHeight - 400 - 16}px`);
    } finally {
      medida.mockRestore();
    }
  });

  it('o resumo conta o que a Grade mostra: o grupo recolhido não conta', async () => {
    api();
    abrir('/grade?mes=2026-12');
    await userEvent.click(await screen.findByRole('button', { name: 'Recolher ADM' }));
    await userEvent.click(await botaoDoDia(3));
    expect(within(await resumo()).getByText(paragrafo('2 militares escalados'))).toBeInTheDocument();
  });

  it('o resumo conta o que a busca deixa à mostra', async () => {
    const { r } = await abrirNoDia(3, undefined, '/grade?mes=2026-12&busca=LIMA');
    expect(within(r).getByText(paragrafo('1 militar escalado'))).toBeInTheDocument();
    expect(within(r).queryByRole('list', { name: 'Motoristas' })).toBeNull();
  });

  it('o link leva ao Efetivo por dia na data', async () => {
    const { router, r } = await abrirNoDia();
    await userEvent.click(within(r).getByRole('link', { name: 'Abrir o Efetivo do dia' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/efetivo-por-dia'));
    expect(router.state.location.search).toMatchObject({ data: dia(3) });
  });

  it('o endereço com o dia, sem militar, abre a Grade com o dia marcado (o "Ver na Grade" do Painel do mês, 6.139)', async () => {
    api();
    abrir('/grade?mes=2026-12&dia=2026-12-03');
    await resumo();
    expect(marcados()).toEqual(new Set([dia(3)]));
  });

  it('no celular, abre como folha de baixo, com "Fechar"', async () => {
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('max-width'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    const { r } = await abrirNoDia();
    expect(r).toHaveAttribute('data-folha-de-baixo');
    expect(r).toHaveClass('bottom-0');
    await userEvent.click(within(r).getByRole('button', { name: 'Fechar o resumo do dia' }));
    await fechou();
  });
});
