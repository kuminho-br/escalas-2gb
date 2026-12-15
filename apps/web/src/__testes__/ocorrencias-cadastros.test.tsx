import type { AreaDeAtendimento, ClassificacaoDasOcorrencias, MotivoCadastrado, QuemDespacha } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, escolherNaArvore, EU_EXEMPLO, simularApi } from './apoio';

// 6.210.1: as telas dos cadastros das ocorrências (prancha 2 do mockup). Dados fictícios (D7).
const U = EU_EXEMPLO.unidades[0]!.id;
const api = (rotas: Parameters<typeof simularApi>[0]) => simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, ...rotas });

describe('Quem despacha', () => {
  const tela = (extra: Partial<QuemDespacha> = {}): QuemDespacha => ({
    podeEditar: true,
    pelaEscala: [{ militarId: 'm1', nome: 'SD LEMOS', unidadeSigla: '1ª SB', funcao: 'Despachante 1', inicio: '08:00', fim: '20:00' }],
    assumiram: [{ militarId: 'm2', nome: '2º SGT TAVARES', unidadeSigla: '2ª SB', fazendo: 'Chefe, ABT', assumidoEm: '2026-12-14T17:20:00.000Z' }],
    habilitados: [{ id: 'h1', militarId: 'm3', nome: 'CB GALVÃO', matricula: '100912-5', unidadeSigla: '1ª SB', incluidoPor: '2º TEN MEDEIROS', incluidoEm: '2026-12-02T12:00:00.000Z' }],
    ...extra,
  });
  const CAMINHO = `/api/unidades/${U}/ocorrencias`;

  it('mostra os três quadros; o gestor habilita pela busca e tira', async () => {
    const f = api({
      [`GET ${CAMINHO}/despacho`]: { status: 200, corpo: tela() },
      'GET /api/consulta/militares': { status: 200, corpo: { militares: [{ id: 'm9', postoGrad: 'SD', nomeGuerra: 'NOGUEIRA', nomeCompleto: null, matricula: '101288-3', lotacao: '1ª SB / 2º GB', quadro: null }], haMais: false } },
      [`POST ${CAMINHO}/despachantes`]: { status: 201, corpo: { id: 'h9' } },
      [`DELETE ${CAMINHO}/despachantes/h1`]: { status: 204 },
    });
    abrir('/ocorrencias/quem-despacha');
    const escala = within(await screen.findByRole('region', { name: 'Pela escala, agora' }));
    expect(escala.getByText('SD LEMOS')).toBeInTheDocument();
    expect(escala.getByText('Despachante 1, 1ª SB')).toBeInTheDocument();
    expect(escala.getByText('das 08h às 20h')).toBeInTheDocument();
    const assumiram = within(screen.getByRole('region', { name: 'Assumiram neste serviço' }));
    expect(assumiram.getByText('Chefe, ABT, 2ª SB')).toBeInTheDocument();
    expect(assumiram.getByText('assumiu às 14h20')).toBeInTheDocument();
    const habilitados = within(screen.getByRole('region', { name: /^Habilitados/ }));
    expect(habilitados.getByText('100912-5')).toBeInTheDocument();
    expect(habilitados.getByText('incluído por 2º TEN MEDEIROS em 02/12/2026')).toBeInTheDocument();
    await userEvent.click(habilitados.getByRole('button', { name: 'Habilitar militar' }));
    await userEvent.type(habilitados.getByLabelText('Militar'), 'nog');
    await userEvent.click(await habilitados.findByRole('button', { name: /NOGUEIRA/ }));
    await waitFor(() => expect(corpoEnviado(f, `POST ${CAMINHO}/despachantes`)).toEqual({ militarId: 'm9' }));
    await userEvent.click(habilitados.getByRole('button', { name: 'Tirar CB GALVÃO' }));
    await waitFor(() => expect(chamadasA(f, `DELETE ${CAMINHO}/despachantes/h1`)).toBe(1));
  });

  it('quem não mantém a lista vê sem os botões; quem não vê o cadastro lê a frase', async () => {
    api({ [`GET ${CAMINHO}/despacho`]: { status: 200, corpo: tela({ podeEditar: false }) } });
    abrir('/ocorrencias/quem-despacha');
    await screen.findByText('CB GALVÃO');
    expect(screen.queryByRole('button', { name: /Habilitar|Tirar/ })).toBeNull();
    expect(screen.getByText(/Só o gestor altera\./)).toBeInTheDocument();
  });

  it('o 403 aparece como frase', async () => {
    api({ [`GET ${CAMINHO}/despacho`]: { status: 403, corpo: { erro: 'Só quem tem nível de acesso no grupamento, ou a competência Ocorrências, vê este cadastro.' } } });
    abrir('/ocorrencias/quem-despacha');
    expect(await screen.findByRole('alert')).toHaveTextContent('Só quem tem nível de acesso no grupamento');
  });
});

