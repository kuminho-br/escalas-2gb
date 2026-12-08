// 6.140.3: o que responde ao toque na Minha escala, pelo mockup aprovado. O jsdom não anima: os testes conferem a classe ou o elemento que dispara cada movimento. Dados fictícios.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, type simularApi } from './apoio';
import { apiDaMinhaEscala, ESPERANDO, LISTA, MINHA_OFERTA, MURAL_VAZIO, permuta, ROTA_DA_LISTA, ROTA_DO_MURAL, SERVICOS } from './apoio-minha-escala';
import { fixarHoje } from './relogio-fixo';

fixarHoje('2026-12-08');

const ACEITAR = 'POST /api/minhas-permutas/p-1/aceitar';
const RECUSAR = 'POST /api/minhas-permutas/p-1/recusar';
const aceita = { ...ESPERANDO, situacao: 'aguardando_aprovacao' as const, esperaVoce: false };

afterEach(() => {
  delete (Element.prototype as { animate?: unknown }).animate;
  document.querySelectorAll('.me-part, .me-voo').forEach((e) => e.remove());
});

const menosMovimento = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('prefers-reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
/** O jsdom não tem a animação do navegador: esta guarda quem animou e deixa o teste dizer quando acabou. */
const comAnimacao = () => {
  const feitas: { em: Element; onfinish: null | (() => void) }[] = [];
  (Element.prototype as { animate?: unknown }).animate = function (this: Element) {
    const a = { em: this, onfinish: null as null | (() => void), cancel: () => {} };
    feitas.push(a);
    return a;
  };
  return feitas;
};
const abrirTela = async (permutas = [ESPERANDO], extra: Parameters<typeof simularApi>[0] = {}, caminho = '/minha-escala?mes=2026-12&aba=permutas') => {
  const f = apiDaMinhaEscala(SERVICOS, permutas, extra);
  abrir(caminho);
  await screen.findByRole('tablist');
  return f;
};
const aba = (nome: string) => screen.getByRole('tab', { name: new RegExp(`^${nome}`) });
const painel = () => document.querySelector<HTMLElement>('.me-painel')!;
const particulas = () => document.querySelectorAll('.me-part').length;
const pedido = async () => screen.findByRole('article', { name: 'Pedido de 3º SGT VIEIRA' });
const confirmar = async (cartao: HTMLElement) => {
  await userEvent.click(within(cartao).getByRole('button', { name: 'Aceitar' }));
  await userEvent.click(within(cartao).getByRole('button', { name: 'Confirmar o aceite' }));
};
const comEspera = () => {
  let soltar!: () => void;
  const espera = new Promise<void>((r) => (soltar = r));
  return { espera, soltar: () => soltar() };
};

describe('a entrada, as abas e a faixa', () => {
  it('o painel entra pelo lado da aba escolhida, e não ao abrir', async () => {
    await abrirTela([], {}, '/minha-escala?mes=2026-12');
    expect(painel().className).not.toMatch(/desliza/);
    await userEvent.click(aba('Permutas'));
    expect(painel()).toHaveClass('desliza-esq');
    await userEvent.click(aba('Serviços'));
    expect(painel()).toHaveClass('desliza-dir');
  });

  it('um cursor fica sob a aba escolhida', async () => {
    await abrirTela([], {}, '/minha-escala?mes=2026-12');
    const cursor = document.querySelector<HTMLElement>('.me-abas .cursor')!;
    expect(cursor).toHaveAttribute('aria-hidden', 'true');
    expect(cursor.style.width).not.toBe('');
    expect(cursor.style.left).not.toBe('');
  });

  it('a contagem de Permutas pula quando muda, e não ao abrir', async () => {
    const resposta = { status: 200, corpo: [ESPERANDO] as unknown };
    await abrirTela([ESPERANDO], { 'GET /api/minhas-permutas': resposta, [ACEITAR]: { status: 200, corpo: aceita } });
    await pedido();
    expect(aba('Permutas').querySelector('.n')).not.toHaveClass('pulou');
    resposta.corpo = [aceita, permuta('p-9', '19/2026', 'autorizada', ['s6', 19], ['d20', 20])];
    await confirmar(await pedido());
    await waitFor(() => expect(aba('Permutas').querySelector('.n')).toHaveClass('pulou'));
  });

  it('o sino toca quando a faixa aparece, uma vez só', async () => {
    await abrirTela([ESPERANDO], {}, '/minha-escala?mes=2026-12');
    expect(await screen.findByRole('status')).toHaveClass('toca');
    await userEvent.click(aba('Permutas'));
    await userEvent.click(aba('Serviços'));
    expect(screen.getByRole('status')).not.toHaveClass('toca');
  });
});

describe('aceitar e recusar', () => {
  it('o "Aceitar" pulsa enquanto espera a pessoa', async () => {
    await abrirTela();
    expect(within(await pedido()).getByRole('button', { name: 'Aceitar' })).toHaveClass('chama');
  });

  it('aceito: as pontas cruzam e saem as partículas, só depois da resposta do servidor (Review Focus 2)', async () => {
    const { espera, soltar } = comEspera();
    await abrirTela([ESPERANDO], { [ACEITAR]: { status: 200, corpo: aceita, espera } });
    const c = await pedido();
    await confirmar(c);
    expect(c).not.toHaveClass('trocou');
    expect(particulas()).toBe(0);
    expect(within(c).queryByText(/Você aceitou/)).toBeNull();
    soltar();
    await waitFor(() => expect(c).toHaveClass('trocou'));
    await waitFor(() => expect(particulas()).toBe(14));
  });

  it('recusado pelo servidor: nada de "Aceita", a tela mostra o motivo (Review Focus 2)', async () => {
    await abrirTela([ESPERANDO], { [ACEITAR]: { status: 409, corpo: { erro: 'A escala mudou desde o registro. Registre a permuta de novo.' } } });
    const c = await pedido();
    await confirmar(c);
    expect(await within(c).findByRole('alert')).toHaveTextContent('A escala mudou');
    expect(c).not.toHaveClass('trocou');
    expect(within(c).queryByText('Aceita')).toBeNull();
    expect(particulas()).toBe(0);
  });

  it('dois toques rápidos em "Confirmar o aceite" mandam um pedido só (Review Focus 3)', async () => {
    const { espera, soltar } = comEspera();
    const f = await abrirTela([ESPERANDO], { [ACEITAR]: { status: 200, corpo: aceita, espera } });
    const c = await pedido();
    await userEvent.click(within(c).getByRole('button', { name: 'Aceitar' }));
    await userEvent.dblClick(within(c).getByRole('button', { name: 'Confirmar o aceite' }));
    soltar();
    await within(c).findByText(/Você aceitou/);
    expect(chamadasA(f, ACEITAR)).toBe(1);
  });

  it('recusar balança o cartão', async () => {
    await abrirTela([ESPERANDO], { [RECUSAR]: { status: 200, corpo: { ...ESPERANDO, situacao: 'recusada', esperaVoce: false } } });
    const c = await pedido();
    await userEvent.click(within(c).getByRole('button', { name: 'Recusar' }));
    await waitFor(() => expect(c).toHaveClass('recusou'));
    expect(particulas()).toBe(0);
  });

  it('cancelar o pedido: o cartão encolhe e só volta ao tamanho quando a mudança chega', async () => {
    const pedidoAoServidor = comEspera();
    const releitura = comEspera();
    const lista = { status: 200, corpo: [permuta('p-2', '14/2026', 'aguardando_aceite', ['s3', 9], ['d10', 10])] as unknown, espera: undefined as Promise<void> | undefined };
    await abrirTela([], { 'GET /api/minhas-permutas': lista, 'POST /api/minhas-permutas/p-2/cancelar': { status: 200, corpo: {}, espera: pedidoAoServidor.espera } });
    const c = await screen.findByRole('article', { name: 'Permuta 14/2026' });
    await userEvent.click(within(c).getByRole('button', { name: 'Cancelar pedido' }));
    expect(c).toHaveClass('some');
    lista.corpo = [permuta('p-2', '14/2026', 'cancelada', ['s3', 9], ['d10', 10])];
    lista.espera = releitura.espera;
    pedidoAoServidor.soltar();
    await new Promise((r) => setTimeout(r, 50));
    expect(c).toHaveClass('some');
    releitura.soltar();
    await within(c).findByText('Cancelada por você');
    expect(c).not.toHaveClass('some');
  });
});

describe('a minha oferta', () => {
  const ESCOLHER = 'POST /api/minhas-permutas/mural/o-eu/escolher';
  const mural = { [ROTA_DO_MURAL]: { status: 200, corpo: { ...MURAL_VAZIO, minhas: [MINHA_OFERTA] } }, [ESCOLHER]: { status: 200, corpo: permuta('p-9', '15/2026', 'aguardando_aprovacao', ['s4', 12], ['m26', 26]) } };
  const escolher = async () => {
    const c = await screen.findByRole('article', { name: 'Sua oferta de sáb 12' });
    await userEvent.click(within(c).getByRole('button', { name: 'Escolher CB MORAES' }));
    await userEvent.click(within(c).getByRole('button', { name: 'Confirmar' }));
    return c;
  };

  it('escolher: as outras saem para o lado, a escolhida voa até "Você assume" e o carimbo bate com as partículas', async () => {
    const feitas = comAnimacao();
    await abrirTela([], mural);
    const c = await escolher();
    await waitFor(() => expect(c.querySelectorAll('.me-resp.sai')).toHaveLength(1));
    await waitFor(() => expect(document.querySelector('.me-voo')).not.toBeNull());
    expect(c.querySelector('.me-ponta.chegando')).not.toBeNull();
    feitas.find((a) => a.em.classList.contains('me-voo'))!.onfinish!();
    expect(document.querySelector('.me-voo')).toBeNull();
    expect(c.querySelector('.me-ponta.chegando')).toBeNull();
    expect(c).toHaveClass('trocou');
    await waitFor(() => expect(particulas()).toBe(14));
  });

  it('trocar de aba no meio do voo não deixa nada preso (Review Focus 5)', async () => {
    comAnimacao();
    await abrirTela([], mural);
    await escolher();
    await waitFor(() => expect(document.querySelector('.me-voo')).not.toBeNull());
    await userEvent.click(aba('Serviços'));
    expect(document.querySelector('.me-voo')).toBeNull();
    await userEvent.click(aba('Permutas'));
    await screen.findByRole('tabpanel');
    expect(document.querySelector('.me-ponta.chegando')).toBeNull();
  });

  it('retirar: o cartão encolhe e só volta ao tamanho quando a mudança chega', async () => {
    const { espera, soltar } = comEspera();
    const resposta = { status: 200, corpo: { ...MURAL_VAZIO, minhas: [MINHA_OFERTA] } as unknown };
    await abrirTela([], { [ROTA_DO_MURAL]: resposta, 'POST /api/minhas-permutas/mural/o-eu/retirar': { status: 200, corpo: { ok: true }, espera } });
    const c = await screen.findByRole('article', { name: 'Sua oferta de sáb 12' });
    await userEvent.click(within(c).getByRole('button', { name: 'Retirar oferta' }));
    expect(c).toHaveClass('some');
    resposta.corpo = { ...MURAL_VAZIO, minhas: [{ ...MINHA_OFERTA, situacao: 'retirada', respostas: [] }] };
    soltar();
    await within(c).findByText('Retirada');
    expect(c).not.toHaveClass('some');
  });

  it('escolher com o mural relido na hora: o cartão fica, a permuta nova não pisca na lista e a resposta voa', async () => {
    const feitas = comAnimacao();
    const resposta = { status: 200, corpo: { ...MURAL_VAZIO, minhas: [MINHA_OFERTA] } as unknown };
    const lista = { status: 200, corpo: [] as unknown };
    await abrirTela([], { [ROTA_DO_MURAL]: resposta, 'GET /api/minhas-permutas': lista, [ESCOLHER]: mural[ESCOLHER]! });
    const c = await screen.findByRole('article', { name: 'Sua oferta de sáb 12' });
    await userEvent.click(within(c).getByRole('button', { name: 'Escolher CB MORAES' }));
    resposta.corpo = { ...MURAL_VAZIO, minhas: [{ ...MINHA_OFERTA, situacao: 'fechada', respostas: [], escolhida: MINHA_OFERTA.respostas[1] }] };
    lista.corpo = [permuta('p-9', '15/2026', 'aguardando_aprovacao', ['s4', 12], ['m26', 26])];
    await userEvent.click(within(c).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(document.querySelector('.me-voo')).not.toBeNull());
    expect(c.isConnected).toBe(true);
    expect(screen.queryByRole('article', { name: 'Permuta 15/2026' })).toBeNull();
    feitas.find((a) => a.em.classList.contains('me-voo'))!.onfinish!();
    await waitFor(() => expect(particulas()).toBe(14));
  });

});

describe('enviar', () => {
  const ENVIAR = 'POST /api/minhas-permutas';
  const extra = { [ROTA_DA_LISTA]: { status: 200, corpo: LISTA }, [ENVIAR]: { status: 201, corpo: permuta('p-9', '15/2026', 'aguardando_aceite', ['s3', 9], ['v17', 17]) } };
  const ateEnviar = async () => {
    await userEvent.click(screen.getByRole('button', { name: /^Permuta do serviço do dia 9,/ }));
    const d = within(await screen.findByRole('dialog', { name: 'Permuta' }));
    await userEvent.click(await d.findByRole('button', { name: /Buscar quem pode trocar/ }));
    await userEvent.click(d.getByRole('button', { name: /Ver a lista/ }));
    await userEvent.click(within(d.getByRole('list', { name: 'Quem pode trocar com este serviço' })).getAllByRole('button')[0]!);
    await userEvent.type(d.getByLabelText('Motivo (obrigatório)'), 'Consulta');
    return d;
  };

  it('o botão diz "Enviando…" por meio segundo mesmo com a resposta na hora, e o selo solta partículas', async () => {
    await abrirTela([], extra, '/minha-escala?mes=2026-12');
    const d = await ateEnviar();
    const inicio = performance.now();
    await userEvent.click(d.getByRole('button', { name: /^Enviar pedido a/ }));
    expect(d.getByRole('button', { name: /Enviando…/ })).toBeDisabled();
    await d.findByText(/^Pedido enviado a/);
    expect(performance.now() - inicio).toBeGreaterThan(450);
    await waitFor(() => expect(particulas()).toBe(14));
  });

  it('com "menos movimento": sem espera, sem partículas, e tudo funciona igual (Review Focus 1)', async () => {
    menosMovimento();
    await abrirTela([ESPERANDO], { ...extra, [ACEITAR]: { status: 200, corpo: aceita } });
    const c = await pedido();
    await confirmar(c);
    expect(await within(c).findByText('Você aceitou. O pedido foi ao gestor da unidade.')).toBeInTheDocument();
    await userEvent.click(aba('Serviços'));
    const d = await ateEnviar();
    const inicio = performance.now();
    await userEvent.click(d.getByRole('button', { name: /^Enviar pedido a/ }));
    await d.findByText(/^Pedido enviado a/);
    expect(performance.now() - inicio).toBeLessThan(450);
    await new Promise((r) => setTimeout(r, 250));
    expect(particulas()).toBe(0);
  });
});

describe('o estilo dos movimentos', () => {
  const css = readFileSync(join(__dirname, '..', 'estilo-minha-escala.css'), 'utf8');

  it('ao passar o mouse, a barra de cor engrossa, a seta do "Permuta" gira e o ícone do caminho pula; o seu lugar acende', () => {
    for (const regra of ['.me-item:hover::before', '.me-prox:hover::before', '.me-permutar:hover svg', '.me-caminho:hover svg']) expect(css, regra).toContain(regra);
    expect(css).toMatch(/\.me-lugar\.eu \{[^}]*me-brilho/);
  });

  it('com "menos movimento" não sobra nada parado: o anel do selo e a luz verde começam invisíveis', () => {
    expect(css).toMatch(/\.me-ok \.selo::after \{[^}]*opacity: 0;/);
    expect(css).toMatch(/\.me-card\.trocou::after \{[^}]*opacity: 0;/);
  });

  it('no celular o painel desliza menos que a margem, e o carimbo não cobre o texto', () => {
    const celular = css.slice(css.indexOf('@media (max-width: 639px)'));
    expect(css).toContain('translateX(var(--me-desliza))');
    expect(celular).toContain('.me { --me-desliza: 14px; }');
    expect(celular).toContain('.me-carimbo ~ .cab, .me-carimbo ~ .me-oferta .quem { padding-right: 116px; }');
  });

  it('com "menos movimento", nada se mexe: nem a janela, nem as partículas, nem o voo', () => {
    const bloco = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(bloco).toContain('.me *, .me *::before, .me *::after, .me-janela, .me-janela *, .me-janela *::before, .me-janela *::after { animation: none !important; transition: none !important; }');
    expect(bloco).toContain('.me-part, .me-voo { display: none !important; }');
  });
});
