import type { FichaMilitar, LinhaMilitar } from 'contratos';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { atualizarMilitares } from '@/api/militares';
import { hoje, mesAtual, somarDias } from '@/lib/meses';
import { CANAL_ENTRE_ABAS } from '@/lib/consultas';
import { abrir, chamadasA, corpoEnviado, escolherNaArvore, EU_EXEMPLO, nosDaArvore, simularApi, trava, responderConfirmacao } from './apoio';

/** Uma equipe do Pronto do cadastro (6.64), herdada da corporação. */
const EQUIPE = (id: string, nome: string, posicaoCiclo: number) => ({ id, nome, tipo: 'pronto' as const, posicaoCiclo, ativa: true, unidadeId: 'u-cbmpe', unidadeSigla: 'CBMPE', daCorporacao: true, herdada: true });
const linha = (l: Partial<LinhaMilitar>): LinhaMilitar => ({
  id: 'm1', matricula: '100001-1', posto: 'SD', quadro: { id: 'q-qbmg', sigla: 'QBMG' }, nomeGuerra: 'ANDRADE', equipe: 'Alfa', jornada: 'pronto', motorista: null,
  voluntarioPjes: false, ativo: true, situacao: 'Disponível', pendencias: [], ...l,
});
const LISTA = [
  linha({}),
  linha({ id: 'm2', matricula: '100002-2', nomeGuerra: 'BARRETO', equipe: 'Bravo', situacao: 'Férias até 12/12', pendencias: ['Sem antiguidade'] }),
  linha({ id: 'm3', matricula: '100003-3', nomeGuerra: 'CABRAL', equipe: null, jornada: 'adm', motorista: 'D' }),
];
const FICHA: FichaMilitar = {
  ...linha({ motorista: 'D' }),
  podeEditar: { peculio: true, escala: true },
  postoGradId: 'p-sd', veDadosRestritos: true, cpf: null, endereco: { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, uf: null }, situacaoDoMilitar: { id: 'sit-ativa', nome: 'Ativa', escalavel: true }, nomeCompleto: 'João da Silva Andrade', sexo: 'M', nascimento: { dia: 15, mes: 3 }, telefone: '(81) 99999-0000', email: 'andrade@bombeiros.pe.gov.br', comportamento: 'Bom', comportamentoBoletim: 'BG 01/2026', antiguidade: 3, antiguidadeRepetidaCom: [], funcao: null, funcaoMilitarId: null, abonoPermanencia: false, noQuadroDeMotoristas: true, cnh: ['D'], cnhPorHierarquia: ['C', 'B'],
  voluntariado: { pjes: false, processo: null, conferido: false, conferidoPor: null, conferidoEm: null },
  rastreio: [{ id: 'l1', unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, podeMexer: false, equipe: 'Alfa', jornada: 'pronto', desde: '2026-11-01', quadro: 'QBMG', situacao: 'Ativa', ate: null }],
  afastamentos: [{ id: 'a1', tipo: 'Férias', tipoAfastamentoId: 't-ferias', inicio: '2026-12-01', fim: '2026-12-10', motivo: null, boletim: null }],
};

const FUNCOES = [
  { id: 'fun-chefe', nome: 'Chefe de seção', ativo: true },
  { id: 'fun-motorista', nome: 'Motorista de viatura', ativo: true },
  { id: 'fun-antiga', nome: 'Função antiga', ativo: false },
  { id: 'fun-velha', nome: 'Função velha', ativo: false },
];

const QUADROS = [
  { id: 'q-qoc', sigla: 'QOC', nome: 'Quadro de Oficiais Combatentes', postoGradIds: ['p-maj', 'p-cel'] },
  { id: 'q-qoa', sigla: 'QOA', nome: 'Quadro de Oficiais da Administração', postoGradIds: ['p-maj'] },
  { id: 'q-qbmg', sigla: 'QBMG', nome: 'Qualificação Bombeiro Militar Geral', postoGradIds: ['p-sd', 'p-cb'] },
];
const POSTOS_COM_OFICIAIS = [
  { id: 'p-sd', sigla: 'SD', nome: 'Soldado', ordem: 1 }, { id: 'p-cb', sigla: 'CB', nome: 'Cabo', ordem: 2 },
  { id: 'p-maj', sigla: 'MAJ', nome: 'Major', ordem: 11 }, { id: 'p-cel', sigla: 'CEL', nome: 'Coronel', ordem: 13 },
];

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/militares': { status: 200, corpo: LISTA },
    'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [EQUIPE('e-alfa', 'Alfa', 1), EQUIPE('e-bravo', 'Bravo', 2)] },
    'GET /api/postos': { status: 200, corpo: [{ id: 'p-sd', sigla: 'SD', nome: 'Soldado', ordem: 1 }, { id: 'p-cb', sigla: 'CB', nome: 'Cabo', ordem: 2 }] },
    'GET /api/quadros': { status: 200, corpo: QUADROS },
    'GET /api/situacoes-do-militar': { status: 200, corpo: [{ id: 'sit-ativa', nome: 'Ativa', escalavel: true, ativo: true }] },
    'GET /api/funcoes-do-militar': { status: 200, corpo: FUNCOES },
    'GET /api/militares/m1': { status: 200, corpo: FICHA },
    'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [{ id: 't-ferias', nome: 'Férias', ativo: true }, { id: 't-curso', nome: 'Curso', ativo: false }] },
    // 6.107: a janela confere o que sai antes de gravar
    'GET /api/militares/m1/afastamentos/servicos': { status: 200, corpo: [] },
    ...extra,
  });
}
/**
 * A ficha abre para leitura (6.130): "Editar" abre o formulário da seção, que é o de sempre. Espera o cartão da seção e clica no "Editar" dele; o formulário fecha ao gravar ou cancelar, e só uma seção abre por vez.
 */
async function editar(secao: string) {
  const cartao = await screen.findByRole('region', { name: secao });
  await userEvent.click(within(cartao).getByRole('button', { name: 'Editar' }));
}
/** "Lançar" o afastamento: o botão espera a conferência do período (6.107). */
async function lancarAfastamento() {
  const botao = screen.getByRole('button', { name: 'Lançar' });
  await waitFor(() => expect(botao).toBeEnabled());
  await userEvent.click(botao);
}

describe('lista de militares', () => {
  const EXTERNO = linha({ id: 'm9', matricula: '100009-9', nomeGuerra: 'FORASTEIRO', equipe: 'Externo', jornada: 'pronto', pendencias: [], externo: { lotacao: '2ª SB' } });

  it('6.33: o militar externo aparece com a etiqueta "Externo · 2ª SB" e a equipe "Externo" no filtro, e leva à ficha das Escalas (6.130: a ficha não troca de módulo)', async () => {
    api({ 'GET /api/unidades/u-1sb/militares': { status: 200, corpo: [...LISTA, EXTERNO] } });
    abrir('/militares');
    const item = (await screen.findByText('FORASTEIRO')).closest('li')!;
    expect(within(item).getByText('Externo · 2ª SB')).toBeInTheDocument();
    expect(within(item).queryByText(/EXTERNO/)).toBeNull();
    expect(within(item).getByRole('link')).toHaveAttribute('href', '/militares/m9');
    expect(within(item).queryByLabelText(/Cadastro incompleto/)).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('Equipe'), 'Externo');
    expect(screen.getByText('FORASTEIRO')).toBeInTheDocument();
    expect(screen.queryByText('ANDRADE')).toBeNull();
  });

  it('lista mostra situação e pendência', async () => {
    api();
    abrir('/militares');
    const item = (await screen.findByText('BARRETO')).closest('li')!;
    expect(within(item).getByText('Férias até 12/12')).toBeInTheDocument();
    expect(within(item).getByLabelText('Cadastro incompleto: Sem antiguidade')).toBeInTheDocument();
    const cabral = screen.getByText('CABRAL').closest('li')!;
    expect(within(cabral).getByText('Motorista D')).toBeInTheDocument();
  });

  it('filtrar por equipe', async () => {
    api();
    abrir('/militares');
    await screen.findByText('ANDRADE');
    await userEvent.selectOptions(screen.getByLabelText('Equipe'), 'Bravo');
    expect(screen.queryByText('ANDRADE')).toBeNull();
    expect(screen.getByText('BARRETO')).toBeInTheDocument();
  });

  it('busca por matrícula', async () => {
    api();
    abrir('/militares');
    await screen.findByText('ANDRADE');
    await userEvent.type(screen.getByLabelText('Buscar por nome ou matrícula'), '100003');
    expect(screen.getByText('CABRAL')).toBeInTheDocument();
    expect(screen.queryByText('ANDRADE')).toBeNull();
  });

});

