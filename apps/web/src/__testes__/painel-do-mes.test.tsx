// 6.139: o Painel do mês no modo Serviços, pelo mockup aprovado (docs/telas/refatoracao/painel-do-mes). Dados fictícios.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { CHAVE_DO_MES } from '@/lib/mes-de-trabalho';
import { MODULOS, moduloDoEndereco, TELAS_DE_LEITURA } from '@/lib/modulos';
import { colunasDoModo, mediaDoMes } from '@/lib/painel-do-mes';
import { abrir } from './apoio';
import { apiDoPainel, dia, PAINEL, pedidosDoPainel, VAZIO } from './apoio-painel-do-mes';
import { fixarHoje } from './relogio-fixo';

fixarHoje(); // hoje fixo em dezembro de 2026

afterEach(() => localStorage.clear());

const abrirPainel = async (painel = PAINEL, caminho = '/painel-do-mes?mes=2026-12') => {
  const f = apiDoPainel(painel);
  const router = abrir(caminho);
  await screen.findByRole('heading', { level: 1, name: 'Painel do mês' });
  await waitFor(() => expect(document.querySelector('[data-leitura]')).not.toBeNull());
  return { f, router };
};
const frase = () => document.querySelector('[data-leitura]') as HTMLElement;
const colunas = () => [...document.querySelectorAll<HTMLButtonElement>('button.pm-col')];
const coluna = (d: number) => colunas()[d - 1]!;
const fatia = (d: number, item: string) => coluna(d).querySelector<HTMLElement>(`[data-item="${item}"]`)!;
const altura = (e: HTMLElement) => Number.parseFloat(e.style.height);
const item = (nome: string) => within(screen.getByRole('group', { name: 'Itens no gráfico' })).getByRole('button', { name: new RegExp(`^${nome}`) });
const media = () => document.querySelector('.pm-media')!.textContent;
const detalhe = () => screen.getByRole('region', { name: 'Detalhe do dia' });

describe('o menu', () => {
  it('"Painel do mês" é o primeiro item do segundo grupo do menu de escalas, e abre em unidade só de consulta', () => {
    const escalas = MODULOS.find((m) => m.id === 'escalas')!;
    expect(escalas.itens[1]![0]).toMatchObject({ nome: 'Painel do mês', para: '/painel-do-mes' });
    expect(escalas.itens[1]!.map((i) => i.nome)).toEqual(['Painel do mês', 'Voluntariado', 'Cotas']);
    expect(TELAS_DE_LEITURA.has('painel-do-mes')).toBe(true);
    expect(moduloDoEndereco('/painel-do-mes', {})?.id).toBe('escalas');
  });
});

describe('as contas do modo Serviços', () => {
  it('a média é o total dividido pelos dias; sem nada ligado, zero', () => {
    const ligados = new Set(['pronto', 'jes']);
    const c = colunasDoModo(PAINEL, 'servicos', ligados, 'horas');
    expect(c).toHaveLength(31);
    expect(c[11]!.valor).toBe(144);
    expect(mediaDoMes(c)).toBeCloseTo(2628 / 31);
    expect(mediaDoMes(colunasDoModo(PAINEL, 'servicos', new Set(), 'horas'))).toBe(0);
    expect(mediaDoMes(colunasDoModo(VAZIO, 'servicos', ligados, 'horas'))).toBe(0);
  });

  it('os militares do dia são os distintos entre os itens ligados', () => {
    const c = colunasDoModo(PAINEL, 'servicos', new Set(['expediente', 'sobreaviso']), 'horas');
    // o militar do Sobreaviso é um dos cinco do Expediente
    expect(c[0]!.militares).toBe(5);
  });
});

