import { screen, waitFor, within } from '@testing-library/react';
import type { GestaoAVista, ListaDePublicacoes, ModuloEmEvidencia, ModulosDaInicial, MinhasMissoes } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { abrir, cartasProntas, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.183: a tela inicial, versão 5: as três colunas, o bloco com a arte e a borda, a foto da unidade, o módulo em evidência e a Gestão à vista embaixo. Nomes fictícios.
fixarHoje('2026-12-14');

const PUBLICACOES: ListaDePublicacoes = {
  publicacoes: [{ id: 'p1', endereco: 'publicacao-1', titulo: 'Publicação 1', resumo: 'Resumo 1', autor: { posto: '2º TEN', nomeGuerra: 'MARQUES' }, publicadaEm: '2026-12-01T13:00:00.000Z', temCapa: false, anexo: null, nova: false }],
  ondePublicar: [],
};
const MISSOES: MinhasMissoes = { abertas: [], cumpridas: [], podeCadastrar: false, cadastrei: false };
const VISTA: GestaoAVista = { perfil: 'gestao', titulo: 'Gestão à vista', aoLado: '1ª SB, agora', numeros: [{ valor: '3', legenda: 'vagas vazias', atencao: false }, { valor: '1', legenda: 'de serviço hoje', atencao: false }, { valor: '0', legenda: 'permutas aguardando', atencao: false }, { valor: '2', legenda: 'leram a instrução', atencao: false }] };
const evid = (modulo: ModuloEmEvidencia['modulo'], ate = '2026-12-20'): ModuloEmEvidencia => ({ id: `ev-${modulo}`, modulo, ate, postoPor: 'MAJ SILVA', daUnidade: { id: 'u-1sb', sigla: '1ª SB' }, podeTirar: false });
const arte = (): ModulosDaInicial['imagens'] => ['escalas', 'peculio', 'estrutura', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'instrucoes', 'quiz', 'configuracoes', 'laboratorio'].map((modulo) => ({ modulo, origem: 'arte', daUnidade: null, postaPor: null, postaEm: null }) as ModulosDaInicial['imagens'][number]);

function montar(modulos: Partial<ModulosDaInicial> = {}, extra: Parameters<typeof simularApi>[0] = {}) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/eu/acessos': { status: 200, corpo: { acessos: {} } },
    'GET /api/missoes': { status: 200, corpo: MISSOES },
    'GET /api/missoes/automaticas': { status: 200, corpo: [] },
    'GET /api/publicacoes': { status: 200, corpo: PUBLICACOES },
    'GET /api/inicio/gestao-a-vista': { status: 200, corpo: VISTA },
    'GET /api/inicio/modulos': { status: 200, corpo: { evidencias: [], imagens: arte(), ...modulos } },
    ...extra,
  });
  abrir('/');
  return f;
}
const prontas = async () => {
  await screen.findByRole('heading', { level: 1 });
  await cartasProntas();
  return screen.getByRole('navigation', { name: 'Módulos' });
};
const carta = (nav: HTMLElement, nome: RegExp) => within(nav).getByRole('link', { name: nome });
const menosMovimento = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }));
const antes = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('as três colunas (6.183)', () => {
  it('missões, módulos e publicações, nessa ordem (que é a do celular), e a Gestão à vista abaixo das três', async () => {
    montar();
    const nav = await prontas();
    const missoes = await screen.findByRole('region', { name: 'Missões' });
    const publicacoes = await screen.findByRole('region', { name: 'Publicações' });
    const vista = await screen.findByRole('region', { name: /Gestão à vista/ });
    expect(antes(missoes, nav)).toBe(true);
    expect(antes(nav, publicacoes)).toBe(true);
    expect(antes(publicacoes, vista)).toBe(true);
    expect(antes(missoes, vista)).toBe(true);
    // as colunas são filhas da mesma grade `.v5-colunas`, e a Gestão à vista não está dentro dela
    const colunas = nav.closest('.v5-colunas')!;
    expect(colunas).not.toBeNull();
    expect(colunas.contains(missoes)).toBe(true);
    expect(colunas.contains(publicacoes)).toBe(true);
    expect(colunas.contains(vista)).toBe(false);
    // a coluna das publicações é a que desce entre 720 e 1100 px (o CSS do mockup usa essa classe)
    expect(publicacoes.closest('.v5-pub')).not.toBeNull();
  });
});

