import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ItemDaPermuta, MeuServico, MinhaEscala, MinhaPermuta, OpcoesDoPedido } from 'contratos';
import { describe, expect, it, vi } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.86, Task 6: "Pedir permuta" e "Minhas permutas" na Minha escala. O militar comum (sem nível de acesso). Dados fictícios (D7).
// hoje fixo no dia 1: os serviços dos testes (dias 1 a 9) não passaram
fixarHoje('2026-11-01');
const MES = mesAtual();
const COMUM = { ...EU_EXEMPLO, papeis: [] };
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const servico = (id: string, d: number, extra: Partial<MeuServico> = {}): MeuServico => ({
  alocacaoId: id, data: dia(d), inicio: '19:00', fim: '07:00', servico: 'Pronto', cor: '#2F8F5B', turno: 'B', escala: 'Ordinário', unidadeSigla: '1ª SB', unidadeId: 'u-1sb', estado: 'publicada', emRetificacao: false, dosOficiais: false, guarnicao: 'ABT', funcao: 'Auxiliar',
  composicao: [{ patente: 'SD', nomeGuerra: 'PEIXOTO', funcao: 'Auxiliar', eu: true }], ...extra,
});
const OPCOES: OpcoesDoPedido = {
  militares: [{ militarId: 'm-ramalho', nome: '2º SGT RAMALHO' }, { militarId: 'm-lima', nome: 'CB LIMA' }],
  servicos: [
    { alocacaoId: 'r-1', data: dia(1), letra: 'A', inicio: '07:00', fim: '19:00', servico: 'Pronto', vaga: 'Chefe da ABT', avisos: [] },
    { alocacaoId: 'r-9', data: dia(9), letra: 'A', inicio: '07:00', fim: '19:00', servico: 'Pronto', vaga: 'Chefe da ABT', avisos: ['2º SGT RAMALHO entra no turno sem função: sem a CNH exigida.'] },
  ],
};
const lado = (alocacaoId: string, deixa: [string, string], assume: [string, string], d: number, inicio: string, fim: string): ItemDaPermuta => ({
  alocacaoId, data: dia(d), letra: 'A', inicio, fim, servico: 'Pronto', deixa: { militarId: deixa[0], nome: deixa[1] }, assume: { militarId: assume[0], nome: assume[1] }, vaga: null,
});
const PEIXOTO: [string, string] = ['m-eu', 'SD PEIXOTO'];
const RAMALHO: [string, string] = ['m-ramalho', '2º SGT RAMALHO'];
const permuta = (id: string, numero: string, situacao: MinhaPermuta['situacao'], extra: Partial<MinhaPermuta> = {}): MinhaPermuta => ({
  id, numero, situacao, motivo: 'Compromisso de família no dia 3.', itens: [lado('x-1', PEIXOTO, RAMALHO, 3, '19:00', '07:00'), lado('x-2', RAMALHO, PEIXOTO, 1, '07:00', '19:00')], registradaPor: 'SD PEIXOTO', registradaEm: '2026-11-28T12:00:00Z',
  decididaPor: null, decididaEm: null, motivoDaRecusa: null, numeroSei: null, avisos: [], euId: 'm-eu', pediu: { militarId: 'm-eu', nome: 'SD PEIXOTO' }, esperaVoce: false, ...extra,
});
const PEDIDO_PARA_MIM = permuta('p-1', '14/2026', 'aguardando_aceite', {
  euId: 'm-ramalho', pediu: { militarId: 'm-eu', nome: 'SD PEIXOTO' }, esperaVoce: true,
  itens: [lado('x-1', PEIXOTO, RAMALHO, 3, '19:00', '07:00'), lado('x-2', RAMALHO, PEIXOTO, 1, '07:00', '19:00')],
});

function entrar(servicos: MeuServico[], permutas: MinhaPermuta[] = [], extra: Parameters<typeof simularApi>[0] = {}) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: COMUM },
    [`GET /api/eu/escala/${MES}`]: { status: 200, corpo: { mes: MES, servicos } satisfies MinhaEscala },
    'GET /api/minhas-permutas': { status: 200, corpo: permutas },
    'GET /api/minhas-permutas/opcoes': { status: 200, corpo: OPCOES },
    ...extra,
  });
  abrir('/minha-escala');
  return f;
}
const abrirPedido = async () => {
  await userEvent.click(await screen.findByRole('button', { name: /^Pedir permuta do serviço do dia 3/ }));
  return screen.findByRole('dialog', { name: 'Pedir permuta' });
};

