// 6.140.1: a aba Permutas, a confirmação do aceite e o aviso da tela inicial, pelo mockup aprovado. Dados fictícios.
import { MOTIVO_DA_RECUSA_DO_COLEGA, type MinhaPermuta } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, simularApi } from './apoio';
import { apiDaMinhaEscala, COMUM, ESPERANDO, permuta, SERVICOS } from './apoio-minha-escala';
import { fixarHoje } from './relogio-fixo';

fixarHoje('2026-12-08');

const abrirPermutas = async () => {
  const router = abrir('/minha-escala?mes=2026-12&aba=permutas');
  await screen.findByRole('tablist');
  return router;
};
const secao = async (nome: string) => within(await screen.findByRole('region', { name: nome }));
const cartao = async (nome: string) => within(await screen.findByRole('article', { name: nome }));
const aba = () => screen.getByRole('tab', { name: /^Permutas/ });
const ACEITAR = 'POST /api/minhas-permutas/p-1/aceitar';
const RECUSAR = 'POST /api/minhas-permutas/p-1/recusar';
const aceita = { ...ESPERANDO, situacao: 'aguardando_aprovacao' as const, esperaVoce: false };

describe('a aba Permutas', () => {
  it('a faixa e a aba Permutas contam o que espera o militar, em qualquer mês', async () => {
    const deOutroMes = { ...ESPERANDO, id: 'p-7', numero: '3/2027', itens: ESPERANDO.itens.map((i) => ({ ...i, data: i.data.replace('2026-12', '2027-01') })) as MinhaPermuta['itens'] };
    apiDaMinhaEscala(SERVICOS, [ESPERANDO, deOutroMes]);
    abrir('/minha-escala?mes=2026-12');
    expect(await screen.findByRole('status')).toHaveTextContent('2 permutas esperam o seu aceite');
    expect(aba()).toHaveTextContent('Permutas2');
    await userEvent.click(aba());
    expect((await secao('Esperando você')).getAllByRole('article')).toHaveLength(2);
  });

  it('o pedido em duas pontas, com o motivo de quem pediu e a observação resumida', async () => {
    apiDaMinhaEscala(SERVICOS, [{ ...ESPERANDO, avisos: ['SD ANDRADE não marcou o voluntariado deste horário.'] }]);
    await abrirPermutas();
    const c = await cartao('Pedido de 3º SGT VIEIRA');
    expect(c.getByText('Esperando você')).toBeInTheDocument();
    expect(c.getByText('Você deixa').parentElement).toHaveTextContent('Você deixater 15, Pronto 8h às 20hSocorrista da ABT');
    expect(c.getByText('Você assume').parentElement).toHaveTextContent('Você assumequi 17, Pronto 8h às 20hChefe da ABT');
    expect(c.getByText('Motivo de 3º SGT VIEIRA:').parentElement).toHaveTextContent('Motivo de 3º SGT VIEIRA: Consulta médica da minha filha.');
    expect(c.getByText('Aceito, o pedido vai ao gestor da unidade, que autoriza ou recusa.')).toBeInTheDocument();
    expect(c.getByText('Há uma observação neste serviço; o gestor vai conferir.')).toBeInTheDocument();
    expect(c.queryByText(/voluntariado/)).toBeNull();
    expect(c.getByRole('button', { name: 'Recusar' })).toBeInTheDocument();
  });

  it('"Aceitar" abre "Confirmar o aceite?" com as duas pontas, e só a confirmação aceita', async () => {
    const f = apiDaMinhaEscala(SERVICOS, [ESPERANDO], { [ACEITAR]: { status: 200, corpo: aceita } });
    await abrirPermutas();
    const c = await cartao('Pedido de 3º SGT VIEIRA');
    await userEvent.click(c.getByRole('button', { name: 'Aceitar' }));
    const confirma = within(c.getByRole('group', { name: 'Confirmar o aceite' }));
    expect(confirma.getByText('Confirmar o aceite?')).toBeInTheDocument();
    expect(confirma.getByText('Você deixa ter 15, Pronto 8h às 20h e assume qui 17, Pronto 8h às 20h. Confirmado, o pedido vai ao gestor da unidade, e só ele desfaz.')).toBeInTheDocument();
    expect(chamadasA(f, ACEITAR)).toBe(0);
    await userEvent.click(confirma.getByRole('button', { name: 'Confirmar o aceite' }));
    await waitFor(() => expect(chamadasA(f, ACEITAR)).toBe(1));
    expect(await c.findByText('Você aceitou. O pedido foi ao gestor da unidade.')).toBeInTheDocument();
    expect(c.queryByRole('button', { name: 'Aceitar' })).toBeNull();
    expect(c.queryByText('Esperando você')).toBeNull();
  });

  it('fechar a confirmação, por "Voltar" ou pela tecla Esc, não muda nada (Review Focus 3)', async () => {
    const f = apiDaMinhaEscala(SERVICOS, [ESPERANDO]);
    await abrirPermutas();
    const c = await cartao('Pedido de 3º SGT VIEIRA');
    await userEvent.click(c.getByRole('button', { name: 'Aceitar' }));
    await userEvent.click(c.getByRole('button', { name: 'Voltar' }));
    expect(c.queryByRole('group', { name: 'Confirmar o aceite' })).toBeNull();
    await userEvent.click(c.getByRole('button', { name: 'Aceitar' }));
    await userEvent.keyboard('{Escape}');
    expect(c.queryByRole('group', { name: 'Confirmar o aceite' })).toBeNull();
    expect(c.getByText('Esperando você')).toBeInTheDocument();
    expect(f.mock.calls.filter(([url, init]) => String(url).includes('permutas') && (init as RequestInit | undefined)?.method === 'POST')).toEqual([]);
  });

  it('recusar não pede confirmação e diz que o militar foi avisado', async () => {
    const f = apiDaMinhaEscala(SERVICOS, [ESPERANDO], { [RECUSAR]: { status: 200, corpo: { ...ESPERANDO, situacao: 'recusada', esperaVoce: false } } });
    await abrirPermutas();
    const c = await cartao('Pedido de 3º SGT VIEIRA');
    await userEvent.click(c.getByRole('button', { name: 'Recusar' }));
    await waitFor(() => expect(chamadasA(f, RECUSAR)).toBe(1));
    expect(await c.findByText('Você recusou. 3º SGT VIEIRA foi avisado.')).toBeInTheDocument();
  });

  it('o aceite que a API recusa mostra a frase, e o pedido continua esperando', async () => {
    apiDaMinhaEscala(SERVICOS, [ESPERANDO], { [ACEITAR]: { status: 409, corpo: { erro: 'A escala mudou desde o registro. Registre a permuta de novo.' } } });
    await abrirPermutas();
    const c = await cartao('Pedido de 3º SGT VIEIRA');
    await userEvent.click(c.getByRole('button', { name: 'Aceitar' }));
    await userEvent.click(c.getByRole('button', { name: 'Confirmar o aceite' }));
    expect(await c.findByRole('alert')).toHaveTextContent('A escala mudou desde o registro. Registre a permuta de novo.');
    expect(c.getByRole('button', { name: 'Aceitar' })).toBeEnabled();
  });

  it('as suas permutas: a situação em palavras, o motivo, "deixaria" no que não valeu e o porquê da recusa', async () => {
    apiDaMinhaEscala(SERVICOS, [
      permuta('p-2', '11/2026', 'aguardando_aceite', ['s3', 9], ['d10', 10]),
      permuta('p-3', '12/2026', 'aguardando_aprovacao', ['s4', 12], ['d18', 18]),
      permuta('p-4', '13/2026', 'autorizada', ['s5', 15], ['d19', 19]),
      permuta('p-5', '14/2026', 'recusada', ['s6', 19], ['d20', 20], undefined, { motivoDaRecusa: MOTIVO_DA_RECUSA_DO_COLEGA }),
      permuta('p-6', '15/2026', 'recusada', ['s6', 19], ['d21', 21], undefined, { motivoDaRecusa: 'Falta gente nesse dia' }),
      permuta('p-7', '16/2026', 'cancelada', ['s6', 19], ['d22', 22]),
    ]);
    await abrirPermutas();
    const minhas = await secao('Suas permutas e ofertas');
    expect(minhas.getAllByRole('article')).toHaveLength(6);
    const um = await cartao('Permuta 11/2026');
    expect(um.getByText('Com 3º SGT VIEIRA')).toBeInTheDocument();
    expect(um.getByText('nº 11/2026')).toBeInTheDocument();
    expect(um.getByText('Aguardando 3º SGT VIEIRA')).toBeInTheDocument();
    expect(um.getByText('Seu motivo:')).toBeInTheDocument();
    expect(um.getByText('Você deixa')).toBeInTheDocument();
    expect((await cartao('Permuta 12/2026')).getByText('Aguardando o gestor')).toBeInTheDocument();
    const autorizada = await cartao('Permuta 13/2026');
    expect(autorizada.getByText('Autorizada')).toBeInTheDocument();
    expect(autorizada.queryByRole('button')).toBeNull();
    const recusada = await cartao('Permuta 14/2026');
    expect(recusada.getByText('Recusada')).toBeInTheDocument();
    expect(recusada.getByText('Você deixaria')).toBeInTheDocument();
    expect(recusada.getByText('Você assumiria')).toBeInTheDocument();
    expect(recusada.getByText('3º SGT VIEIRA recusou.')).toBeInTheDocument();
    expect((await cartao('Permuta 15/2026')).getByText('Recusada pelo gestor: Falta gente nesse dia')).toBeInTheDocument();
    expect((await cartao('Permuta 16/2026')).getByText('Cancelada por você')).toBeInTheDocument();
    expect((await secao('Esperando você')).getByText('Nenhum pedido espera o seu aceite.')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/colega/i);
  });

  it('quem pediu cancela enquanto não é autorizada; quem aceitou não, e vê o motivo de quem pediu', async () => {
    const doOutro = permuta('p-3', '16/2026', 'aguardando_aprovacao', ['s4', 12], ['d18', 18], undefined, { pediu: { militarId: 'm-vieira', nome: '3º SGT VIEIRA' } });
    const f = apiDaMinhaEscala(SERVICOS, [permuta('p-2', '14/2026', 'aguardando_aceite', ['s3', 9], ['d10', 10]), doOutro], {
      'POST /api/minhas-permutas/p-2/cancelar': { status: 200, corpo: permuta('p-2', '14/2026', 'cancelada', ['s3', 9], ['d10', 10]) },
    });
    await abrirPermutas();
    const dele = await cartao('Permuta 16/2026');
    expect(dele.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull();
    expect(dele.getByText('Motivo de 3º SGT VIEIRA:')).toBeInTheDocument();
    await userEvent.click((await cartao('Permuta 14/2026')).getByRole('button', { name: 'Cancelar pedido' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/minhas-permutas/p-2/cancelar')).toBe(1));
  });

  it('a cancelada por quem pediu diz isso ao outro, em "deixaria"', async () => {
    apiDaMinhaEscala(SERVICOS, [permuta('p-2', '15/2026', 'cancelada', ['s3', 9], ['d10', 10], undefined, { pediu: { militarId: 'm-vieira', nome: '3º SGT VIEIRA' } })]);
    await abrirPermutas();
    const c = await cartao('Permuta 15/2026');
    expect(c.getByText('Cancelada por quem pediu')).toBeInTheDocument();
    expect(c.getByText('Você deixaria')).toBeInTheDocument();
  });

  it('se a lista de permutas falha, os serviços seguem na tela, com um aviso curto', async () => {
    apiDaMinhaEscala(SERVICOS, [], { 'GET /api/minhas-permutas': { status: 500 } });
    abrir('/minha-escala?mes=2026-12');
    expect(await screen.findByText('Não deu para carregar as suas permutas agora.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Próximo serviço' })).toBeInTheDocument();
    expect(aba()).toHaveTextContent(/^Permutas$/);
  });

  it('sem permuta nenhuma, diz como começar', async () => {
    apiDaMinhaEscala(SERVICOS, []);
    await abrirPermutas();
    expect(await screen.findByText('Nenhuma permuta')).toBeInTheDocument();
    expect(screen.getByText(/abra um serviço na aba Serviços e toque em "Permuta"\./)).toBeInTheDocument();
  });
});

describe('o aviso na tela inicial', () => {
  const inicial = (permutas: MinhaPermuta[]) =>
    simularApi({ '/api/eu': { status: 200, corpo: COMUM }, 'GET /api/minhas-permutas': { status: 200, corpo: permutas }, 'GET /api/eu/escala/2026-12': { status: 200, corpo: { mes: '2026-12', servicos: [] } } });

  it('com um pedido esperando, a tela inicial mostra o aviso e leva à aba Permutas', async () => {
    inicial([ESPERANDO]);
    const router = abrir('/');
    const texto = await screen.findByText('1 permuta espera o seu aceite');
    const aviso = within(texto.closest('[role="status"]') as HTMLElement);
    await userEvent.click(aviso.getByRole('link', { name: 'Ver' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/minha-escala'));
    expect(router.state.location.search).toMatchObject({ aba: 'permutas' });
    expect(await screen.findByRole('article', { name: 'Pedido de 3º SGT VIEIRA' })).toBeInTheDocument();
  });

  it('sem nada esperando, não há aviso', async () => {
    const f = inicial([permuta('p-2', '14/2026', 'aguardando_aceite', ['s3', 9], ['d10', 10])]);
    abrir('/');
    await waitFor(() => expect(chamadasA(f, 'GET /api/minhas-permutas')).toBe(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/o seu aceite/)).toBeNull();
  });
});
