import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.96, Tarefa 2: os militares de outras unidades saem das Configurações da escala e viram a aba "De outras unidades" de Militares; trazer e tirar são de quem escala na unidade.
// Dados fictícios (matrículas 100xxx-x).
fixarHoje();

const LISTA_DE_MILITARES = [
  { id: 'm1', matricula: '100001-1', posto: 'SD', quadro: { id: 'q-qbmg', sigla: 'QBMG' }, nomeGuerra: 'ANDRADE', equipe: 'Alfa', jornada: 'pronto', motorista: null, voluntarioPjes: false, ativo: true, situacao: 'Disponível', pendencias: [] },
];
const EQUIPE = { id: 'e-alfa', nome: 'Alfa', tipo: 'pronto', posicaoCiclo: 1, ativa: true, unidadeId: 'u-cbmpe', unidadeSigla: 'CBMPE', daCorporacao: true, herdada: true };
function api(extra: Parameters<typeof simularApi>[0] = {}, eu: typeof EU_EXEMPLO = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/unidades/u-1sb/militares': { status: 200, corpo: LISTA_DE_MILITARES },
    'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [EQUIPE] },
    ...extra,
  });
}

describe('militares de outras unidades: a aba de Militares (6.36, movida na 6.96)', () => {
  const EXTERNOS = '/api/unidades/u-1sb/externos';
  const BUSCA = '/api/consulta/militares';
  const alfa = { vinculoId: 'v1', militarId: 'm-alfa', posto: 'SD', nomeGuerra: 'ALFA', matricula: '100101-1', lotacao: '2ª SB', desde: '2026-11-10', ate: null };
  const linhaDaBusca = (id: string, nomeGuerra: string, extra: Record<string, unknown> = {}) => ({
    id, postoGrad: 'CB', nomeGuerra, nomeCompleto: `Fulano ${nomeGuerra}`, matricula: '100102-2', lotacao: '2ª SB', quadro: 'QBMG', daUnidade: false, ...extra,
  });
  const abrirAba = async () => {
    abrir('/militares');
    await userEvent.click(await screen.findByRole('tab', { name: 'De outras unidades' }));
    return await screen.findByRole('heading', { name: 'Militares de outras unidades' });
  };
  const comEscalas = (extra: Parameters<typeof simularApi>[0] = {}, eu: typeof EU_EXEMPLO = EU_EXEMPLO) => api(extra, eu);

  it('lista os externos vigentes: patente, nome, matrícula, "lotado em" a unidade de origem e desde quando', async () => {
    comEscalas({ [`GET ${EXTERNOS}`]: { status: 200, corpo: [alfa] } });
    await abrirAba();
    const lista = await screen.findByRole('list', { name: 'Militares de outras unidades na escala' });
    const item = within(lista).getAllByRole('listitem')[0]!;
    expect(item).toHaveTextContent('SD');
    expect(item).toHaveTextContent('ALFA');
    expect(item).toHaveTextContent('100101-1');
    expect(item).toHaveTextContent('lotado em 2ª SB');
    expect(item).toHaveTextContent('Desde 10/11/2026');
    expect(item).not.toHaveTextContent('até');
  });

  // 6.121: o período do vínculo aparece na linha; o futuro diz "A partir de" e o fim marcado, "até" (hoje é 17/11/2026)
  it('a linha diz o período: "Desde" no que já vale, "A partir de" no que começa depois, e "até" quando tem fim', async () => {
    const bravo = { ...alfa, vinculoId: 'v2', militarId: 'm-bravo', nomeGuerra: 'BRAVO', desde: '2026-12-01', ate: '2026-12-31' };
    const charlie = { ...alfa, vinculoId: 'v3', militarId: 'm-charlie', nomeGuerra: 'CHARLIE', desde: '2026-11-17', ate: '2026-11-17' };
    comEscalas({ [`GET ${EXTERNOS}`]: { status: 200, corpo: [alfa, bravo, charlie] } });
    await abrirAba();
    const lista = await screen.findByRole('list', { name: 'Militares de outras unidades na escala' });
    const linha = (nome: string) => within(lista).getByText(nome).closest('li')!;
    expect(linha('ALFA')).toHaveTextContent('Desde 10/11/2026');
    expect(linha('BRAVO')).toHaveTextContent('A partir de 01/12/2026 até 31/12/2026');
    expect(linha('CHARLIE')).toHaveTextContent('Desde 17/11/2026 até 17/11/2026');
  });

  const abrirPeriodo = async (quem = 'SD ALFA') => {
    await abrirAba();
    await userEvent.click(await screen.findByRole('button', { name: `Mudar período de ${quem}` }));
    return screen.getByRole('form', { name: `Período de ${quem}` });
  };

  it('"Mudar período" abre "Desde" preenchido e "Até" vazio, com a dica; "Cancelar" fecha sem enviar nada', async () => {
    const f = comEscalas({ [`GET ${EXTERNOS}`]: { status: 200, corpo: [alfa] } });
    const form = await abrirPeriodo();
    const desde = within(form).getByLabelText('Desde');
    expect(desde).toHaveValue('2026-11-10');
    expect(desde).toHaveFocus();
    const ate = within(form).getByLabelText('Até');
    expect(ate).toHaveValue('');
    expect(ate).toHaveAccessibleDescription('Vazio: até alguém tirar');
    await userEvent.click(within(form).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('form', { name: 'Período de SD ALFA' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mudar período de SD ALFA' })).toHaveFocus();
    expect(chamadasA(f, `PATCH ${EXTERNOS}/v1`)).toBe(0);
  });

  it('"Salvar período" manda o desde e o até vazio como null, avisa e fecha', async () => {
    const rotas: Parameters<typeof simularApi>[0] = {
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/militares': { status: 200, corpo: LISTA_DE_MILITARES },
      'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [EQUIPE] },
      [`GET ${EXTERNOS}`]: { status: 200, corpo: [alfa] },
      [`PATCH ${EXTERNOS}/v1`]: { status: 200, corpo: { ...alfa, desde: '2026-11-01' } },
    };
    const f = simularApi(rotas);
    const form = await abrirPeriodo();
    await userEvent.clear(within(form).getByLabelText('Desde'));
    await userEvent.type(within(form).getByLabelText('Desde'), '2026-11-01');
    rotas[`GET ${EXTERNOS}`] = { status: 200, corpo: [{ ...alfa, desde: '2026-11-01' }] };
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar período' }));
    await waitFor(() => expect(chamadasA(f, `PATCH ${EXTERNOS}/v1`)).toBe(1));
    expect(corpoEnviado(f, `PATCH ${EXTERNOS}/v1`)).toEqual({ desde: '2026-11-01', ate: null });
    expect(await screen.findByText('Período de SD ALFA salvo.')).toBeInTheDocument();
    expect(await screen.findByText('Desde 01/11/2026')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Período de SD ALFA' })).toBeNull();
  });

  it('o vínculo com fim abre com o "Até" preenchido; a recusa da API aparece no formulário, que continua aberto', async () => {
    const comFim = { ...alfa, ate: '2026-11-30' };
    const recusa = 'Este militar já tem outro período na escala de 1ª SB nessas datas.';
    const f = comEscalas({ [`GET ${EXTERNOS}`]: { status: 200, corpo: [comFim] }, [`PATCH ${EXTERNOS}/v1`]: { status: 409, corpo: { erro: recusa } } });
    const form = await abrirPeriodo();
    expect(within(form).getByLabelText('Até')).toHaveValue('2026-11-30');
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar período' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent(recusa);
    expect(corpoEnviado(f, `PATCH ${EXTERNOS}/v1`)).toEqual({ desde: '2026-11-10', ate: '2026-11-30' });
    expect(screen.getByRole('form', { name: 'Período de SD ALFA' })).toBeInTheDocument();
  });

  it('sem nenhum, diz que a escala de 1ª SB não tem militar de outra unidade', async () => {
    comEscalas({ [`GET ${EXTERNOS}`]: { status: 200, corpo: [] } });
    await abrirAba();
    expect(await screen.findByText('Nenhum militar de outra unidade na escala de 1ª SB.')).toBeInTheDocument();
  });

  // 6.290 (item 251): a busca para trazer um militar sai do fim da lista e vai para o topo, presa ao rolar; o resultado fica logo abaixo dela
  describe('a busca no topo da lista (6.290)', () => {
    const outro = { ...alfa, vinculoId: 'v2', militarId: 'm-bravo', posto: 'CB', nomeGuerra: 'BRAVO', matricula: '100103-3' };
    const antes = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const campo = () => screen.findByLabelText('Buscar militar de outra unidade por nome ou matrícula');
    const buscarSouza = async () => {
      await userEvent.type(await campo(), 'souza');
      await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
      return screen.findByRole('list', { name: 'Resultado da busca' });
    };
    const rotas = (externos: unknown[] = [alfa, outro]) => ({
      [`GET ${EXTERNOS}`]: { status: 200 as const, corpo: externos },
      [`GET ${BUSCA}`]: { status: 200 as const, corpo: { militares: [linhaDaBusca('m-souza', 'SOUZA')], haMais: false } },
    });

    it('o campo de busca vem logo depois do cabeçalho e antes da lista dos já trazidos', async () => {
      comEscalas(rotas());
      const titulo = await abrirAba();
      const lista = await screen.findByRole('list', { name: 'Militares de outras unidades na escala' });
      const busca = await campo();
      expect(antes(titulo, busca)).toBe(true);
      expect(antes(busca, lista)).toBe(true);
      expect(antes(screen.getByRole('button', { name: 'Buscar' }), lista)).toBe(true);
    });

    it('o resultado da busca aparece logo abaixo do campo, antes da lista dos já trazidos', async () => {
      comEscalas(rotas());
      await abrirAba();
      const resultado = await buscarSouza();
      const lista = await screen.findByRole('list', { name: 'Militares de outras unidades na escala' });
      expect(antes(await campo(), resultado)).toBe(true);
      expect(antes(resultado, lista)).toBe(true);
    });

    it('a busca fica presa no alto ao rolar a lista, e o resultado não (a lista não some com um resultado comprido)', async () => {
      comEscalas(rotas());
      await abrirAba();
      const resultado = await buscarSouza();
      const presa = (await campo()).closest('.sticky')!;
      expect(presa).toHaveClass('sticky', 'top-0', 'bg-superficie');
      expect(presa).toContainElement(screen.getByRole('button', { name: 'Buscar' }));
      expect(presa).not.toContainElement(resultado);
      expect(resultado.closest('.sticky')).toBeNull();
    });

    it('a ordem do teclado: o campo, o Buscar, o resultado (Trazer) e só então a lista (Mudar período)', async () => {
      comEscalas(rotas());
      await abrirAba();
      await buscarSouza();
      const ordem = screen.getAllByRole('button').concat(screen.getAllByRole('textbox')).filter((e) => ['Buscar', 'Trazer CB SOUZA', 'Mudar período de SD ALFA'].includes(e.getAttribute('aria-label') ?? e.textContent?.trim() ?? '') || e.id === 'externo-busca');
      const nomes = ordem.sort((a, b) => (antes(a, b) ? -1 : 1)).map((e) => (e.id === 'externo-busca' ? 'campo' : e.getAttribute('aria-label') ?? e.textContent?.trim()));
      expect(nomes).toEqual(['campo', 'Buscar', 'Trazer CB SOUZA', 'Mudar período de SD ALFA']);
    });

    it('com a lista vazia, a frase "Nenhum militar de outra unidade…" continua aparecendo, agora abaixo da busca', async () => {
      comEscalas(rotas([]));
      await abrirAba();
      const frase = await screen.findByText('Nenhum militar de outra unidade na escala de 1ª SB.');
      expect(antes(await campo(), frase)).toBe(true);
    });

    it('a área que rola deixa folga no alto para o foco (Shift+Tab não esconde o botão atrás da barra presa)', async () => {
      comEscalas(rotas());
      const titulo = await abrirAba();
      expect(titulo.closest('section')).toHaveClass('overflow-y-auto', 'scroll-pt-28');
    });

    it('a borda: o contêiner da busca fecha embaixo (border-b) e não leva a borda de cima de antes', async () => {
      comEscalas(rotas());
      await abrirAba();
      const presa = (await campo()).closest('.sticky')!;
      expect(presa).toHaveClass('border-b', 'border-linha');
      expect(presa).not.toHaveClass('border-t');
    });
  });

  it('o escalante tira: a confirmação fixa, o DELETE do vínculo e o aviso; Cancelar não manda nada', async () => {
    // as rotas são montadas aqui (e não por `api`, que copia o objeto): depois de tirar, a lista volta a ser pedida e já vem vazia
    const rotas: Parameters<typeof simularApi>[0] = {
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/militares': { status: 200, corpo: LISTA_DE_MILITARES },
      'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [EQUIPE] },
      [`GET ${EXTERNOS}`]: { status: 200, corpo: [alfa] },
      [`DELETE ${EXTERNOS}/v1`]: { status: 204 },
    };
    const f = simularApi(rotas);
    await abrirAba();
    await userEvent.click(await screen.findByRole('button', { name: 'Tirar SD ALFA' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Tirar SD ALFA da escala de 1ª SB?' });
    expect(dialogo).toHaveTextContent('Os serviços já lançados ficam.');
    await responderConfirmacao('Cancelar');
    expect(chamadasA(f, `DELETE ${EXTERNOS}/v1`)).toBe(0);
    rotas[`GET ${EXTERNOS}`] = { status: 200, corpo: [] };
    await userEvent.click(screen.getByRole('button', { name: 'Tirar SD ALFA' }));
    await responderConfirmacao('Tirar');
    await waitFor(() => expect(chamadasA(f, `DELETE ${EXTERNOS}/v1`)).toBe(1));
    expect(await screen.findByText('SD ALFA saiu da escala de 1ª SB.')).toBeInTheDocument();
    expect(await screen.findByText('Nenhum militar de outra unidade na escala de 1ª SB.')).toBeInTheDocument();
  });

  it('o escalante busca por nome ou matrícula e traz: "Trazer" em quem é de outra unidade, o POST e o aviso', async () => {
    const rotas: Parameters<typeof simularApi>[0] = {
      [`GET ${EXTERNOS}`]: { status: 200, corpo: [] },
      [`GET ${BUSCA}`]: { status: 200, corpo: { militares: [linhaDaBusca('m-bravo', 'BRAVO')], haMais: false } },
      [`POST ${EXTERNOS}`]: { status: 201, corpo: { ...alfa, vinculoId: 'v2', militarId: 'm-bravo', posto: 'CB', nomeGuerra: 'BRAVO' } },
    };
    const f = comEscalas(rotas);
    await abrirAba();
    await userEvent.type(await screen.findByLabelText('Buscar militar de outra unidade por nome ou matrícula'), 'bravo');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    rotas[`GET ${EXTERNOS}`] = { status: 200, corpo: [{ ...alfa, vinculoId: 'v2', militarId: 'm-bravo', posto: 'CB', nomeGuerra: 'BRAVO' }] };
    await userEvent.click(await screen.findByRole('button', { name: 'Trazer CB BRAVO' }));
    await waitFor(() => expect(chamadasA(f, `POST ${EXTERNOS}`)).toBe(1));
    expect(corpoEnviado(f, `POST ${EXTERNOS}`)).toEqual({ militarId: 'm-bravo' });
    expect(await screen.findByText('CB BRAVO agora está na escala de 1ª SB.')).toBeInTheDocument();
    // a busca é pedida com a unidade de trabalho, para a API dizer quem já é dela
    const url = f.mock.calls.map(([e]) => String(e)).find((u) => u.startsWith(BUSCA))!;
    expect(url).toContain('unidadeDeTrabalho=u-1sb');
    expect(url).toContain('texto=bravo');
  });

  it('Review Focus 4: militar da própria unidade (ou de baixo) aparece com "Já é desta unidade." e sem botão; quem já está na escala também não tem "Trazer"', async () => {
    comEscalas({
      [`GET ${EXTERNOS}`]: { status: 200, corpo: [alfa] },
      [`GET ${BUSCA}`]: {
        status: 200,
        corpo: { militares: [linhaDaBusca('m-daqui', 'DAQUI', { lotacao: '1ª SB', daUnidade: true }), linhaDaBusca('m-alfa', 'ALFA'), linhaDaBusca('m-bravo', 'BRAVO')], haMais: false },
      },
    });
    await abrirAba();
    await userEvent.type(await screen.findByLabelText('Buscar militar de outra unidade por nome ou matrícula'), 'alfa');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    const resultado = await screen.findByRole('list', { name: 'Resultado da busca' });
    const daqui = within(resultado).getByText('DAQUI').closest('li')!;
    expect(daqui).toHaveTextContent('Já é desta unidade.');
    expect(within(daqui).queryByRole('button')).toBeNull();
    const jaEsta = within(resultado).getByText('ALFA').closest('li')!;
    expect(jaEsta).toHaveTextContent('Já está na escala.');
    expect(within(jaEsta).queryByRole('button')).toBeNull();
    expect(within(resultado).getByRole('button', { name: 'Trazer CB BRAVO' })).toBeInTheDocument();
  });

  // 6.103: quem está no alcance da competência Escalas da unidade já pode ser escalado lá, sem ser trazido
  it('quem está no alcance diz "Já pode ser escalado aqui." e não tem "Trazer"', async () => {
    comEscalas({
      [`GET ${EXTERNOS}`]: { status: 200, corpo: [] },
      [`GET ${BUSCA}`]: { status: 200, corpo: { militares: [linhaDaBusca('m-perto', 'PERTO', { lotacao: 'DA', noAlcance: true }), linhaDaBusca('m-bravo', 'BRAVO', { noAlcance: false })], haMais: false } },
    });
    await abrirAba();
    await userEvent.type(await screen.findByLabelText('Buscar militar de outra unidade por nome ou matrícula'), 'perto');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    const resultado = await screen.findByRole('list', { name: 'Resultado da busca' });
    const perto = within(resultado).getByText('PERTO').closest('li')!;
    expect(perto).toHaveTextContent('Já pode ser escalado aqui.');
    expect(within(perto).queryByRole('button')).toBeNull();
    expect(within(resultado).getByRole('button', { name: 'Trazer CB BRAVO' })).toBeInTheDocument();
  });

  it('busca curta pede 3 letras, sem ir ao servidor; sem resultado, diz que não achou', async () => {
    const f = comEscalas({ [`GET ${EXTERNOS}`]: { status: 200, corpo: [] }, [`GET ${BUSCA}`]: { status: 200, corpo: { militares: [], haMais: false } } });
    await abrirAba();
    const campo = await screen.findByLabelText('Buscar militar de outra unidade por nome ou matrícula');
    await userEvent.type(campo, 'ab');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('Digite pelo menos 3 letras.')).toBeInTheDocument();
    expect(chamadasA(f, `GET ${BUSCA}`)).toBe(0);
    await userEvent.type(campo, 'c');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('Nenhum militar encontrado. Confira o nome ou a matrícula.')).toBeInTheDocument();
  });

  it('a recusa da API (já está na escala) aparece no aviso de erro', async () => {
    comEscalas({
      [`GET ${EXTERNOS}`]: { status: 200, corpo: [] },
      [`GET ${BUSCA}`]: { status: 200, corpo: { militares: [linhaDaBusca('m-bravo', 'BRAVO')], haMais: false } },
      [`POST ${EXTERNOS}`]: { status: 409, corpo: { erro: 'Já está na escala de 1ª SB.' } },
    });
    await abrirAba();
    await userEvent.type(await screen.findByLabelText('Buscar militar de outra unidade por nome ou matrícula'), 'bravo');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Trazer CB BRAVO' }));
    expect(await screen.findByText('Já está na escala de 1ª SB.')).toBeInTheDocument();
  });

  it('o escalante da unidade vê a lista, a busca e o botão de tirar (antes só o gestor)', async () => {
    comEscalas({ [`GET ${EXTERNOS}`]: { status: 200, corpo: [alfa] } });
    await abrirAba();
    const lista = await screen.findByRole('list', { name: 'Militares de outras unidades na escala' });
    expect(within(lista).getByText('ALFA')).toBeInTheDocument();
    expect(screen.getByLabelText('Buscar militar de outra unidade por nome ou matrícula')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tirar SD ALFA' })).toBeInTheDocument();
    expect(screen.queryByText(/Só o gestor/)).toBeNull();
  });

  it('Militares tem a aba "De outras unidades" ao lado da lista da unidade, e a lista de sempre continua na primeira', async () => {
    comEscalas({ [`GET ${EXTERNOS}`]: { status: 200, corpo: [alfa] } });
    abrir('/militares');
    expect(await screen.findByRole('tab', { name: 'Da unidade' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('ANDRADE')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'De outras unidades' }));
    expect(await screen.findByRole('list', { name: 'Militares de outras unidades na escala' })).toBeInTheDocument();
    // voltar à primeira aba mostra a lista de novo
    await userEvent.click(screen.getByRole('tab', { name: 'Da unidade' }));
    expect(await screen.findByText('ANDRADE')).toBeVisible();
  });

  it('quem não escala na unidade (sem nível de acesso) não vê a aba', async () => {
    // o assunto Escalas é dele, mas só sobre outra unidade (por competência): na unidade de trabalho ele não traz nem tira
    api({}, { ...EU_EXEMPLO, assuntos: [{ assunto: 'escalas', unidadeId: 'u-outra', incluiAbaixo: false, origem: 'competencia', alcanceCaminho: ['CBMPE', 'DGO', 'OUTRA'] }] });
    abrir('/militares');
    await screen.findByText('ANDRADE');
    expect(screen.queryByRole('tab', { name: 'De outras unidades' })).toBeNull();
  });
});