describe('o quadro e a situação no rastreio', () => {
  const SITUACOES = [
    { id: 'sit-ativa', nome: 'Ativa', escalavel: true, ativo: true },
    { id: 'sit-reserva', nome: 'Reserva', escalavel: false, ativo: true },
    { id: 'sit-antiga', nome: 'Antiga', escalavel: true, ativo: false },
  ];
  const abrirAlterar = async () => {
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Alterar situação' }));
    return screen.findByRole('dialog');
  };

  it('item 20 (6.18): com a lista de unidades falhada, o diálogo diz "Não deu para carregar a lista" com "Tentar de novo", e o Salvar não fica preso', async () => {
    let falhar = true;
    const f = api({ 'GET /api/unidades-de-lotacao': { status: 500, corpo: { erro: 'Falhou.' } } });
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (url.includes('/api/unidades-de-lotacao') && !falhar) return new Response(JSON.stringify([{ id: 'u-1sb', sigla: '1ª SB', nome: '1ª Seção de Bombeiros' }]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return original(entrada, init);
    });
    const dialogo = within(await abrirAlterar());
    expect(await dialogo.findByText('Não deu para carregar a lista. Recarregue a página.')).toBeInTheDocument();
    expect(dialogo.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    falhar = false;
    await userEvent.click(dialogo.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(dialogo.queryByText('Não deu para carregar a lista. Recarregue a página.')).toBeNull());
    await waitFor(() => expect(dialogo.getByRole('button', { name: 'Salvar' })).toBeEnabled());
  });

  it('a Identificação não tem mais "Quadro" nem "Ativo"', async () => {
    api();
    abrir('/militares/m1');
    await editar('Identificação');
    expect(await screen.findByLabelText('Patente')).toBeInTheDocument();
    expect(screen.queryByLabelText('Quadro')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Ativo' })).toBeNull();
  });

  it('o quadro "Hoje" mostra o quadro e a situação (6.49)', async () => {
    api();
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    const hojeDoMilitar = within(await screen.findByRole('region', { name: 'Situação de hoje' }));
    expect(hojeDoMilitar.getByText('Quadro', { selector: 'dt' }).nextElementSibling).toHaveTextContent('QBMG');
    expect(hojeDoMilitar.getByText('Situação', { selector: 'dt' }).nextElementSibling).toHaveTextContent('Ativa');
  });

  it('"Alterar situação" tem Quadro (só os do posto) e Situação (só as ativas)', async () => {
    api({ 'GET /api/situacoes-do-militar': { status: 200, corpo: SITUACOES } });
    const caixa = within(await abrirAlterar());
    const quadro = await caixa.findByLabelText('Quadro');
    expect(quadro).toHaveDisplayValue('QBMG');
    expect(within(quadro).getAllByRole('option').map((o) => o.textContent)).toEqual(['Sem quadro', 'QBMG']);
    const situacao = caixa.getByLabelText('Situação');
    await within(situacao).findByRole('option', { name: 'Reserva' });
    expect(situacao).toHaveDisplayValue('Ativa');
    expect(within(situacao).getAllByRole('option').map((o) => o.textContent)).toEqual(['Ativa', 'Reserva']);
  });

  it('trocar a situação manda o quadro e a situação escolhidos', async () => {
    const f = api({ 'GET /api/situacoes-do-militar': { status: 200, corpo: SITUACOES }, 'GET /api/unidades-de-lotacao': { status: 200, corpo: [{ id: 'u-1sb', sigla: '1ª SB', nome: '1ª Seção de Bombeiros' }] }, 'POST /api/militares/m1/situacao': { status: 200, corpo: FICHA } });
    const caixa = within(await abrirAlterar());
    const situacao = caixa.getByLabelText('Situação');
    await within(situacao).findByRole('option', { name: 'Reserva' });
    await userEvent.selectOptions(situacao, 'Reserva');
    await userEvent.click(caixa.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/situacao')).toMatchObject({ situacaoId: 'sit-reserva' }));
  });

});

describe('dados pessoais: CPF, nascimento e endereço', () => {
  it('o CPF e o CEP aparecem com a máscara, e a UF é uma lista com as 27 siglas', async () => {
    api({ 'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, cpf: '52998224725', endereco: { ...FICHA.endereco, cep: '50030230', uf: 'PE' } } } });
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    expect(await screen.findByLabelText('CPF')).toHaveValue('529.982.247-25');
    expect(screen.getByLabelText('CEP')).toHaveValue('50030-230');
    const uf = screen.getByLabelText('UF');
    expect(uf).toHaveDisplayValue('PE');
    expect(within(uf).getAllByRole('option')).toHaveLength(28);
  });

  it('grava só o que mudou, com o CPF em dígitos e o endereço agrupado', async () => {
    const f = api({ 'PATCH /api/militares/m1': { status: 200, corpo: FICHA } });
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    await userEvent.type(await screen.findByLabelText('CPF'), '52998224725');
    await userEvent.type(screen.getByLabelText('Logradouro'), 'Rua Fictícia');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ cpf: '52998224725', endereco: { logradouro: 'Rua Fictícia' } }));
    // gravado, a seção volta para leitura e o aviso diz que já vale
    expect(await screen.findByText('Dados pessoais: salvo. Já vale na ficha.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salvar dados pessoais' })).toBeNull();
  });

  it('dígitos a mais no CPF e no CEP não entram', async () => {
    api();
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    const cpf = await screen.findByLabelText('CPF');
    await userEvent.type(cpf, '5299822472599');
    expect(cpf).toHaveValue('529.982.247-25');
    await userEvent.type(screen.getByLabelText('CEP'), '500302309');
    expect(screen.getByLabelText('CEP')).toHaveValue('50030-230');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    expect(screen.queryByText('CPF inválido: confira os 11 dígitos.')).toBeNull();
  });

  it('CPF inválido é recusado no campo, sem ir ao servidor', async () => {
    const f = api({ 'PATCH /api/militares/m1': { status: 200, corpo: FICHA } });
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    await userEvent.type(await screen.findByLabelText('CPF'), '11111111111');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    expect(await screen.findByText('CPF inválido: confira os 11 dígitos.')).toBeInTheDocument();
    expect(chamadasA(f, 'PATCH /api/militares/m1')).toBe(0);
  });

  it('o erro da API (CPF repetido) aparece no campo', async () => {
    api({ 'PATCH /api/militares/m1': { status: 409, corpo: { erro: 'Este CPF já é de BARRETO.', campos: { cpf: 'Este CPF já é de BARRETO.' } } } });
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    await userEvent.type(await screen.findByLabelText('CPF'), '39053344705');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    expect((await screen.findAllByText('Este CPF já é de BARRETO.')).length).toBeGreaterThan(0);
  });
});

describe('RG funcional nos dados pessoais (6.36)', () => {
  const AJUDA = 'Registro geral do militar nos órgãos estaduais de segurança pública.';

  it('o campo aparece com o rótulo e a ajuda, mostra o que está gravado e grava só ele quando muda', async () => {
    const f = api({ 'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, rgFuncional: '12345-6' } }, 'PATCH /api/militares/m1': { status: 200, corpo: FICHA } });
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    const campo = await screen.findByLabelText('RG funcional');
    expect(campo).toHaveValue('12345-6');
    expect(screen.getByText(AJUDA)).toBeInTheDocument();
    await userEvent.clear(campo);
    await userEvent.type(campo, '7788');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ rgFuncional: '7788' }));
  });

  it('apagar o campo limpa (manda null)', async () => {
    const f = api({ 'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, rgFuncional: '12345-6' } }, 'PATCH /api/militares/m1': { status: 200, corpo: FICHA } });
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    await userEvent.clear(await screen.findByLabelText('RG funcional'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ rgFuncional: null }));
  });

  it('caractere que o contrato recusa aparece no campo, sem ir ao servidor', async () => {
    const f = api({ 'PATCH /api/militares/m1': { status: 200, corpo: FICHA } });
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    await userEvent.type(await screen.findByLabelText('RG funcional'), '12 34');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    expect(await screen.findByText('O RG funcional tem de 1 a 20 caracteres: letras, números, ponto e hífen, sem espaços.')).toBeInTheDocument();
    expect(chamadasA(f, 'PATCH /api/militares/m1')).toBe(0);
  });

  it('o erro da API (RG funcional repetido) aparece no campo', async () => {
    api({ 'PATCH /api/militares/m1': { status: 409, corpo: { erro: 'Este RG funcional já é de BARRETO.', campos: { rgFuncional: 'Este RG funcional já é de BARRETO.' } } } });
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    await userEvent.type(await screen.findByLabelText('RG funcional'), '555');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    expect((await screen.findAllByText('Este RG funcional já é de BARRETO.')).length).toBeGreaterThan(0);
  });
});

describe('listas que não carregam explicam o botão apagado', () => {
  const MSG = 'Não deu para carregar a lista. Recarregue a página.';

  it('postos em 500: a Identificação diz que a lista não carregou, perto do campo Posto', async () => {
    api({ 'GET /api/postos': { status: 500, corpo: { erro: 'Falha.' } } });
    abrir('/militares/m1');
    await editar('Identificação');
    const campo = await screen.findByLabelText('Patente');
    expect(await screen.findByText(MSG)).toBeInTheDocument();
    expect(campo).toHaveAccessibleDescription(MSG);
  });

  it('tipos de afastamento em 500: "Incluir afastamento" diz que a lista não carregou', async () => {
    api({ 'GET /api/sistema/tipos-afastamento': { status: 500, corpo: { erro: 'Falha.' } } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    expect(await screen.findByText(MSG)).toBeInTheDocument();
    expect(screen.getByLabelText('Tipo de afastamento')).toHaveAccessibleDescription(MSG);
  });

  it('com as listas carregadas, nada disso aparece', async () => {
    api();
    abrir('/militares/m1');
    await editar('Identificação');
    await screen.findByLabelText('Patente');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    expect(screen.queryByText(MSG)).toBeNull();
  });
});

describe('lista já carregada cuja nova busca falha (Review Focus 3)', () => {
  const MSG = 'Não deu para carregar a lista. Recarregue a página.';
  const POSTOS = [{ id: 'p-sd', sigla: 'SD', nome: 'Soldado', ordem: 1 }, { id: 'p-cb', sigla: 'CB', nome: 'Cabo', ordem: 2 }];
  const TIPOS = [{ id: 't-ferias', nome: 'Férias', ativo: true }];
  type Rota = { status: number; corpo?: unknown };

  /** a rota passa a responder 500 e a consulta é buscada de novo: a lista que já estava na tela continua com o que veio antes */
  async function buscarDeNovoEFalhar(router: ReturnType<typeof abrir>, rota: Rota, chave: string[]) {
    rota.status = 500;
    rota.corpo = { erro: 'Falha.' };
    const queryClient = (router.options.context as { queryClient: QueryClient }).queryClient;
    await queryClient.invalidateQueries({ queryKey: chave });
    await waitFor(() => expect(queryClient.getQueryState(chave)?.status).toBe('error'));
  }

  it('postos: a Identificação continua com as opções e sem o aviso', async () => {
    const postos: Rota = { status: 200, corpo: POSTOS };
    api({ 'GET /api/postos': postos });
    const router = abrir('/militares/m1');
    await editar('Identificação');
    const campo = await screen.findByLabelText('Patente');
    await within(campo).findByRole('option', { name: 'SD' });
    await buscarDeNovoEFalhar(router, postos, ['postos']);
    expect(within(campo).getByRole('option', { name: 'SD' })).toBeInTheDocument();
    expect(screen.queryByText(MSG)).toBeNull();
  });

  it('tipos de afastamento: "Incluir afastamento" continua com as opções e sem o aviso', async () => {
    const tipos: Rota = { status: 200, corpo: TIPOS };
    api({ 'GET /api/sistema/tipos-afastamento': tipos });
    const router = abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    const campo = await screen.findByLabelText('Tipo de afastamento');
    await within(campo).findByRole('option', { name: 'Férias' });
    await buscarDeNovoEFalhar(router, tipos, ['catalogo', 'tipos-afastamento']);
    expect(within(campo).getByRole('option', { name: 'Férias' })).toBeInTheDocument();
    expect(screen.queryByText(MSG)).toBeNull();
  });
});

describe('Motorista: dado novo do servidor (revisão final da revisão 3)', () => {
  type Rota = { status: number; corpo?: unknown };
  const fichaCom = (cnh: string[]) => ({ ...FICHA, noQuadroDeMotoristas: true, cnh, cnhPorHierarquia: [] });
  const botao = (letra: string) => screen.getByRole('button', { name: new RegExp(`^${letra}\\b`) });
  const pressionado = (letra: string) => expect(botao(letra)).toHaveAttribute('aria-pressed');

  it('sem alteração pendente, recarrega o bloco', async () => {
    const ficha: Rota = { status: 200, corpo: fichaCom(['D']) };
    api({ 'GET /api/militares/m1': ficha });
    const router = abrir('/militares/m1');
    await editar('Habilitações');
    expect(await screen.findByRole('button', { name: /^D\b/ })).toHaveAttribute('aria-pressed', 'true');
    ficha.corpo = fichaCom(['A']);
    await act(async () => {
      atualizarMilitares(router.options.context.queryClient);
    });
    await waitFor(() => expect(botao('A')).toHaveAttribute('aria-pressed', 'true'));
    expect(botao('D')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('Alterações não salvas')).toBeNull();
    pressionado('A');
  });

  it('desfazer a edição depois de chegar dado novo do servidor mostra o valor do servidor, não o antigo (Review Focus 4)', async () => {
    const ficha: Rota = { status: 200, corpo: fichaCom(['D']) };
    api({ 'GET /api/militares/m1': ficha });
    const router = abrir('/militares/m1');
    await editar('Habilitações');
    await userEvent.click(await screen.findByRole('button', { name: /^A\b/ }));
    expect(screen.getByText('Alterações não salvas')).toBeInTheDocument();
    // chega dado novo enquanto a edição está pendente: a edição fica
    ficha.corpo = fichaCom(['B']);
    await act(async () => {
      atualizarMilitares(router.options.context.queryClient);
    });
    await new Promise((x) => setTimeout(x, 50));
    expect(botao('A')).toHaveAttribute('aria-pressed', 'true');
    // a pessoa desfaz a edição: o campo passa a mostrar o do servidor (B), não o de antes (D)
    await userEvent.click(botao('A'));
    await waitFor(() => expect(botao('D')).toHaveAttribute('aria-pressed', 'false'));
    expect(botao('B')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Alterações não salvas')).toBeNull();
  });
});

describe('ficha do militar', () => {
  it('as categorias que a carteira habilita aparecem marcadas, sem escrever "pela E"; só a carteira é gravada', async () => {
    const f = api({
      'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, noQuadroDeMotoristas: true, cnh: ['E'], cnhPorHierarquia: ['D', 'C', 'B'] } },
      'PATCH /api/militares/m1': { status: 200, corpo: FICHA },
    });
    abrir('/militares/m1');
    await editar('Habilitações');
    const c = await screen.findByRole('button', { name: /^C\b/ });
    for (const letra of ['D', 'C', 'B']) {
      const botao = screen.getByRole('button', { name: new RegExp(`^${letra}\\b`) });
      expect(botao).toHaveAttribute('aria-pressed', 'true');
      expect(botao).toHaveAttribute('data-origem', 'hierarquia');
      // o quadrado não escreve de onde vem (a informação ficou só no nome acessível)
      expect(within(botao).queryByText(/pela/)).toBeNull();
    }
    // o nome acessível continua dizendo de onde vem
    expect(screen.getByRole('button', { name: 'C caminhão pela E' })).toBe(c);
    const a = screen.getByRole('button', { name: /^A\b/ });
    expect(a).toHaveAttribute('aria-pressed', 'false');
    expect(a).toHaveAttribute('data-origem', 'nenhuma');
    // a habilitada tem a mesma aparência da carteira (preenchida), sem tracejado
    expect(c).toHaveClass('bg-tinta');
    expect(c).not.toHaveClass('border-dashed');
    expect(screen.getByText('Marque as categorias da carteira. As que ela habilita acendem sozinhas (a E acende D, C e B). A moto (A) é separada.')).toBeInTheDocument();
    // tirar a E da carteira apaga as três
    await userEvent.click(screen.getByRole('button', { name: /^E\b/ }));
    for (const letra of ['D', 'C', 'B']) expect(screen.getByRole('button', { name: new RegExp(`^${letra}\\b`) })).toHaveAttribute('aria-pressed', 'false');
    // só a carteira é gravada: com a E de volta e a moto, vai ['A', 'E']
    await userEvent.click(screen.getByRole('button', { name: /^E\b/ }));
    await userEvent.click(screen.getByRole('button', { name: /^A\b/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar habilitações' }));
    // o quadro não mudou: o salvar manda só o que mudou (a carteira)
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ cnh: ['A', 'E'] }));
  });

  describe('CNH: clicar numa categoria acesa só pela hierarquia não a põe na carteira (6.17, item 13)', () => {
    const quadrado = (letra: string) => screen.getByRole('button', { name: new RegExp(`^${letra}\\b`) });
    const apagado = (letra: string) => expect(quadrado(letra)).toHaveAttribute('data-origem', 'nenhuma');
    const daCarteira = (letra: string) => expect(quadrado(letra)).toHaveAttribute('data-origem', 'carteira');
    const pelaHierarquia = (letra: string) => expect(quadrado(letra)).toHaveAttribute('data-origem', 'hierarquia');
    const abrirCom = async (cnh: string[]) => {
      const f = api({
        'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, noQuadroDeMotoristas: true, cnh, cnhPorHierarquia: [] } },
        'PATCH /api/militares/m1': { status: 200, corpo: FICHA },
      });
      abrir('/militares/m1');
      await editar('Habilitações');
      return f;
    };

    it('com a E na carteira, clicar na C (acesa só pela hierarquia) não muda nada, e a dica diz "Vale pela categoria E." (6.17, item 13)', async () => {
      await abrirCom(['E']);
      await screen.findByRole('button', { name: /^Salvar habilitações/ });
      pelaHierarquia('C');
      expect(quadrado('C')).toHaveAttribute('title', 'Vale pela categoria E.');
      await userEvent.click(quadrado('C'));
      daCarteira('E');
      pelaHierarquia('C');
      pelaHierarquia('D');
      pelaHierarquia('B');
      expect(screen.queryByText('Alterações não salvas')).toBeNull();
    });
    it('clicar na categoria que está na carteira (E) apaga ela e as que ela acendeu, e a moto fica como estava', async () => {
      await abrirCom(['A', 'E']);
      await screen.findByRole('button', { name: /^E\b/ });
      await userEvent.click(quadrado('E'));
      for (const letra of ['E', 'D', 'C', 'B']) apagado(letra);
      daCarteira('A');
    });

    it('a moto é separada: apagar a E com a moto e a E na carteira mexe só nas categorias de B a E; clicar na C (só pela hierarquia) não muda nada', async () => {
      await abrirCom(['A', 'E']);
      await screen.findByRole('button', { name: /^C\b/ });
      await userEvent.click(quadrado('C'));
      daCarteira('A');
      daCarteira('E');
      expect(screen.queryByText('Alterações não salvas')).toBeNull();
    });

    it('com a E e a D juntas na carteira, clicar na C (só pela hierarquia) não muda nada', async () => {
      await abrirCom(['D', 'E']);
      await screen.findByRole('button', { name: /^C\b/ });
      await userEvent.click(quadrado('C'));
      pelaHierarquia('C');
      daCarteira('E');
      expect(screen.queryByText('Alterações não salvas')).toBeNull();
    });
    it('carteira que veio com a C e a E juntas: clicar na C deixa só a C (a E sai)', async () => {
      const f = await abrirCom(['C', 'E']);
      await screen.findByRole('button', { name: /^C\b/ });
      await userEvent.click(quadrado('C'));
      daCarteira('C');
      apagado('E');
      apagado('D');
      await userEvent.click(screen.getByRole('button', { name: 'Salvar habilitações' }));
      await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ cnh: ['C'] }));
    });

    it('carteira que veio com a C e a E juntas: clicar na E apaga a E e tudo o que ela acendia, inclusive a C', async () => {
      const f = await abrirCom(['A', 'C', 'E']);
      await screen.findByRole('button', { name: /^E\b/ });
      await userEvent.click(quadrado('E'));
      for (const letra of ['E', 'D', 'C', 'B']) apagado(letra);
      daCarteira('A');
      await userEvent.click(screen.getByRole('button', { name: 'Salvar habilitações' }));
      await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ cnh: ['A'] }));
    });

    it('clicar numa categoria apagada acende ela; a menor que a carteira já tinha passa a vir dela, e nenhum quadrado escreve "pela X"', async () => {
      const f = await abrirCom(['C']);
      await screen.findByRole('button', { name: /^C\b/ });
      await userEvent.click(quadrado('E'));
      daCarteira('E');
      pelaHierarquia('D');
      pelaHierarquia('C');
      pelaHierarquia('B');
      expect(screen.queryByText(/pela [A-E]/)).toBeNull();
      // a frase de ajuda não muda
      expect(screen.getByText('Marque as categorias da carteira. As que ela habilita acendem sozinhas (a E acende D, C e B). A moto (A) é separada.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Salvar habilitações' }));
      await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ cnh: ['E'] }));
    });
  });

  describe('motorista e CNH são independentes', () => {
    const quadro = () => within(screen.getByRole('group', { name: 'Está no quadro de motoristas?' }));

    it('a ficha mostra as categorias da CNH com o quadro desmarcado, e o texto de ajuda diz que a CNH só vale para a escala no quadro', async () => {
      api({ 'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, noQuadroDeMotoristas: false, motorista: null, cnh: ['D'], cnhPorHierarquia: ['C', 'B'] } } });
      abrir('/militares/m1');
      await editar('Habilitações');
      const d = await screen.findByRole('button', { name: /^D\b/ });
      expect(d).toHaveAttribute('aria-pressed', 'true');
      expect(d).toHaveAttribute('data-origem', 'carteira');
      expect(screen.getByRole('button', { name: 'C caminhão pela D' })).toHaveAttribute('data-origem', 'hierarquia');
      expect(quadro().getByRole('radio', { name: 'Não' })).toBeChecked();
      expect(screen.getByText('A CNH só vale para a escala com o militar no quadro de motoristas.')).toBeInTheDocument();
    });

    it('desmarcar "Está no quadro de motoristas?" não apaga a carteira e o salvar manda só motorista: false', async () => {
      const f = api({
        'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, noQuadroDeMotoristas: true, cnh: ['D'], cnhPorHierarquia: ['C', 'B'] } },
        'PATCH /api/militares/m1': { status: 200, corpo: FICHA },
      });
      abrir('/militares/m1');
      await editar('Habilitações');
      await screen.findByRole('button', { name: /^D\b/ });
      await userEvent.click(quadro().getByRole('radio', { name: 'Não' }));
      expect(screen.getByRole('button', { name: /^D\b/ })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText('Alterações não salvas')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Salvar habilitações' }));
      await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ motorista: false }));
    });
  });

  it('os campos de afastamento só aparecem depois de "Incluir afastamento"', async () => {
    api();
    abrir('/militares/m1');
    expect(await screen.findByText('Férias')).toBeInTheDocument();
    expect(screen.queryByLabelText('Início')).toBeNull();
    expect(screen.queryByLabelText('Mês do atalho')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mês inteiro' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Incluir afastamento' }));
    expect(screen.getByLabelText('Início')).toBeInTheDocument();
  });

  it('só os tipos ativos aparecem para lançar', async () => {
    api();
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    const tipo = await screen.findByLabelText('Tipo de afastamento');
    expect(await within(tipo).findByRole('option', { name: 'Férias' })).toBeInTheDocument();
    expect(within(tipo).queryByRole('option', { name: 'Curso' })).toBeNull();
  });

  it('afastamento sobreposto mostra a mensagem da API', async () => {
    api({ 'POST /api/militares/m1/afastamentos': { status: 409, corpo: { erro: 'As datas se sobrepõem a outro período já cadastrado.' } } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    fireEvent.change(await screen.findByLabelText('Início'), { target: { value: '2026-12-05' } });
    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: '2026-12-08' } });
    await lancarAfastamento();
    expect(await screen.findByText('As datas se sobrepõem a outro período já cadastrado.')).toBeInTheDocument();
    expect(screen.getByLabelText('Início')).toBeInTheDocument();
  });

  it('o formulário fecha depois de gravar', async () => {
    api({ 'POST /api/militares/m1/afastamentos': { status: 201, corpo: { id: 'a9', removidos: [] } } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    fireEvent.change(await screen.findByLabelText('Início'), { target: { value: '2026-12-15' } });
    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: '2026-12-16' } });
    await lancarAfastamento();
    await waitFor(() => expect(screen.queryByLabelText('Início')).toBeNull());
    expect(screen.getByRole('button', { name: 'Incluir afastamento' })).toBeInTheDocument();
  });

  it('cancelar fecha o formulário sem gravar', async () => {
    api();
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Início')).toBeNull();
  });

  it('a situação de hoje vem antes dos afastamentos, e o acesso ao sistema é o último bloco; o histórico funcional fica atrás do botão dele; o bloco de lotação antigo não existe mais', async () => {
    api();
    abrir('/militares/m1');
    await screen.findByText('Férias');
    const titulos = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent ?? '');
    const pos = (t: string) => titulos.findIndex((x) => x.startsWith(t));
    expect(pos('Habilitações')).toBeLessThan(pos('Situação de hoje'));
    expect(pos('Situação de hoje')).toBeLessThan(pos('Afastamentos'));
    expect(pos('Afastamentos')).toBeLessThan(pos('Acesso ao sistema'));
    expect(pos('Acesso ao sistema')).toBe(titulos.length - 1);
    expect(titulos.some((t) => t.startsWith('Lotação'))).toBe(false);
    // a situação de hoje está na seção; o histórico abre e fecha pelo botão dele
    const botao = screen.getByRole('button', { name: /Histórico funcional/ });
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('region', { name: 'Hoje' })).toHaveTextContent('Hoje, desde 01/11/2026');
    expect(screen.getByRole('button', { name: 'Alterar situação' })).toBeInTheDocument();
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByText('Registrar transferência')).toBeNull();
  });
});

