import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NumerosDoTrafego, TrafegoDoBanco } from 'contratos';
import { afterEach, describe, expect, it } from 'vitest';
import { formatarBytes } from '@/lib/trafego';
import { hoje, somarDias } from '@/lib/meses';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.214: a tela "Tráfego do banco", só do administrador, em Configurações. Dados fictícios; nenhuma rota com número de militar.
const MB = 1024 * 1024;
const ADMIN = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador' as const, unidadeId: 'raiz', unidadeSigla: 'CBMPE' }], unidades: [{ id: 'raiz', sigla: 'CBMPE', caminho: ['CBMPE'], nivel: 0, tipo: 'corporacao', maeId: null }, ...EU_EXEMPLO.unidades] };
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'raiz', unidadeSigla: 'CBMPE' }] };
const zero: NumerosDoTrafego = { chamadas: 0, consultas: 0, linhas: 0, bytesLidos: 0, bytesEnviados: 0 };
const dia = (n: number, extra: Partial<NumerosDoTrafego> = {}) => ({ dia: somarDias(hoje(), n), ...zero, ...extra });
const resposta = (rotas: TrafegoDoBanco['rotas'], extra: Partial<TrafegoDoBanco> = {}): TrafegoDoBanco => ({
  dias: 1,
  desde: hoje(),
  ate: hoje(),
  total: rotas.reduce((t, r) => ({ chamadas: t.chamadas + r.chamadas, consultas: t.consultas + r.consultas, linhas: t.linhas + r.linhas, bytesLidos: t.bytesLidos + r.bytesLidos, bytesEnviados: t.bytesEnviados + r.bytesEnviados }), zero),
  rotas,
  semana: [-6, -5, -4, -3, -2, -1, 0].map((n) => dia(n, n === 0 ? { bytesLidos: 310 * MB, chamadas: 1200 } : n === -1 ? { bytesLidos: 100 * MB, chamadas: 500 } : {})),
  ...extra,
});
const GRADE = { rota: '/api/unidades/:u/grade/:mes', metodo: 'GET', chamadas: 1200, consultas: 6000, linhas: 90_000, bytesLidos: 310 * MB, bytesEnviados: 12 * MB };
const ESCALAS = { rota: '/api/escalas/:id/mes/:mes', metodo: 'GET', chamadas: 40, consultas: 400, linhas: 2000, bytesLidos: 31 * MB, bytesEnviados: 2 * MB };
const POST = { rota: '/api/escalas/:id/alocacoes', metodo: 'POST', chamadas: 3, consultas: 30, linhas: 30, bytesLidos: 1024, bytesEnviados: 300 };

function api(eu: typeof EU_EXEMPLO, corpo: TrafegoDoBanco | 'erro' = resposta([GRADE, ESCALAS, POST])) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/postos': { status: 200, corpo: [] },
    'GET /api/administracao/trafego': corpo === 'erro' ? { status: 403, corpo: { erro: 'Só o administrador do sistema vê o tráfego do banco.' } } : { status: 200, corpo },
  });
}
const buscas = (f: ReturnType<typeof api>) => f.mock.calls.map(([e]) => new URL(typeof e === 'string' ? e : e instanceof URL ? e.href : e.url, 'http://localhost')).filter((u) => u.pathname === '/api/administracao/trafego').map((u) => u.search);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('formatarBytes', () => {
  it('escolhe a unidade e usa a vírgula', () => {
    expect(formatarBytes(0)).toBe('0 B');
    expect(formatarBytes(900)).toBe('900 B');
    expect(formatarBytes(1536)).toBe('1,5 KB');
    expect(formatarBytes(310 * MB)).toBe('310 MB');
    expect(formatarBytes(1.2 * 1024 * MB)).toBe('1,2 GB');
    expect(formatarBytes(31.46 * MB)).toBe('31,5 MB');
  });
});

