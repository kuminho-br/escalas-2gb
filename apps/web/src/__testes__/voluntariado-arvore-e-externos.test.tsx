import type { MilitarDoVoluntariado, VoluntariadoDoMes, VoluntariadoDoMilitar } from 'contratos';
import { somarMeses } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';

// 6.247: a lista do Voluntariado agrupada por seção, com os externos num bloco no fim, só para ver. Dados fictícios.
// O 2º GB (u-gb) com a 1ª SB (u-1sb) e a 2ª SB (u-2sb); o EXTERNO8 é da 8ª SB e foi puxado para as escalas da 1ª SB.
const MES = somarMeses(mesAtual(), 1);
const GB = { unidadeId: 'u-gb', sigla: '2º GB' };
const SB1 = { unidadeId: 'u-1sb', sigla: '1ª SB' };
const SB2 = { unidadeId: 'u-2sb', sigla: '2ª SB' };
const militar = (id: string, nomeGuerra: string, secao: MilitarDoVoluntariado['secao'], extra: Partial<MilitarDoVoluntariado> = {}): MilitarDoVoluntariado => ({
  militarId: id, posto: 'SD', nomeGuerra, matricula: `10003${id.slice(1)}-1`, equipe: 'Alfa', jornada: 'pronto', voluntarioPjes: true, lancado: false, dias: 0, peloMilitar: false, correcoes: 0, secao, ...extra,
});
const LISTA: VoluntariadoDoMes = {
  mes: MES,
  secoes: [SB1, GB, SB2],
  militares: [
    militar('m1', 'ALFA1', SB1),
    militar('m2', 'BRAVO2', SB2, { lancado: true, dias: 3 }),
    militar('m3', 'CHEFE3', GB),
    militar('m4', 'DELTA4', SB1, { lancado: true, dias: 1, peloMilitar: true }),
    militar('m9', 'EXTERNO9', { unidadeId: 'u-8sb', sigla: '8ª SB' }, { externo: { origem: '8ª SB' }, lancado: true, dias: 2 }),
  ],
};
const BLOCOS = [{ inicio: '00:00', fim: '12:00' }, { inicio: '12:00', fim: '24:00' }];
const doMilitar = (id: string, extra: Partial<VoluntariadoDoMilitar> = {}): VoluntariadoDoMilitar => ({
  militarId: id, mes: MES, faixas: [], doMesAnterior: [], blocos: BLOCOS, folgas: null, servicos: [], editavel: { de: `${MES}-01`, ate: `${MES}-31` }, podeEditar: true,
  motivoDaEdicao: 'Você pode editar: é da sua seção.', militar: { posto: 'Sd', nomeGuerra: 'FICTICIO', matricula: '000000-0', lotacao: '1ª SB' }, ...extra,
});
const api = (lista: VoluntariadoDoMes = LISTA) =>
  simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/voluntariado/${MES}`]: { status: 200, corpo: lista },
    ...Object.fromEntries(lista.militares.map((m) => [`GET /api/militares/${m.militarId}/voluntariado/${MES}`, { status: 200, corpo: doMilitar(m.militarId) }])),
  });
/** A lista da esquerda (o painel do militar tem as próprias regiões e títulos). */
const aLista = () => screen.getByLabelText('Buscar por nome ou matrícula').parentElement!;
const grupo = (nome: string) => screen.findByRole('region', { name: nome });

describe('a lista do Voluntariado por seção (6.247)', () => {
  it('um subtítulo por seção, na ordem de `secoes`; sem "Já lançados" nem "Faltam lançar"', async () => {
    api();
    abrir('/voluntariado');
    await grupo('1ª SB');
    const subtitulos = [...aLista().querySelectorAll('h2')].map((h) => h.textContent);
    expect(subtitulos).toEqual(['1ª SB', '2º GB', '2ª SB', 'De fora (só para ver)']);
    expect(screen.queryByRole('region', { name: 'Já lançados' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Faltam lançar' })).toBeNull();
    expect(within(await grupo('1ª SB')).getAllByRole('listitem').map((li) => li.textContent)).toEqual([expect.stringContaining('ALFA1'), expect.stringContaining('DELTA4')]);
    expect(within(await grupo('2º GB')).getByText('CHEFE3')).toBeInTheDocument();
  });

  it('"N dias" e "Preenchido pelo militar" continuam na linha', async () => {
    api();
    abrir('/voluntariado');
    expect((await grupo('2ª SB')).querySelector('li')).toHaveTextContent('3 dias');
    expect(within(await grupo('1ª SB')).getByText('DELTA4').closest('li')).toHaveTextContent('Preenchido pelo militar');
  });

  it('o bloco "De fora (só para ver)" vem no fim, com a origem e o cadeado, e não repete o externo nas seções', async () => {
    api();
    abrir('/voluntariado');
    const deFora = await grupo('De fora (só para ver)');
    const linha = within(deFora).getByText('EXTERNO9').closest('li')!;
    expect(linha).toHaveTextContent('8ª SB');
    expect(within(linha).getByRole('img', { name: 'Só para ver' })).toBeInTheDocument();
    expect(linha).not.toHaveTextContent('lançando');
    const regioes = [...aLista().querySelectorAll('section')].map((r) => r.getAttribute('aria-label'));
    expect(regioes[regioes.length - 1]).toBe('De fora (só para ver)');
    expect(screen.getAllByText('EXTERNO9')).toHaveLength(1);
    // os lotados não têm cadeado
    expect(within(await grupo('1ª SB')).queryByRole('img', { name: 'Só para ver' })).toBeNull();
  });

  it('abrir um externo mostra o painel só para ver: sem botão de marcar, com o aviso, mesmo que a conta pudesse editar', async () => {
    api();
    abrir('/voluntariado');
    await userEvent.click(within(await grupo('De fora (só para ver)')).getByRole('link', { name: /EXTERNO9/ }));
    const calendario = await screen.findByRole('group', { name: 'Calendário do voluntariado' });
    expect(within(calendario).queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('Só para ver: SD EXTERNO9 é da unidade 8ª SB.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salvar/ })).toBeNull();
    // o aberto na lista de fora não está "lançando"
    expect(within(await grupo('De fora (só para ver)')).queryByText('lançando')).toBeNull();
  });

  it('a busca filtra em todos os grupos e esconde o grupo que ficou vazio', async () => {
    api();
    abrir('/voluntariado');
    await grupo('1ª SB');
    await userEvent.type(screen.getByLabelText('Buscar por nome ou matrícula'), 'externo');
    expect(await grupo('De fora (só para ver)')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '1ª SB' })).toBeNull();
    expect(screen.queryByRole('region', { name: '2º GB' })).toBeNull();
    expect(screen.queryByRole('region', { name: '2ª SB' })).toBeNull();
    await userEvent.clear(screen.getByLabelText('Buscar por nome ou matrícula'));
    await userEvent.type(screen.getByLabelText('Buscar por nome ou matrícula'), 'chefe');
    expect(await grupo('2º GB')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'De fora (só para ver)' })).toBeNull();
    expect(screen.queryByRole('region', { name: '1ª SB' })).toBeNull();
  });

  it('no computador, quem já vem aberto é o primeiro que falta lançar na ordem da lista, e não o de fora', async () => {
    api();
    abrir('/voluntariado');
    expect(await screen.findByRole('heading', { name: 'SD ALFA1' })).toBeInTheDocument();
  });

  it('"Salvar e ir para o próximo" segue a ordem da lista na tela (por seção), e não a ordem alfabética da API', async () => {
    // na tela: 2º GB [BRAVO, ZULU] e depois 1ª SB [ALFA, CHARLIE]; a API manda por nome (ALFA, BRAVO, CHARLIE, ZULU)
    const lista: VoluntariadoDoMes = {
      mes: MES,
      secoes: [GB, SB1],
      militares: [militar('m1', 'ALFA', SB1), militar('m2', 'BRAVO', GB), militar('m3', 'CHARLIE', SB1), militar('m4', 'ZULU', GB)],
    };
    const f = api(lista);
    const antes = f.getMockImplementation()!;
    let gravado = false;
    f.mockImplementation(async (entrada, init) => {
      if (init?.method === 'PATCH') {
        gravado = true;
        return new Response(JSON.stringify(doMilitar('m2')), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (gravado && String(entrada).includes('/unidades/u-1sb/voluntariado/')) {
        return new Response(JSON.stringify({ ...lista, militares: lista.militares.map((m) => (m.militarId === 'm2' ? { ...m, lancado: true, dias: 1 } : m)) }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return antes(entrada, init);
    });
    const router = abrir('/voluntariado');
    await screen.findByRole('heading', { name: 'SD BRAVO' });
    await userEvent.click(within(screen.getByRole('group', { name: 'Calendário do voluntariado' })).getByRole('button', { name: 'Dia 5, 00h às 12h' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar e ir para o próximo' }));
    await responderConfirmacao('Alterar');
    await screen.findByRole('heading', { name: 'SD ZULU' });
    await waitFor(() => expect((router.state.location.search as { militar?: string }).militar).toBe('m4'));
  });
});
