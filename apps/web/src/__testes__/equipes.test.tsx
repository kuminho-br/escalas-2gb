import { mesPorExtenso, somarMeses, type AncoraDoCiclo, type Equipe, type Parametro, type Servico, type ServicoDoPapelDaUnidade } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { mesAtual } from '@/lib/meses';
import { esquecerUnidadeDaAba, guardarUnidade } from '@/lib/unidade-de-trabalho';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.64, Task 5: a aba "Equipes" (as equipes herdadas e as da unidade), nas Configurações da escala desde a 6.121. Dados fictícios.
const GESTOR: EuDaApi = {
  ...EU_EXEMPLO,
  papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }],
  unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null }, ...EU_EXEMPLO.unidades],
};
const ADMIN: EuDaApi = { ...GESTOR, papeis: [{ papel: 'administrador', unidadeId: 'u-cbmpe', unidadeSigla: 'CBMPE' }] };
const AUXILIAR: EuDaApi = { ...GESTOR, papeis: [{ papel: 'escalante', unidadeId: 'u-gb', unidadeSigla: '2º GB' }] };

const padrao = (id: string, nome: string, tipo: Equipe['tipo'], posicaoCiclo: number | null): Equipe => ({ id, nome, tipo, posicaoCiclo, ativa: true, unidadeId: 'u-cbmpe', unidadeSigla: 'CBMPE', daCorporacao: true, herdada: true, padrao: true });
const PADRAO: Equipe[] = [
  padrao('e1', 'Alfa', 'pronto', 1), padrao('e2', 'Bravo', 'pronto', 2), padrao('e3', 'Charlie', 'pronto', 3), padrao('e4', 'Delta', 'pronto', 4), padrao('e5', 'ADM', 'adm', null), padrao('e6', 'Externa', 'externa', null),
];
const DO_GB: Equipe = { id: 'e7', nome: 'Plantão do GB', tipo: 'adm', posicaoCiclo: null, ativa: true, unidadeId: 'u-gb', unidadeSigla: '2º GB', daCorporacao: false, herdada: false, padrao: false };
const ROTA = 'GET /api/unidades/u-gb/equipes';

function api(eu: EuDaApi, equipes: Equipe[], extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({ '/api/eu': { status: 200, corpo: eu }, [ROTA]: { status: 200, corpo: equipes }, ...extra });
}
const abrirAba = async () => {
  abrir('/configuracoes-da-escala?aba=equipes');
  await screen.findByRole('region', { name: 'Pronto' });
};
const grupo = (nome: string) => within(screen.getByRole('region', { name: nome }));
const linha = (grupoNome: string, nome: string) => grupo(grupoNome).getAllByRole('listitem').find((li) => within(li).queryByText(nome) !== null)!;

beforeEach(() => guardarUnidade('u-gb'));
afterAll(() => esquecerUnidadeDaAba());