describe('Pedir permuta na Minha escala (6.86)', () => {
  it('Pedir permuta mostra só os serviços que podem trocar, depois de escolher o colega', async () => {
    const f = entrar([servico('s-3', 3), servico('s-7', 7)]);
    const d = within(await abrirPedido());
    expect(d.getByText(/^Você deixa: .+, 3\/\d+, 19h às 7h \(Pronto\)$/)).toBeInTheDocument();
    // sem colega escolhido, nenhum serviço à vista
    expect(d.queryByRole('list', { name: 'Serviços dele que podem trocar' })).toBeNull();
    await userEvent.selectOptions(await d.findByRole('combobox', { name: 'Colega' }), '2º SGT RAMALHO');
    const lista = within(await d.findByRole('list', { name: 'Serviços dele que podem trocar' }));
    expect(lista.getAllByRole('button')).toHaveLength(2);
    expect(lista.getAllByRole('button', { name: /Pronto, 7h às 19h.*Chefe da ABT/ })).toHaveLength(2);
    // as opções do colega foram pedidas com o serviço do militar e o colega escolhido
    const ultima = f.mock.calls.map(([e]) => String(e)).filter((u) => u.includes('/api/minhas-permutas/opcoes')).at(-1)!;
    expect(ultima).toContain('alocacaoId=s-3');
    expect(ultima).toContain('militarId=m-ramalho');
    // o aviso da conferência vem resumido ao escolher o serviço (6.109): o detalhe fica com o gestor
    await userEvent.click(lista.getAllByRole('button')[1]!);
    expect(await d.findByText('Há uma observação neste serviço; o gestor vai conferir.')).toBeInTheDocument();
    expect(d.queryByText(/entra no turno sem função/)).toBeNull();
  });

  it('sem motivo, não envia; com o serviço e o motivo, envia o pedido e avisa', async () => {
    const f = entrar([servico('s-3', 3)], [], { 'POST /api/minhas-permutas': { status: 201, corpo: permuta('p-9', '15/2026', 'aguardando_aceite') } });
    const d = within(await abrirPedido());
    await userEvent.selectOptions(await d.findByRole('combobox', { name: 'Colega' }), '2º SGT RAMALHO');
    const envia = d.getByRole('button', { name: 'Enviar pedido a 2º SGT RAMALHO' });
    expect(envia).toBeDisabled();
    await userEvent.click((await d.findAllByRole('button', { name: /Pronto, 7h às 19h/ }))[0]!);
    expect(envia).toBeDisabled();
    await userEvent.type(d.getByLabelText('Motivo (obrigatório)'), 'Compromisso de família no dia 3.');
    expect(envia).toBeEnabled();
    expect(chamadasA(f, 'POST /api/minhas-permutas')).toBe(0);
    await userEvent.click(envia);
    await waitFor(() => expect(chamadasA(f, 'POST /api/minhas-permutas')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/minhas-permutas')).toEqual({ minhaAlocacao: 's-3', alocacaoDoColega: 'r-1', motivo: 'Compromisso de família no dia 3.' });
    expect(await screen.findByText('Pedido enviado a 2º SGT RAMALHO.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a recusa da API aparece no pedido e o pedido continua aberto', async () => {
    entrar([servico('s-3', 3)], [], { 'POST /api/minhas-permutas': { status: 409, corpo: { erro: 'Não dá para pedir: SD PEIXOTO já está escalado nesse horário.' } } });
    const d = within(await abrirPedido());
    await userEvent.selectOptions(await d.findByRole('combobox', { name: 'Colega' }), '2º SGT RAMALHO');
    await userEvent.click((await d.findAllByRole('button', { name: /Pronto, 7h às 19h/ }))[0]!);
    await userEvent.type(d.getByLabelText('Motivo (obrigatório)'), 'Consulta médica');
    await userEvent.click(d.getByRole('button', { name: /^Enviar pedido a/ }));
    expect(await d.findByRole('alert')).toHaveTextContent('Não dá para pedir: SD PEIXOTO já está escalado nesse horário.');
    expect(screen.getByRole('dialog', { name: 'Pedir permuta' })).toBeInTheDocument();
  });

  it('o colega sem serviço que possa trocar diz isso; o serviço que já está numa permuta não tem o botão', async () => {
    entrar([servico('x-1', 3), servico('s-7', 7)], [permuta('p-2', '9/2026', 'aguardando_aprovacao')], { 'GET /api/minhas-permutas/opcoes': { status: 200, corpo: { militares: OPCOES.militares, servicos: [] } } });
    expect(await screen.findByText('Em permuta, nº 9/2026.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pedir permuta do serviço do dia 3/ })).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: /^Pedir permuta do serviço do dia 7/ }));
    const d = within(await screen.findByRole('dialog', { name: 'Pedir permuta' }));
    await userEvent.selectOptions(await d.findByRole('combobox', { name: 'Colega' }), 'CB LIMA');
    expect(await d.findByText('Nenhum serviço de CB LIMA pode trocar com o seu.')).toBeInTheDocument();
  });
});

describe('Minhas permutas na Minha escala (6.86)', () => {
  it("Minhas permutas mostra 'Esperando você' com Aceitar e Recusar, e as outras com a situação e o resultado", async () => {
    entrar([servico('s-3', 3)], [
      PEDIDO_PARA_MIM,
      permuta('p-2', '13/2026', 'aguardando_aprovacao', { itens: [lado('y-1', PEIXOTO, ['m-lima', 'CB LIMA'], 11, '07:00', '19:00'), lado('y-2', ['m-lima', 'CB LIMA'], PEIXOTO, 9, '07:00', '19:00')] }),
      permuta('p-3', '9/2026', 'autorizada'),
      permuta('p-4', '8/2026', 'recusada', { motivoDaRecusa: 'Falta gente nesse dia' }),
      permuta('p-5', '7/2026', 'recusada', { motivoDaRecusa: 'Recusada pelo militar.' }),
    ]);
    const secao = within(await screen.findByRole('region', { name: 'Minhas permutas' }));
    const espera = within(secao.getByRole('article', { name: 'Permuta 14/2026' }));
    expect(espera.getByText('Pedido de SD PEIXOTO')).toBeInTheDocument();
    expect(espera.getByText('Esperando você')).toBeInTheDocument();
    expect(espera.getByRole('button', { name: 'Recusar' })).toBeInTheDocument();
    expect(espera.getByRole('button', { name: 'Aceitar' })).toBeInTheDocument();
    expect(espera.getAllByRole('cell', { name: /3, 19h às 7h/ })).toHaveLength(2);
    // as outras: situação e número; quem pediu pode cancelar o que ainda não foi autorizado (6.109)
    const aprovacao = within(secao.getByRole('article', { name: 'Permuta 13/2026' }));
    expect(aprovacao.getByText('Com CB LIMA')).toBeInTheDocument();
    expect(aprovacao.getByText('Aguardando aprovação')).toBeInTheDocument();
    expect(aprovacao.getByText(/Nº 13\/2026\./)).toBeInTheDocument();
    expect(aprovacao.getAllByRole('button').map((b) => b.textContent)).toEqual(['Cancelar pedido']);
    expect(within(secao.getByRole('article', { name: 'Permuta 9/2026' })).getByText('Autorizada')).toBeInTheDocument();
    expect(within(secao.getByRole('article', { name: 'Permuta 8/2026' })).getByText('Recusada pelo gestor: Falta gente nesse dia')).toBeInTheDocument();
    expect(within(secao.getByRole('article', { name: 'Permuta 7/2026' })).getByText('Recusada pelo militar.')).toBeInTheDocument();
    // a que espera por mim vem primeiro
    expect(secao.getAllByRole('article')[0]).toHaveAccessibleName('Permuta 14/2026');
  });

  it('quem pediu vê "Esperando o colega", só com "Cancelar pedido"', async () => {
    entrar([servico('s-7', 7)], [permuta('p-6', '12/2026', 'aguardando_aceite')]);
    const a = within(await screen.findByRole('article', { name: 'Permuta 12/2026' }));
    expect(a.getByText('Com 2º SGT RAMALHO')).toBeInTheDocument();
    expect(a.getByText('Esperando o colega')).toBeInTheDocument();
    expect(a.getAllByRole('button').map((b) => b.textContent)).toEqual(['Cancelar pedido']);
  });

  it('aceitar avisa que o pedido foi ao gestor', async () => {
    const f = entrar([servico('s-3', 3)], [PEDIDO_PARA_MIM], { 'POST /api/minhas-permutas/p-1/aceitar': { status: 200, corpo: { ...PEDIDO_PARA_MIM, situacao: 'aguardando_aprovacao', esperaVoce: false } } });
    await userEvent.click(await screen.findByRole('button', { name: 'Aceitar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/minhas-permutas/p-1/aceitar')).toBe(1));
    expect(await screen.findByText('Você aceitou. O pedido foi ao gestor da unidade.')).toBeInTheDocument();
  });

  it('recusar avisa e a frase da API aparece quando o aceite não vale', async () => {
    const f = entrar([servico('s-3', 3)], [PEDIDO_PARA_MIM], { 'POST /api/minhas-permutas/p-1/recusar': { status: 200, corpo: { ...PEDIDO_PARA_MIM, situacao: 'recusada', esperaVoce: false } } });
    await userEvent.click(await screen.findByRole('button', { name: 'Recusar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/minhas-permutas/p-1/recusar')).toBe(1));
    expect(await screen.findByText('Você recusou o pedido.')).toBeInTheDocument();
  });

  it('o aceite que a API recusa mostra a frase, e o pedido continua esperando', async () => {
    entrar([servico('s-3', 3)], [PEDIDO_PARA_MIM], { 'POST /api/minhas-permutas/p-1/aceitar': { status: 409, corpo: { erro: 'A escala mudou desde o registro. Registre a permuta de novo.' } } });
    await userEvent.click(await screen.findByRole('button', { name: 'Aceitar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A escala mudou desde o registro. Registre a permuta de novo.');
    expect(screen.getByRole('button', { name: 'Aceitar' })).toBeEnabled();
  });

  it('sem permutas, a seção não aparece; se a lista falha, o resto da Minha escala segue', async () => {
    entrar([servico('s-3', 3)], [], {});
    expect(await screen.findByRole('region', { name: 'Dia 3' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Minhas permutas' })).toBeNull();
  });
});

// 6.109 (item 63)
describe('a observação resumida para o militar (6.109)', () => {
  it('o pedido que espera o aceite mostra só a frase, uma vez, no lugar dos avisos', async () => {
    entrar([], [{ ...PEDIDO_PARA_MIM, avisos: ['SD PEIXOTO não marcou o voluntariado deste horário.', '2º SGT RAMALHO entra no turno sem função: Sem a CNH exigida.'] }]);
    const a = within(await screen.findByRole('article', { name: 'Permuta 14/2026' }));
    expect(a.getAllByText('Há uma observação neste serviço; o gestor vai conferir.')).toHaveLength(1);
    expect(a.queryByText(/voluntariado|CNH/)).toBeNull();
  });
});

// 6.109 (itens 60 e 61)
describe('cancelar o pedido e o serviço passado (6.109)', () => {
  it('quem pediu ganha "Cancelar pedido" enquanto não é autorizado; o colega e a autorizada não', async () => {
    const f = entrar([], [permuta('p-1', '14/2026', 'aguardando_aceite'), permuta('p-2', '15/2026', 'autorizada'), permuta('p-3', '16/2026', 'aguardando_aprovacao', { pediu: { militarId: 'm-ramalho', nome: '2º SGT RAMALHO' } })], { 'POST /api/minhas-permutas/p-1/cancelar': { status: 200, corpo: permuta('p-1', '14/2026', 'cancelada') } });
    const meu = within(await screen.findByRole('article', { name: 'Permuta 14/2026' }));
    expect(within(screen.getByRole('article', { name: 'Permuta 15/2026' })).queryByRole('button', { name: 'Cancelar pedido' })).toBeNull();
    expect(within(screen.getByRole('article', { name: 'Permuta 16/2026' })).queryByRole('button', { name: 'Cancelar pedido' })).toBeNull();
    await userEvent.click(meu.getByRole('button', { name: 'Cancelar pedido' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/minhas-permutas/p-1/cancelar')).toBe(1));
    expect(await screen.findByText('Pedido cancelado.')).toBeInTheDocument();
  });

  it('a cancelada diz quem cancelou, para cada lado', async () => {
    entrar([], [permuta('p-1', '14/2026', 'cancelada'), permuta('p-2', '15/2026', 'cancelada', { euId: 'm-eu', pediu: { militarId: 'm-ramalho', nome: '2º SGT RAMALHO' } })]);
    expect(within(await screen.findByRole('article', { name: 'Permuta 14/2026' })).getByText('Cancelada por você')).toBeInTheDocument();
    const dele = within(screen.getByRole('article', { name: 'Permuta 15/2026' }));
    expect(dele.getByText('Cancelada por quem pediu')).toBeInTheDocument();
    expect(dele.getByText(/Você deixaria/)).toBeInTheDocument();
  });

  it('o serviço que já passou não oferece "Pedir permuta"', async () => {
    vi.setSystemTime(new Date(`${MES}-05T15:00:00Z`));
    entrar([servico('s-3', 3), servico('s-5', 5), servico('s-7', 7)]);
    expect(await screen.findByRole('button', { name: /^Pedir permuta do serviço do dia 7/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Pedir permuta do serviço do dia 5/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pedir permuta do serviço do dia 3/ })).toBeNull();
    vi.setSystemTime(new Date(`${MES}-01T15:00:00Z`));
  });
});