describe('Classificação', () => {
  const k: ClassificacaoDasOcorrencias = {
    naturezas: [
      { id: 'n1', nome: 'Incêndio', ordemNoMapa: 1, grupos: [{ id: 'g1', nome: 'Em vegetação', subgrupos: [{ id: 's1', nome: 'Em mata', pedeArea: true }] }, { id: 'g2', nome: 'Em edificação', subgrupos: [] }] },
      { id: 'n2', nome: 'Salvamento', ordemNoMapa: 2, grupos: [] },
    ],
    outros: [{ texto: 'Fogo em lixão', naturezaId: 'n1', natureza: 'Incêndio', grupoId: 'g1', grupo: 'Em vegetação', vezes: 3 }],
  };
  const B = '/api/ocorrencias/cadastros';

  it('anda pelos três níveis, cria, marca "pede área" e transforma o "Outro" em item', async () => {
    const f = api({
      [`GET ${B}/classificacao`]: { status: 200, corpo: k },
      [`POST ${B}/naturezas`]: { status: 201, corpo: { id: 'n9' } },
      [`PATCH ${B}/subgrupos/s1`]: { status: 200, corpo: { id: 's1' } },
      [`POST ${B}/outros/virar`]: { status: 201, corpo: { id: 's9' } },
    });
    abrir('/ocorrencias/classificacao');
    const naturezas = within(await screen.findByRole('region', { name: 'Natureza' }));
    expect(naturezas.getByRole('button', { name: 'Incêndio' })).toHaveAttribute('aria-pressed', 'true');
    const grupos = within(screen.getByRole('region', { name: 'Grupo' }));
    expect(grupos.getByRole('button', { name: 'Em vegetação' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(naturezas.getByRole('button', { name: 'Salvamento' }));
    expect(grupos.getByText('Esta natureza não tem grupos.')).toBeInTheDocument();
    await userEvent.click(naturezas.getByRole('button', { name: 'Incêndio' }));
    await userEvent.click(within(screen.getByRole('region', { name: 'Subgrupo' })).getByRole('checkbox', { name: 'Pede área atingida: Em mata' }));
    await waitFor(() => expect(corpoEnviado(f, `PATCH ${B}/subgrupos/s1`)).toEqual({ nome: 'Em mata', pedeArea: false }));
    await userEvent.click(naturezas.getByRole('button', { name: 'Nova natureza' }));
    await userEvent.type(naturezas.getByLabelText('Nome'), 'Prevenção');
    await userEvent.click(naturezas.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, `POST ${B}/naturezas`)).toEqual({ nome: 'Prevenção' }));
    await userEvent.click(screen.getByRole('button', { name: 'Virar item da lista: Fogo em lixão' }));
    await waitFor(() => expect(corpoEnviado(f, `POST ${B}/outros/virar`)).toEqual({ grupoId: 'g1', texto: 'Fogo em lixão' }));
  });

  it('renomeia o item escolhido e apaga, com a frase de quando está em uso', async () => {
    const f = api({
      [`GET ${B}/classificacao`]: { status: 200, corpo: k },
      [`PATCH ${B}/naturezas/n1`]: { status: 200, corpo: { id: 'n1' } },
      [`DELETE ${B}/naturezas/n1`]: { status: 409, corpo: { erro: 'Não dá para remover: o cadastro já está em uso.' } },
    });
    abrir('/ocorrencias/classificacao');
    const naturezas = within(await screen.findByRole('region', { name: 'Natureza' }));
    await userEvent.click(naturezas.getByRole('button', { name: 'Editar Incêndio' }));
    const nome = naturezas.getByLabelText('Nome');
    await userEvent.clear(nome);
    await userEvent.type(nome, 'Fogo');
    await userEvent.click(naturezas.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, `PATCH ${B}/naturezas/n1`)).toEqual({ nome: 'Fogo' }));
    await userEvent.click(naturezas.getByRole('button', { name: 'Editar Incêndio' }));
    await userEvent.click(naturezas.getByRole('button', { name: 'Apagar' }));
    expect(await screen.findByText('Não dá para remover: o cadastro já está em uso.')).toBeInTheDocument();
  });

  it('para quem não é administrador, a frase', async () => {
    api({ [`GET ${B}/classificacao`]: { status: 403, corpo: { erro: 'Só o administrador edita as listas das ocorrências.' } } });
    abrir('/ocorrencias/classificacao');
    expect(await screen.findByRole('alert')).toHaveTextContent('Só o administrador edita as listas das ocorrências.');
  });
});