describe('a grade das colunas quando uma falta (revisão final, 6.183)', () => {
  const colunas = async () => (await prontas()).closest('.v5-colunas')!;

  it('sem publicações (a unidade não tem e a pessoa não publica), a grade fica sem a coluna da direita: os módulos não deixam um buraco', async () => {
    montar({}, { 'GET /api/publicacoes': { status: 200, corpo: { publicacoes: [], ondePublicar: [] } } });
    const c = await colunas();
    await waitFor(() => expect(c).toHaveClass('v5-sem-publicacoes'));
    expect(c).not.toHaveClass('v5-sem-missoes');
    expect(c.querySelector('.v5-pub')).toBeNull();
  });

  it('sem missões (a consulta falhou), a grade fica sem a coluna da esquerda: os módulos não caem na coluna estreita', async () => {
    montar({}, { 'GET /api/missoes': { status: 500, corpo: { erro: 'falhou' } } });
    const c = await colunas();
    await waitFor(() => expect(c).toHaveClass('v5-sem-missoes'));
    expect(c).not.toHaveClass('v5-sem-publicacoes');
    expect(c.querySelector('[data-coluna-de-missoes]')).toBeNull();
  });

  it('com as duas, a grade é a de três colunas', async () => {
    montar();
    const c = await colunas();
    await screen.findByRole('region', { name: 'Publicações' });
    expect(c).not.toHaveClass('v5-sem-missoes');
    expect(c).not.toHaveClass('v5-sem-publicacoes');
  });
});

describe('o módulo em evidência (6.183)', () => {
  it('vem primeiro, grande, com o selo "Em evidência até 20/12", e o resto segue o uso (Review Focus 5)', async () => {
    montar({ evidencias: [evid('peculio', '2026-12-20')] });
    const nav = await prontas();
    const itens = within(nav).getAllByRole('listitem');
    expect(itens[0]).toHaveAttribute('data-carta', 'peculio');
    expect(itens[0]).toHaveClass('col-span-2', 'row-span-2');
    expect(itens[0]).toHaveAttribute('data-em-evidencia');
    expect(within(itens[0]!).getByText('Em evidência até 20/12')).toBeInTheDocument();
    // o primeiro do uso continua grande
    expect(itens[1]).toHaveClass('col-span-2', 'row-span-2');
    expect(itens.slice(1).some((li) => li.hasAttribute('data-em-evidencia'))).toBe(false);
    expect(within(nav).getAllByText(/Em evidência até/)).toHaveLength(1);
  });

  it('o dia do "até" aparece com dois dígitos', async () => {
    montar({ evidencias: [evid('peculio', '2026-12-05')] });
    const nav = await prontas();
    expect(within(nav).getByText('Em evidência até 05/12')).toBeInTheDocument();
  });

  it('com o fogo, o bloco tem os canvases das chamas e não leva a marca de calmo', async () => {
    montar({ evidencias: [evid('peculio')] });
    const nav = await prontas();
    const viva = carta(nav, /Pecúlio/);
    expect(viva.querySelectorAll('canvas')).toHaveLength(2);
    expect(viva).toHaveClass('evid');
    expect(viva).not.toHaveClass('calmo');
  });

  it('com menos movimento, o bloco em evidência fica aceso sem os canvases do fogo', async () => {
    menosMovimento();
    montar({ evidencias: [evid('peculio')] });
    const nav = await prontas();
    const calma = carta(nav, /Pecúlio/);
    expect(calma.querySelectorAll('canvas')).toHaveLength(0);
    expect(calma).toHaveClass('evid', 'calmo');
    expect(within(calma).getByText('Em evidência até 20/12')).toBeInTheDocument();
  });

  it('a foto da unidade aparece sob o véu; sem foto, a arte do módulo', async () => {
    const imagens = arte().map((i) => (i.modulo === 'minha-ficha' ? { ...i, origem: 'propria', daUnidade: { id: 'u-1sb', sigla: '1ª SB' }, postaPor: 'MAJ SILVA', postaEm: '2026-12-13T12:00:00.000Z' } : i)) as ModulosDaInicial['imagens'];
    montar({ imagens });
    const nav = await prontas();
    const comFoto = carta(nav, /Minha ficha/);
    const img = comFoto.querySelector('img')!;
    expect(img).toHaveAttribute('src', '/api/modulos/minha-ficha/imagem?unidade=u-1sb&v=2026-12-13T12%3A00%3A00.000Z');
    expect(comFoto.querySelector('.veu')).not.toBeNull();
    expect(comFoto.querySelector('svg.arte-do-modulo')).toBeNull();
    // o nome continua por cima
    expect(within(comFoto).getByText('Minha ficha')).toBeInTheDocument();
    // os outros ficam com a arte
    const semFoto = carta(nav, /Pecúlio/);
    expect(semFoto.querySelector('img')).toBeNull();
    expect(semFoto.querySelector('svg.arte-do-modulo')).not.toBeNull();
  });

  it('a foto do Laboratório também chega ao bloco dele (revisão final)', async () => {
    const imagens = arte().map((i) => (i.modulo === 'laboratorio' ? { ...i, origem: 'herdada', daUnidade: { id: 'u-gb', sigla: '2º GB' }, postaPor: 'CAP MOURA', postaEm: '2026-12-13T12:00:00.000Z' } : i)) as ModulosDaInicial['imagens'];
    montar({ imagens });
    const nav = await prontas();
    const lab = within(nav).getByRole('button', { name: /Laboratório/ });
    expect(lab.querySelector('img')).toHaveAttribute('src', '/api/modulos/laboratorio/imagem?unidade=u-1sb&v=2026-12-13T12%3A00%3A00.000Z');
    expect(lab.querySelector('.veu')).not.toBeNull();
  });

  it('o tom do módulo vem do `data-modulo` (o CSS do bloco guarda as cores)', async () => {
    montar();
    const nav = await prontas();
    expect(carta(nav, /Pecúlio/)).toHaveAttribute('data-modulo', 'peculio');
    expect(carta(nav, /Minha ficha/)).toHaveAttribute('data-modulo', 'minha-ficha');
  });

  it('Missões em evidência: o alto da coluna pega fogo, com o selo (e as Publicações não)', async () => {
    montar({ evidencias: [evid('missoes', '2026-12-18')] });
    await prontas();
    const missoes = await screen.findByRole('region', { name: 'Missões' });
    const invólucro = missoes.closest('[data-em-evidencia]')!;
    expect(invólucro).not.toBeNull();
    expect(invólucro.querySelectorAll('canvas')).toHaveLength(1);
    expect(within(missoes).getByText('Em evidência até 18/12')).toBeInTheDocument();
    const publicacoes = await screen.findByRole('region', { name: 'Publicações' });
    expect(publicacoes.closest('[data-em-evidencia]')).toBeNull();
    expect(within(publicacoes).queryByText(/Em evidência/)).toBeNull();
  });

  it('Publicações em evidência: o mesmo, na coluna delas; com menos movimento, acesa e sem canvas', async () => {
    menosMovimento();
    montar({ evidencias: [evid('publicacoes', '2026-12-17')] });
    await prontas();
    const publicacoes = await screen.findByRole('region', { name: 'Publicações' });
    const invólucro = publicacoes.closest('[data-em-evidencia]')!;
    expect(invólucro).not.toBeNull();
    expect(invólucro.querySelectorAll('canvas')).toHaveLength(0);
    expect(within(publicacoes).getByText('Em evidência até 17/12')).toBeInTheDocument();
    expect(invólucro).toHaveClass('calmo');
  });

  it('sem resposta dos módulos, a tela inicial segue com a arte do sistema e nada em evidência', async () => {
    montar({}, { 'GET /api/inicio/modulos': { status: 500, corpo: { erro: 'falhou' } } });
    const nav = await prontas();
    await waitFor(() => expect(carta(nav, /Pecúlio/).querySelector('svg.arte-do-modulo')).not.toBeNull());
    expect(screen.queryByText(/Em evidência/)).toBeNull();
  });
});