describe('o gráfico do modo Serviços', () => {
  it('traz a frase do mês, com os links do dia mais cheio e do mais vazio', async () => {
    await abrirPainel();
    expect(frase()).toHaveTextContent('Dezembro tem 2.628 h lançadas, 85 h por dia em média. O dia mais cheio é sáb 12 (144 h); o mais vazio, qui 24 (48 h).');
    await userEvent.click(within(frase()).getByRole('button', { name: 'sáb 12' }));
    expect(within(detalhe()).getByRole('heading')).toHaveTextContent('Sábado, 12 de dezembro');
  });

  it('tem uma coluna por dia, com a altura em horas e uma fatia por serviço na cor do cadastro', async () => {
    await abrirPainel();
    expect(colunas()).toHaveLength(31);
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 144 h');
    expect(altura(fatia(12, 'pronto'))).toBeGreaterThan(altura(fatia(24, 'pronto')));
    expect(altura(fatia(12, 'pronto')) / altura(fatia(12, 'jes'))).toBeCloseTo(2);
    expect(fatia(12, 'pronto').style.getPropertyValue('--c')).toBe('#2F8F5B');
    expect(fatia(12, 'jes').style.getPropertyValue('--c')).toBe('#6E56A8');
  });

  it('o Expediente e os "Não usa escala nem guarnição" começam desligados, depois de um traço', async () => {
    await abrirPainel();
    expect(item('Pronto')).toHaveAttribute('aria-pressed', 'true');
    expect(item('JES')).toHaveAttribute('aria-pressed', 'true');
    expect(item('Expediente')).toHaveAttribute('aria-pressed', 'false');
    expect(item('Sobreaviso')).toHaveAttribute('aria-pressed', 'false');
    expect(item('Sobreaviso')).toHaveAttribute('title', 'Não usa escala nem guarnição');
    expect(item('Expediente').previousElementSibling).toHaveClass('pm-sep');
    expect(altura(fatia(1, 'expediente'))).toBe(0);
    // o total do mês de cada item aparece ligado ou não
    expect(item('Pronto')).toHaveTextContent('2.232 h');
    expect(item('Sobreaviso')).toHaveTextContent('744 h');
  });

  it('ligar e desligar um item muda a coluna, a frase e a média', async () => {
    await abrirPainel();
    expect(media()).toBe('média 85 h');
    await userEvent.click(item('JES'));
    expect(altura(fatia(12, 'jes'))).toBe(0);
    expect(coluna(12)).toHaveAccessibleName('Sábado 12, 96 h');
    expect(media()).toBe('média 72 h');
    await userEvent.click(item('JES'));
    await userEvent.click(item('Sobreaviso'));
    expect(media()).toBe('média 109 h');
  });

  it('clicar numa coluna abre o detalhe do dia, com os atalhos; Esc, "Fechar" e clicar de novo fecham', async () => {
    await abrirPainel();
    await userEvent.click(coluna(12));
    expect(coluna(12)).toHaveAttribute('aria-pressed', 'true');
    const p = within(detalhe());
    expect(p.getByRole('heading')).toHaveTextContent('Sábado, 12 de dezembro');
    expect(p.getByRole('heading')).toHaveTextContent('das 08h às 08h do dia seguinte');
    expect(detalhe()).toHaveTextContent('144 h');
    expect(detalhe()).toHaveTextContent('12 militares');
    expect(detalhe()).toHaveTextContent('+59 h da média');
    expect(p.getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Pronto96 h · 8 militares', 'JES48 h · 4 militares']);
    expect(p.getByRole('link', { name: 'Ver na Grade' })).toHaveAttribute('href', `/grade?mes=2026-12&dia=${dia(12)}`);
    expect(p.getByRole('link', { name: 'Efetivo do dia' })).toHaveAttribute('href', `/efetivo-por-dia?data=${dia(12)}`);
    expect(p.queryByRole('link', { name: 'Cotas do mês' })).toBeNull();
    await userEvent.click(p.getByRole('button', { name: 'Próximo dia' }));
    expect(p.getByRole('heading')).toHaveTextContent('Domingo, 13 de dezembro');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Detalhe do dia' })).toBeNull();
    await userEvent.click(coluna(1));
    expect(within(detalhe()).getByRole('button', { name: 'Dia anterior' })).toBeDisabled();
    await userEvent.click(within(detalhe()).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('region', { name: 'Detalhe do dia' })).toBeNull();
    await userEvent.click(coluna(1));
    await userEvent.click(coluna(1));
    expect(screen.queryByRole('region', { name: 'Detalhe do dia' })).toBeNull();
  });

  it('o feriado dá o nome no detalhe', async () => {
    await abrirPainel();
    await userEvent.click(coluna(25));
    expect(within(detalhe()).getByRole('heading')).toHaveTextContent('Natal');
  });

  it('marca sábado, domingo e feriado no eixo e os explica no rodapé', async () => {
    await abrirPainel();
    const eixo = [...document.querySelectorAll('.pm-eixo-x .pm-dia')];
    expect(eixo).toHaveLength(31);
    expect(eixo[4]).toHaveClass('fds');
    expect(eixo[5]).toHaveClass('fds');
    expect(eixo[6]).not.toHaveClass('fds');
    expect(eixo[7]).toHaveClass('fer');
    expect(eixo[7]).toHaveAttribute('title', 'Nossa Senhora da Conceição');
    // o dia da semana tem a forma curta, para o gráfico estreito (com o detalhe aberto ou no tablet)
    expect(eixo[4]!.querySelector('.longo')).toHaveTextContent('sáb');
    expect(eixo[4]!.querySelector('.curto')).toHaveTextContent(/^s$/);
    expect(readFileSync(join(__dirname, '..', 'estilo-painel-do-mes.css'), 'utf8')).toContain('@container (max-width: 899px)');
    const rodape = document.querySelector('.pm-pe')!;
    expect(rodape).toHaveTextContent('média do mês');
    expect(rodape).toHaveTextContent('sábado e domingo');
    expect(rodape).toHaveTextContent('feriado: 8 (Nossa Senhora da Conceição) e 25 (Natal)');
    expect(rodape).toHaveTextContent('Dia de serviço: das 08h às 08h.');
  });

  it('marca o dia "mais cheio" e o "mais vazio"', async () => {
    await abrirPainel();
    expect(coluna(12)).toHaveClass('pico');
    expect(coluna(12)).toHaveTextContent('mais cheio');
    expect(coluna(24)).toHaveClass('vale');
    expect(coluna(24)).toHaveTextContent('mais vazio');
    expect(colunas().filter((c) => c.textContent!.includes('mais'))).toHaveLength(2);
  });

  it('o filtro de estado e "Unidades subordinadas" refazem o pedido', async () => {
    const { f } = await abrirPainel();
    expect(pedidosDoPainel(f)).toEqual(['/api/unidades/u-1sb/painel-do-mes/2026-12']);
    const estados = screen.getByRole('group', { name: 'Estado da escala' });
    await userEvent.click(within(estados).getByRole('button', { name: 'Rascunho' }));
    await waitFor(() => expect(pedidosDoPainel(f).at(-1)).toBe('/api/unidades/u-1sb/painel-do-mes/2026-12?estados=previa%2Cpublicada%2Cretificada'));
    await userEvent.click(screen.getByRole('button', { name: 'Unidades subordinadas' }));
    await waitFor(() => expect(pedidosDoPainel(f).at(-1)).toBe('/api/unidades/u-1sb/painel-do-mes/2026-12?abaixo=1&estados=previa%2Cpublicada%2Cretificada'));
    expect(screen.getByRole('button', { name: 'Unidades subordinadas' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('só oferece os estados que a pessoa pode ver', async () => {
    await abrirPainel({ ...PAINEL, estadosVisiveis: ['previa', 'publicada', 'retificada'] });
    const estados = within(screen.getByRole('group', { name: 'Estado da escala' }));
    expect(estados.getAllByRole('button').map((b) => b.textContent)).toEqual(['Prévia', 'Publicada', 'Retificada']);
  });

  it('o mês acompanha o da Grade: abre no mês lembrado, e trocar de mês o guarda', async () => {
    localStorage.setItem(CHAVE_DO_MES, '2026-12');
    const { f } = await abrirPainel(PAINEL, '/painel-do-mes');
    expect(pedidosDoPainel(f)[0]).toBe('/api/unidades/u-1sb/painel-do-mes/2026-12');
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    expect(localStorage.getItem(CHAVE_DO_MES)).toBe('2027-01');
  });

  it('o mês sem nada lançado mostra o gráfico vazio com a frase do mês vazio (Review Focus 4)', async () => {
    await abrirPainel(VAZIO);
    expect(frase()).toHaveTextContent('Nada lançado em dezembro no que está ligado.');
    expect(screen.getByText('Nada lançado neste mês')).toBeInTheDocument();
    expect(colunas()).toHaveLength(0);
  });

  it('com todos os itens desligados não há colunas, e a escolha volta igual depois de recarregar (Review Focus 5)', async () => {
    await abrirPainel();
    await userEvent.click(item('Pronto'));
    await userEvent.click(item('JES'));
    expect(frase()).toHaveTextContent('Nenhum item ligado. Ligue um na legenda para ver o mês.');
    expect(screen.getByText('Ligue um item na legenda')).toBeInTheDocument();
    expect(colunas()).toHaveLength(0);
    cleanup();
    await abrirPainel();
    expect(item('Pronto')).toHaveAttribute('aria-pressed', 'false');
    expect(item('JES')).toHaveAttribute('aria-pressed', 'false');
    expect(item('Expediente')).toHaveAttribute('aria-pressed', 'false');
    expect(colunas()).toHaveLength(0);
  });
});