describe('Motivos de finalização', () => {
  const M: MotivoCadastrado[] = [
    { id: 'a', nome: 'Atendida', contaNoMapa: 'pela_natureza', linhaNoMapa: null, exigeClassificacao: true },
    { id: 't', nome: 'Trote', contaNoMapa: 'linha_propria', linhaNoMapa: 'Trote', exigeClassificacao: false },
  ];
  const B = '/api/ocorrencias/cadastros/motivos';

  it('muda como conta (a linha própria nasce com o nome do motivo) e o nome da linha', async () => {
    const f = api({ [`GET ${B}`]: { status: 200, corpo: M }, [`PATCH ${B}/a`]: { status: 200, corpo: {} }, [`PATCH ${B}/t`]: { status: 200, corpo: {} } });
    abrir('/ocorrencias/motivos');
    await userEvent.selectOptions(await screen.findByLabelText('Como conta, Atendida'), 'linha_propria');
    await waitFor(() => expect(corpoEnviado(f, `PATCH ${B}/a`)).toEqual({ nome: 'Atendida', contaNoMapa: 'linha_propria', linhaNoMapa: 'Atendida', exigeClassificacao: true }));
    const linha = screen.getByLabelText('Nome da linha, Trote');
    fireEvent.change(linha, { target: { value: 'Trotes' } });
    fireEvent.blur(linha);
    await waitFor(() => expect(corpoEnviado(f, `PATCH ${B}/t`)).toEqual({ nome: 'Trote', contaNoMapa: 'linha_propria', linhaNoMapa: 'Trotes', exigeClassificacao: false }));
    // sem mudança, sair do campo não grava de novo
    expect(chamadasA(f, `PATCH ${B}/t`)).toBe(1);
  });
});

describe('Área de atendimento', () => {
  const A: AreaDeAtendimento = {
    municipios: [{ codigoIbge: '2600001', nome: 'Vila Fictícia', unidadeId: null }, { codigoIbge: '2600002', nome: 'Vila Exemplo', unidadeId: 'sb7' }],
    unidades: [{ id: 'sb1', sigla: '1ª SB', atuaEmQualquerLugar: false }, { id: 'sb7', sigla: '7ª SB', atuaEmQualquerLugar: true }],
    // o grupamento e as unidades do meio, para a árvore (6.45): a escolha da SB é pela árvore, como em todo o site
    arvore: [{ id: 'gb', sigla: '2º GB', maeId: null }, { id: 'sb1', sigla: '1ª SB', maeId: 'gb' }, { id: 'sb7', sigla: '7ª SB', maeId: 'gb' }],
  };
  const B = `/api/unidades/${U}/ocorrencias`;

  it('o município sem SB fica marcado; escolher a SB e a marca de atuar em qualquer lugar gravam', async () => {
    const f = api({ [`GET ${B}/area`]: { status: 200, corpo: A }, [`PUT ${B}/area/2600001`]: { status: 200, corpo: {} }, [`PUT ${B}/area/2600002`]: { status: 200, corpo: {} }, [`PUT ${B}/em-qualquer-lugar`]: { status: 200, corpo: {} } });
    abrir('/ocorrencias/area-de-atendimento');
    const sb = await screen.findByLabelText('SB que atende Vila Fictícia');
    expect(sb.closest('li')).toHaveAttribute('data-sem-sb');
    expect(sb).toHaveTextContent('Sem SB');
    await escolherNaArvore(sb, '1ª SB, em 2º GB');
    await waitFor(() => expect(corpoEnviado(f, `PUT ${B}/area/2600001`)).toEqual({ unidadeId: 'sb1' }));
    // tirar a SB do município: "Limpar"
    await userEvent.click(screen.getByLabelText('SB que atende Vila Exemplo'));
    await userEvent.click(await screen.findByRole('button', { name: 'Limpar' }));
    await waitFor(() => expect(corpoEnviado(f, `PUT ${B}/area/2600002`)).toEqual({ unidadeId: null }));
    expect(screen.getByRole('checkbox', { name: '7ª SB' })).toBeChecked();
    await userEvent.click(screen.getByRole('checkbox', { name: '1ª SB' }));
    await waitFor(() => expect(corpoEnviado(f, `PUT ${B}/em-qualquer-lugar`)).toEqual({ unidadeId: 'sb1', atua: true }));
  });
});
