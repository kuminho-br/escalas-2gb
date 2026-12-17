import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Eu, EuDaApi } from '@/api/eu';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { cartasDaInicial } from '@/lib/cartas-da-inicial';
import { tituloDaAba } from '@/lib/titulo-da-aba';
import { abrir, EU_EXEMPLO, simularApi, SO_ESCALAS, cartasProntas } from './apoio';

// 6.102.1, Tarefa 4: o mosaico dos módulos. Nomes fictícios.
const COMUM: EuDaApi = { ...EU_EXEMPLO, papeis: [] };

const cartas = async (eu: EuDaApi = EU_EXEMPLO, extra: Record<string, unknown> = {}) => {
  simularApi({ '/api/eu': { status: 200, corpo: eu }, ...extra } as Parameters<typeof simularApi>[0]);
  abrir('/');
  await screen.findByRole('heading', { level: 1 });
  await cartasProntas();
  const nav = screen.getByRole('navigation', { name: 'Módulos' });
  const itens = within(nav).getAllByRole('listitem');
  return { nav, itens, nomes: itens.map((li) => li.querySelector('b')?.textContent) };
};
const tamanho = (li: HTMLElement) => (li.classList.contains('row-span-2') ? 'grande' : li.classList.contains('col-span-2') ? 'largo' : 'normal');

