import type { AplicacaoDoDia, Instrucao, MinhasInstrucoes, PainelDaSemana, RegistrosDoDia } from 'contratos';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diaDaSemanaEMes, somarDiasDe } from '@/lib/instrucoes';
import { diaDeServicoHoje } from '@/lib/instrucoes';
import { hoje } from '@/lib/meses';
import { entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi, cartasProntas } from './apoio';
import { simularImagens } from './imagens-falsas';

// 6.88, Task 4: as telas da Instrução do dia. 6.205: no real, e não no Laboratório. Dados fictícios (D7).
const HOJE = hoje();
const COMUM = { ...EU_EXEMPLO, papeis: [] };
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
const instrucao = (extra: Partial<Instrucao> = {}): Instrucao => ({
  id: 'i-1', unidade: { id: 'u-1sb', sigla: '1ª SB' }, titulo: 'Salvamento aquático', objetivo: 'Reconhecer os sinais de afogamento.', inicio: somarDiasDe(HOJE, -2), fim: somarDiasDe(HOJE, 4), quemMinistra: '1º SGT FALCÃO',
  materiais: [
    { id: 'm-1', titulo: 'Manual de Salvamento, capítulo 3', link: null, arquivo: { id: 'a-1', nome: 'manual-sa.pdf', tipo: 'application/pdf', tamanho: 2400000 }, arquivoApagado: false, acervoMaterialId: null, materialApagado: false },
    { id: 'm-2', titulo: 'Vídeo: abordagem da vítima', link: 'https://videos.exemplo.br/abordagem', arquivo: null, arquivoApagado: false, acervoMaterialId: null, materialApagado: false },
  ],
  lidaPorMim: false, avisos: [], ...extra,
});
const minhas = (extra: Partial<MinhasInstrucoes> = {}): MinhasInstrucoes => ({
  vigentes: [instrucao()], proximas: [{ id: 'i-2', titulo: 'Desencarcerador hidráulico', inicio: somarDiasDe(HOJE, 5), fim: somarDiasDe(HOJE, 11), quemMinistra: 'Técnico da empresa' }], naoLidas: 1, registrarHoje: null, deServicoHoje: null, ...extra,
});
function api(rotas: Parameters<typeof simularApi>[0] = {}, eu: typeof EU_EXEMPLO = COMUM) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: eu },
    '/api/minhas-instrucoes': { status: 200, corpo: minhas() },
    ...rotas,
  });
  return f;
}

/** Põe uma foto de mentira no campo "Pôr foto" e espera a miniatura. */
async function porFoto() {
  await userEvent.upload(await screen.findByLabelText('Pôr foto'), new File([new Uint8Array(100)], 'f.jpg', { type: 'image/jpeg' }));
  await screen.findByRole('button', { name: /^Tirar a foto/ });
}
beforeEach(() => {
  sessionStorage.clear();
  simularImagens();
});
afterEach(() => {
  sairDoModo();
  sessionStorage.clear();
});

describe('o módulo Instruções no real (6.205) e no espelho (6.244.2)', () => {
  // 6.244.2: as Instruções voltaram ao espelho (o Laboratório e o modo de teste do módulo): abrem lá, sobre os dados de teste
  it('no Laboratório o módulo abre, e os pedidos vão ao espelho (/api/lab), nunca ao real', async () => {
    entrarNoModo();
    const f = simularApi({ '/api/lab/eu': { status: 200, corpo: COMUM }, '/api/lab/minhas-instrucoes': { status: 200, corpo: { vigentes: [], proximas: [], naoLidas: 0, registrarHoje: null, deServicoHoje: null } } });
    const router = abrir('/instrucoes');
    await waitFor(() => expect(chamadasA(f, 'GET /api/lab/minhas-instrucoes')).toBeGreaterThan(0));
    expect(router.state.location.pathname).toBe('/instrucoes');
    expect(screen.queryByText('Essa área é de outro nível de acesso.')).toBeNull();
    expect(chamadasA(f, 'GET /api/minhas-instrucoes')).toBe(0);
  });

  // Review Focus 1
  it('no real a carta aparece, com a marca de quem ainda não leu', async () => {
    api();
    abrir('/');
    const cartao = await screen.findByRole('link', { name: /Instruções/ });
    expect(cartao).toHaveAttribute('href', '/instrucoes');
    await waitFor(() => expect(cartao).toHaveTextContent('Esta semana: Salvamento aquático. Falta ler.'));
    expect(within(cartao).getByLabelText('1 para ler')).toBeInTheDocument();
    expect(cartao).not.toHaveAttribute('data-acao');
  });

  it('o cartão do adjunto, no dia dele, leva a Registrar a instrução de hoje; depois de enviado, volta ao normal', async () => {
    const registrar = { unidadeId: 'u-1sb', data: HOJE, enviado: false };
    api({ '/api/minhas-instrucoes': { status: 200, corpo: minhas({ registrarHoje: registrar }) } });
    abrir('/');
    const cartao = await screen.findByRole('link', { name: /Registrar a instrução de hoje/ });
    expect(cartao).toHaveAttribute('href', '/instrucoes/registrar');
    expect(cartao).toHaveAttribute('data-acao');
  });

  it('o cartão volta ao normal depois que o registro de hoje foi enviado', async () => {
    api({ '/api/minhas-instrucoes': { status: 200, corpo: minhas({ registrarHoje: { unidadeId: 'u-1sb', data: HOJE, enviado: true }, naoLidas: 0 }) } });
    abrir('/');
    const cartao = await screen.findByRole('link', { name: /Instruções/ });
    expect(cartao).toHaveAttribute('href', '/instrucoes');
    expect(cartao).not.toHaveAttribute('data-acao');
  });
});