describe('a tela Tráfego do banco', () => {
  it('só o administrador vê a seção no menu das Configurações', async () => {
    api(GESTOR);
    abrir('/configuracoes');
    await screen.findAllByRole('tab');
    expect(screen.queryByRole('tab', { name: 'Tráfego do banco' })).toBeNull();
    cleanup();
    api(ADMIN);
    abrir('/configuracoes');
    expect(await screen.findByRole('tab', { name: 'Tráfego do banco' })).toBeInTheDocument();
  });

  it('o endereço da seção, para quem não é administrador, abre as preferências', async () => {
    api(GESTOR);
    abrir('/configuracoes?aba=trafego');
    expect(await screen.findByRole('radiogroup', { name: 'Animação de entrada' })).toBeInTheDocument();
  });

  it('mostra o dia: as rotas da que mais leu para a que menos leu, com chamadas, tamanho e a rota sem números', async () => {
    const f = api(ADMIN);
    abrir('/configuracoes?aba=trafego');
    const tabela = await screen.findByRole('table', { name: 'Rotas que mais leram do banco' });
    const linhas = within(tabela).getAllByRole('row').slice(1);
    expect(linhas.map((l) => within(l).getAllByRole('cell')[0]!.textContent)).toEqual(['/api/unidades/:u/grade/:mes', '/api/escalas/:id/mes/:mes', 'POST /api/escalas/:id/alocacoes']);
    const grade = within(linhas[0]!);
    expect(grade.getByText('1.200')).toBeInTheDocument();
    expect(grade.getByText('310 MB')).toBeInTheDocument();
    expect(buscas(f)[0]).toBe('?dias=1');
  });

  it('o resumo do período e o da semana aparecem lado a lado', async () => {
    api(ADMIN);
    abrir('/configuracoes?aba=trafego');
    const resumo = await screen.findByRole('group', { name: 'Resumo do período' });
    expect(within(resumo).getByText('Lido do banco')).toBeInTheDocument();
    expect(within(resumo).getAllByText('341 MB').length).toBeGreaterThan(0);
    const semana = screen.getByRole('list', { name: 'Lido do banco por dia, nos 7 dias até o fim do período' });
    expect(within(semana).getAllByRole('listitem')).toHaveLength(7);
    expect(within(semana).getByText('310 MB')).toBeInTheDocument();
    expect(within(semana).getByText('100 MB')).toBeInTheDocument();
  });

  it('"Ontem" e "7 dias" pedem o período certo', async () => {
    const f = api(ADMIN);
    abrir('/configuracoes?aba=trafego');
    await screen.findByRole('table', { name: 'Rotas que mais leram do banco' });
    await userEvent.click(screen.getByRole('radio', { name: 'Ontem' }));
    await screen.findByRole('table', { name: 'Rotas que mais leram do banco' });
    await userEvent.click(screen.getByRole('radio', { name: '7 dias' }));
    await screen.findByRole('table', { name: 'Rotas que mais leram do banco' });
    const ontem = somarDias(hoje(), -1);
    expect(buscas(f)).toEqual(['?dias=1', `?dias=1&ate=${ontem}`, '?dias=7']);
  });

  it('sem medição no período, diz isso, e não mostra uma tabela vazia', async () => {
    api(ADMIN, resposta([]));
    abrir('/configuracoes?aba=trafego');
    expect(await screen.findByText('Ainda não há medição neste período.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('mostra as 30 primeiras e o botão leva às demais', async () => {
    const muitas = Array.from({ length: 35 }, (_, i) => ({ ...ESCALAS, rota: `/api/rota-${String(i).padStart(2, '0')}`, bytesLidos: (100 - i) * 1024 }));
    api(ADMIN, resposta(muitas));
    abrir('/configuracoes?aba=trafego');
    const tabela = await screen.findByRole('table', { name: 'Rotas que mais leram do banco' });
    expect(within(tabela).getAllByRole('row')).toHaveLength(31);
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar as 35 rotas' }));
    expect(within(screen.getByRole('table', { name: 'Rotas que mais leram do banco' })).getAllByRole('row')).toHaveLength(36);
  });

  it('a recusa do servidor aparece com a frase dele', async () => {
    api(ADMIN, 'erro');
    abrir('/configuracoes?aba=trafego');
    expect(await screen.findByRole('alert')).toHaveTextContent('Só o administrador do sistema vê o tráfego do banco.');
  });
});