afterEach(() => {
  sairDoModo();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('os módulos em evidência no mosaico (6.183)', () => {
  const ids = (cs: ReturnType<typeof cartasDaInicial>) => cs.map((c) => (typeof c.modulo === 'string' ? c.modulo : c.modulo.id));
  const ev = (modulo: string, ate = '2026-12-20') => ({ modulo, ate }) as never;

  it('o módulo em evidência vem antes dos blocos do uso, grande, com o "até"; o primeiro do uso continua grande (Review Focus 5)', () => {
    const base = cartasDaInicial(EU_EXEMPLO as unknown as Eu, false, {});
    const cs = cartasDaInicial(EU_EXEMPLO as unknown as Eu, false, {}, null, [ev('peculio', '2026-12-20')]);
    expect(ids(cs)).toEqual(['peculio', ...ids(base).filter((i) => i !== 'peculio')]);
    expect(cs[0]).toMatchObject({ tamanho: 'grande', emEvidenciaAte: '2026-12-20' });
    // o resto segue a regra de hoje, sem a evidência: o primeiro grande, os dois seguintes largos
    expect(cs.slice(1, 4).map((c) => c.tamanho)).toEqual(['grande', 'largo', 'largo']);
    expect(cs.slice(1).every((c) => c.emEvidenciaAte === undefined)).toBe(true);
  });

  it('sem limite: vários em evidência, todos grandes e no alto, na ordem que o servidor mandou', () => {
    const cs = cartasDaInicial(EU_EXEMPLO as unknown as Eu, false, {}, null, [ev('configuracoes'), ev('peculio'), ev('estrutura')]);
    expect(cs.slice(0, 3).map((c) => [typeof c.modulo === 'string' ? c.modulo : c.modulo.id, c.tamanho])).toEqual([['configuracoes', 'grande'], ['peculio', 'grande'], ['estrutura', 'grande']]);
  });

  it('o módulo que a pessoa não vê não aparece em evidência; Missões e Publicações não têm bloco; no Laboratório, sem evidência', () => {
    const comum = { ...EU_EXEMPLO, papeis: [] } as unknown as Eu;
    expect(ids(cartasDaInicial(comum, false, {}, null, [ev('estrutura'), ev('missoes'), ev('publicacoes')]))).not.toContain('missoes');
    expect(ids(cartasDaInicial(comum, false, {}, null, [ev('estrutura')])).includes('estrutura')).toBe(false);
    const lab = cartasDaInicial(EU_EXEMPLO as unknown as Eu, true, {}, null, [ev('peculio')]);
    expect(lab.every((c) => c.emEvidenciaAte === undefined)).toBe(true);
  });

  it('com a enquete pendente, a regra de hoje vale: a enquete primeiro, depois a evidência, e a grande do uso vira larga', () => {
    const cs = cartasDaInicial(EU_EXEMPLO as unknown as Eu, false, {}, 'pendente', [ev('peculio')]);
    expect(ids(cs).slice(0, 2)).toEqual(['enquete', 'peculio']);
    expect(cs.slice(0, 5).map((c) => c.tamanho)).toEqual(['grande', 'grande', 'largo', 'largo', 'largo']);
  });
});

describe('o mosaico dos módulos (6.102.1)', () => {
  it('o escalante vê as cartas da função primeiro, a primeira grande e as duas seguintes largas', async () => {
    const { itens, nomes } = await cartas();
    expect(nomes).toEqual(['Confecção de escalas', 'Pecúlio Digital', 'Árvore hierárquica', 'Visualização de escalas', 'Meu voluntariado', 'Minha ficha', 'Instruções', 'Ocorrências', 'Configurações', 'Laboratório']);
    expect(itens.map(tamanho)).toEqual(['grande', 'largo', 'largo', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal']);
    expect(itens[0]).toHaveClass('col-span-2', 'row-span-2');
    // a grade (6.183): quatro colunas e, na tela inicial estreita (até 720 px), duas, sem buracos: o CSS do mockup, `.v5-mosaico`
    const lista = itens[0]!.parentElement!;
    expect(lista).toHaveClass('v5-mosaico');
  });

  it('o militar sem nível de acesso não vê a Árvore hierárquica e vê o Pecúlio Digital e o Meu voluntariado', async () => {
    const { nomes, itens } = await cartas(COMUM);
    expect(nomes).toEqual(['Visualização de escalas', 'Meu voluntariado', 'Minha ficha', 'Instruções', 'Ocorrências', 'Pecúlio Digital', 'Configurações', 'Laboratório']);
    expect(tamanho(itens[0]!)).toBe('grande');
  });

  it('um só Pecúlio: quem cuida dele entra pelo Pecúlio da unidade, com "Sua função" (6.113)', async () => {
    const { nav, itens } = await cartas();
    const carta = within(nav).getByRole('link', { name: /Pecúlio/ });
    expect(carta).toHaveAttribute('href', '/peculio');
    expect(carta).toHaveTextContent('Pecúlio Digital');
    expect(carta).toHaveTextContent('Contatos e dados dos militares');
    expect(itens.find((li) => li.contains(carta))).toHaveTextContent('Sua função');
  });

  it('quem não cuida do Pecúlio entra direto no Pecúlio Geral, sem a marca', async () => {
    const { nav } = await cartas(SO_ESCALAS);
    const carta = within(nav).getByRole('link', { name: /Pecúlio/ });
    expect(carta).toHaveAttribute('href', '/peculio/pesquisar');
    expect(carta).not.toHaveTextContent('Sua função');
    await userEvent.click(carta);
    expect(await screen.findByRole('heading', { level: 1, name: 'Pecúlio Geral' })).toBeInTheDocument();
  });

  it('Meu voluntariado é carta própria de todo militar, com o lembrete ou o que fazer (6.186.1)', async () => {
    const lembrando = await cartas({ ...EU_EXEMPLO, lembreteVoluntariado: '2027-01' });
    const carta = within(lembrando.nav).getByRole('link', { name: /Meu voluntariado/ });
    expect(carta).toHaveAttribute('href', '/meu-voluntariado');
    expect(carta).toHaveTextContent('Você ainda não marcou nada para janeiro');
    // o selo âmbar no alto do bloco (mockup do voluntariado)
    expect(within(carta).getByText('Lembrete')).toHaveClass('v5-lembra');
    expect(within(lembrando.nav).queryAllByText('Lembrete')).toHaveLength(1);
    expect(within(lembrando.nav).getByRole('link', { name: /Visualização de escalas/ })).toHaveTextContent('Sua escala e as da corporação');
    cleanup();
    const semLembrete = await cartas({ ...EU_EXEMPLO, lembreteVoluntariado: null });
    expect(within(semLembrete.nav).getByRole('link', { name: /Meu voluntariado/ })).toHaveTextContent('Marque os dias em que pode trabalhar');
    expect(within(semLembrete.nav).queryByText('Lembrete')).toBeNull();
  });

  it('a conta sem militar (o administrador de instalação) não tem a carta Meu voluntariado, e o resto continua', () => {
    const sem = { ...EU_EXEMPLO, militar: null, unidade: EU_EXEMPLO.unidades[0]!, soConsulta: false } as unknown as Eu;
    const ids = cartasDaInicial(sem, false).map((c) => (typeof c.modulo === 'string' ? c.modulo : c.modulo.id));
    expect(ids).not.toContain('meu-voluntariado');
    expect(ids).toContain('peculio');
    expect(cartasDaInicial({ ...sem, militar: EU_EXEMPLO.militar } as Eu, false).map((c) => (typeof c.modulo === 'string' ? c.modulo : c.modulo.id))).toContain('meu-voluntariado');
  });

  it('com os acessos somados, a carta do Pecúlio cresce, e nenhuma carta some', async () => {
    const { nomes, itens } = await cartas(EU_EXEMPLO, { 'GET /api/eu/acessos': { status: 200, corpo: { acessos: { peculio: 12 } } } });
    expect(nomes[0]).toBe('Pecúlio Digital');
    expect(tamanho(itens[0]!)).toBe('grande');
    expect([...nomes].sort()).toEqual([...['Confecção de escalas', 'Pecúlio Digital', 'Árvore hierárquica', 'Visualização de escalas', 'Meu voluntariado', 'Minha ficha', 'Instruções', 'Ocorrências', 'Configurações', 'Laboratório']].sort());
  });

  // 6.244.3: os Retornos viram item de dentro do Laboratório; a carta solta e a do Quiz saem
  it('o Laboratório é a última carta; nem para o administrador há carta dos Retornos nem do Quiz', async () => {
    const { nomes } = await cartas({ ...EU_EXEMPLO, papeis: [{ papel: 'administrador', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] });
    expect(nomes.at(-1)).toBe('Laboratório');
    expect(nomes).not.toContain('Retornos do Laboratório');
    expect(nomes).not.toContain('Quiz da instrução');
    expect(screen.queryByRole('link', { name: /Retornos do Laboratório/ })).toBeNull();
  });

  // 6.244.2: as Instruções e o quiz existem no espelho: no Laboratório as cartas aparecem; a do Laboratório e a dos Retornos, não
  it('no Laboratório não aparecem a carta do Laboratório nem a dos Retornos; as das Instruções e do quiz aparecem (6.244.2)', async () => {
    entrarNoModo();
    const { nomes } = await cartas(EU_EXEMPLO, { '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO } });
    expect(nomes).not.toContain('Laboratório');
    expect(nomes).not.toContain('Retornos do Laboratório');
    expect(nomes).toContain('Instruções');
  });

  it('"Sua função" só nas cartas da função', async () => {
    const { itens, nomes } = await cartas();
    expect(itens.filter((li) => within(li).queryByText('Sua função')).map((li) => li.querySelector('b')!.textContent)).toEqual(['Confecção de escalas', 'Pecúlio Digital', 'Árvore hierárquica']);
    expect(nomes).toHaveLength(10);
  });

  it('a carta com foco mostra o anel por dentro (o chanfro cortaria o contorno)', async () => {
    const { nav } = await cartas();
    const carta = within(nav).getByRole('link', { name: /Minha ficha/ });
    expect(carta.className).toMatch(/(^| )group( |$)/);
    const anel = carta.querySelector('[data-anel-interno]')!;
    expect(anel).not.toBeNull();
    expect(anel.className).toMatch(/anel-chanfrado/);
    expect(anel.className).toMatch(/bg-limao/);
    expect(anel.className).toMatch(/group-focus-visible:block/);
    // 6.183: a borda (o anel e o fio de luz) e a arte do módulo, no lugar da foto do quartel
    expect(carta.querySelector('.anel')).not.toBeNull();
    expect(carta.querySelector('.luz')).not.toBeNull();
    for (const nome of [/Confecção de escalas/, /Pecúlio Digital/, /Minha ficha/]) {
      const c = within(nav).getByRole('link', { name: nome });
      expect(c.querySelector('svg.arte-do-modulo')).not.toBeNull();
      expect(c.querySelector('img')).toBeNull();
    }
  });

  it('o nome em duas linhas cabe na carta pequena do celular: a entrelinha apertada vale', async () => {
    const { nav } = await cartas();
    expect(within(nav).getByText('Visualização de escalas').className.split(' ')).toEqual(expect.arrayContaining(['text-nome', 'leading-5']));
  });

  it('a aba e o título dizem "Árvore hierárquica" e "Pecúlio Geral"', async () => {
    expect(tituloDaAba('/estrutura')).toMatch(/^Árvore hierárquica · /);
    expect(tituloDaAba('/peculio/pesquisar')).toMatch(/^Pecúlio Geral · /);
    expect(tituloDaAba('/consulta')).toMatch(/^Pecúlio Geral · /);
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
    abrir('/estrutura');
    expect(await screen.findByRole('heading', { level: 1, name: 'Árvore hierárquica' })).toBeInTheDocument();
  });

  it('a carta das Instruções mantém a marca para ler e o contorno do adjunto', async () => {
    const minhas = { vigentes: [], proximas: [], naoLidas: 2, registrarHoje: { unidadeId: 'u-1sb', data: '2026-12-02', enviado: false } };
    simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, '/api/minhas-instrucoes': { status: 200, corpo: minhas } });
    abrir('/');
    const carta = await screen.findByRole('link', { name: /Instruções/ });
    await waitFor(() => expect(carta).toHaveAttribute('data-acao'));
    expect(within(carta).getByLabelText('2 para ler')).toBeInTheDocument();
    expect(carta.querySelector('[data-destaque]')).not.toBeNull();
    expect(carta.querySelector('svg.arte-do-modulo')).not.toBeNull();
  });
});