describe('Esta semana (6.88)', () => {
  it('mostra o tema, o objetivo, quem ministra, o material (arquivo e link) e as próximas', async () => {
    api();
    abrir('/instrucoes');
    expect(await screen.findByRole('heading', { name: 'Salvamento aquático' })).toBeInTheDocument();
    expect(screen.getByText('Reconhecer os sinais de afogamento.')).toBeInTheDocument();
    expect(screen.getByText('1º SGT FALCÃO')).toBeInTheDocument();
    const material = within(screen.getByRole('list', { name: 'Material' }));
    expect(material.getByRole('button', { name: /Manual de Salvamento/ })).toHaveTextContent('Arquivo: manual-sa.pdf · 2,3 MB');
    expect(material.getByRole('link', { name: /Vídeo/ })).toHaveAttribute('href', 'https://videos.exemplo.br/abordagem');
    expect(material.getByRole('link', { name: /Vídeo/ })).toHaveTextContent('Link: videos.exemplo.br/abordagem');
    expect(within(screen.getByRole('complementary')).getByText('Desencarcerador hidráulico')).toBeInTheDocument();
  });

  // 6.245.3: o link de vídeo, Drive, imagem ou PDF abre na tela; o comum segue em nova aba
  it('o material de vídeo da instrução abre na tela, com o botão de abrir em nova aba', async () => {
    const video = instrucao({ materiais: [{ id: 'm-v', titulo: 'Vídeo da abordagem', link: 'https://youtu.be/AbC123_-xyZ', arquivo: null, arquivoApagado: false, acervoMaterialId: 'am-1', materialApagado: false }] });
    api({ '/api/minhas-instrucoes': { status: 200, corpo: minhas({ vigentes: [video] }) } });
    abrir('/instrucoes');
    await userEvent.click(await within(await screen.findByRole('list', { name: 'Material' })).findByRole('button', { name: /Vídeo da abordagem/ }));
    const janela = await screen.findByRole('dialog', { name: 'Vídeo da abordagem' });
    expect(janela.querySelector('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/AbC123_-xyZ');
    expect(within(janela).getByRole('link', { name: 'Abrir em nova aba' })).toHaveAttribute('href', 'https://youtu.be/AbC123_-xyZ');
  });

  it('Li o material marca, e Desfazer desmarca', async () => {
    const estado = { lida: false };
    const f = api({
      '/api/minhas-instrucoes': { status: 200, get corpo() { return estado.lida ? minhas({ vigentes: [instrucao({ lidaPorMim: true })], naoLidas: 0 }) : minhas(); } } as never,
      'POST /api/instrucoes/i-1/leitura': { status: 200, corpo: instrucao({ lidaPorMim: true }) },
      'DELETE /api/instrucoes/i-1/leitura': { status: 200, corpo: instrucao() },
    });
    const padrao = f.getMockImplementation()!;
    f.mockImplementation(async (e, i) => {
      const r = await padrao(e, i);
      if (String(e).includes('/leitura')) estado.lida = (i?.method ?? 'GET').toUpperCase() === 'POST';
      return r;
    });
    abrir('/instrucoes');
    await userEvent.click(await screen.findByRole('button', { name: 'Li o material' }));
    expect(await screen.findByText('Você marcou que leu.')).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/instrucoes/i-1/leitura')).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByRole('button', { name: 'Li o material' })).toBeInTheDocument();
    expect(chamadasA(f, 'DELETE /api/instrucoes/i-1/leitura')).toBe(1);
  });

  it('sem instrução vigente, diz que não há', async () => {
    api({ '/api/minhas-instrucoes': { status: 200, corpo: minhas({ vigentes: [], naoLidas: 0 }) } });
    abrir('/instrucoes');
    expect(await screen.findByText('Nenhuma instrução para esta semana.')).toBeInTheDocument();
  });
});

describe('Registrar a instrução de hoje (6.88)', () => {
  const pessoa = (id: string, nome: string, servico = 'Pronto A') => ({ militarId: id, nome, servico, presente: true, motivo: null as string | null });
  const LISTA_A = [pessoa('m-fal', 'SD FALCAO'), pessoa('m-alm', 'SD ALMEIDA'), pessoa('m-cor', 'SD CORREIA')];
  const LISTA_B = [pessoa('m-vie', 'SD VIEIRA', 'Pronto B')];
  const NO_DIA: AplicacaoDoDia['deServicoNoDia'] = [{ militarId: 'm-alm', nome: 'SD ALMEIDA' }, { militarId: 'm-cor', nome: 'SD CORREIA' }, { militarId: 'm-fal', nome: 'SD FALCAO' }, { militarId: 'm-vie', nome: 'SD VIEIRA' }];
  const aplicacao = (lista: AplicacaoDoDia['lista'], noDia = NO_DIA, sairam: AplicacaoDoDia['sairamPorAfastamento'] = []): AplicacaoDoDia => ({
    data: HOJE, instrucoes: [instrucao()], instrucaoId: 'i-1', podeCorrigir: true, podeApagarFoto: false, adjuntoEscalado: { militarId: 'm-fal', nome: 'SD FALCAO' }, deServicoNoDia: noDia, registro: null, lista, sairamPorAfastamento: sairam, adjuntoQueSaiu: null,
  });
  /** A API simulada responde pela lista do horário pedido (10:00 e 12:00 são o turno A; 20:00, o B). */
  function abrirRegistro(extra: Parameters<typeof simularApi>[0] = {}, daTurmaA: AplicacaoDoDia['lista'] = LISTA_A, noDia = NO_DIA, sairam: AplicacaoDoDia['sairamPorAfastamento'] = []) {
    const f = api({
      '/api/minhas-instrucoes': { status: 200, corpo: minhas({ registrarHoje: { unidadeId: 'u-1sb', data: HOJE, enviado: false } }) },
      'PUT /api/unidades/u-1sb/aplicacao': { status: 200, corpo: aplicacao([]) },
      'POST /api/unidades/u-1sb/aplicacao/fotos': { status: 201, corpo: { id: 'f-1' } },
      ...extra,
    });
    const padrao = f.getMockImplementation()!;
    f.mockImplementation(async (e, i) => {
      const url = new URL(String(e), 'http://localhost');
      if (url.pathname === '/api/unidades/u-1sb/aplicacao' && (i?.method ?? 'GET').toUpperCase() === 'GET') {
        const h = url.searchParams.get('horario');
        const lista = !h ? [] : h >= '19:00' ? LISTA_B : daTurmaA;
        return new Response(JSON.stringify(aplicacao(lista.map((x) => ({ ...x })), noDia, h && h < '19:00' ? sairam : [])), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return padrao(e, i);
    });
    abrir('/instrucoes/registrar');
    return f;
  }
  const horario = () => screen.findByLabelText('Horário da instrução');

  // 6.181 (item 190): quem manteve o serviço num afastamento saiu da função e não está de serviço: sai da lista de presença e das opções do adjunto, e aparece no fim da lista, num quadro tracejado. Dados fictícios.
  const LIMA: AplicacaoDoDia['sairamPorAfastamento'][number] = { militarId: 'm-lim', posto: '3º Sgt', nomeGuerra: 'LIMA', afastamento: 'Curso', guarnicao: 'Resgate', funcao: 'Chefe' };

  it('quem saiu por afastamento aparece no fim da lista, num quadro sem caixa de marcar, com "(vago)", a guarnição e a função e a linha "saiu" (6.181)', async () => {
    abrirRegistro({}, LISTA_A, NO_DIA, [LIMA]);
    fireEvent.change(await horario(), { target: { value: '10:00' } });
    const lista = within(await screen.findByRole('list', { name: 'Quem estava de serviço' }));
    const quadro = lista.getByRole('listitem', { name: 'Chefe de Resgate vago: saiu 3º Sgt LIMA, Curso' });
    // é o último da lista, tracejado, sem caixa de marcar
    expect(lista.getAllByRole('listitem').at(-1)).toBe(quadro);
    expect(quadro.className).toMatch(/border-dashed/);
    expect(within(quadro).queryByRole('checkbox')).toBeNull();
    // em cima: "(vago)" em itálico, a guarnição e a função, no tom da vaga
    const vago = within(quadro).getByText('(vago)');
    expect(vago.className).toMatch(/(^|\s)italic(\s|$)/);
    expect(vago.parentElement!.className).toMatch(/text-pendencia/);
    expect(within(quadro).getByText('Resgate · Chefe')).toBeInTheDocument();
    // embaixo: a seta vermelha, "saiu 3º Sgt", o nome riscado em vinho e o motivo entre parênteses
    const nome = within(quadro).getByText('LIMA');
    expect(nome.className).toMatch(/line-through/);
    expect(nome.className).toMatch(/decoration-vinho/);
    expect(quadro).toHaveTextContent(/saiu 3º Sgt LIMA \(Curso\)/);
    expect(within(quadro).getByText('(Curso)').className).not.toMatch(/line-through/);
    expect(quadro.querySelector('svg')!.getAttribute('class')).toMatch(/text-alerta/);
  });

  it('o quadro não conta nos militares, nos presentes nem nos ausentes, e não vai no registro enviado', async () => {
    const f = abrirRegistro({}, LISTA_A, NO_DIA, [LIMA]);
    fireEvent.change(await horario(), { target: { value: '10:00' } });
    const lista = within(await screen.findByRole('list', { name: 'Quem estava de serviço' }));
    await lista.findByRole('listitem', { name: /Chefe de Resgate vago/ });
    const contas = (texto: string) => screen.getByText((_, e) => e?.tagName === 'SPAN' && e.textContent === texto);
    expect(screen.getByText('3 militares, pela escala do dia')).toBeInTheDocument();
    expect(contas('3 presentes · 0 ausentes')).toBeInTheDocument();
    // desmarcar alguém muda os números de quem está de serviço, e o quadro continua fora deles
    await userEvent.click(lista.getByRole('checkbox', { name: /SD CORREIA/ }));
    expect(contas('2 presentes · 1 ausente')).toBeInTheDocument();
    expect(screen.getByText('3 militares, pela escala do dia')).toBeInTheDocument();
    // o registro enviado leva só quem está de serviço
    await userEvent.type(screen.getByLabelText('Quem ministrou'), 'O adjunto de dia');
    await porFoto();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar o registro' }));
    await waitFor(() => expect(chamadasA(f, 'PUT /api/unidades/u-1sb/aplicacao')).toBe(1));
    expect((corpoEnviado(f, 'PUT /api/unidades/u-1sb/aplicacao') as { participacao: { militarId: string }[] }).participacao.map((x) => x.militarId)).toEqual(['m-fal', 'm-alm', 'm-cor']);
  });

  it('quem saiu não está nas opções do adjunto', async () => {
    abrirRegistro({}, LISTA_A, NO_DIA, [LIMA]);
    fireEvent.change(await horario(), { target: { value: '10:00' } });
    await screen.findByRole('list', { name: 'Quem estava de serviço' });
    const adjunto = within(screen.getByLabelText('Adjunto de dia'));
    expect(adjunto.getAllByRole('option').map((o) => o.textContent)).toEqual(['Escolha o adjunto', 'SD ALMEIDA', 'SD CORREIA', 'SD FALCAO', 'SD VIEIRA']);
    expect(adjunto.queryByRole('option', { name: /LIMA/ })).toBeNull();
  });

  it('a frase do adjunto que saiu aparece embaixo da lista', async () => {
    const guardado: AplicacaoDoDia = {
      ...aplicacao(LISTA_A.map((x) => ({ ...x }))), adjuntoQueSaiu: { posto: '3º Sgt', nomeGuerra: 'LIMA' },
      registro: { horario: '10:00', quemMinistrou: 'O adjunto de dia', adjuntoId: 'm-lim', observacao: null, registradaPor: 'SD FALCAO', enviadaEm: '2026-12-03T13:00:00Z', fotos: [] },
    };
    api({ 'GET /api/unidades/u-1sb/aplicacao': { status: 200, corpo: guardado }, '/api/minhas-instrucoes': { status: 200, corpo: minhas({ registrarHoje: { unidadeId: 'u-1sb', data: HOJE, enviado: true } }) } });
    abrir('/instrucoes/registrar');
    await userEvent.click(await screen.findByRole('button', { name: 'Corrigir o registro' }));
    const frase = await screen.findByText('O adjunto do registro, 3º Sgt LIMA, saiu por afastamento. Escolha outro.');
    // embaixo da lista do adjunto, que mostra "Escolha o adjunto" (o id antigo não vale), e a lista a descreve
    const lista = screen.getByLabelText('Adjunto de dia');
    expect(lista.compareDocumentPosition(frase) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lista).toHaveValue('');
    expect(lista).toHaveAccessibleDescription('O adjunto do registro, 3º Sgt LIMA, saiu por afastamento. Escolha outro.');
    // escolhido outro adjunto, a frase some
    await userEvent.selectOptions(screen.getByLabelText('Adjunto de dia'), 'm-alm');
    expect(screen.queryByText(/saiu por afastamento. Escolha outro/)).toBeNull();
  });

  it('sem guarnição e função no horário (sem posto), o quadro mostra só a linha de quem saiu (decisão G)', async () => {
    abrirRegistro({}, LISTA_A, NO_DIA, [{ ...LIMA, guarnicao: null, funcao: null }]);
    fireEvent.change(await horario(), { target: { value: '10:00' } });
    const lista = within(await screen.findByRole('list', { name: 'Quem estava de serviço' }));
    const quadro = lista.getByRole('listitem', { name: 'Saiu 3º Sgt LIMA, Curso' });
    expect(within(quadro).queryByText('(vago)')).toBeNull();
    expect(quadro).toHaveTextContent(/saiu 3º Sgt LIMA \(Curso\)/);
  });

  it('sem ninguém de serviço no horário, quem saiu ainda aparece, e a lista diz que ninguém estava de serviço', async () => {
    abrirRegistro({}, [], NO_DIA, [LIMA]);
    fireEvent.change(await horario(), { target: { value: '10:00' } });
    expect(await screen.findByRole('listitem', { name: 'Chefe de Resgate vago: saiu 3º Sgt LIMA, Curso' })).toBeInTheDocument();
    expect(screen.getByText('Ninguém estava de serviço neste horário.')).toBeInTheDocument();
    expect(screen.getByText('0 militares, pela escala do dia')).toBeInTheDocument();
  });

  it('o adjunto vê todos marcados; desmarcar pede o motivo; mudar o horário recarrega e mantém o desmarcado', async () => {
    abrirRegistro();
    fireEvent.change(await horario(), { target: { value: '10:00' } });
    const lista = within(await screen.findByRole('list', { name: 'Quem estava de serviço' }));
    for (const c of lista.getAllByRole('checkbox')) expect(c).toBeChecked();
    expect(screen.getByText('3 militares, pela escala do dia')).toBeInTheDocument();
    // desmarcar abre o motivo (texto livre)
    await userEvent.click(lista.getByRole('checkbox', { name: /SD ALMEIDA/ }));
    await userEvent.type(await screen.findByLabelText('Motivo da ausência de SD ALMEIDA'), 'Consulta médica');
    expect(screen.getByText((_, el) => el?.tagName === 'SPAN' && /^2 presentes · 1 ausente$/.test(el.textContent ?? ''))).toBeInTheDocument();
    // mudar o horário dentro do mesmo turno recarrega, e o desmarcado continua desmarcado, com o motivo
    fireEvent.change(screen.getByLabelText('Horário da instrução'), { target: { value: '12:00' } });
    await waitFor(() => expect(screen.getByLabelText('Motivo da ausência de SD ALMEIDA')).toHaveValue('Consulta médica'));
    // outro turno: a lista vira a do B, e todos voltam marcados
    fireEvent.change(screen.getByLabelText('Horário da instrução'), { target: { value: '20:00' } });
    const b = within(await screen.findByRole('list', { name: 'Quem estava de serviço' }));
    await waitFor(() => expect(b.getAllByRole('checkbox')).toHaveLength(1));
    expect(b.getByRole('checkbox', { name: /SD VIEIRA/ })).toBeChecked();
  });

  it('o campo Adjunto de dia vem com o escalado e troca por outro; Enviar o registro grava a lista guardada', async () => {
    const f = abrirRegistro();
    const adjunto = await screen.findByLabelText('Adjunto de dia');
    await waitFor(() => expect(adjunto).toHaveValue('m-fal'));
    await userEvent.selectOptions(adjunto, 'm-alm');
    fireEvent.change(await horario(), { target: { value: '10:00' } });
    await userEvent.type(screen.getByLabelText('Quem ministrou'), '1º SGT FALCÃO');
    const lista = within(await screen.findByRole('list', { name: 'Quem estava de serviço' }));
    await userEvent.click(lista.getByRole('checkbox', { name: /SD CORREIA/ }));
    await userEvent.type(await screen.findByLabelText('Motivo da ausência de SD CORREIA'), 'Curso');
    await porFoto();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar o registro' }));
    await waitFor(() => expect(chamadasA(f, 'PUT /api/unidades/u-1sb/aplicacao')).toBe(1));
    expect(corpoEnviado(f, 'PUT /api/unidades/u-1sb/aplicacao')).toEqual({
      instrucaoId: 'i-1', data: diaDeServicoHoje(), horario: '10:00', quemMinistrou: '1º SGT FALCÃO', adjuntoId: 'm-alm',
      participacao: [{ militarId: 'm-fal', presente: true }, { militarId: 'm-alm', presente: true }, { militarId: 'm-cor', presente: false, motivo: 'Curso' }], fotos: ['f-1'],
    });
    expect(await screen.findByText('Registro enviado.')).toBeInTheDocument();
  });

  it('sem horário não há lista nem envio; a recusa da API aparece e o registro continua aberto', async () => {
    abrirRegistro({ 'PUT /api/unidades/u-1sb/aplicacao': { status: 409, corpo: { erro: 'O registro só pode ser corrigido até o fim do dia.' } } });
    expect(await screen.findByText('Escreva o horário da instrução para ver quem estava de serviço.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar o registro' })).toBeDisabled();
    fireEvent.change(await horario(), { target: { value: '10:00' } });
    await screen.findByRole('list', { name: 'Quem estava de serviço' });
    await porFoto();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar o registro' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('O registro só pode ser corrigido até o fim do dia.');
  });
});

describe('as fotos no registro (6.204)', () => {
  const base = (extra: Partial<AplicacaoDoDia> = {}): AplicacaoDoDia => ({
    data: HOJE, instrucoes: [instrucao()], instrucaoId: 'i-1', podeCorrigir: true, podeApagarFoto: false, adjuntoEscalado: null, deServicoNoDia: [], registro: null, sairamPorAfastamento: [], adjuntoQueSaiu: null,
    lista: [{ militarId: 'm-alm', nome: 'SD ALMEIDA', servico: 'Pronto A', presente: true, motivo: null }], ...extra,
  });
  const registro = (fotos: NonNullable<AplicacaoDoDia['registro']>['fotos']): AplicacaoDoDia['registro'] => ({ horario: '10:00', quemMinistrou: 'X', adjuntoId: null, observacao: null, registradaPor: 'SD ALMEIDA', enviadaEm: '2026-12-14 10:00:00+00', fotos });
  const VIVA = { id: 'f-9', enviadaEm: '2026-12-14 10:00:00+00', enviadaPor: 'SD ALMEIDA', apagadaEm: null };
  const APAGADA = { id: 'f-8', enviadaEm: '2026-12-13 10:00:00+00', enviadaPor: 'SD ALMEIDA', apagadaEm: '2026-12-14' };

  it('sem foto o envio fica desligado, com a dica; a foto entra, sai e volta, e só sobe ao enviar', async () => {
    const f = api({
      'GET /api/unidades/u-1sb/aplicacao': { status: 200, corpo: base() },
      'POST /api/unidades/u-1sb/aplicacao/fotos': { status: 201, corpo: { id: 'f-1' } },
      'PUT /api/unidades/u-1sb/aplicacao': { status: 200, corpo: base() },
    });
    abrir('/instrucoes/registrar');
    fireEvent.change(await screen.findByLabelText('Horário da instrução'), { target: { value: '10:00' } });
    await screen.findByRole('list', { name: 'Quem estava de serviço' });
    const enviar = screen.getByRole('button', { name: 'Enviar o registro' });
    expect(enviar).toBeDisabled();
    expect(screen.getByText('Ponha pelo menos uma foto da instrução.')).toBeInTheDocument();
    await porFoto();
    expect(enviar).toBeEnabled();
    expect(screen.queryByText('Ponha pelo menos uma foto da instrução.')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Tirar a foto 1' }));
    expect(enviar).toBeDisabled();
    await porFoto();
    expect(chamadasA(f, 'POST /api/unidades/u-1sb/aplicacao/fotos')).toBe(0);
    await userEvent.click(enviar);
    await waitFor(() => expect(chamadasA(f, 'PUT /api/unidades/u-1sb/aplicacao')).toBe(1));
    expect(chamadasA(f, 'POST /api/unidades/u-1sb/aplicacao/fotos')).toBe(1);
    expect(corpoEnviado(f, 'PUT /api/unidades/u-1sb/aplicacao')).toMatchObject({ fotos: ['f-1'] });
  });

  it('o registro enviado mostra as fotos; a apagada diz quando; quem pode apaga, com confirmação', async () => {
    const f = api({
      'GET /api/unidades/u-1sb/aplicacao': { status: 200, corpo: base({ podeApagarFoto: true, registro: registro([APAGADA, VIVA]) }) },
      'GET /api/unidades/u-1sb/aplicacao/fotos/f-9': { status: 200, corpo: 'conteudo' },
      'DELETE /api/unidades/u-1sb/aplicacao/fotos/f-9': { status: 200, corpo: { id: 'f-9' } },
    });
    abrir('/instrucoes/registrar');
    expect(await screen.findByText('foto apagada em 14/12/2026')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Foto 2 da instrução' })).toHaveAttribute('src', expect.stringMatching(/^blob:/));
    await userEvent.click(screen.getByRole('button', { name: 'Apagar a foto 2' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Apagar esta foto?' }));
    expect(chamadasA(f, 'DELETE /api/unidades/u-1sb/aplicacao/fotos/f-9')).toBe(0);
    await userEvent.click(dialogo.getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/unidades/u-1sb/aplicacao/fotos/f-9')).toBe(1));
  });

  it('enquanto uma foto ainda está sendo reduzida, o envio espera', async () => {
    api({ 'GET /api/unidades/u-1sb/aplicacao': { status: 200, corpo: base() } });
    abrir('/instrucoes/registrar');
    fireEvent.change(await screen.findByLabelText('Horário da instrução'), { target: { value: '10:00' } });
    await screen.findByRole('list', { name: 'Quem estava de serviço' });
    // a primeira é lida; a segunda fica presa
    let lidas = 0;
    let soltar: (v: unknown) => void = () => {};
    vi.stubGlobal('createImageBitmap', () => (++lidas === 1 ? Promise.resolve({ width: 800, height: 600, close: () => {} }) : new Promise((r) => { soltar = r; })));
    const foto = () => new File([new Uint8Array(100)], 'f.jpg', { type: 'image/jpeg' });
    await userEvent.upload(screen.getByLabelText('Pôr foto'), [foto(), foto()]);
    await screen.findByRole('button', { name: 'Tirar a foto 1' });
    expect(screen.getByRole('button', { name: 'Preparando as fotos…' })).toBeDisabled();
    soltar({ width: 800, height: 600, close: () => {} });
    await screen.findByRole('button', { name: 'Tirar a foto 2' });
    expect(await screen.findByRole('button', { name: 'Enviar o registro' })).toBeEnabled();
  });

  it('na madrugada, a lista diz de que dia é o horário', async () => {
    api({ 'GET /api/unidades/u-1sb/aplicacao': { status: 200, corpo: base({ diaDoHorario: '2026-12-15' }) } });
    abrir('/instrucoes/registrar');
    fireEvent.change(await screen.findByLabelText('Horário da instrução'), { target: { value: '02:00' } });
    expect(await screen.findByRole('heading', { name: /De serviço às 02:00 de 15\/12/ })).toBeInTheDocument();
  });

  it('quem não pode apagar não vê o botão', async () => {
    api({ 'GET /api/unidades/u-1sb/aplicacao': { status: 200, corpo: base({ registro: registro([VIVA]) }) }, 'GET /api/unidades/u-1sb/aplicacao/fotos/f-9': { status: 200, corpo: 'conteudo' } });
    abrir('/instrucoes/registrar');
    await screen.findByRole('img', { name: 'Foto 1 da instrução' });
    expect(screen.queryByRole('button', { name: /Apagar a foto/ })).toBeNull();
  });
});

describe('o zeramento das fotos (6.204)', () => {
  const rotas = (fotos: Parameters<typeof simularApi>[0][string], extra: Parameters<typeof simularApi>[0] = {}) => api({
    'GET /api/unidades/u-1sb/instrucoes': { status: 200, corpo: [instrucao()] },
    'GET /api/unidades/u-1sb/instrucoes/config': { status: 200, corpo: { funcaoAdjuntoId: null, propria: null, daUnidade: null } },
    'GET /api/unidades/u-1sb/funcoes': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/instrucoes/fotos': fotos,
    ...extra,
  }, GESTOR);

  it('a SICT apaga as fotos de um mês, depois de confirmar', async () => {
    const f = rotas({ status: 200, corpo: { meses: [{ mes: `${HOJE.slice(0, 4)}-11`, fotos: 12 }] } }, { 'POST /api/unidades/u-1sb/instrucoes/fotos/apagar-mes': { status: 200, corpo: { apagadas: 12 } } });
    abrir('/instrucoes/cronograma');
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar as fotos de novembro' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Apagar as fotos de novembro da 1ª SB?' }));
    expect(dialogo.getByText('Os registros continuam valendo. As fotos não voltam.')).toBeInTheDocument();
    await userEvent.click(dialogo.getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/instrucoes/fotos/apagar-mes')).toEqual({ mes: `${HOJE.slice(0, 4)}-11` }));
  });

  it('para quem não é da SICT, o quadro não aparece', async () => {
    const f = rotas({ status: 403, corpo: { erro: 'Só a SICT apaga as fotos do mês.' } });
    abrir('/instrucoes/cronograma');
    await screen.findByRole('button', { name: /Salvamento aquático/ });
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-1sb/instrucoes/fotos')).toBe(1));
    expect(screen.queryByRole('button', { name: /Apagar as fotos/ })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('o auxiliar administrativo e as fotos guardadas (6.270, item 206)', () => {
  const AUXILIAR = EU_EXEMPLO;
  const frase = 'O cronograma é cadastrado pelos gestores da unidade.';

  it('o auxiliar administrativo vê "Fotos guardadas" no Cronograma e apaga as de um mês, sem "Nova instrução"', async () => {
    const f = api({
      'GET /api/unidades/u-1sb/instrucoes/fotos': { status: 200, corpo: { meses: [{ mes: `${HOJE.slice(0, 4)}-11`, fotos: 3 }] } },
      'POST /api/unidades/u-1sb/instrucoes/fotos/apagar-mes': { status: 200, corpo: { apagadas: 3 } },
    }, AUXILIAR);
    abrir('/instrucoes/cronograma');
    expect(await screen.findByRole('heading', { name: 'Fotos guardadas' })).toBeInTheDocument();
    expect(screen.getByText(frase)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nova instrução/ })).toBeNull();
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/instrucoes')).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Apagar as fotos de novembro' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/instrucoes/fotos/apagar-mes')).toEqual({ mes: `${HOJE.slice(0, 4)}-11` }));
  });

  it('sem nenhuma foto, o auxiliar vê só a frase', async () => {
    const f = api({ 'GET /api/unidades/u-1sb/instrucoes/fotos': { status: 200, corpo: { meses: [] } } }, AUXILIAR);
    abrir('/instrucoes/cronograma');
    expect(await screen.findByText(frase)).toBeInTheDocument();
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-1sb/instrucoes/fotos')).toBe(1));
    expect(screen.queryByRole('heading', { name: 'Fotos guardadas' })).toBeNull();
  });

  it('quem não tem nível de acesso na unidade vê só a frase e a tela não pede as fotos', async () => {
    const f = api({}, COMUM);
    abrir('/instrucoes/cronograma');
    expect(await screen.findByText(frase)).toBeInTheDocument();
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/instrucoes/fotos')).toBe(0);
  });
});

describe('o cronograma (6.88)', () => {
  const funcoes = [{ id: 'f-adj', nome: 'Adjunto de dia' }, { id: 'f-com', nome: 'Combatente' }];
  function abrirCronograma(extra: Parameters<typeof simularApi>[0] = {}) {
    return api({
      'GET /api/unidades/u-1sb/instrucoes': { status: 200, corpo: [instrucao()] },
      'GET /api/unidades/u-1sb/instrucoes/config': { status: 200, corpo: { funcaoAdjuntoId: null, propria: null, daUnidade: null } },
      'GET /api/unidades/u-1sb/funcoes': { status: 200, corpo: funcoes },
      ...extra,
    }, GESTOR);
  }

  it('o cronograma mostra o aviso de período cruzado e salva', async () => {
    const f = abrirCronograma({ 'POST /api/unidades/u-1sb/instrucoes': { status: 201, corpo: instrucao({ id: 'i-9', titulo: 'Mangueiras' }) } });
    abrir('/instrucoes/cronograma');
    await userEvent.click(await screen.findByRole('button', { name: /Nova instrução/ }));
    const form = within(await screen.findByRole('form', { name: 'Nova instrução' }));
    await userEvent.type(form.getByLabelText('Tema'), 'Mangueiras');
    fireEvent.change(form.getByLabelText('Começa em'), { target: { value: somarDiasDe(HOJE, 1) } });
    fireEvent.change(form.getByLabelText('Termina em'), { target: { value: somarDiasDe(HOJE, 8) } });
    await userEvent.type(form.getByLabelText('Quem ministra'), '2º SGT RAMALHO');
    // o período cruza com a instrução que já existe: o aviso aparece, sem impedir de salvar
    expect(await form.findByText(/O período cruza com outra instrução desta unidade\./)).toBeInTheDocument();
    await userEvent.click(form.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/unidades/u-1sb/instrucoes')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/instrucoes')).toMatchObject({ titulo: 'Mangueiras', inicio: somarDiasDe(HOJE, 1), fim: somarDiasDe(HOJE, 8), quemMinistra: '2º SGT RAMALHO' });
  });

  // 6.245.1: o material da instrução vem do acervo; link solto e arquivo novo saíram, e os que já existem seguem na lista
  it('"Escolher do acervo" busca o material e o junta à instrução; o material antigo de arquivo continua na lista', async () => {
    const f = abrirCronograma({
      'GET /api/unidades/u-1sb/acervo/busca': { status: 200, corpo: [{ tipo: 'material', id: 'am-1', nome: 'Vídeo de abordagem', pastaId: 'p1', caminho: 'Doutrina', deBaixo: false }, { tipo: 'material', id: 'am-2', nome: 'Vídeo de baixo', pastaId: 'p2', caminho: 'Da SB', deBaixo: true }, { tipo: 'pasta', id: 'p1', nome: 'Doutrina', pastaId: 'p1', caminho: '', deBaixo: false }] },
      'POST /api/instrucoes/i-1/materiais': { status: 201, corpo: instrucao() },
    });
    abrir('/instrucoes/cronograma');
    await userEvent.click(await screen.findByRole('button', { name: /Salvamento aquático/ }));
    await screen.findByRole('form', { name: 'Editar instrução' });
    // o material de arquivo que já existe fica na lista, e já não há onde juntar arquivo ou link solto
    expect(screen.getByText(/Arquivo: manual-sa.pdf/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Arquivo (até 4 MB)')).toBeNull();
    expect(screen.queryByLabelText('Título do material')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Escolher do acervo' }));
    const janela = await screen.findByRole('dialog');
    expect(within(janela).getByText('Digite pelo menos 2 letras ou escolha uma tag.')).toBeInTheDocument();
    await userEvent.type(within(janela).getByLabelText('Buscar material no acervo'), 'abord');
    const lista = await within(janela).findByRole('list', { name: 'Materiais do acervo' });
    // só o material que a unidade da instrução vê: a pasta achada e o material de baixo não se juntam
    expect(within(lista).getAllByRole('listitem')).toHaveLength(1);
    expect(within(lista).queryByText('Vídeo de baixo')).toBeNull();
    await userEvent.click(within(lista).getByRole('button', { name: 'Juntar Vídeo de abordagem' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/instrucoes/i-1/materiais')).toEqual({ acervoMaterialId: 'am-1' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('o material do acervo que foi apagado fica na lista como "Material apagado"', async () => {
    const apagada = instrucao();
    apagada.materiais = [{ id: 'mat-9', titulo: 'Vídeo antigo', link: null, arquivo: null, arquivoApagado: false, acervoMaterialId: null, materialApagado: true }];
    abrirCronograma({ 'GET /api/unidades/u-1sb/instrucoes': { status: 200, corpo: [apagada] } });
    abrir('/instrucoes/cronograma');
    await userEvent.click(await screen.findByRole('button', { name: /Salvamento aquático/ }));
    await screen.findByRole('form', { name: 'Editar instrução' });
    expect(screen.getByText('Vídeo antigo')).toBeInTheDocument();
    expect(screen.getByText('Material apagado')).toBeInTheDocument();
  });

  it('a função do adjunto de dia se escolhe entre as funções da unidade', async () => {
    const f = abrirCronograma({ 'PUT /api/unidades/u-1sb/instrucoes/config': { status: 200, corpo: { funcaoAdjuntoId: 'f-adj', propria: 'f-adj', daUnidade: { id: 'u-1sb', sigla: '1ª SB' } } } });
    abrir('/instrucoes/cronograma');
    await userEvent.click(await screen.findByRole('button', { name: /Salvamento aquático/ }));
    await screen.findByRole('form', { name: 'Editar instrução' });
    await userEvent.selectOptions(screen.getByLabelText('Função do adjunto de dia'), 'f-adj');
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-1sb/instrucoes/config')).toEqual({ funcaoAdjuntoId: 'f-adj' }));
  });
});

describe('o painel (6.88)', () => {
  const painel = (): PainelDaSemana => ({
    semana: { de: somarDiasDe(HOJE, -3), ate: somarDiasDe(HOJE, 3) },
    instrucoes: [{
      id: 'i-1', titulo: 'Salvamento aquático', inicio: somarDiasDe(HOJE, -2), fim: somarDiasDe(HOJE, 2), leitura: { leram: 18, total: 24 },
      dias: [{ data: somarDiasDe(HOJE, -2), registrado: true }, { data: somarDiasDe(HOJE, -1), registrado: false }, { data: HOJE, registrado: true }, { data: somarDiasDe(HOJE, 1), registrado: false }, { data: somarDiasDe(HOJE, 2), registrado: false }],
      pendentes: {
        naoLeram: [{ militarId: 'm-tav', nome: 'CB TAVARES', semAcesso: true }, { militarId: 'm-cor', nome: 'SD CORREIA', semAcesso: false }],
        ausentes: [{ militarId: 'm-alm', nome: 'CB ALMEIDA', data: somarDiasDe(HOJE, -2), motivo: 'consulta médica' }, { militarId: 'm-bra', nome: 'SD BRAGA', data: somarDiasDe(HOJE, -2), motivo: null }],
      },
    }],
  });

  it('o painel mostra "sem registro" e Registrar a leitura para quem não tem acesso', async () => {
    const f = api({ 'GET /api/unidades/u-1sb/instrucoes/painel': { status: 200, corpo: painel() }, 'POST /api/instrucoes/i-1/leituras': { status: 200, corpo: instrucao() } }, GESTOR);
    abrir('/instrucoes/painel');
    expect(await screen.findByText('18 de 24')).toBeInTheDocument();
    expect(screen.getByText('2 de 3')).toBeInTheDocument();
    // o dia passado sem registro fica "sem registro"; o que vem aí, não
    const dias = within(screen.getByRole('list', { name: 'Dias da semana' }));
    expect(dias.getAllByText('sem registro').length).toBeGreaterThanOrEqual(1);
    expect(dias.getAllByText('A vir')).toHaveLength(2);
    // quem ainda não criou o acesso aparece marcado, com "Registrar a leitura"; os outros não têm o botão
    const nao = within(screen.getByRole('region', { name: /Ainda não leram/ }));
    expect(nao.getByText('ainda não criou o acesso')).toBeInTheDocument();
    expect(nao.getAllByRole('button', { name: /Registrar a leitura/ })).toHaveLength(1);
    await userEvent.click(nao.getByRole('button', { name: 'Registrar a leitura de CB TAVARES' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/instrucoes/i-1/leituras')).toEqual({ militarId: 'm-tav' }));
    // os que estiveram de serviço e não participaram, com o motivo
    const ausentes = within(screen.getByRole('region', { name: /Estiveram de serviço e não participaram/ }));
    expect(ausentes.getByText(/consulta médica/)).toBeInTheDocument();
    expect(ausentes.getByText(/sem motivo/)).toBeInTheDocument();
  });

  // 6.270 (item 207): tocar no dia "Registrado" abre o registro daquele dia, só para ler
  describe('o registro do dia (6.270)', () => {
    const DIA_REGISTRADO = somarDiasDe(HOJE, -2);
    const registro = (extra: Partial<RegistrosDoDia['registros'][number]> = {}): RegistrosDoDia['registros'][number] => ({
      unidadeId: 'u-1sb', sigla: '1ª SB', horario: '10:00', quemMinistrou: 'CAP FICTICIO', adjunto: 'SD FALCAO', observacao: 'Chuva forte', registradaPor: 'SD FALCAO', enviadaEm: '2026-12-03T13:00:00Z',
      presentes: [{ nome: 'SD FALCAO' }, { nome: 'CB ALMEIDA' }], ausentes: [{ nome: 'SD BRAGA', motivo: 'Consulta médica' }, { nome: 'SD LIMA', motivo: null }],
      fotos: [{ id: 'f-1', enviadaEm: '2026-12-03T13:00:00Z', enviadaPor: 'SD FALCAO', apagadaEm: null }], ...extra,
    });
    const rota = `GET /api/unidades/u-1sb/instrucoes/i-1/registros`;
    const abrirPainel = (registros: RegistrosDoDia['registros']) => {
      const f = api({
        'GET /api/unidades/u-1sb/instrucoes/painel': { status: 200, corpo: painel() },
        [rota]: { status: 200, corpo: { data: DIA_REGISTRADO, registros } },
        'GET /api/unidades/u-1sb/aplicacao/fotos/f-1': { status: 200, corpo: 'conteudo' },
      }, GESTOR);
      abrir('/instrucoes/painel');
      return f;
    };
    const rotuloDoDia = `Ver o registro de ${diaDaSemanaEMes(DIA_REGISTRADO)}`;

    it('tocar no dia Registrado abre o registro com a presença e as fotos', async () => {
      const f = abrirPainel([registro()]);
      await userEvent.click(await screen.findByRole('button', { name: rotuloDoDia }));
      const janela = within(await screen.findByRole('dialog', { name: `Salvamento aquático: ${diaDaSemanaEMes(DIA_REGISTRADO)}` }));
      expect(janela.getByText(/10:00/)).toBeInTheDocument();
      expect(janela.getByText(/CAP FICTICIO/)).toBeInTheDocument();
      expect(janela.getByText(/SD FALCAO/, { selector: 'dd, p, span' })).toBeInTheDocument();
      expect(janela.getByRole('heading', { name: 'Presentes (2)' })).toBeInTheDocument();
      expect(janela.getByRole('heading', { name: 'Não participaram (2)' })).toBeInTheDocument();
      expect(janela.getByText('CB ALMEIDA')).toBeInTheDocument();
      expect(janela.getByText(/Consulta médica/)).toBeInTheDocument();
      expect(janela.getByText(/sem motivo/)).toBeInTheDocument();
      expect(janela.getByText('Chuva forte')).toBeInTheDocument();
      expect(await janela.findByRole('img', { name: 'Foto 1 da instrução' })).toHaveAttribute('src', expect.stringMatching(/^blob:/));
      expect(chamadasA(f, rota)).toBe(1);
    });

    it('o dia sem registro e o que ainda vem não são botão', async () => {
      abrirPainel([registro()]);
      await screen.findByRole('button', { name: rotuloDoDia });
      // o painel de teste tem 2 dias registrados (há 2 dias e hoje): são os únicos botões da lista
      const dias = within(screen.getByRole('list', { name: 'Dias da semana' }));
      expect(dias.getAllByRole('button')).toHaveLength(2);
      expect(dias.getAllByText('A vir')).toHaveLength(2);
    });

    it('a foto apagada aparece como "foto apagada em dd/mm/aaaa", e a janela não tem botão de apagar foto', async () => {
      abrirPainel([registro({ fotos: [{ id: 'f-1', enviadaEm: '2026-12-03T13:00:00Z', enviadaPor: null, apagadaEm: '2026-12-14' }, { id: 'f-2', enviadaEm: '2026-12-03T13:00:00Z', enviadaPor: null, apagadaEm: null }] })]);
      await userEvent.click(await screen.findByRole('button', { name: rotuloDoDia }));
      const janela = within(await screen.findByRole('dialog'));
      expect(await janela.findByText('foto apagada em 14/12/2026')).toBeInTheDocument();
      expect(janela.queryByRole('button', { name: /Apagar/ })).toBeNull();
      expect(janela.queryByLabelText('Pôr foto')).toBeNull();
    });

    it('com dois registros no dia (duas subunidades), a janela mostra os dois, cada um com a sigla', async () => {
      abrirPainel([registro(), registro({ unidadeId: 'u-2sb', sigla: '2ª SB', quemMinistrou: 'TEN OUTRO', presentes: [], ausentes: [], fotos: [], observacao: null, adjunto: null })]);
      await userEvent.click(await screen.findByRole('button', { name: rotuloDoDia }));
      const janela = within(await screen.findByRole('dialog'));
      expect(janela.getByRole('heading', { name: '1ª SB' })).toBeInTheDocument();
      expect(janela.getByRole('heading', { name: '2ª SB' })).toBeInTheDocument();
      expect(janela.getByText(/TEN OUTRO/)).toBeInTheDocument();
    });
  });

  it('o painel é de quem escala: o militar comum vê a frase', async () => {
    api({}, COMUM);
    abrir('/instrucoes/painel');
    expect(await screen.findByText('O painel é de quem cuida da Instrução da unidade.')).toBeInTheDocument();
  });
});

describe('a segunda volta (6.117)', () => {
  const menu = () => screen.findByRole('navigation', { name: 'Navegação principal' });
  const REGISTRAR = 'Registrar a instrução de hoje';

  it('quem está de serviço hoje acha "Registrar a instrução de hoje" no menu, mesmo sem o assunto Instrução', async () => {
    api({ '/api/minhas-instrucoes': { status: 200, corpo: minhas({ deServicoHoje: { unidadeId: 'u-1sb' } }) } });
    abrir('/instrucoes');
    expect(await within(await menu()).findByRole('link', { name: REGISTRAR })).toHaveAttribute('href', '/instrucoes/registrar');
  });

  it('quem não está de serviço na unidade da lotação não vê o item (Review Focus 4)', async () => {
    api();
    abrir('/instrucoes');
    await screen.findByText('Salvamento aquático');
    expect(within(await menu()).queryByRole('link', { name: REGISTRAR })).toBeNull();
  });

  it('o substituto registra na unidade da lotação, em que está de serviço', async () => {
    const f = api({ '/api/minhas-instrucoes': { status: 200, corpo: minhas({ deServicoHoje: { unidadeId: 'u-lot' } }) } });
    abrir('/instrucoes/registrar');
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-lot/aplicacao')).toBeGreaterThan(0));
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/aplicacao')).toBe(0);
  });

  // quem não é gestor só registra onde está de serviço (a API recusa o resto): o nível de escalante na unidade de trabalho não muda isso
  it('o escalante de serviço registra na unidade da lotação; o gestor da unidade de trabalho continua nela', async () => {
    const rotas = { '/api/minhas-instrucoes': { status: 200, corpo: minhas({ deServicoHoje: { unidadeId: 'u-lot' } }) } };
    const escalante = api(rotas, EU_EXEMPLO);
    abrir('/instrucoes/registrar');
    await waitFor(() => expect(chamadasA(escalante, 'GET /api/unidades/u-lot/aplicacao')).toBeGreaterThan(0));
    expect(chamadasA(escalante, 'GET /api/unidades/u-1sb/aplicacao')).toBe(0);
    cleanup();
    const gestor = api(rotas, GESTOR);
    abrir('/instrucoes/registrar');
    await waitFor(() => expect(chamadasA(gestor, 'GET /api/unidades/u-1sb/aplicacao')).toBeGreaterThan(0));
    expect(chamadasA(gestor, 'GET /api/unidades/u-lot/aplicacao')).toBe(0);
  });

  it('fora do próprio dia a tela diz o porquê e desliga o envio', async () => {
    const aplicacao: AplicacaoDoDia = {
      data: HOJE, instrucoes: [instrucao()], instrucaoId: 'i-1', podeCorrigir: false, podeApagarFoto: false, adjuntoEscalado: null, deServicoNoDia: [], registro: null, sairamPorAfastamento: [], adjuntoQueSaiu: null,
      lista: [{ militarId: 'm-alm', nome: 'SD ALMEIDA', servico: 'Pronto A', presente: true, motivo: null }],
    };
    api({ 'GET /api/unidades/u-1sb/aplicacao': { status: 200, corpo: aplicacao } });
    abrir('/instrucoes/registrar');
    expect(await screen.findByText('Fora da gestão, a instrução só é registrada no próprio dia.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Horário da instrução'), { target: { value: '10:00' } });
    await screen.findByRole('list', { name: 'Quem estava de serviço' });
    expect(screen.getByRole('button', { name: 'Enviar o registro' })).toBeDisabled();
  });

  const painelCom = (n: number): PainelDaSemana => ({
    semana: { de: somarDiasDe(HOJE, -3), ate: somarDiasDe(HOJE, 3) },
    instrucoes: [{
      id: 'i-1', titulo: 'Salvamento aquático', inicio: somarDiasDe(HOJE, -2), fim: somarDiasDe(HOJE, 2), leitura: { leram: 0, total: n }, dias: [],
      pendentes: { naoLeram: Array.from({ length: n }, (_, i) => ({ militarId: `m-${i}`, nome: `SD PENDENTE ${i + 1}`, semAcesso: false })), ausentes: [] },
    }],
  });
  const naoLeram = async (n: number) => {
    api({ 'GET /api/unidades/u-1sb/instrucoes/painel': { status: 200, corpo: painelCom(n) } }, GESTOR);
    abrir('/instrucoes/painel');
    return within(await screen.findByRole('region', { name: /Ainda não leram/ }));
  };

  it('"Ainda não leram" mostra os 10 primeiros, e "Ver todos" abre a lista inteira', async () => {
    const r = await naoLeram(13);
    expect(r.getAllByRole('listitem')).toHaveLength(10);
    await userEvent.click(r.getByRole('button', { name: 'Ver todos (13)' }));
    expect(r.getAllByRole('listitem')).toHaveLength(13);
    expect(r.queryByRole('button', { name: /Ver todos/ })).toBeNull();
  });

  it('com exatamente 10 não há "Ver todos" (Review Focus 5)', async () => {
    const r = await naoLeram(10);
    expect(r.getAllByRole('listitem')).toHaveLength(10);
    expect(r.queryByRole('button', { name: /Ver todos/ })).toBeNull();
  });
});