// 6.195: o que a tela inicial mostra dentro do Laboratório. O bloco do próprio Laboratório não aparece lá (6.59), e os módulos ficam com a arte do sistema e sem evidência (6.183)
describe('a tela inicial dentro do Laboratório (6.195)', () => {
  afterEach(() => {
    sairDoModo();
    sessionStorage.clear();
  });

  it('não tem o bloco do Laboratório nem consulta os módulos: mesmo com foto e evidência postas, os blocos ficam com a arte do sistema', async () => {
    const imagens = arte().map((i) => ({ ...i, origem: 'herdada', daUnidade: { id: 'u-gb', sigla: '2º GB' }, postaPor: 'CAP MOURA', postaEm: '2026-12-13T12:00:00.000Z' })) as ModulosDaInicial['imagens'];
    const postos = { status: 200, corpo: { evidencias: [evid('peculio')], imagens } };
    entrarNoModo();
    const f = montar({}, {
      '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/laboratorio/eu': { status: 200, corpo: { perfilId: 'p-gestor', nome: 'Gestor de teste', nivel: 'gestor' } },
      '/api/laboratorio/ferramentas': { status: 200, corpo: [] },
      'GET /api/inicio/modulos': postos,
      'GET /api/lab/inicio/modulos': postos,
    });
    const nav = await prontas();
    expect(document.querySelector('[data-colunas-do-laboratorio]')).not.toBeNull();
    expect(within(nav).queryByRole('button', { name: /Laboratório/ })).toBeNull();
    expect(carta(nav, /Pecúlio/).querySelector('svg.arte-do-modulo')).not.toBeNull();
    expect(nav.querySelector('img')).toBeNull();
    expect(screen.queryByText(/Em evidência/)).toBeNull();
    expect(f.mock.calls.map(([e]) => String(e)).filter((u) => u.includes('inicio/modulos'))).toEqual([]);
  });
});