describe('alterar situação', () => {
  const SECOES = [{ id: 'u-1sb', sigla: '1ª SB', nome: '1ª Seção de Bombeiros' }, { id: 'u-2sb', sigla: '2ª SB', nome: '2ª Seção de Bombeiros' }];
  const rotas = (extra: Parameters<typeof simularApi>[0] = {}) =>
    api({
      'GET /api/unidades-de-lotacao': { status: 200, corpo: SECOES },
      'GET /api/unidades/u-2sb/equipes': { status: 200, corpo: [EQUIPE('e-2sb', 'Delta', 1)] },
      'POST /api/militares/m1/situacao': { status: 200, corpo: FICHA },
      ...extra,
    });
  async function abrirODialogo() {
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Alterar situação' }));
    return within(await screen.findByRole('dialog'));
  }

  it('abre com a situação atual, lotação, equipe (da lotação escolhida), jornada e o mês atual; salvar manda os quatro campos e fecha', async () => {
    const f = rotas();
    abrir('/militares/m1');
    const dialogo = await abrirODialogo();
    // 6.45: a lotação é escolhida pela árvore; o campo mostra a unidade de hoje
    expect(dialogo.getByLabelText('Lotação')).toHaveTextContent('1ª SB');
    expect(dialogo.getByLabelText('Lotação').tagName).not.toBe('SELECT');
    await waitFor(() => expect(dialogo.getByLabelText('Equipe')).toHaveValue('e-alfa'));
    expect(dialogo.getByLabelText('Jornada')).toHaveValue('pronto');
    expect(dialogo.getByLabelText('A partir de')).toHaveValue(hoje());
    expect(dialogo.getByLabelText('A partir de')).toHaveAttribute('type', 'date');
    expect(dialogo.getByText('A situação atual termina no dia anterior ao escolhido. No mesmo dia do período aberto, ele é substituído.')).toBeInTheDocument();
    await userEvent.selectOptions(dialogo.getByLabelText('Equipe'), 'Bravo');
    await userEvent.click(dialogo.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/situacao')).toEqual({ unidadeId: 'u-1sb', equipeId: 'e-bravo', jornada: 'pronto', desde: hoje() }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('6.64: a escolha de equipe mostra só as do tipo da jornada; trocar a jornada zera a equipe, e o ADM aceita ficar sem equipe', async () => {
    const f = rotas({ 'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [EQUIPE('e-alfa', 'Alfa', 1), EQUIPE('e-bravo', 'Bravo', 2), { ...EQUIPE('e-adm', 'ADM', 0), tipo: 'adm' as const, posicaoCiclo: null }] } });
    abrir('/militares/m1');
    const dialogo = await abrirODialogo();
    await waitFor(() => expect(dialogo.getByLabelText('Equipe')).toHaveValue('e-alfa'));
    const nomes = () => within(dialogo.getByLabelText('Equipe')).getAllByRole('option').map((o) => o.textContent);
    expect(nomes()).toEqual(['Sem equipe', 'Alfa', 'Bravo']);
    await userEvent.selectOptions(dialogo.getByLabelText('Jornada'), 'ADM');
    expect(dialogo.getByLabelText('Equipe')).toHaveValue('');
    expect(nomes()).toEqual(['Sem equipe', 'ADM']);
    await userEvent.click(dialogo.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/situacao')).toEqual({ unidadeId: 'u-1sb', equipeId: null, jornada: 'adm', desde: hoje() }));
  });

  it('a situação atual é a de hoje: com uma mudança marcada para depois de hoje, vale a anterior', async () => {
    const amanha = new Date(Date.now() + 86_400_000 * 3).toISOString().slice(0, 10);
    // o dia anterior sai de `Date`: subtrair do texto do dia dá "00" quando a mudança cai no dia 1
    const vespera = new Date(Date.parse(`${amanha}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const ficha = { ...FICHA, rastreio: [
      { id: 'l2', unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, equipe: 'Bravo', jornada: 'pronto' as const, desde: amanha, quadro: 'QBMG', situacao: 'Ativa', ate: null },
      { id: 'l1', unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, equipe: 'Alfa', jornada: 'pronto' as const, desde: '2026-11-01', quadro: 'QBMG', situacao: 'Ativa', ate: vespera },
    ] };
    rotas({ 'GET /api/militares/m1': { status: 200, corpo: ficha } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    expect(screen.getByRole('region', { name: 'Hoje' })).toHaveTextContent('Hoje, desde 01/11/2026');
    expect(within(screen.getByRole('region', { name: 'Hoje' })).getByText('Equipe', { selector: 'dt' }).nextElementSibling).toHaveTextContent('Alfa');
    // a linha do tempo mostra o dia da mudança
    const dia = `${amanha.slice(8)}/${amanha.slice(5, 7)}/${amanha.slice(0, 4)}`;
    expect(screen.getByText(dia)).toBeInTheDocument();
  });

  it('trocar a lotação traz as equipes da nova lotação e zera a equipe', async () => {
    const f = rotas();
    abrir('/militares/m1');
    const dialogo = await abrirODialogo();
    await escolherNaArvore(dialogo.getByLabelText('Lotação'), '2ª SB');
    await waitFor(() => expect(within(dialogo.getByLabelText('Equipe')).getByRole('option', { name: 'Delta' })).toBeInTheDocument());
    expect(within(dialogo.getByLabelText('Equipe')).queryByRole('option', { name: 'Bravo' })).toBeNull();
    expect(dialogo.getByLabelText('Equipe')).toHaveValue('');
    await userEvent.click(dialogo.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/situacao')).toEqual({ unidadeId: 'u-2sb', equipeId: null, jornada: 'pronto', desde: hoje() }));
  });

  it('dois cliques em Salvar mandam um pedido só e o erro da API aparece no diálogo', async () => {
    const { espera, soltar } = trava();
    const f = rotas({ 'POST /api/militares/m1/situacao': { status: 400, corpo: { erro: 'Use o dia do período aberto ou um dia depois.' }, espera } });
    abrir('/militares/m1');
    const dialogo = await abrirODialogo();
    const salvar = dialogo.getByRole('button', { name: 'Salvar' });
    fireEvent.click(salvar);
    fireEvent.click(salvar);
    expect(salvar).toBeDisabled();
    soltar();
    expect(await dialogo.findByText('Use o dia do período aberto ou um dia depois.')).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/militares/m1/situacao')).toBe(1);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('ficha ampliada (fase 5)', () => {
  const PATCH = 'PATCH /api/militares/m1';
  const comFicha = (extra: Partial<FichaMilitar> = {}, rotas: Parameters<typeof simularApi>[0] = {}) =>
    api({ 'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, ...extra } }, [PATCH]: { status: 200, corpo: FICHA }, ...rotas });
  // quem não cuida do Pecúlio não recebe o CPF, o nascimento e o endereço: as chaves ficam ausentes (a API não manda)
  const SEM_PECULIO = { podeEditar: { peculio: false, escala: true }, veDadosRestritos: false, cpf: undefined, nascimento: undefined, endereco: undefined };
  const FRASE = 'Você não cuida do Pecúlio deste militar.';

  it('Identificação: o nome completo e o sexo aparecem e gravam só o que mudou', async () => {
    const f = comFicha();
    abrir('/militares/m1');
    await editar('Identificação');
    const nome = await screen.findByLabelText('Nome completo');
    expect(nome).toHaveValue('João da Silva Andrade');
    expect(screen.getByLabelText('Sexo')).toHaveValue('M');
    fireEvent.change(nome, { target: { value: 'João Carlos da Silva Andrade' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ nomeCompleto: 'João Carlos da Silva Andrade' }));
    // salvo, a seção volta para leitura; "Editar" abre de novo
    await editar('Identificação');
    fireEvent.change(await screen.findByLabelText('Sexo'), { target: { value: 'F' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ sexo: 'F' }));
  });

  it('Identificação: a Função (só as ativas) e o abono de permanência gravam só o que mudou (6.15)', async () => {
    const f = comFicha();
    abrir('/militares/m1');
    await editar('Identificação');
    const funcao = await screen.findByLabelText('Função');
    await within(funcao).findByRole('option', { name: 'Chefe de seção' });
    expect(funcao).toHaveDisplayValue('Sem função');
    expect(within(funcao).getAllByRole('option').map((o) => o.textContent)).toEqual(['Sem função', 'Chefe de seção', 'Motorista de viatura']);
    const abono = screen.getByRole('checkbox', { name: 'Abono de permanência' });
    expect(abono).not.toBeChecked();
    fireEvent.change(funcao, { target: { value: 'fun-motorista' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ funcaoMilitarId: 'fun-motorista' }));
    await editar('Identificação');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Abono de permanência' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ abonoPermanencia: true }));
  });

  it('Identificação: "Sem função" limpa a função (manda null)', async () => {
    const f = comFicha({ funcao: 'Chefe de seção', funcaoMilitarId: 'fun-chefe' });
    abrir('/militares/m1');
    await editar('Identificação');
    const funcao = await screen.findByLabelText('Função');
    await within(funcao).findByRole('option', { name: 'Chefe de seção' });
    fireEvent.change(funcao, { target: { value: '' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ funcaoMilitarId: null }));
  });

  it('Identificação: a função desativada que o militar já tem continua escolhida e na lista, e as outras desativadas não (6.15)', async () => {
    comFicha({ funcao: 'Função antiga', funcaoMilitarId: 'fun-antiga', abonoPermanencia: true });
    abrir('/militares/m1');
    await editar('Identificação');
    const funcao = await screen.findByLabelText('Função');
    await within(funcao).findByRole('option', { name: 'Chefe de seção' });
    expect(funcao).toHaveDisplayValue('Função antiga (desativada)');
    expect(within(funcao).getAllByRole('option').map((o) => o.textContent)).toEqual(['Sem função', 'Chefe de seção', 'Motorista de viatura', 'Função antiga (desativada)']);
    expect(screen.getByRole('checkbox', { name: 'Abono de permanência' })).toBeChecked();
  });

  it('Identificação: sem nível de acesso no Pecúlio, a Função e o abono ficam só para leitura (6.15)', async () => {
    comFicha({ ...SEM_PECULIO, funcao: 'Chefe de seção', funcaoMilitarId: 'fun-chefe', abonoPermanencia: undefined });
    abrir('/militares/m1');
    // a seção é do Pecúlio: sem poder, não há "Editar", só o cadeado, e a função aparece para leitura
    const cartao = within(await screen.findByRole('region', { name: 'Identificação' }));
    expect(cartao.getByText('Quem muda: o Pecúlio')).toBeInTheDocument();
    expect(cartao.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(cartao.getByText('Função', { selector: 'dt' }).nextElementSibling).toHaveTextContent('Chefe de seção');
    // o abono nem vem da API para quem não cuida do Pecúlio: a linha não aparece
    expect(cartao.queryByText('Abono de permanência')).toBeNull();
  });

  it('Dados pessoais: o nascimento é dia e mês, com o ano opcional, grava junto e limpar manda null; 31 de fevereiro mostra a mensagem sem chamar a API (Review Focus 4)', async () => {
    const f = comFicha();
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    const dia = await screen.findByLabelText('Dia');
    const mes = screen.getByLabelText('Mês');
    expect(dia).toHaveValue(15);
    expect(mes).toHaveValue(3);
    const ano = screen.getByLabelText('Ano');
    expect(ano).toHaveValue(null);
    fireEvent.change(dia, { target: { value: '31' } });
    fireEvent.change(mes, { target: { value: '2' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    expect(await screen.findByText('Esse dia não existe nesse mês.')).toBeInTheDocument();
    expect(chamadasA(f, PATCH)).toBe(0);
    fireEvent.change(dia, { target: { value: '29' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ nascimento: { dia: 29, mes: 2 } }));
    // com o ano, 29 de fevereiro só vale em ano bissexto (a seção fechou ao gravar: "Editar" abre de novo, com o servidor ainda mandando 15/03)
    await editar('Dados pessoais');
    fireEvent.change(await screen.findByLabelText('Dia'), { target: { value: '29' } });
    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '2' } });
    const antes = chamadasA(f, PATCH);
    fireEvent.change(screen.getByLabelText('Ano'), { target: { value: '2023' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    expect(await screen.findByText('Esse dia não existe nesse mês.')).toBeInTheDocument();
    expect(chamadasA(f, PATCH)).toBe(antes);
    fireEvent.change(screen.getByLabelText('Ano'), { target: { value: '2024' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ nascimento: { dia: 29, mes: 2, ano: 2024 } }));
    await editar('Dados pessoais');
    fireEvent.change(await screen.findByLabelText('Ano'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados pessoais' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ nascimento: null }));
  });

  it('Contato: telefone e e-mail gravam só o que mudou; o e-mail só recebe o usuário, e o de outro domínio mostra a frase no campo, sem chamar a API (6.18, item 22)', async () => {
    const f = comFicha();
    abrir('/militares/m1');
    await editar('Contato');
    const telefone = await screen.findByLabelText('Telefone');
    const email = screen.getByLabelText('E-mail institucional');
    expect(telefone).toHaveValue('(81) 99999-0000');
    // o e-mail gravado aparece só com o usuário, e o domínio fica fixo à direita
    expect(email).toHaveValue('andrade');
    expect(screen.getByText('@bombeiros.pe.gov.br')).toBeInTheDocument();
    fireEvent.change(telefone, { target: { value: '81988881111' } });
    expect(telefone).toHaveValue('(81) 98888-1111');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ telefone: '(81) 98888-1111' }));
    await editar('Contato');
    const email2 = await screen.findByLabelText('E-mail institucional');
    fireEvent.change(email2, { target: { value: 'andrade@gmail.com' } });
    expect(await screen.findByText('Use só o usuário do e-mail institucional.')).toBeInTheDocument();
    expect(email2).toHaveAccessibleDescription(/Use só o usuário do e-mail institucional\./);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    expect(chamadasA(f, PATCH)).toBe(1);
  });

  it('Contato: o e-mail pessoal aparece e grava de qualquer domínio; o institucional segue com o seu nome (6.18, item 23)', async () => {
    const f = comFicha({ emailPessoal: 'andrade.pessoal@exemplo.test' });
    abrir('/militares/m1');
    await editar('Contato');
    const pessoal = await screen.findByLabelText('E-mail pessoal');
    expect(pessoal).toHaveValue('andrade.pessoal@exemplo.test');
    expect(screen.getByLabelText('E-mail institucional')).toHaveValue('andrade');
    fireEvent.change(pessoal, { target: { value: 'novo.pessoal@gmail.com' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ emailPessoal: 'novo.pessoal@gmail.com' }));
    // vazio limpa
    await editar('Contato');
    fireEvent.change(await screen.findByLabelText('E-mail pessoal'), { target: { value: '' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ emailPessoal: null }));
  });

  it('Contato: o e-mail pessoal malformado mostra a frase no campo sem chamar a API, e o da API (institucional de alguém) também aparece no campo (6.18, item 23)', async () => {
    const f = comFicha({}, { [PATCH]: { status: 400, corpo: { erro: 'Este é um e-mail institucional: use outro, pessoal.', campos: { emailPessoal: 'Este é um e-mail institucional: use outro, pessoal.' } } } });
    abrir('/militares/m1');
    await editar('Contato');
    const pessoal = await screen.findByLabelText('E-mail pessoal');
    fireEvent.change(pessoal, { target: { value: 'sem-arroba' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    expect(await screen.findByText('Use um e-mail válido.')).toBeInTheDocument();
    expect(chamadasA(f, PATCH)).toBe(0);
    fireEvent.change(pessoal, { target: { value: 'dono@bombeiros.pe.gov.br' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    expect(await screen.findByText('Este é um e-mail institucional: use outro, pessoal.')).toBeInTheDocument();
  });

  it('Contato: colar o e-mail inteiro do domínio fica só com o usuário, e o e-mail gravado vai com o domínio (6.18, item 22)', async () => {
    const f = comFicha();
    abrir('/militares/m1');
    await editar('Contato');
    const email = await screen.findByLabelText('E-mail institucional');
    await userEvent.clear(email);
    await userEvent.click(email);
    await userEvent.paste('maria.lima@bombeiros.pe.gov.br');
    expect(email).toHaveValue('maria.lima');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ email: 'maria.lima@bombeiros.pe.gov.br' }));
  });

  it('Contato: telefone com outra quantidade de dígitos mostra "Use o DDD e o número: 10 ou 11 dígitos." e não chama a API (6.18, item 22)', async () => {
    const f = comFicha();
    abrir('/militares/m1');
    await editar('Contato');
    const telefone = await screen.findByLabelText('Telefone');
    fireEvent.change(telefone, { target: { value: '8199668' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    expect(await screen.findByText('Use o DDD e o número: 10 ou 11 dígitos.')).toBeInTheDocument();
    expect(chamadasA(f, PATCH)).toBe(0);
  });

  it('Contato: o e-mail de outro militar volta da API como erro no campo', async () => {
    comFicha({}, { [PATCH]: { status: 409, corpo: { erro: 'Este e-mail já é de outro militar.', campos: { email: 'Este e-mail já é de outro militar.' } } } });
    abrir('/militares/m1');
    await editar('Contato');
    fireEvent.change(await screen.findByLabelText('E-mail institucional'), { target: { value: 'outro' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contato' }));
    expect(await screen.findByText('Este e-mail já é de outro militar.')).toBeInTheDocument();
    // a descrição do campo traz o erro e, depois, o domínio fixo (que o leitor de tela ouve)
    expect(screen.getByLabelText('E-mail institucional')).toHaveAccessibleDescription('Este e-mail já é de outro militar. no domínio @bombeiros.pe.gov.br');
  });

  it('Comportamento: grava o comportamento e o boletim; "Sem informação" limpa', async () => {
    const f = comFicha();
    abrir('/militares/m1?de=peculio');
    await editar('Comportamento');
    const comportamento = await screen.findByRole('combobox', { name: 'Comportamento' });
    expect(comportamento).toHaveValue('Bom');
    expect(screen.getByLabelText('Boletim')).toHaveValue('BG 01/2026');
    fireEvent.change(comportamento, { target: { value: 'Ótimo' } });
    fireEvent.change(screen.getByLabelText('Boletim'), { target: { value: 'BG 09/2026' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar comportamento' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ comportamento: 'Ótimo', comportamentoBoletim: 'BG 09/2026' }));
    await editar('Comportamento');
    fireEvent.change(await screen.findByRole('combobox', { name: 'Comportamento' }), { target: { value: '' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar comportamento' }));
    await waitFor(() => expect(corpoEnviado(f, PATCH)).toEqual({ comportamento: null }));
  });

  // [foco 1] escalante só da seção: o Pecúlio é só leitura, com a frase; a escala segue editável
  it('sem papel acima da lotação, os blocos do Pecúlio ficam só para leitura com a frase e as habilitações seguem editáveis', async () => {
    comFicha(SEM_PECULIO);
    abrir('/militares/m1?de=peculio');
    // Identificação, Contato, Comportamento e Voluntariado são do Pecúlio (o voluntariado PJES é da SP, 6.32 e 6.115): sem poder, só o cadeado, sem "Editar" (os Dados pessoais nem aparecem: ver abaixo)
    for (const secao of ['Identificação', 'Contato', 'Comportamento', 'Voluntariado']) {
      const cartao = within(await screen.findByRole('region', { name: secao }));
      expect(cartao.getByText('Quem muda: o Pecúlio'), secao).toBeInTheDocument();
      expect(cartao.queryByRole('button', { name: 'Editar' }), secao).toBeNull();
    }
    // o voluntariado é um cartão aberto, com o formulário só para leitura
    expect(screen.getByLabelText('Voluntariado PJES')).toBeDisabled();
    // o Voluntariado e os Afastamentos seguem com a frase de quem altera
    expect(screen.getAllByText(FRASE)).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Incluir afastamento' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remover' })).toBeNull();
    // o que é da escala (as habilitações: motorista e CNH) continua com quem tem papel na seção
    await editar('Habilitações');
    expect(await screen.findByRole('button', { name: /^D\b/ })).toBeEnabled();
  });

  it('sem os dados restritos, o bloco Dados pessoais nem aparece: nada de CPF, nascimento e endereço, e a tela não diz que falta acesso', async () => {
    comFicha(SEM_PECULIO);
    abrir('/militares/m1');
    await screen.findByRole('region', { name: 'Identificação' });
    expect(screen.queryByRole('heading', { name: 'Dados pessoais' })).toBeNull();
    for (const rotulo of ['CPF', 'Dia', 'Mês', 'Ano', 'CEP', 'Logradouro', 'Cidade']) expect(screen.queryByLabelText(rotulo), rotulo).toBeNull();
    expect(screen.queryByText('Endereço')).toBeNull();
    expect(screen.queryByText(/não tem acesso|sem acesso/i)).toBeNull();
  });

  it('com os dados restritos, o bloco Dados pessoais aparece com o CPF, o nascimento e o endereço', async () => {
    comFicha();
    abrir('/militares/m1?de=peculio');
    await editar('Dados pessoais');
    expect(await screen.findByRole('heading', { name: 'Dados pessoais' })).toBeInTheDocument();
    for (const rotulo of ['CPF', 'Dia', 'Mês', 'Ano', 'CEP', 'Logradouro']) expect(screen.getByLabelText(rotulo), rotulo).toBeInTheDocument();
  });

  it('com papel acima da lotação, nenhum bloco mostra a frase e todos os campos são editáveis', async () => {
    comFicha();
    abrir('/militares/m1');
    await screen.findByRole('region', { name: 'Identificação' });
    expect(screen.queryByText(FRASE)).toBeNull();
    expect(screen.queryByText(/Quem muda:/)).toBeNull();
    // cada seção de campos tem o seu "Editar" (a das Escalas não traz Dados pessoais nem Comportamento); o Voluntariado é um cartão aberto, com o "Salvar voluntariado" dele
    for (const secao of ['Identificação', 'Contato', 'Habilitações']) {
      expect(within(screen.getByRole('region', { name: secao })).getByRole('button', { name: 'Editar' }), secao).toBeEnabled();
    }
    expect(screen.getByRole('button', { name: 'Incluir afastamento' })).toBeInTheDocument();
  });

  it('a pendência "Nome completo em falta" aparece na lista e na ficha', async () => {
    const pendencias = ['Nome completo em falta'];
    comFicha({ pendencias, nomeCompleto: null }, { 'GET /api/unidades/u-1sb/militares': { status: 200, corpo: [linha({ pendencias })] } });
    abrir('/militares/m1');
    expect(await screen.findByText(/Cadastro incompleto: Nome completo em falta\./)).toBeInTheDocument();
    expect((await screen.findAllByLabelText('Cadastro incompleto: Nome completo em falta')).length).toBeGreaterThan(0);
  });

});

describe('afastamento com motivo e boletim (fase 5)', () => {
  const TIPOS = { 'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [{ id: 't-ferias', nome: 'Férias', ativo: true }, { id: 't-lts', nome: 'LTS', ativo: true }] } };
  const POST = 'POST /api/militares/m1/afastamentos';
  const COM_MOTIVO = { afastamentos: [{ id: 'a1', tipo: 'LTS', tipoAfastamentoId: 't-lts', inicio: '2026-12-01', fim: '2026-12-10', motivo: 'Cirurgia programada', boletim: 'BG 12/2026' }] };

  it('a lista do afastamento mostra o motivo e o boletim, quando há', async () => {
    api({ ...TIPOS, 'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, ...COM_MOTIVO } } });
    abrir('/militares/m1');
    expect(await screen.findByText('Motivo: Cirurgia programada')).toBeInTheDocument();
    expect(screen.getByText('Boletim: BG 12/2026')).toBeInTheDocument();
  });

  it('incluir LTS com motivo e boletim manda os dois; o campo motivo traz o aviso "Não escreva diagnóstico."', async () => {
    const f = api({ ...TIPOS, [POST]: { status: 201, corpo: { id: 'a9', removidos: [] } } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    await userEvent.selectOptions(screen.getByLabelText('Tipo de afastamento'), 'LTS');
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '2027-01-05' } });
    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: '2027-01-09' } });
    const motivo = screen.getByLabelText('Motivo');
    expect(motivo).toHaveAccessibleDescription('Não escreva diagnóstico.');
    // o campo para de aceitar texto no limite do banco: 200 caracteres no motivo e 60 no boletim
    expect(motivo).toHaveAttribute('maxlength', '200');
    expect(screen.getByLabelText('Boletim do afastamento')).toHaveAttribute('maxlength', '60');
    fireEvent.change(motivo, { target: { value: '  Cirurgia programada ' } });
    fireEvent.change(screen.getByLabelText('Boletim do afastamento'), { target: { value: 'BG 01/2027' } });
    await lancarAfastamento();
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ tipoAfastamentoId: 't-lts', inicio: '2027-01-05', fim: '2027-01-09', motivo: 'Cirurgia programada', boletim: 'BG 01/2027' }));
  });

  it('sem motivo e sem boletim, o pedido vai só com o tipo e as datas', async () => {
    const f = api({ ...TIPOS, [POST]: { status: 201, corpo: { id: 'a9', removidos: [] } } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '2027-01-05' } });
    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: '2027-01-09' } });
    await lancarAfastamento();
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ tipoAfastamentoId: 't-ferias', inicio: '2027-01-05', fim: '2027-01-09' }));
  });

  it('a linha do tempo do rastreio não traz os afastamentos (ficam só na seção deles), nem o motivo (6.49)', async () => {
    api({ ...TIPOS, 'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, ...COM_MOTIVO } } });
    abrir('/militares/m1');
    const botao = await screen.findByRole('button', { name: /Histórico funcional/ });
    await userEvent.click(botao);
    const bloco = within(document.getElementById(botao.getAttribute('aria-controls')!)!);
    expect(bloco.queryByText(/Afastamento: LTS/)).toBeNull();
    expect(bloco.queryByText(/Cirurgia programada/)).toBeNull();
    expect(bloco.queryByText(/BG 12\/2026/)).toBeNull();
  });
});

describe('depois de gravar', () => {
  it('importação busca de novo equipes e fichas abertas', () => {
    const qc = new QueryClient();
    const espiao = vi.spyOn(qc, 'invalidateQueries');
    atualizarMilitares(qc);
    const chaves = espiao.mock.calls.map((c) => (c[0] as { queryKey: unknown[] }).queryKey);
    expect(chaves).toEqual(expect.arrayContaining([['militares'], ['equipes'], ['militar']]));
  });
});

describe('ficha em painel único', () => {
  it('a ficha do militar é um painel só com o resumo da lotação', async () => {
    const antiga = { ...FICHA, rastreio: [{ id: 'l1', unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, equipe: 'Alfa', jornada: 'pronto' as const, desde: '2020-01-01', quadro: 'QBMG', situacao: 'Ativa', ate: null }] };
    api({ 'GET /api/militares/m1': { status: 200, corpo: antiga } });
    abrir('/militares/m1');
    // o alto (6.130): o módulo onde a pessoa está, o "Voltar" para a lista de onde veio, o título e o resumo do militar com a lotação
    const alto = within(await screen.findByRole('navigation', { name: 'Onde você está' }));
    expect(alto.getByText('Escalas')).toBeInTheDocument();
    expect(alto.getByRole('link', { name: 'Militares' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Ficha do militar' })).toBeInTheDocument();
    const resumo = within(screen.getByRole('banner', { name: 'Resumo do militar' }));
    expect(resumo.getByText('ANDRADE')).toBeInTheDocument();
    expect(resumo.getByText('1ª SB')).toBeInTheDocument();
    expect(resumo.getByText('Pronto, equipe Alfa')).toBeInTheDocument();
  });

  it('o item aberto na lista fica marcado', async () => {
    api();
    abrir('/militares/m1');
    const link = (await screen.findAllByText('ANDRADE')).map((e) => e.closest('a')).find(Boolean)!;
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link.className).toContain('shadow-[inset_3px_0_0');
  });

  it('bloco recolhido aponta o conteúdo: a situação atual e a linha do tempo com o rastreio e os afastamentos', async () => {
    api();
    abrir('/militares/m1');
    const botao = await screen.findByRole('button', { name: /Histórico funcional/ });
    // a situação de hoje já está na seção; a linha do tempo fica atrás do botão
    expect(within(screen.getByRole('region', { name: 'Situação de hoje' })).getByRole('region', { name: 'Hoje' })).toHaveTextContent('Hoje, desde 01/11/2026');
    const id = botao.getAttribute('aria-controls');
    expect(id).toBeTruthy();
    await userEvent.click(botao);
    const bloco = within(document.getElementById(id!)!);
    // só o rastreio (o afastamento fica na seção dele): o primeiro registro, com a situação inteira
    const itens = bloco.getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(itens).toHaveLength(1);
    expect(itens[0]).toContain('1ª SB · Alfa · Pronto · QBMG · Ativa');
  });
});

describe('remover, nomes das ações e erros por campo', () => {
  it('remover afastamento pergunta e, confirmando, envia o DELETE', async () => {
    const f = api({ 'DELETE /api/afastamentos/a1': { status: 204 } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Remover' }));
    expect(await screen.findByRole('dialog', { name: 'Remover o afastamento?' })).toHaveTextContent('Férias, de 01/12/2026 a 10/12/2026.');
    await responderConfirmacao('Remover');
    await waitFor(() => expect(f.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true));
  });

  it('remover afastamento, cancelando a pergunta, não envia', async () => {
    const f = api({ 'DELETE /api/afastamentos/a1': { status: 204 } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Remover' }));
    await responderConfirmacao('Cancelar');
    expect(f.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('o formulário de um afastamento novo grava com "Lançar" (6.107)', async () => {
    api();
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    expect(screen.getByRole('button', { name: 'Lançar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gravar' })).toBeNull();
  });

  it('erro do nome de guerra aparece embaixo do campo', async () => {
    api({ 'PATCH /api/militares/m1': { status: 400, corpo: { erro: 'Confira os campos destacados.', campos: { nomeGuerra: 'Use até 30 letras.', antiguidade: 'Use um número a partir de 1.' } } } });
    abrir('/militares/m1');
    await editar('Identificação');
    const campo = await screen.findByLabelText('Nome de guerra');
    fireEvent.change(campo, { target: { value: 'ANDRADE JR' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByText('Use até 30 letras.')).toBeInTheDocument();
    expect(screen.getByText('Use um número a partir de 1.')).toBeInTheDocument();
    expect(campo.parentElement).toContainElement(screen.getByText('Use até 30 letras.'));
  });

});

describe('a tela Militares não cadastra mais (o militar novo é do Pecúlio)', () => {
  it('não tem "Novo militar", e a lista vazia diz onde cadastrar', async () => {
    api({ 'GET /api/unidades/u-1sb/militares': { status: 200, corpo: [] } });
    abrir('/militares');
    expect(await screen.findByText('Nenhum militar lotado. O militar novo é cadastrado no Pecúlio.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo militar' })).toBeNull();
  });

  it('a tela Militares não tem mais botão de importar: os dados do militar vêm do Pecúlio (6.13)', async () => {
    api();
    abrir('/militares');
    await screen.findByText('ANDRADE');
    expect(screen.queryByRole('button', { name: /^Importar/ })).toBeNull();
  });
});

describe('aviso de cadastro incompleto', () => {
  it('o resumo no alto filtra os incompletos', async () => {
    api();
    abrir('/militares');
    expect(await screen.findByText('Cadastro incompleto em 1 militar.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver quais' }));
    expect(screen.queryByText('ANDRADE')).toBeNull();
    expect(screen.getByText('BARRETO')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver todos' }));
    expect(await screen.findByText('ANDRADE')).toBeInTheDocument();
  });

  it('sem pendência na lista, o resumo não aparece', async () => {
    api({ 'GET /api/unidades/u-1sb/militares': { status: 200, corpo: [LISTA[0]!] } });
    abrir('/militares');
    await screen.findByText('ANDRADE');
    expect(screen.queryByText(/Cadastro incompleto em/)).toBeNull();
  });

  it('o triângulo da pendência é âmbar, não vermelho', async () => {
    api();
    abrir('/militares');
    const icone = await screen.findByLabelText('Cadastro incompleto: Sem antiguidade');
    expect(icone.getAttribute('class')).toContain('text-pendencia');
    expect(icone.getAttribute('class')).not.toContain('text-alerta');
  });

  it('disponível não aparece na linha; afastado aparece', async () => {
    api();
    abrir('/militares');
    const andrade = (await screen.findByText('ANDRADE')).closest('li')!;
    expect(within(andrade).queryByText('Disponível')).toBeNull();
    expect(within((await screen.findByText('BARRETO')).closest('li')!).getByText('Férias até 12/12')).toBeInTheDocument();
  });

  it('Ver quais mostra os nomes da antiguidade repetida', async () => {
    const nomes = ['AMORIM', 'CORDEIRO', 'DUARTE', 'FALCAO', 'HONORIO'];
    api({ 'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, pendencias: ['Antiguidade repetida com 5 militares'], antiguidadeRepetidaCom: nomes } } });
    abrir('/militares/m1');
    expect(await screen.findByText(/Antiguidade repetida com 5 militares/)).toBeInTheDocument();
    expect(screen.queryByText(nomes.join(', ') + '.')).toBeNull();
    const ficha = document.querySelector('[data-ficha-nova]') as HTMLElement;
    await userEvent.click(within(ficha).getByRole('button', { name: 'Ver quais' }));
    expect(screen.getByText(nomes.join(', ') + '.')).toBeInTheDocument();
  });
});

describe('revisão final: filtro dos incompletos', () => {
  it('depois de corrigir o último incompleto, o filtro não deixa a lista vazia sem saída', async () => {
    const rotas: Parameters<typeof simularApi>[0] = {
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/militares': { status: 200, corpo: LISTA },
      'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [] },
      'GET /api/postos': { status: 200, corpo: [] },
    };
    simularApi(rotas);
    const router = abrir('/militares');
    await userEvent.click(await screen.findByRole('button', { name: 'Ver quais' }));
    expect(screen.queryByText('ANDRADE')).toBeNull();
    // a pessoa corrige o cadastro: a lista volta sem nenhum incompleto
    rotas['GET /api/unidades/u-1sb/militares'] = { status: 200, corpo: LISTA.map((m) => ({ ...m, pendencias: [] })) };
    await act(async () => {
      atualizarMilitares(router.options.context.queryClient);
    });
    expect(await screen.findByText('Nenhum cadastro incompleto.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver todos' }));
    expect(await screen.findByText('ANDRADE')).toBeInTheDocument();
  });
});

describe('revisão 3: menores da tela de militares', () => {
  it('campo com erro da API fica marcado como inválido e ligado ao texto do erro', async () => {
    api({ 'PATCH /api/militares/m1': { status: 400, corpo: { erro: 'Confira os campos destacados.', campos: { nomeGuerra: 'Use até 30 letras.' } } } });
    abrir('/militares/m1');
    await editar('Identificação');
    const campo = await screen.findByLabelText('Nome de guerra');
    expect(campo).not.toHaveAttribute('aria-invalid');
    fireEvent.change(campo, { target: { value: 'ANDRADE JR' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    const erro = await screen.findByText('Use até 30 letras.');
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAccessibleDescription('Use até 30 letras.');
    expect(erro).toBeInTheDocument();
  });

  it('Salvar alterações com dois cliques manda um pedido só', async () => {
    const { espera, soltar } = trava();
    const f = api({ 'PATCH /api/militares/m1': { status: 200, corpo: FICHA, espera } });
    abrir('/militares/m1');
    await editar('Identificação');
    fireEvent.change(await screen.findByLabelText('Nome de guerra'), { target: { value: 'ANDRADE JR' } });
    const salvar = screen.getByRole('button', { name: 'Salvar alterações' });
    fireEvent.click(salvar);
    fireEvent.click(salvar);
    expect(salvar).toBeDisabled();
    soltar();
    await waitFor(() => expect(chamadasA(f, 'PATCH /api/militares/m1')).toBe(1));
  });
});

describe('identificação grava só o que mudou', () => {
  it('salvar a identificação manda só o campo alterado', async () => {
    const f = api({ 'PATCH /api/militares/m1': { status: 200, corpo: FICHA } });
    abrir('/militares/m1');
    await editar('Identificação');
    fireEvent.change(await screen.findByLabelText('Nome de guerra'), { target: { value: 'silva' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ nomeGuerra: 'SILVA' }));
  });

  it('a segunda gravação manda só o que mudou depois da primeira', async () => {
    const f = api({ 'PATCH /api/militares/m1': { status: 200, corpo: FICHA } });
    abrir('/militares/m1');
    await editar('Identificação');
    fireEvent.change(await screen.findByLabelText('Nome de guerra'), { target: { value: 'silva' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(chamadasA(f, 'PATCH /api/militares/m1')).toBe(1));
    expect(await screen.findByText('Identificação: salvo. Já vale na ficha.')).toBeInTheDocument();
    await editar('Identificação');
    fireEvent.change(await screen.findByLabelText('Nome completo'), { target: { value: 'Outro Nome Completo' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(chamadasA(f, 'PATCH /api/militares/m1')).toBe(2));
    expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ nomeCompleto: 'Outro Nome Completo' });
  });

  it('mudar e voltar ao original não deixa nada para salvar', async () => {
    const f = api();
    abrir('/militares/m1');
    await editar('Identificação');
    const campo = await screen.findByLabelText('Nome de guerra');
    const original = (campo as HTMLInputElement).value;
    fireEvent.change(campo, { target: { value: 'OUTRO' } });
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled();
    fireEvent.change(campo, { target: { value: original } });
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled();
    expect(chamadasA(f, 'PATCH /api/militares/m1')).toBe(0);
  });

  it('apagar a antiguidade manda null', async () => {
    const f = api({
      'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, antiguidade: 12 } },
      'PATCH /api/militares/m1': { status: 200, corpo: { ...FICHA, antiguidade: null } },
    });
    abrir('/militares/m1');
    await editar('Identificação');
    fireEvent.change(await screen.findByLabelText('Antiguidade'), { target: { value: '' } });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/militares/m1')).toEqual({ antiguidade: null }));
  });
});

describe('revisão 3: o aviso de salvo e o afastamento', () => {
  it('o aviso de salvo continua na tela depois que a ficha volta do servidor com o valor novo, e a seção mostra o valor novo', async () => {
    const novo = { ...FICHA, nomeGuerra: 'ANDRADE JR' };
    const f = api({ 'PATCH /api/militares/m1': { status: 200, corpo: novo } });
    abrir('/militares/m1');
    await editar('Identificação');
    fireEvent.change(await screen.findByLabelText('Nome de guerra'), { target: { value: 'ANDRADE JR' } });
    // a ficha que o servidor devolve depois de gravar já traz o nome novo
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (new URL(url, 'http://localhost').pathname === '/api/militares/m1') return new Response(JSON.stringify(novo), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return original(entrada, init);
    });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByText('Identificação: salvo. Já vale na ficha.')).toBeInTheDocument();
    await new Promise((ok) => setTimeout(ok, 150));
    expect(screen.getByText('Identificação: salvo. Já vale na ficha.')).toBeInTheDocument();
    // a seção voltou para leitura, já com o nome novo
    expect(within(screen.getByRole('region', { name: 'Identificação' })).getByText('ANDRADE JR')).toBeInTheDocument();
  });

  it('Lançar o afastamento com dois cliques manda um pedido só', async () => {
    const { espera, soltar } = trava();
    const f = api({ 'POST /api/militares/m1/afastamentos': { status: 201, corpo: { id: 'a9', removidos: [] }, espera } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Incluir afastamento' }));
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: '2026-12-03' } });
    const lancar = screen.getByRole('button', { name: 'Lançar' });
    await waitFor(() => expect(lancar).toBeEnabled());
    fireEvent.click(lancar);
    fireEvent.click(lancar);
    soltar();
    await waitFor(() => expect(chamadasA(f, 'POST /api/militares/m1/afastamentos')).toBe(1));
  });
});

describe('apagar um militar (6.13)', () => {
  const ADMIN = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador' as const, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
  const JUNTO = { alocacoes: 3, afastamentos: 1, periodosDoRastreio: 2, temConta: true, niveisDeAcesso: 1, outros: 4 };
  const comAdmin = (extra: Parameters<typeof simularApi>[0] = {}) =>
    api({ '/api/eu': { status: 200, corpo: ADMIN }, 'GET /api/militares/m1/exclusao': { status: 200, corpo: JUNTO }, 'GET /api/unidades/u-1sb/peculio': { status: 200, corpo: { militares: [], aniversariantes: [] } }, ...extra });

  it('"Apagar militar" só aparece para o administrador, no fim da ficha', async () => {
    api();
    abrir('/militares/m1');
    await editar('Identificação');
    await screen.findByLabelText('Patente');
    expect(screen.queryByRole('button', { name: 'Apagar militar' })).toBeNull();
    cleanup();
    comAdmin();
    abrir('/militares/m1');
    const botao = await screen.findByRole('button', { name: 'Apagar militar' });
    const titulos = [...document.querySelectorAll('h3')].map((h) => h.textContent ?? '');
    expect(titulos.at(-1)).toBe('Apagar do sistema');
    expect(botao).toBeInTheDocument();
  });

  it('o diálogo lista o que vai junto, avisa que não pode ser desfeito e só liga o botão com a matrícula digitada igual', async () => {
    comAdmin();
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar militar' }));
    const dialogo = within(await screen.findByRole('dialog'));
    expect(await dialogo.findByText('3 alocações')).toBeInTheDocument();
    for (const t of ['1 afastamento', '2 períodos do histórico funcional', 'a conta de acesso ao sistema', '1 nível de acesso', '4 outros registros']) expect(dialogo.getByText(t)).toBeInTheDocument();
    expect(dialogo.getByText('Isto não pode ser desfeito.')).toBeInTheDocument();
    const confirmar = dialogo.getByRole('button', { name: 'Apagar' });
    expect(confirmar).toBeDisabled();
    await userEvent.type(dialogo.getByLabelText('Digite a matrícula para confirmar.'), '100001-0');
    expect(confirmar).toBeDisabled();
    await userEvent.clear(dialogo.getByLabelText('Digite a matrícula para confirmar.'));
    await userEvent.type(dialogo.getByLabelText('Digite a matrícula para confirmar.'), '100001-1');
    expect(confirmar).toBeEnabled();
  });

  it('depois de apagar, volta para a lista do Pecúlio', async () => {
    const f = comAdmin({ 'DELETE /api/militares/m1': { status: 204 } });
    const router = abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar militar' }));
    const dialogo = within(await screen.findByRole('dialog'));
    await userEvent.type(await dialogo.findByLabelText('Digite a matrícula para confirmar.'), '100001-1');
    await userEvent.click(dialogo.getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(corpoEnviado(f, 'DELETE /api/militares/m1')).toEqual({ matricula: '100001-1' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/peculio'));
  });

  it('o erro da API aparece no diálogo', async () => {
    comAdmin({ 'DELETE /api/militares/m1': { status: 409, corpo: { erro: 'Você não pode apagar o seu próprio cadastro.' } } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar militar' }));
    const dialogo = within(await screen.findByRole('dialog'));
    await userEvent.type(await dialogo.findByLabelText('Digite a matrícula para confirmar.'), '100001-1');
    await userEvent.click(dialogo.getByRole('button', { name: 'Apagar' }));
    expect(await dialogo.findByRole('alert')).toHaveTextContent('Você não pode apagar o seu próprio cadastro.');
  });
});

describe('nenhum texto da ficha diz "rastreio" (6.308)', () => {
  const ADMIN = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador' as const, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
  const JUNTO = { alocacoes: 3, afastamentos: 1, periodosDoRastreio: 2, temConta: true, niveisDeAcesso: 1, outros: 4 };

  it('a ficha com o histórico funcional aberto e o diálogo Apagar não trazem a palavra', async () => {
    api({ '/api/eu': { status: 200, corpo: ADMIN }, 'GET /api/militares/m1/exclusao': { status: 200, corpo: JUNTO }, 'GET /api/unidades/u-1sb/peculio': { status: 200, corpo: { militares: [], aniversariantes: [] } } });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    expect(screen.queryByText(/rastreio/i)).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar militar' }));
    const dialogo = within(await screen.findByRole('dialog'));
    await dialogo.findByText('3 alocações');
    expect(dialogo.getByText('2 períodos do histórico funcional')).toBeInTheDocument();
    expect(screen.queryByText(/rastreio/i)).toBeNull();
    expect(screen.getByText(/escalas, afastamentos, histórico funcional e a conta de acesso/)).toBeInTheDocument();
  });
});

describe('o rastreio da ficha: acabamento (6.16, Task 4)', () => {
  const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const SITUACOES = [
    { id: 'sit-ativa', nome: 'Ativa', escalavel: true, ativo: true },
    { id: 'sit-reserva', nome: 'Reserva', escalavel: false, ativo: true },
  ];
  const SECOES = [{ id: 'u-1sb', sigla: '1ª SB', nome: '1ª Seção de Bombeiros' }];
  const periodo = (id: string, desde: string, ate: string | null, quadro: string, situacao: string) => ({ id, unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, podeMexer: false, equipe: null, jornada: 'adm' as const, desde, ate, quadro, situacao });
  const comRastreio = (rastreio: FichaMilitar['rastreio'], rotas: Parameters<typeof simularApi>[0] = {}) =>
    api({
      'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, rastreio } },
      'GET /api/situacoes-do-militar': { status: 200, corpo: SITUACOES },
      'GET /api/unidades-de-lotacao': { status: 200, corpo: SECOES },
      ...rotas,
    });
  const abrirAlterar = async () => {
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Alterar situação' }));
    return within(await screen.findByRole('dialog'));
  };

  it('item 3: o formulário sugere o quadro e a situação do período aberto (os que a API herda), e não os de hoje', async () => {
    // hoje vale QBMG/Ativa; o período aberto, marcado para daqui a 30 dias, é QBMG/Reserva
    const aberto = somarDias(hoje(), 30);
    comRastreio([periodo('r2', aberto, null, 'QBMG', 'Reserva'), periodo('r1', somarDias(hoje(), -60), somarDias(aberto, -1), 'QBMG', 'Ativa')]);
    const caixa = await abrirAlterar();
    await within(caixa.getByLabelText('Situação')).findByRole('option', { name: 'Reserva' });
    expect(caixa.getByLabelText('Situação')).toHaveDisplayValue('Reserva');
    expect(caixa.getByLabelText('Quadro')).toHaveDisplayValue('QBMG');
  });

  it('item 8: com período só no futuro, a ficha diz "Lotação a partir de dd/mm/aaaa", e não "Sem lotação"', async () => {
    const futuro = somarDias(hoje(), 20);
    comRastreio([periodo('r1', futuro, null, 'QBMG', 'Ativa')]);
    abrir('/militares/m1');
    expect(await screen.findByRole('region', { name: 'Hoje' })).toHaveTextContent(`Hoje, sem lotação · lotação a partir de ${br(futuro)}`);
    expect(screen.queryByText('Sem lotação')).toBeNull();
  });

  it('item 9: a linha do tempo mostra o intervalo entre dois períodos ("Sem lotação de dd/mm a dd/mm")', async () => {
    comRastreio([periodo('r2', '2026-09-01', null, 'QBMG', 'Ativa'), periodo('r1', '2026-03-01', '2026-06-30', 'QBMG', 'Ativa')]);
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    expect(await screen.findByText('Sem lotação de 01/07 a 31/08/2026')).toBeInTheDocument();
  });

  it('item 12: enquanto a lista de seções carrega, o "Salvar" do "Alterar situação" fica desligado, e liga quando ela chega', async () => {
    const { espera, soltar } = trava();
    comRastreio([periodo('r1', somarDias(hoje(), -30), null, 'QBMG', 'Ativa')], { 'GET /api/unidades-de-lotacao': { status: 200, corpo: SECOES, espera } });
    const caixa = await abrirAlterar();
    expect(caixa.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    soltar();
    await waitFor(() => expect(caixa.getByRole('button', { name: 'Salvar' })).toBeEnabled());
  });

  // 6.238: com a busca das equipes em erro, o campo diria "Sem equipe" e o salvar tiraria a do militar (o contrato exige o campo): o "Salvar" fica desligado e a lista pode ser pedida de novo
  it('6.238: com a busca das equipes em erro, o "Salvar" fica desligado (a equipe do militar não sai), e a lista pode ser pedida de novo', async () => {
    const f = comRastreio([{ ...periodo('r1', somarDias(hoje(), -30), null, 'QBMG', 'Ativa'), equipe: 'Alfa', jornada: 'pronto' as const }], { 'GET /api/unidades/u-1sb/equipes': { status: 500, corpo: { erro: 'Falhou.' } } });
    const caixa = await abrirAlterar();
    expect(await caixa.findByText('Não deu para carregar a lista. Recarregue a página.')).toBeInTheDocument();
    expect(caixa.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    expect(caixa.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/militares/m1/situacao')).toBe(0);
  });

  // 6.240: o "Tentar de novo" que dá certo leva a lista de volta: o Salvar liga e o envio leva o id da equipe (e não null)
  it('6.240: "Tentar de novo" que dá certo: o Salvar liga e o envio leva o id da equipe', async () => {
    let falhar = true;
    const f = comRastreio([{ ...periodo('r1', somarDias(hoje(), -30), null, 'QBMG', 'Ativa'), equipe: 'Alfa', jornada: 'pronto' as const }], { 'GET /api/unidades/u-1sb/equipes': { status: 500, corpo: { erro: 'Falhou.' } }, 'POST /api/militares/m1/situacao': { status: 200, corpo: FICHA } });
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (url.includes('/api/unidades/u-1sb/equipes') && !falhar) return new Response(JSON.stringify([EQUIPE('e-alfa', 'Alfa', 1), EQUIPE('e-bravo', 'Bravo', 2)]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return original(entrada, init);
    });
    const caixa = await abrirAlterar();
    expect(await caixa.findByText('Não deu para carregar a lista. Recarregue a página.')).toBeInTheDocument();
    expect(caixa.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    falhar = false;
    await userEvent.click(caixa.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(caixa.getByRole('button', { name: 'Salvar' })).toBeEnabled());
    expect(caixa.queryByText('Não deu para carregar a lista. Recarregue a página.')).toBeNull();
    await userEvent.click(caixa.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/situacao')).toMatchObject({ equipeId: 'e-alfa' }));
  });

  // 6.240: a lista já carregada vale; uma releitura em segundo plano que falha (aqui, o aviso de outra aba de que algo foi gravado) não desliga o Salvar
  it('6.240: a atualização em segundo plano falha com a lista já carregada: o Salvar continua ligado', async () => {
    let falhar = false;
    const f = comRastreio([{ ...periodo('r1', somarDias(hoje(), -30), null, 'QBMG', 'Ativa'), equipe: 'Alfa', jornada: 'pronto' as const }], { 'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [EQUIPE('e-alfa', 'Alfa', 1)] }, 'POST /api/militares/m1/situacao': { status: 200, corpo: FICHA } });
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      if (url.includes('/api/unidades/u-1sb/equipes') && falhar) return new Response(JSON.stringify({ erro: 'Falhou.' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      return original(entrada, init);
    });
    const caixa = await abrirAlterar();
    await waitFor(() => expect(caixa.getByRole('button', { name: 'Salvar' })).toBeEnabled());
    expect((caixa.getByLabelText('Equipe') as HTMLSelectElement).value).toBe('e-alfa');
    const antes = chamadasA(f, 'GET /api/unidades/u-1sb/equipes');
    falhar = true;
    const ponta = new BroadcastChannel(CANAL_ENTRE_ABAS);
    ponta.postMessage({ tipo: 'gravou' });
    ponta.close();
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-1sb/equipes')).toBeGreaterThan(antes));
    await new Promise((r) => setTimeout(r, 50));
    expect(caixa.getByRole('button', { name: 'Salvar' })).toBeEnabled();
    expect((caixa.getByLabelText('Equipe') as HTMLSelectElement).value).toBe('e-alfa');
  });

  it('6.227: enquanto as equipes da lotação carregam, o "Salvar" fica desligado (senão o militar perderia a equipe), e liga quando elas chegam', async () => {
    const { espera, soltar } = trava();
    comRastreio([periodo('r1', somarDias(hoje(), -30), null, 'QBMG', 'Ativa')], { 'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [EQUIPE('e-alfa', 'Alfa', 1)], espera } });
    const caixa = await abrirAlterar();
    expect(caixa.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    soltar();
    await waitFor(() => expect(caixa.getByRole('button', { name: 'Salvar' })).toBeEnabled());
  });
});

describe('mover pela hierarquia e quem moveu (6.23)', () => {
  const SITUACOES = [{ id: 'sit-ativa', nome: 'Ativa', escalavel: true, ativo: true }];
  // a mesma sigla "2ª SB" em dois grupamentos: o formulário acha a do militar pelo id, e a árvore põe cada uma debaixo do grupamento dela (6.45)
  const SECOES = [
    { id: 'u-2sb-outro', sigla: '2ª SB', nome: '2ª Seção', maeId: 'u-gb1' },
    { id: 'u-2sb', sigla: '2ª SB', nome: '2ª Seção', maeId: 'u-gb' },
    { id: 'u-1sb', sigla: '1ª SB', nome: '1ª Seção', maeId: 'u-gb' },
  ];
  // a árvore da corporação: dá lugar às seções (os grupamentos entram como passagem, não escolhíveis)
  const ARVORE = { 'GET /api/consulta/unidades': { status: 200, corpo: [{ id: 'u-gb1', sigla: '1º GB', nivel: 0, maeId: null }, { id: 'u-gb', sigla: '2º GB', nivel: 0, maeId: null }, ...SECOES.map((s) => ({ id: s.id, sigla: s.sigla, nivel: 1, maeId: s.maeId }))] } };
  const periodo = { id: 'r1', unidadeId: 'u-2sb', lotacao: '2ª SB', equipe: null, jornada: 'adm' as const, desde: '2026-01-05', ate: null, quadro: 'QBMG', situacao: 'Ativa', alteradoPor: { patente: 'MAJ', nomeGuerra: 'BARRETO' }, alteradoEm: '2026-11-23T09:15:42', podeMexer: false };
  const comPeriodo = () => api({
    'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, rastreio: [periodo] } },
    'GET /api/situacoes-do-militar': { status: 200, corpo: SITUACOES },
    'GET /api/unidades-de-lotacao': { status: 200, corpo: SECOES },
    ...ARVORE,
  });

  it('o histórico funcional mostra "por MAJ BARRETO em 23/11/2026 às 09:15"', async () => {
    comPeriodo();
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    expect(await screen.findByText('por MAJ BARRETO em 23/11/2026 às 09:15')).toBeInTheDocument();
  });

  it('"Alterar situação" sugere a lotação do militar pelo id (não pela sigla repetida), e a árvore põe cada sigla repetida no grupamento dela, sem sufixo (Review Focus 1)', async () => {
    comPeriodo();
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Alterar situação' }));
    const caixa = within(await screen.findByRole('dialog'));
    const lotacao = caixa.getByLabelText('Lotação');
    await waitFor(() => expect(lotacao).toHaveTextContent('2º GB / 2ª SB'));
    await userEvent.click(lotacao);
    await screen.findByRole('tree', { name: 'Lotação' });
    // os grupamentos são passagem (já vêm abertos); a seção do militar vem marcada, e a de mesma sigla do outro grupamento, não
    expect(nosDaArvore()).toEqual(['1º GB', '2ª SB, em 1º GB', '2º GB', '1ª SB, em 2º GB', '2ª SB, em 2º GB']);
    expect(screen.getByRole('treeitem', { name: '2ª SB, em 2º GB' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('treeitem', { name: '2ª SB, em 1º GB' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('treeitem', { name: '2º GB' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('militar só com período futuro: a lotação sugerida é a desse período, e não a unidade da tela (achado da revisão final)', async () => {
    const futuro = { ...periodo, id: 'r9', desde: somarDias(hoje(), 20), alteradoPor: null, alteradoEm: null };
    api({
      'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, rastreio: [futuro] } },
      'GET /api/situacoes-do-militar': { status: 200, corpo: SITUACOES },
      'GET /api/unidades-de-lotacao': { status: 200, corpo: SECOES },
      ...ARVORE,
    });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Alterar situação' }));
    const lotacao = within(await screen.findByRole('dialog')).getByLabelText('Lotação');
    await waitFor(() => expect(lotacao).toHaveTextContent('2º GB / 2ª SB'));
  });

  it('6.24: militar sem nenhum período, com a unidade da tela sendo o CBMPE (não é seção): o formulário pede a escolha da seção, para o administrador dar a primeira lotação', async () => {
    // o administrador trabalha na raiz: a unidade da tela é o CBMPE
    const ADMIN = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador' as const, unidadeId: 'u-raiz', unidadeSigla: 'CBMPE' }], unidades: [{ id: 'u-raiz', sigla: 'CBMPE', caminho: ['CBMPE'], nivel: 0, tipo: 'raiz', maeId: null }] };
    const f = api({
      '/api/eu': { status: 200, corpo: ADMIN },
      'GET /api/unidades/u-raiz/equipes': { status: 200, corpo: [] },
      'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, rastreio: [], podeEditar: { peculio: true, escala: true } } },
      'GET /api/situacoes-do-militar': { status: 200, corpo: SITUACOES },
      'GET /api/unidades-de-lotacao': { status: 200, corpo: SECOES },
      ...ARVORE,
      'POST /api/militares/m1/situacao': { status: 201, corpo: FICHA },
    });
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
    expect(await screen.findByText('Para lançar a primeira lotação, use "Alterar situação".')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Alterar situação' }));
    const caixa = within(await screen.findByRole('dialog'));
    const lotacao = caixa.getByLabelText('Lotação');
    // a unidade da tela (CBMPE) não é seção e o militar não tem lotação: a pessoa escolhe (nenhuma seção vem escolhida por acaso), e o Salvar espera a escolha
    expect(lotacao).toHaveTextContent('Escolha a unidade');
    expect(caixa.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await escolherNaArvore(lotacao, '2ª SB, em 2º GB');
    expect(caixa.getByRole('button', { name: 'Salvar' })).toBeEnabled();
    await userEvent.click(caixa.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/militares/m1/situacao')).toMatchObject({ unidadeId: 'u-2sb' }));
  });
});

describe('a ficha da escala (6.32)', () => {
  const NOMES = ['Identificação', 'Contato', 'Dados pessoais', 'Habilitações', 'Voluntariado', 'Situação de hoje', 'Comportamento', 'Afastamentos', 'Acesso ao sistema'];
  const secoes = () => screen.getAllByRole('heading', { level: 3 }).map((h) => NOMES.find((n) => (h.textContent ?? '').startsWith(n))).filter(Boolean);
  const SEM_PECULIO: FichaMilitar = { ...FICHA, podeEditar: { peculio: false, escala: true } };
  const SO_LEITURA: FichaMilitar = { ...FICHA, podeEditar: { peculio: false, escala: false } };

  it('aberta pela aba Militares (sem "de"), mesmo para quem vê os dados restritos, a ficha traz só o que serve à escala, nesta ordem', async () => {
    api();
    abrir('/militares/m1');
    await screen.findByText('Férias');
    expect(secoes()).toEqual(['Identificação', 'Contato', 'Habilitações', 'Voluntariado', 'Situação de hoje', 'Afastamentos', 'Acesso ao sistema']);
    expect(screen.queryByRole('heading', { name: 'Dados pessoais' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Comportamento' })).toBeNull();
  });

  it('Review Focus 3: aberta pelo Pecúlio (?de=peculio), a ficha continua completa, com Dados pessoais e Comportamento', async () => {
    api();
    abrir('/militares/m1?de=peculio');
    await screen.findByText('Férias');
    expect(secoes()).toEqual(['Identificação', 'Contato', 'Dados pessoais', 'Habilitações', 'Voluntariado', 'Situação de hoje', 'Comportamento', 'Afastamentos', 'Acesso ao sistema']);
  });

  it('"Motorista" vira "Habilitações", com o quadro de motoristas, as categorias da CNH e o botão "Salvar habilitações"', async () => {
    api();
    abrir('/militares/m1');
    await editar('Habilitações');
    const bloco = (await screen.findByRole('heading', { name: 'Habilitações' })).closest('section')!;
    expect(screen.queryByRole('heading', { name: 'Motorista' })).toBeNull();
    expect(within(bloco).getByText('Está no quadro de motoristas?')).toBeInTheDocument();
    expect(within(bloco).getByRole('group', { name: 'Categorias da CNH' })).toBeInTheDocument();
    expect(within(bloco).getByRole('button', { name: 'Salvar habilitações' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salvar motorista' })).toBeNull();
  });

  it('sem poder sobre a escala, as habilitações aparecem só para leitura, com a frase de quem altera (bloquear não é esconder)', async () => {
    api({ 'GET /api/militares/m1': { status: 200, corpo: SO_LEITURA } });
    abrir('/militares/m1');
    // a seção aparece para leitura, com o cadeado e quem muda; sem "Editar" (bloquear não é esconder)
    const bloco = within(await screen.findByRole('region', { name: 'Habilitações' }));
    expect(bloco.getByText('Quem muda: as Escalas e o Pecúlio')).toBeInTheDocument();
    expect(bloco.getByText('No quadro de motoristas')).toBeInTheDocument();
    expect(bloco.queryByRole('button', { name: 'Editar' })).toBeNull();
  });

  it('a SB (sem nível de acesso acima da lotação): o voluntário PJES é só para leitura e não há "Alterar situação"; quem tem nível acima edita o voluntário e altera a situação', async () => {
    api({ 'GET /api/militares/m1': { status: 200, corpo: SEM_PECULIO } });
    abrir('/militares/m1');
    const voluntariado = within(await screen.findByRole('region', { name: 'Voluntariado' }));
    expect(voluntariado.getByText('Quem muda: o Pecúlio')).toBeInTheDocument();
    expect(voluntariado.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(voluntariado.getByLabelText('Voluntariado PJES')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Alterar situação' })).toBeNull();
    cleanup();
    api();
    abrir('/militares/m1');
    expect(await screen.findByLabelText('Voluntariado PJES')).toBeEnabled();
    expect(await screen.findByRole('button', { name: 'Alterar situação' })).toBeInTheDocument();
  });
});

// 6.130: as seções da ficha são cartões sempre abertos (o recolher e abrir de cada seção, da 6.32, ficou só na janela da ficha pela Grade); só o histórico funcional abre e fecha, por um botão dele
describe('a ficha refeita não recolhe as seções (6.130)', () => {
  it('nenhum título de seção é botão; o histórico funcional abre e fecha pelo botão dele', async () => {
    api();
    abrir('/militares/m1');
    await screen.findByText('Férias');
    for (const t of ['Identificação', 'Contato', 'Habilitações', 'Voluntariado', 'Situação de hoje', 'Afastamentos', 'Acesso ao sistema']) {
      expect(screen.getByRole('heading', { level: 3, name: t }), t).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: new RegExp(`^${t}`) }), t).toBeNull();
    }
    // as ações da seção ficam sempre à vista, e o histórico funcional abre e fecha
    expect(screen.getByRole('button', { name: 'Alterar situação' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Incluir afastamento' })).toBeInTheDocument();
    const historico = screen.getByRole('button', { name: /Histórico funcional/ });
    expect(historico).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(historico);
    expect(historico).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(historico);
    expect(historico).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('cancelar e editar uma mudança do rastreio, e o aviso de quem fica sem equipe', () => {
  const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const SECOES = [{ id: 'u-1sb', sigla: '1ª SB', nome: '1ª Seção de Bombeiros' }];
  const futuro = () => somarDias(hoje(), 10);
  const periodo = (id: string, desde: string, ate: string | null, o: Partial<FichaMilitar['rastreio'][number]> = {}): FichaMilitar['rastreio'][number] => ({
    id, unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, podeMexer: false, equipe: 'Alfa', jornada: 'pronto', desde, ate, quadro: 'QBMG', situacao: 'Ativa', ...o,
  });
  /** O período de hoje e uma mudança marcada para daqui a 10 dias (a que o gestor pode cancelar e editar). */
  const doisPeriodos = (marcada: Partial<FichaMilitar['rastreio'][number]> = {}, vigente: Partial<FichaMilitar['rastreio'][number]> = {}) => [
    periodo('r2', futuro(), null, { podeMexer: true, ...marcada }),
    periodo('r1', somarDias(hoje(), -60), somarDias(futuro(), -1), vigente),
  ];
  const comRastreio = (rastreio: FichaMilitar['rastreio'], rotas: Parameters<typeof simularApi>[0] = {}) =>
    api({
      'GET /api/militares/m1': { status: 200, corpo: { ...FICHA, rastreio } },
      'GET /api/unidades-de-lotacao': { status: 200, corpo: SECOES },
      ...rotas,
    });
  const abrirHistorico = async () => {
    abrir('/militares/m1');
    await userEvent.click(await screen.findByRole('button', { name: /Histórico funcional/ }));
  };
  const item = (desde: string) => screen.getByText(br(desde), { selector: 'time' }).closest('li')!;

  it('só a mudança que a ficha diz que pode ser mexida traz "Editar" e "Cancelar"; as outras não', async () => {
    comRastreio(doisPeriodos());
    await abrirHistorico();
    const marcada = within(item(futuro()));
    expect(marcada.getByRole('button', { name: `Editar a mudança de ${br(futuro())}` })).toBeInTheDocument();
    expect(marcada.getByRole('button', { name: `Cancelar a mudança de ${br(futuro())}` })).toBeInTheDocument();
    const vigente = within(item(somarDias(hoje(), -60)));
    expect(vigente.queryByRole('button')).toBeNull();
  });

  it('o administrador (fase de testes) vê "Editar" e "Apagar" também no que já vale', async () => {
    comRastreio(doisPeriodos({}, { podeMexer: true }));
    await abrirHistorico();
    const vigente = within(item(somarDias(hoje(), -60)));
    expect(vigente.getByRole('button', { name: `Editar a mudança de ${br(somarDias(hoje(), -60))}` })).toBeInTheDocument();
    expect(vigente.getByRole('button', { name: `Apagar o período de ${br(somarDias(hoje(), -60))}` })).toBeInTheDocument();
    expect(vigente.queryByRole('button', { name: /^Cancelar/ })).toBeNull();
  });

  it('o único registro não se cancela (só se edita)', async () => {
    comRastreio([periodo('r2', futuro(), null, { podeMexer: true })]);
    await abrirHistorico();
    expect(within(item(futuro())).getByRole('button', { name: /^Editar/ })).toBeInTheDocument();
    expect(within(item(futuro())).queryByRole('button', { name: /^Cancelar/ })).toBeNull();
  });

  it('"Cancelar" pede a confirmação e apaga a mudança; o histórico é buscado de novo', async () => {
    const f = comRastreio(doisPeriodos(), { 'DELETE /api/militares/m1/rastreio/r2': { status: 200, corpo: { ...FICHA, rastreio: [periodo('r1', somarDias(hoje(), -60), null)] } } });
    await abrirHistorico();
    await userEvent.click(within(item(futuro())).getByRole('button', { name: /^Cancelar/ }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Cancelar esta mudança?' }));
    expect(dialogo.getByText(/volta a valer/)).toBeInTheDocument();
    expect(chamadasA(f, 'DELETE /api/militares/m1/rastreio/r2')).toBe(0);
    await userEvent.click(dialogo.getByRole('button', { name: 'Cancelar mudança' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/militares/m1/rastreio/r2')).toBe(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('"Voltar" fecha a confirmação sem apagar nada; o erro da API aparece na janela', async () => {
    const f = comRastreio(doisPeriodos(), { 'DELETE /api/militares/m1/rastreio/r2': { status: 403, corpo: { erro: 'Você não tem permissão nos cadastros de 1ª SB.' } } });
    await abrirHistorico();
    await userEvent.click(within(item(futuro())).getByRole('button', { name: /^Cancelar/ }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Voltar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, 'DELETE /api/militares/m1/rastreio/r2')).toBe(0);
    await userEvent.click(within(item(futuro())).getByRole('button', { name: /^Cancelar/ }));
    const dialogo = within(await screen.findByRole('dialog'));
    await userEvent.click(dialogo.getByRole('button', { name: 'Cancelar mudança' }));
    expect(await dialogo.findByRole('alert')).toHaveTextContent('Você não tem permissão nos cadastros de 1ª SB.');
  });

  it('"Apagar" um período que já vale (fase de testes) pede a confirmação com outro texto', async () => {
    const f = comRastreio(doisPeriodos({}, { podeMexer: true }), { 'DELETE /api/militares/m1/rastreio/r1': { status: 200, corpo: FICHA } });
    await abrirHistorico();
    await userEvent.click(within(item(somarDias(hoje(), -60))).getByRole('button', { name: /^Apagar/ }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Apagar este período?' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/militares/m1/rastreio/r1')).toBe(1));
  });

  it('"Editar" abre o formulário com os valores da mudança e grava com PUT; mudar a data vai no corpo', async () => {
    const f = comRastreio(doisPeriodos(), { 'PUT /api/militares/m1/rastreio/r2': { status: 200, corpo: FICHA } });
    await abrirHistorico();
    await userEvent.click(within(item(futuro())).getByRole('button', { name: /^Editar/ }));
    const caixa = within(await screen.findByRole('dialog', { name: 'Editar mudança' }));
    expect(caixa.getByLabelText('A partir de')).toHaveValue(futuro());
    expect(caixa.getByLabelText('Jornada')).toHaveDisplayValue('Pronto');
    await waitFor(() => expect(caixa.getByLabelText('Equipe')).toHaveDisplayValue('Alfa'));
    fireEvent.change(caixa.getByLabelText('A partir de'), { target: { value: somarDias(hoje(), 15) } });
    await userEvent.selectOptions(caixa.getByLabelText('Jornada'), 'adm');
    await waitFor(() => expect(caixa.getByRole('button', { name: 'Salvar' })).toBeEnabled());
    await userEvent.click(caixa.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, 'PUT /api/militares/m1/rastreio/r2')).toBe(1));
    expect(chamadasA(f, 'POST /api/militares/m1/situacao')).toBe(0);
    // 6.64: trocar a jornada zera a equipe (a do Pronto não vale para o ADM)
    expect(corpoEnviado(f, 'PUT /api/militares/m1/rastreio/r2')).toEqual({ unidadeId: 'u-1sb', equipeId: null, jornada: 'adm', desde: somarDias(hoje(), 15) });
  });

  it('o erro da data aparece na janela de edição', async () => {
    comRastreio(doisPeriodos(), { 'PUT /api/militares/m1/rastreio/r2': { status: 400, corpo: { erro: `Use uma data a partir de ${br(somarDias(hoje(), -59))}.` } } });
    await abrirHistorico();
    await userEvent.click(within(item(futuro())).getByRole('button', { name: /^Editar/ }));
    const caixa = within(await screen.findByRole('dialog', { name: 'Editar mudança' }));
    await waitFor(() => expect(caixa.getByRole('button', { name: 'Salvar' })).toBeEnabled());
    await userEvent.click(caixa.getByRole('button', { name: 'Salvar' }));
    expect(await caixa.findByRole('alert')).toHaveTextContent(`Use uma data a partir de ${br(somarDias(hoje(), -59))}.`);
  });

  it('"Alterar situação" avisa, mas deixa salvar, quando a lotação é do Pronto e fica sem equipe', async () => {
    const f = comRastreio([periodo('r1', somarDias(hoje(), -60), null, { jornada: 'adm', equipe: null })], { 'POST /api/militares/m1/situacao': { status: 201, corpo: FICHA } });
    await abrirHistorico();
    await userEvent.click(await screen.findByRole('button', { name: 'Alterar situação' }));
    const caixa = within(await screen.findByRole('dialog', { name: 'Alterar situação' }));
    const aviso = 'Sem equipe, o militar não entra na pré-escala do Pronto.';
    expect(caixa.queryByText(aviso)).toBeNull();
    await userEvent.selectOptions(caixa.getByLabelText('Jornada'), 'pronto');
    expect(caixa.getByText(aviso)).toBeInTheDocument();
    await waitFor(() => expect(caixa.getByRole('button', { name: 'Salvar' })).toBeEnabled());
    await userEvent.click(caixa.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/militares/m1/situacao')).toBe(1));
  });

  it('o aviso some quando uma equipe é escolhida, e não existe para o Adm', async () => {
    comRastreio([periodo('r1', somarDias(hoje(), -60), null, { jornada: 'pronto', equipe: null })]);
    await abrirHistorico();
    await userEvent.click(await screen.findByRole('button', { name: 'Alterar situação' }));
    const caixa = within(await screen.findByRole('dialog', { name: 'Alterar situação' }));
    const aviso = 'Sem equipe, o militar não entra na pré-escala do Pronto.';
    expect(caixa.getByText(aviso)).toBeInTheDocument();
    await waitFor(() => expect(caixa.getByRole('option', { name: 'Alfa' })).toBeInTheDocument());
    await userEvent.selectOptions(caixa.getByLabelText('Equipe'), 'Alfa');
    expect(caixa.queryByText(aviso)).toBeNull();
    await userEvent.selectOptions(caixa.getByLabelText('Equipe'), '');
    await userEvent.selectOptions(caixa.getByLabelText('Jornada'), 'adm');
    expect(caixa.queryByText(aviso)).toBeNull();
  });
});