describe('a aba Equipes das Configurações da escala (6.64; veio das Configurações na 6.121)', () => {
  it('lista as equipes que a unidade vê por tipo (Pronto, ADM e Externa), com a posição do ciclo e a marca "da corporação" nas herdadas', async () => {
    api(GESTOR, [...PADRAO, DO_GB]);
    await abrirAba();
    expect(grupo('Pronto').getAllByRole('listitem').map((l) => within(l).getByText(/^(Alfa|Bravo|Charlie|Delta)$/).textContent)).toEqual(['Alfa', 'Bravo', 'Charlie', 'Delta']);
    expect(within(linha('Pronto', 'Alfa')).getByText('1ª no ciclo')).toBeInTheDocument();
    expect(within(linha('Pronto', 'Delta')).getByText('4ª no ciclo')).toBeInTheDocument();
    expect(within(linha('Pronto', 'Alfa')).getByText('da corporação')).toBeInTheDocument();
    expect(grupo('ADM').getAllByRole('listitem')).toHaveLength(2);
    expect(within(linha('ADM', 'Plantão do GB')).queryByText('da corporação')).toBeNull();
    expect(grupo('Externa').getAllByRole('listitem')).toHaveLength(1);
  });

  it('o gestor não tem botão de mudar nas herdadas, só nas da própria unidade', async () => {
    api(GESTOR, [...PADRAO, DO_GB]);
    await abrirAba();
    // renomear e excluir só nas dela; nas herdadas do Pronto o gestor só liga e desliga (6.98.1)
    expect(within(linha('Pronto', 'Alfa')).queryByRole('button', { name: /Renomear|Excluir|Reativar/ })).toBeNull();
    expect(within(linha('Pronto', 'Alfa')).getByRole('button', { name: 'Desligar Alfa nesta unidade' })).toBeInTheDocument();
    expect(within(linha('ADM', 'ADM')).queryByRole('button')).toBeNull();
    expect(within(linha('ADM', 'Plantão do GB')).getByRole('button', { name: 'Renomear Plantão do GB' })).toBeInTheDocument();
    expect(within(linha('ADM', 'Plantão do GB')).getByRole('button', { name: 'Excluir Plantão do GB' })).toBeInTheDocument();
  });

  it('o administrador renomeia as padrão; o PATCH leva só o nome', async () => {
    const f = api(ADMIN, PADRAO, { 'PATCH /api/equipes/e1': { status: 200, corpo: { ...PADRAO[0], nome: 'Equipe 1' } } });
    await abrirAba();
    expect(within(linha('Pronto', 'Alfa')).queryByRole('button', { name: /^Excluir/ })).toBeNull();
    await userEvent.click(within(linha('Pronto', 'Alfa')).getByRole('button', { name: 'Renomear Alfa' }));
    const campo = screen.getByLabelText('Novo nome de Alfa');
    await userEvent.clear(campo);
    await userEvent.type(campo, 'Equipe 1');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/equipes/e1')).toEqual({ nome: 'Equipe 1' }));
  });

  it('o gestor cria uma equipe do ADM (o tipo vem ADM); o POST leva tipo adm', async () => {
    const f = api(GESTOR, [...PADRAO], { 'POST /api/unidades/u-gb/equipes': { status: 201, corpo: DO_GB } });
    await abrirAba();
    expect(screen.getByRole('combobox', { name: 'Tipo da nova equipe' })).toHaveValue('adm');
    await userEvent.type(screen.getByLabelText('Nome da nova equipe'), 'Plantão do GB');
    await userEvent.click(screen.getByRole('button', { name: 'Incluir' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-gb/equipes')).toEqual({ nome: 'Plantão do GB', tipo: 'adm' }));
    await waitFor(() => expect(chamadasA(f, ROTA)).toBe(2));
    expect(screen.getByLabelText('Nome da nova equipe')).toHaveValue('');
  });

  it('o nome repetido aparece junto do campo, com a frase fixa e o que foi digitado', async () => {
    api(GESTOR, [...PADRAO], { 'POST /api/unidades/u-gb/equipes': { status: 409, corpo: { erro: 'Já existe uma equipe com esse nome.', campos: { nome: 'Já existe uma equipe com esse nome.' } } } });
    await abrirAba();
    await userEvent.type(screen.getByLabelText('Nome da nova equipe'), 'alfa');
    await userEvent.click(screen.getByRole('button', { name: 'Incluir' }));
    const erro = await screen.findByRole('alert');
    expect(erro).toHaveTextContent('Já existe uma equipe com esse nome.');
    expect(screen.getByLabelText('Nome da nova equipe')).toHaveAccessibleDescription('Já existe uma equipe com esse nome.');
    expect(screen.getByLabelText('Nome da nova equipe')).toHaveValue('alfa');
  });

  it('excluir uma sem uso a tira; uma já usada fica desativada, e a tela diz "A equipe já foi usada; ela foi desativada em vez de apagada."', async () => {
    const f = api(GESTOR, [...PADRAO, DO_GB], { 'DELETE /api/equipes/e7': { status: 200, corpo: { desativada: true, aviso: 'A equipe já foi usada; ela foi desativada em vez de apagada.' } } });
    await abrirAba();
    await userEvent.click(within(linha('ADM', 'Plantão do GB')).getByRole('button', { name: 'Excluir Plantão do GB' }));
    // pede a confirmação antes
    expect(chamadasA(f, 'DELETE /api/equipes/e7')).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar a exclusão de Plantão do GB' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/equipes/e7')).toBe(1));
    expect(await screen.findByText('A equipe já foi usada; ela foi desativada em vez de apagada.')).toBeInTheDocument();
  });

  it('o administrador vê só Renomear na ADM da corporação', async () => {
    api(ADMIN, PADRAO);
    await abrirAba();
    expect(within(linha('ADM', 'ADM')).getByRole('button', { name: 'Renomear ADM' })).toBeInTheDocument();
    expect(within(linha('ADM', 'ADM')).queryByRole('button', { name: 'Excluir ADM' })).toBeNull();
  });

  it('a ADM criada pela unidade continua com Excluir', async () => {
    api(GESTOR, [...PADRAO, DO_GB]);
    await abrirAba();
    expect(DO_GB.padrao).toBe(false);
    expect(within(linha('ADM', 'Plantão do GB')).getByRole('button', { name: 'Excluir Plantão do GB' })).toBeInTheDocument();
  });

  it('com duas ADM ativas na corporação, as duas mostram Excluir', async () => {
    const duas = PADRAO.map((e) => (e.tipo === 'adm' ? { ...e, padrao: false } : e));
    api(ADMIN, [...duas, { ...PADRAO[4]!, id: 'e8', nome: 'ADM da diretoria', padrao: false }]);
    await abrirAba();
    expect(within(linha('ADM', 'ADM')).getByRole('button', { name: 'Excluir ADM' })).toBeInTheDocument();
    expect(within(linha('ADM', 'ADM da diretoria')).getByRole('button', { name: 'Excluir ADM da diretoria' })).toBeInTheDocument();
  });

  it('a desativada aparece marcada, e quem pode mudar a reativa', async () => {
    const f = api(GESTOR, [...PADRAO, { ...DO_GB, ativa: false }], { 'PATCH /api/equipes/e7': { status: 200, corpo: DO_GB } });
    await abrirAba();
    expect(within(linha('ADM', 'Plantão do GB')).getByText('desativada')).toBeInTheDocument();
    await userEvent.click(within(linha('ADM', 'Plantão do GB')).getByRole('button', { name: 'Reativar Plantão do GB' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/equipes/e7')).toEqual({ ativa: true }));
  });

  it('sem equipe além das padrão, o estado vazio diz "Esta unidade só usa as equipes da corporação."', async () => {
    api(GESTOR, PADRAO);
    await abrirAba();
    expect(screen.getByText('Esta unidade só usa as equipes da corporação.')).toBeInTheDocument();
  });

  it('o auxiliar vê a lista e não tem como criar nem mudar', async () => {
    api(AUXILIAR, [...PADRAO, DO_GB]);
    await abrirAba();
    expect(screen.queryByLabelText('Nome da nova equipe')).toBeNull();
    expect(within(linha('ADM', 'Plantão do GB')).queryByRole('button')).toBeNull();
  });
});

// 6.98.1: o ciclo do Pronto é regra da unidade; a unidade cria uma equipe do Pronto a mais e desliga, só para si, uma herdada
const CICLO = (valor: number, p: Partial<Parametro> = {}): Parametro => ({
  chave: 'CICLO_DO_PRONTO_EQUIPES', rotulo: 'Equipes no ciclo do Pronto', descricao: '', tipo: 'inteiro', valor, vigencia: '', normaReferencia: null, origem: 'padrao', unidadeSigla: null, historico: [], ...p,
});
const ROTA_PARAMETROS = 'GET /api/unidades/u-gb/parametros';
const comCiclo = (eu: EuDaApi, equipes: Equipe[], parametro: Parametro, extra: Parameters<typeof simularApi>[0] = {}) => api(eu, equipes, { [ROTA_PARAMETROS]: { status: 200, corpo: [parametro] }, ...extra });
const proximoMes = somarMeses(mesAtual(), 1);

describe('o ciclo do Pronto na aba Equipes (6.98.1)', () => {
  it('mostra o ciclo em vigor e a origem: o padrão do sistema, o da unidade e o de cima', async () => {
    comCiclo(GESTOR, PADRAO, CICLO(4));
    await abrirAba();
    const campo = await screen.findByRole('group', { name: 'Equipes no ciclo do Pronto' });
    expect(within(campo).getByText('4 equipes')).toBeInTheDocument();
    expect(within(campo).getByText('padrão do sistema')).toBeInTheDocument();
  });

  it('a origem própria diz "desta unidade" e desde quando; a herdada diz de qual unidade', async () => {
    comCiclo(GESTOR, PADRAO, CICLO(5, { origem: 'propria', vigencia: '2026-12', unidadeSigla: '2º GB' }));
    await abrirAba();
    const campo = await screen.findByRole('group', { name: 'Equipes no ciclo do Pronto' });
    expect(within(campo).getByText('5 equipes')).toBeInTheDocument();
    expect(within(campo).getByText(`desta unidade, desde ${mesPorExtenso('2026-12')}`)).toBeInTheDocument();
  });

  it('a regra herdada mostra a sigla da unidade de onde vem', async () => {
    comCiclo(GESTOR, PADRAO, CICLO(6, { origem: 'herdada', vigencia: '2026-11', unidadeSigla: 'CBMPE' }));
    await abrirAba();
    expect(await screen.findByText(`de CBMPE, desde ${mesPorExtenso('2026-11')}`)).toBeInTheDocument();
  });

  it('avisa quando o ciclo não bate com as equipes do Pronto ativas, sem bloquear', async () => {
    comCiclo(GESTOR, PADRAO, CICLO(5));
    await abrirAba();
    expect(await screen.findByText('O ciclo tem 5 equipes, mas a unidade tem 4. A pré-escala só escala as posições de 1 a 5.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Incluir' })).toBeInTheDocument();
  });

  it('a equipe desligada na unidade não conta, e o ciclo que bate não leva aviso', async () => {
    comCiclo(GESTOR, PADRAO.map((e) => (e.id === 'e4' ? { ...e, desligadaDesde: mesAtual() } : e)), CICLO(4));
    await abrirAba();
    expect(await screen.findByText('O ciclo tem 4 equipes, mas a unidade tem 3. A pré-escala só escala as posições de 1 a 4.')).toBeInTheDocument();
  });

  it('a equipe com o desligamento marcado para um mês que vem ainda conta nas equipes da unidade', async () => {
    comCiclo(GESTOR, PADRAO.map((e) => (e.id === 'e4' ? { ...e, desligadaDesde: proximoMes } : e)), CICLO(4));
    await abrirAba();
    await screen.findByRole('group', { name: 'Equipes no ciclo do Pronto' });
    expect(screen.queryByText(/O ciclo tem/)).toBeNull();
  });

  it('o desligamento feito por uma unidade de cima aparece com a sigla, sem botão de desligar nem de religar, e já não conta', async () => {
    comCiclo(GESTOR, PADRAO.map((e) => (e.id === 'e4' ? { ...e, desligadaDeCima: { unidadeSigla: 'DInter/1', desde: mesAtual() } } : e)), CICLO(4));
    await abrirAba();
    expect(await screen.findByText('O ciclo tem 4 equipes, mas a unidade tem 3. A pré-escala só escala as posições de 1 a 4.')).toBeInTheDocument();
    const delta = linha('Pronto', 'Delta');
    expect(within(delta).getByText(`Desligada em DInter/1 desde ${mesPorExtenso(mesAtual())}`)).toBeInTheDocument();
    expect(within(delta).queryByRole('button', { name: /Desligar|Religar/ })).toBeNull();
  });

  it('a regra marcada para um mês que vem aparece ("Passa a 5 equipes em …")', async () => {
    comCiclo(GESTOR, PADRAO, CICLO(4, { historico: [{ vigencia: proximoMes, valor: 5, normaReferencia: null, unidadeSigla: '2º GB' }] }));
    await abrirAba();
    expect(await screen.findByText(`Passa a 5 equipes em ${mesPorExtenso(proximoMes)}.`)).toBeInTheDocument();
  });

  it('depois de salvar, a tela confirma com o mês', async () => {
    comCiclo(GESTOR, PADRAO, CICLO(4), { 'POST /api/unidades/u-gb/parametros': { status: 200, corpo: {} } });
    await abrirAba();
    const campo = await screen.findByLabelText('Novo número de equipes no ciclo');
    await userEvent.clear(campo);
    await userEvent.type(campo, '5');
    await userEvent.click(screen.getByRole('button', { name: /^Salvar a partir de/ }));
    expect(await screen.findByText(`Salvo: o ciclo passa a ter 5 equipes a partir de ${mesPorExtenso(proximoMes)}.`)).toBeInTheDocument();
  });

  it('o ciclo igual às equipes não leva aviso', async () => {
    comCiclo(GESTOR, PADRAO, CICLO(4));
    await abrirAba();
    await screen.findByRole('group', { name: 'Equipes no ciclo do Pronto' });
    expect(screen.queryByText(/O ciclo tem/)).toBeNull();
  });

  it('o gestor muda o ciclo a partir de um mês: o POST leva a chave, o valor e a vigência', async () => {
    const f = comCiclo(GESTOR, PADRAO, CICLO(4), { 'POST /api/unidades/u-gb/parametros': { status: 200, corpo: {} } });
    await abrirAba();
    const campo = await screen.findByLabelText('Novo número de equipes no ciclo');
    await userEvent.clear(campo);
    await userEvent.type(campo, '5');
    expect(screen.getByLabelText('A partir de')).toHaveValue(proximoMes);
    await userEvent.click(screen.getByRole('button', { name: `Salvar a partir de ${mesPorExtenso(proximoMes)}` }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-gb/parametros')).toEqual({ chave: 'CICLO_DO_PRONTO_EQUIPES', valor: '5', vigencia: proximoMes }));
  });

  it('o auxiliar vê o ciclo sem poder mudar', async () => {
    comCiclo(AUXILIAR, [...PADRAO, DO_GB], CICLO(4));
    await abrirAba();
    const campo = await screen.findByRole('group', { name: 'Equipes no ciclo do Pronto' });
    expect(within(campo).getByText('4 equipes')).toBeInTheDocument();
    expect(screen.queryByLabelText('Novo número de equipes no ciclo')).toBeNull();
    expect(screen.queryByRole('button', { name: /Desligar/ })).toBeNull();
  });

  it('sem a regra na resposta, a aba segue funcionando sem o campo do ciclo', async () => {
    api(GESTOR, PADRAO);
    await abrirAba();
    expect(screen.queryByRole('group', { name: 'Equipes no ciclo do Pronto' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Incluir' })).toBeInTheDocument();
  });
});

describe('a equipe do Pronto a mais e o desligar (6.98.1)', () => {
  it('o gestor cria uma equipe do Pronto: escolhe o tipo, vê a posição que ela recebe e o POST leva tipo pronto', async () => {
    const f = api(GESTOR, PADRAO, { 'POST /api/unidades/u-gb/equipes': { status: 201, corpo: { ...DO_GB, tipo: 'pronto', posicaoCiclo: 5 } } });
    await abrirAba();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tipo da nova equipe' }), 'pronto');
    expect(screen.getByText('Vai para a posição 5 do ciclo.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Nome da nova equipe'), 'Foxtrot do GB');
    await userEvent.click(screen.getByRole('button', { name: 'Incluir' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-gb/equipes')).toEqual({ nome: 'Foxtrot do GB', tipo: 'pronto' }));
  });

  it('a posição que a nova recebe é a menor livre: com a Charlie desligada nesta unidade, a 3', async () => {
    api(GESTOR, PADRAO.map((e) => (e.id === 'e3' ? { ...e, desligadaDesde: mesAtual() } : e)));
    await abrirAba();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tipo da nova equipe' }), 'pronto');
    expect(screen.getByText('Vai para a posição 3 do ciclo.')).toBeInTheDocument();
  });

  it('a frase "Já há 8 equipes no ciclo do Pronto." da API aparece como erro', async () => {
    api(GESTOR, PADRAO, { 'POST /api/unidades/u-gb/equipes': { status: 409, corpo: { erro: 'Já há 8 equipes no ciclo do Pronto.' } } });
    await abrirAba();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tipo da nova equipe' }), 'pronto');
    await userEvent.type(screen.getByLabelText('Nome da nova equipe'), 'Nona');
    await userEvent.click(screen.getByRole('button', { name: 'Incluir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Já há 8 equipes no ciclo do Pronto.');
  });

  it('o gestor desliga uma equipe herdada a partir de um mês: o POST leva o mês, e o botão pede a confirmação', async () => {
    const f = api(GESTOR, PADRAO, { 'POST /api/unidades/u-gb/equipes/e4/desligar': { status: 200, corpo: { ...PADRAO[3], desligadaDesde: proximoMes } } });
    await abrirAba();
    await userEvent.click(within(linha('Pronto', 'Delta')).getByRole('button', { name: 'Desligar Delta nesta unidade' }));
    expect(chamadasA(f, 'POST /api/unidades/u-gb/equipes/e4/desligar')).toBe(0);
    expect(screen.getByLabelText('Desligar a partir de')).toHaveValue(proximoMes);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar o desligamento de Delta' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-gb/equipes/e4/desligar')).toEqual({ aPartirDe: proximoMes }));
  });

  it('a equipe desligada aparece marcada, com o mês, e o gestor a religa', async () => {
    const f = api(GESTOR, PADRAO.map((e) => (e.id === 'e4' ? { ...e, desligadaDesde: mesAtual() } : e)), { 'POST /api/unidades/u-gb/equipes/e4/religar': { status: 200, corpo: PADRAO[3] } });
    await abrirAba();
    expect(within(linha('Pronto', 'Delta')).getByText(`Desligada nesta unidade desde ${mesPorExtenso(mesAtual())}`)).toBeInTheDocument();
    expect(within(linha('Pronto', 'Delta')).queryByRole('button', { name: /Desligar/ })).toBeNull();
    await userEvent.click(within(linha('Pronto', 'Delta')).getByRole('button', { name: 'Religar Delta' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar o religamento de Delta' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-gb/equipes/e4/religar')).toEqual({ aPartirDe: proximoMes }));
  });

  it('a equipe do Pronto da própria unidade não tem Desligar (desativa-se); a ADM herdada também não', async () => {
    api(GESTOR, [...PADRAO, { ...DO_GB, id: 'e9', nome: 'Pronto do GB', tipo: 'pronto', posicaoCiclo: 5 }]);
    await abrirAba();
    expect(within(linha('Pronto', 'Pronto do GB')).queryByRole('button', { name: /Desligar/ })).toBeNull();
    expect(within(linha('ADM', 'ADM')).queryByRole('button', { name: /Desligar/ })).toBeNull();
  });
});

// 6.111: a âncora do ciclo, "a equipe da posição P trabalha no dia D"
describe('em que dia cada equipe trabalha (6.111)', () => {
  const ROTA_ANCORA = 'GET /api/unidades/u-gb/ancora-do-ciclo';
  const PUT_ANCORA = 'PUT /api/unidades/u-gb/ancora-do-ciclo';
  const CICLO = [{ posicao: 1, nome: 'Alfa' }, { posicao: 2, nome: 'Bravo' }, { posicao: 3, nome: 'Charlie' }, { posicao: 4, nome: 'Delta' }];
  const ancora = (extra: Partial<AncoraDoCiclo> = {}): AncoraDoCiclo => ({ propria: null, vale: null, cicloDiferente: false, equipes: CICLO, ...extra });
  const painel = async () => within(await screen.findByRole('group', { name: 'Em que dia cada equipe trabalha' }));

  it('diz de onde vem quando a de cima vale', async () => {
    api(GESTOR, PADRAO, { [ROTA_ANCORA]: { status: 200, corpo: ancora({ vale: { posicao: 1, data: '2026-12-01', unidadeId: 'u-divop', unidade: 'DivOp', equipe: 'Alfa' } }) } });
    await abrirAba();
    expect((await painel()).getByText('Vem da DivOp: Alfa trabalha em 01/12/2026.')).toBeInTheDocument();
  });

  it('a própria diz que foi marcada nesta unidade; sem nenhuma, diz o que a pré-escala faz', async () => {
    api(GESTOR, PADRAO, { [ROTA_ANCORA]: { status: 200, corpo: ancora({ propria: { posicao: 2, data: '2026-12-02' }, vale: { posicao: 2, data: '2026-12-02', unidadeId: 'u-gb', unidade: '2º GB', equipe: 'Bravo' } }) } });
    await abrirAba();
    expect((await painel()).getByText('Marcado nesta unidade: Bravo trabalha em 02/12/2026.')).toBeInTheDocument();
  });

  it('sem dia marcado, a pré-escala segue pelo mês anterior', async () => {
    api(GESTOR, PADRAO, { [ROTA_ANCORA]: { status: 200, corpo: ancora() } });
    await abrirAba();
    expect((await painel()).getByText('Sem dia marcado: a pré-escala acha a equipe do dia 1 pelo mês anterior.')).toBeInTheDocument();
  });

  it('a seção com ciclo diferente pede a sua; o gestor escolhe a equipe, o dia e marca', async () => {
    const f = api(GESTOR, PADRAO, { [ROTA_ANCORA]: { status: 200, corpo: ancora({ cicloDiferente: true }) }, [PUT_ANCORA]: { status: 200, corpo: ancora() } });
    await abrirAba();
    const p = await painel();
    expect(p.getByText('Esta seção tem um ciclo diferente: marque em que dia uma equipe trabalha.')).toBeInTheDocument();
    await userEvent.selectOptions(p.getByRole('combobox', { name: 'Equipe' }), 'Bravo');
    const marcar = p.getByRole('button', { name: 'Marcar' });
    expect(marcar).toBeDisabled();
    fireEvent.change(p.getByLabelText('Em que dia trabalha a equipe Bravo?'), { target: { value: '2026-12-02' } });
    await userEvent.click(marcar);
    await waitFor(() => expect(corpoEnviado(f, PUT_ANCORA)).toEqual({ posicao: 2, data: '2026-12-02' }));
    expect(await p.findByRole('status')).toHaveTextContent('Marcado: Bravo trabalha em 02/12/2026.');
  });

  it('o auxiliar vê e não marca; travado por cima, nem o gestor', async () => {
    api(AUXILIAR, PADRAO, { [ROTA_ANCORA]: { status: 200, corpo: ancora() } });
    await abrirAba();
    expect((await painel()).queryByRole('button', { name: 'Marcar' })).toBeNull();
  });

  it('travado por uma unidade de cima, o gestor não marca', async () => {
    api(GESTOR, PADRAO, {
      [ROTA_ANCORA]: { status: 200, corpo: ancora() },
      'GET /api/unidades/u-gb/travas': { status: 200, corpo: [{ assunto: 'equipes', travadoPor: { unidadeId: 'u-x', rotulo: 'DInter/1' }, travaPropria: false, podeTravar: true }] },
    });
    await abrirAba();
    const p = await painel();
    await waitFor(() => expect(p.queryByRole('button', { name: 'Marcar' })).toBeNull());
  });
});

describe('nenhuma tela escreve o nome de uma equipe (6.64)', () => {
  const RAIZ = join(process.cwd(), 'src');
  const arquivos = (pasta: string): string[] =>
    readdirSync(pasta).flatMap((n) => {
      const p = join(pasta, n);
      if (statSync(p).isDirectory()) return n === '__testes__' ? [] : arquivos(p);
      return /\.tsx?$/.test(n) ? [p] : [];
    });

  it('Alfa, Bravo, Charlie, Delta e Externa vêm do cadastro: não há esses nomes em texto de tela nem em exemplo', () => {
    const achados = arquivos(RAIZ)
      .flatMap((p) => readFileSync(p, 'utf8').split('\n').map((l, i) => ({ p, i: i + 1, l })))
      // comentários, a etiqueta "Externo · {unidade}" e a marca "Externo" da linha da Grade (6.121) (o militar de fora, e não a equipe) e o título do tipo "Externa" (os tipos são fixos no código) não contam
      .filter(({ l }) => !/^\s*(\/\/|\*|\/\*)/.test(l) && !/Externo · /.test(l) && !/titulo: '/.test(l))
      .filter(({ p, l }) => !(p.endsWith('TabelaDaGrade.tsx') && l.includes('>Externo</span>')))
      .filter(({ l }) => /['"`>](Alfa|Bravo|Charlie|Delta|Externa|Externo)['"`<]|Ex\.: Alfa/.test(l));
    expect(achados.map(({ p, i }) => `${p.slice(RAIZ.length + 1)}:${i}`)).toEqual([]);
  });
});

// 6.300: o serviço de cada papel (o rodízio do Pronto, o Serviço Administrativo e o Serviço Operacional do ADM), na aba Equipes
describe('o serviço de cada papel (6.300)', () => {
  const PAPEIS: ServicoDoPapelDaUnidade[] = [
    { papel: 'rodizio', servicoId: 'sv-pronto', servico: 'Pronto', deQuem: 'CBMPE', propria: false },
    { papel: 'administrativo', servicoId: 'sv-exp', servico: 'Expediente', deQuem: 'CBMPE', propria: false },
    { papel: 'operacional', servicoId: 'sv-saldo-gb', servico: 'Saldo', deQuem: '2º GB', propria: true },
  ];
  const sv = (id: string, nome: string, extra: Partial<Servico> = {}): Servico =>
    ({ id, nome, tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', tiraDoExpediente: false, semEscala: false, consideraVoluntariado: false, ativo: true, turnos: [], ...extra }) as Servico;
  const SERVICOS = [sv('sv-pronto', 'Pronto', { herdadoDe: 'CBMPE' }), sv('sv-exp', 'Expediente', { herdadoDe: 'CBMPE' }), sv('sv-saldo-gb', 'Saldo'), sv('sv-outro', 'Expediente especial'), sv('sv-jes', 'JES', { tipo: 'pjes' }), sv('sv-velho', 'Velho', { ativo: false })];
  const extra = (papeis = PAPEIS): Parameters<typeof simularApi>[0] => ({ 'GET /api/unidades/u-gb/servicos-dos-papeis': { status: 200, corpo: papeis }, 'GET /api/unidades/u-gb/servicos': { status: 200, corpo: SERVICOS } });
  const campo = (secao: string, nome: string) => within(within(screen.getByRole('region', { name: secao })).getByRole('group', { name: nome }));

  it('o rodízio aparece no bloco do Pronto e os dois do Adm no bloco do ADM, com o serviço e quem o define', async () => {
    api(GESTOR, PADRAO, extra());
    await abrirAba();
    const rodizio = await within(screen.getByRole('region', { name: 'Pronto' })).findByRole('group', { name: 'Serviço do rodízio das equipes' });
    expect(within(rodizio).getByText('Pronto')).toBeInTheDocument();
    expect(within(rodizio).getByText('Definido pelo CBMPE.')).toBeInTheDocument();
    expect(campo('ADM', 'Serviço Administrativo').getByText('Expediente')).toBeInTheDocument();
    expect(campo('ADM', 'Serviço Administrativo').getByText('Definido pelo CBMPE.')).toBeInTheDocument();
    expect(campo('ADM', 'Serviço Operacional').getByText('Saldo')).toBeInTheDocument();
    expect(campo('ADM', 'Serviço Operacional').getByText('Definido nesta unidade.')).toBeInTheDocument();
    // o rodízio não aparece no bloco do ADM, nem os do Adm no do Pronto
    expect(within(screen.getByRole('region', { name: 'ADM' })).queryByRole('group', { name: 'Serviço do rodízio das equipes' })).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Pronto' })).queryByRole('group', { name: 'Serviço Administrativo' })).toBeNull();
  });

  it('o gestor só lê: sem lista para trocar e sem botão', async () => {
    api(GESTOR, PADRAO, extra());
    await abrirAba();
    await within(screen.getByRole('region', { name: 'Pronto' })).findByRole('group', { name: 'Serviço do rodízio das equipes' });
    expect(screen.queryByRole('combobox', { name: /^Serviço para / })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Trocar' })).toBeNull();
  });

  it('os três papéis têm o formulário de troca para o administrador (6.310); a linha das alocações aparece no rodízio e no Operacional, e não no Administrativo; a dica da etapa 5 saiu', async () => {
    api(ADMIN, PADRAO, extra());
    await abrirAba();
    await within(screen.getByRole('region', { name: 'ADM' })).findByRole('combobox', { name: 'Serviço para Serviço Administrativo' });
    const LINHA = 'As alocações já feitas continuam no serviço antigo; a próxima pré-escala usa o novo. A cota de saldo e a equipe do dia 1 recomeçam no serviço novo: troque no início do mês, com a âncora do ciclo marcada.';
    for (const [secao, nome] of [['Pronto', 'Serviço do rodízio das equipes'], ['ADM', 'Serviço Operacional']] as const) {
      const c = within(within(screen.getByRole('region', { name: secao })).getByRole('group', { name: nome }));
      expect(await c.findByRole('combobox', { name: `Serviço para ${nome}` })).toBeInTheDocument();
      expect(c.getByRole('button', { name: 'Trocar' })).toBeInTheDocument();
      expect(c.getByText(LINHA)).toBeInTheDocument();
    }
    expect(campo('ADM', 'Serviço Administrativo').queryByText(LINHA)).toBeNull();
    expect(screen.queryByText('Muda depois da etapa 5 da herança.')).toBeNull();
  });

  it('o gestor lê os três papéis, sem formulário nem a linha das alocações', async () => {
    api(GESTOR, PADRAO, extra());
    await abrirAba();
    await within(screen.getByRole('region', { name: 'Pronto' })).findByRole('group', { name: 'Serviço do rodízio das equipes' });
    expect(screen.queryByText(/As alocações já feitas continuam/)).toBeNull();
    expect(screen.queryByRole('combobox', { name: /^Serviço para / })).toBeNull();
  });

  it('o administrador troca por uma lista só de serviços ordinários e ativos; o PUT leva o papel e o serviço', async () => {
    const f = api(ADMIN, PADRAO, { ...extra(), 'PUT /api/unidades/u-gb/servicos-dos-papeis': { status: 200, corpo: PAPEIS.map((p) => (p.papel === 'administrativo' ? { ...p, servicoId: 'sv-outro', servico: 'Expediente especial', deQuem: '2º GB', propria: true } : p)) } });
    await abrirAba();
    const lista = await within(screen.getByRole('region', { name: 'ADM' })).findByRole('combobox', { name: 'Serviço para Serviço Administrativo' });
    expect((await within(lista).findAllByRole('option')).map((o) => o.textContent)).toEqual(['Pronto (CBMPE)', 'Expediente (CBMPE)', 'Saldo', 'Expediente especial']);
    expect(lista).toHaveValue('sv-exp');
    const trocar = within(screen.getByRole('group', { name: 'Serviço Administrativo' })).getByRole('button', { name: 'Trocar' });
    expect(trocar).toBeDisabled();
    await userEvent.selectOptions(lista, 'sv-outro');
    await userEvent.click(trocar);
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-gb/servicos-dos-papeis')).toEqual({ papel: 'administrativo', servicoId: 'sv-outro' }));
  });

  it('a unidade que tem o seu pode voltar ao de cima (o PUT leva servicoId nulo); a que herda não tem o botão', async () => {
    const comPropria = PAPEIS.map((p) => (p.papel === 'administrativo' ? { ...p, servicoId: 'sv-outro', servico: 'Expediente especial', deQuem: '2º GB', propria: true } : p));
    const f = api(ADMIN, PADRAO, { ...extra(comPropria), 'PUT /api/unidades/u-gb/servicos-dos-papeis': { status: 200, corpo: PAPEIS } });
    await abrirAba();
    await within(screen.getByRole('region', { name: 'ADM' })).findByRole('combobox', { name: 'Serviço para Serviço Administrativo' });
    await userEvent.click(within(screen.getByRole('group', { name: 'Serviço Administrativo' })).getByRole('button', { name: 'Voltar ao de cima' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-gb/servicos-dos-papeis')).toEqual({ papel: 'administrativo', servicoId: null }));
  });

  it('o Administrativo herdado não tem o botão de voltar ao de cima', async () => {
    api(ADMIN, PADRAO, extra());
    await abrirAba();
    await within(screen.getByRole('region', { name: 'ADM' })).findByRole('combobox', { name: 'Serviço para Serviço Administrativo' });
    expect(within(screen.getByRole('group', { name: 'Serviço Administrativo' })).queryByRole('button', { name: 'Voltar ao de cima' })).toBeNull();
  });

  it('a frase de recusa da API aparece no campo', async () => {
    api(ADMIN, PADRAO, { ...extra(), 'PUT /api/unidades/u-gb/servicos-dos-papeis': { status: 400, corpo: { erro: 'Escolha um serviço ordinário e ativo desta unidade ou de uma acima dela.' } } });
    await abrirAba();
    const lista = await within(screen.getByRole('region', { name: 'ADM' })).findByRole('combobox', { name: 'Serviço para Serviço Administrativo' });
    await within(lista).findAllByRole('option');
    await userEvent.selectOptions(lista, 'sv-outro');
    await userEvent.click(within(screen.getByRole('group', { name: 'Serviço Administrativo' })).getByRole('button', { name: 'Trocar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha um serviço ordinário e ativo desta unidade ou de uma acima dela.');
  });

  it('a leitura que falha não derruba a aba: as equipes seguem à vista', async () => {
    api(GESTOR, PADRAO, {});
    await abrirAba();
    expect(grupo('Pronto').getAllByRole('listitem')).toHaveLength(4);
  });
});

describe('o site não decide pelo nome do serviço (6.300)', () => {
  const RAIZ = join(process.cwd(), 'src');
  const arquivos = (pasta: string): string[] =>
    readdirSync(pasta).flatMap((n) => {
      const p = join(pasta, n);
      if (statSync(p).isDirectory()) return n === '__testes__' ? [] : arquivos(p);
      return /\.tsx?$/.test(n) ? [p] : [];
    });

  it('nenhuma tela compara o nome do serviço com Expediente (a API diz qual é o Serviço Administrativo)', () => {
    const achados = arquivos(RAIZ)
      .flatMap((p) => readFileSync(p, 'utf8').split('\n').map((l, i) => ({ p, i: i + 1, l })))
      .filter(({ l }) => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .filter(({ l }) => /ehExpediente|toLowerCase\(\)\s*===\s*'expediente'/.test(l));
    expect(achados.map(({ p, i }) => `${p.slice(RAIZ.length + 1)}:${i}`)).toEqual([]);
  });
});
