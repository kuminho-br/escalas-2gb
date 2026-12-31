import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BlocosDoEse, FichaGuarnicao, ItemDoEse, Servico } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { hojeRecife } from '../src/datas.ts';
import { bancoDeTesteAte, inserir } from './banco-teste.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.264.1: o catálogo do ESE e as equivalências nos cadastros. Cenário fictício (D7): CBMPE › 2º GB (grupamento) › 1ª SB (seção) e 2ª SB (outra seção); nenhum dado pessoal.
let api: ApiDeTeste;
let outraSecao: string;
let divisao: string;
let funcaoMotorista: string;
let funcaoCombatente: string;
let funcaoForaDaGuarnicao: string;
const atual = hojeRecife().slice(0, 7);
const secao = () => `/api/unidades/${api.ids.secao}`;

const itens = async (): Promise<ItemDoEse[]> => (await api.pedir('escalante', 'GET', '/api/ese/itens')).json();
const item = async (tipo: string, nome: string, pai?: string): Promise<ItemDoEse> => {
  const achado = (await itens()).find((i) => i.tipo === tipo && i.nome === nome && (pai === undefined || i.paiId === pai));
  if (!achado) throw new Error(`Item do ESE não encontrado: ${tipo} ${nome}`);
  return achado;
};
const lancamento = async (grupo: string, nome: string) => item('lancamento', nome, (await item('grupo', grupo)).id);
const funcaoDoEse = async (grupo: string, lanc: string, nome: string) => item('funcao', nome, (await lancamento(grupo, lanc)).id);
const marcar = (quem: 'admin' | 'escalante' | 'semPapel' | 'gestorGb', caminho: string, corpo: unknown) => api.pedir(quem, 'PUT', caminho, corpo);

async function criarServico(nome: string, extra: Record<string, unknown> = {}): Promise<Servico> {
  const r = await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome, tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', ...extra });
  expect(r.status).toBe(201);
  return r.json();
}
async function criarTurno(servicoId: string, letra: string): Promise<Servico> {
  const r = await api.pedir('escalante', 'POST', `/api/servicos/${servicoId}/turnos`, { letra, inicio: '08:00', fim: '20:00' });
  expect(r.status).toBe(201);
  return r.json();
}
async function criarGuarnicao(nome: string, unidade = secao()): Promise<FichaGuarnicao> {
  const composicao = [funcaoMotorista, funcaoCombatente].map((funcaoId) => ({ funcaoId, minimo: 1, maximo: 1, cnhExigida: null }));
  const r = await api.pedir('escalante', 'POST', `${unidade}/guarnicoes`, { nome, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao } });
  expect(r.status).toBe(201);
  return r.json();
}
const ficha = async (id: string): Promise<FichaGuarnicao> => (await api.pedir('escalante', 'GET', `/api/guarnicoes/${id}`)).json();
// 6.268.1: as marcas do ESE da guarnição são do bloco de cada unidade; aqui, o bloco normal da 1ª SB (quem marca nos testes é o escalante dela)
const lancar = (modeloId: string, itemId: string | null, quem: 'admin' | 'escalante' | 'semPapel' | 'gestorGb' = 'escalante') => marcar(quem, `/api/guarnicoes/${modeloId}/ese/normal?unidade=${api.ids.secao}`, { lancamentoId: itemId });
const funcoesDe = (modeloId: string, itens: { funcaoId: string; eseFuncaoId: string | null }[]) =>
  marcar('escalante', `/api/guarnicoes/${modeloId}/ese/normal/funcoes?unidade=${api.ids.secao}`, { itens: itens.map((i) => ({ acumuladas: [], ...i })) });
const lido = async (modeloId: string): Promise<BlocosDoEse> => (await api.pedir('escalante', 'GET', `/api/guarnicoes/${modeloId}/ese?unidade=${api.ids.secao}`)).json();
const marcasNoBanco = async (modeloId: string) =>
  (await api.banco.query<{ funcao_id: string; ese_funcao_id: string }>("select f.funcao_id, f.ese_funcao_id from modelo_guarnicao_ese_funcao f join modelo_guarnicao_ese b on b.id = f.modelo_ese_id where b.modelo_id = $1 and f.acumuladas = '{}'", [modeloId])).rows;

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  divisao = (await divisoesDoGb(api)).da;
  funcaoMotorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Motorista' });
  funcaoCombatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  funcaoForaDaGuarnicao = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Chefe de teste' });
});
afterAll(async () => {
  await api.fechar();
});

describe('a carga inicial do catálogo', () => {
  it('traz 1 OME, 1 Ponto-base, 3 categorias, 2 turnos, 4 grupos e os 5 lançamentos', async () => {
    const todos = await itens();
    const por = (tipo: string) => todos.filter((i) => i.tipo === tipo);
    expect(por('ome').map((i) => i.nome)).toEqual(['2º GB - 2º GRUPAMENTO DE BOMBEIROS']);
    expect(por('ponto_base').map((i) => [i.nome, i.codigoEse])).toEqual([['1ªSB / CARUARU', '65']]);
    expect(por('categoria').map((i) => [i.nome, i.codigoEse])).toEqual([['PRONTO', '1'], ['SALDO', '2'], ['PJES', '3']]);
    expect(por('turno').map((i) => [i.nome, i.codigoEse])).toEqual([['1º TURNO - 08:00 às 20:00', '17'], ['2º TURNO - 20:00 às 08:00', '18']]);
    expect(por('grupo').map((i) => i.nome)).toEqual(['APOIO OPERACIONAL', 'INCÊNDIO', 'ATENDIMENTO PRÉ-HOSPITALAR', 'SALVAMENTO']);
    expect(por('lancamento')).toHaveLength(5);
    expect(todos.every((i) => i.ativo)).toBe(true);
  });

  it('os dois lançamentos "UNIDADE TÁTICA DE SALVAMENTO" são itens diferentes, um em cada grupo', async () => {
    const salvamento = await item('grupo', 'SALVAMENTO');
    const incendio = await item('grupo', 'INCÊNDIO');
    const todos = (await itens()).filter((i) => i.tipo === 'lancamento' && i.nome === 'UNIDADE TÁTICA DE SALVAMENTO');
    expect(todos.map((i) => i.paiId).sort()).toEqual([salvamento.id, incendio.id].sort());
    expect(todos[0]!.id).not.toBe(todos[1]!.id);
  });

  it('as funções só da tela Editar vêm marcadas, e as da Inclusão não', async () => {
    const ut = (await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO')).id;
    const funcoes = (await itens()).filter((i) => i.tipo === 'funcao' && i.paiId === ut);
    expect(funcoes).toHaveLength(16);
    expect(funcoes.filter((f) => !f.soNoEditar).map((f) => f.nome)).toEqual(['MOTORISTA', 'CHEFE DE GRUPO', 'COMBATENTE - CHEFE DE LINHA', 'COMBATENTE - AUXILIAR DE LINHA', 'COMBATENTE', 'MOTORISTA / CHEFE']);
    expect(funcoes.filter((f) => f.soNoEditar).map((f) => f.nome)).toEqual([
      'CHEFE DE 1ª LINHA', 'AUXILIAR DE 1ª LINHA', '4º COMBATENTE', 'AUXILIAR DE 2ª LINHA', 'CHEFE DE 2ª LINHA', 'CHEFE / GRADUADO', 'MOTORISTA ACO', 'MOTORISTA / CHEFE / GRADUADO', 'MOTORISTA / GRADUADO', 'MOTORISTA / OPERADOR',
    ]);
    expect((await funcaoDoEse('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', 'SOCORRISTA')).soNoEditar).toBe(true);
    expect((await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE SALVAMENTO', 'SOCORRISTA')).soNoEditar).toBe(true);
    expect((await funcaoDoEse('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', 'MOTORISTA')).soNoEditar).toBe(false);
    expect((await funcaoDoEse('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', 'SOCORRISTA')).soNoEditar).toBe(false);
  });

  it('a migração roda duas vezes sem erro e sem repetir linha; nenhum cadastro vem marcado', async () => {
    // 9.1.1: a 0117 fala das tabelas `guarnicao*`, que a 0137 renomeou: roda de novo no banco de antes dela
    const antes0137 = await bancoDeTesteAte('0137');
    try {
      const contar = async () => Number((await antes0137.query<{ n: string }>('select count(*) as n from ese_item')).rows[0]!.n);
      const antes = await contar();
      await antes0137.exec(readFileSync(join(PASTA_MIGRACOES, '0117_catalogo_do_ese.sql'), 'utf8'));
      expect(await contar()).toBe(antes);
      const { rows } = await antes0137.query<{ n: number }>(
        `select ((select count(*) from unidade where ese_ome_id is not null or ese_ponto_base_id is not null)
               + (select count(*) from guarnicao where ese_lancamento_id is not null) + (select count(*) from servico where ese_categoria_id is not null)
               + (select count(*) from turno where ese_turno_id is not null) + (select count(*) from guarnicao_funcao_ese) + (select count(*) from guarnicao_ese))::int as n`,
      );
      expect(rows[0]!.n).toBe(0);
    } finally {
      await antes0137.fechar();
    }
  });
});

describe('o catálogo: quem lê e quem altera', () => {
  it('quem não tem nível de acesso não lê a lista (403)', async () => {
    expect((await api.pedir('semPapel', 'GET', '/api/ese/itens')).status).toBe(403);
  });

  it('o escalante recebe 403 ao criar e ao editar; o administrador cria', async () => {
    const corpo = { tipo: 'categoria', nome: 'CATEGORIA DE TESTE' };
    expect((await api.pedir('escalante', 'POST', '/api/ese/itens', corpo)).status).toBe(403);
    expect((await api.pedir('gestorGb', 'POST', '/api/ese/itens', corpo)).status).toBe(403);
    const r = await api.pedir('admin', 'POST', '/api/ese/itens', { ...corpo, nome: '  CATEGORIA DE TESTE ', codigoEse: '99' });
    expect(r.status).toBe(201);
    const criado: ItemDoEse = await r.json();
    expect(criado).toMatchObject({ tipo: 'categoria', nome: 'CATEGORIA DE TESTE', codigoEse: '99', paiId: null, soNoEditar: false, ativo: true, ordem: 4 });
    expect((await api.pedir('escalante', 'PATCH', `/api/ese/itens/${criado.id}`, { ativo: false })).status).toBe(403);
  });

  it('o nome repetido no mesmo tipo e no mesmo item de cima é 409; em outro item de cima, passa', async () => {
    const r = await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'categoria', nome: 'PRONTO' });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Já existe "PRONTO" nesta lista do ESE.');
    const grupo = await item('grupo', 'APOIO OPERACIONAL');
    const dentro = await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'lancamento', nome: 'UNIDADE TÁTICA DE SALVAMENTO', paiId: grupo.id });
    expect(dentro.status).toBe(201);
    const outra = await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'lancamento', nome: 'UNIDADE TÁTICA DE SALVAMENTO', paiId: grupo.id });
    expect(outra.status).toBe(409);
  });

  it('o lançamento pede o grupo e a função pede o lançamento; os outros tipos não aceitam item de cima', async () => {
    const grupo = await item('grupo', 'SALVAMENTO');
    const lanc = await lancamento('SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO');
    expect((await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'lancamento', nome: 'SEM GRUPO' })).status).toBe(400);
    expect((await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'lancamento', nome: 'GRUPO ERRADO', paiId: lanc.id })).status).toBe(400);
    expect((await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'funcao', nome: 'LANÇAMENTO ERRADO', paiId: grupo.id })).status).toBe(400);
    expect((await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'turno', nome: 'TURNO COM PAI', paiId: grupo.id })).status).toBe(400);
    expect((await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'turno', nome: 'TURNO SO NO EDITAR', soNoEditar: true })).status).toBe(400);
    expect((await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'turno', nome: '   ' })).status).toBe(400);
    expect((await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'funcao', nome: 'FUNÇÃO NOVA', paiId: lanc.id, soNoEditar: true })).status).toBe(201);
  });

  it('o administrador edita nome, código e marcas; o tipo não se troca; o item não se apaga, desativa-se', async () => {
    const criado: ItemDoEse = await (await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'turno', nome: 'TURNO DE TESTE' })).json();
    const r = await api.pedir('admin', 'PATCH', `/api/ese/itens/${criado.id}`, { nome: 'TURNO DE TESTE 2', codigoEse: '77', ativo: false });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ id: criado.id, tipo: 'turno', nome: 'TURNO DE TESTE 2', codigoEse: '77', ativo: false });
    expect((await api.pedir('admin', 'PATCH', `/api/ese/itens/${criado.id}`, { codigoEse: null })).status).toBe(200);
    expect((await item('turno', 'TURNO DE TESTE 2')).codigoEse).toBeNull();
    expect((await api.pedir('admin', 'PATCH', `/api/ese/itens/${criado.id}`, { tipo: 'ome' })).status).toBe(400);
    expect((await api.pedir('admin', 'PATCH', `/api/ese/itens/${criado.id}`, { nome: 'PRONTO' })).status).toBe(200); // outro tipo: o nome passa
    expect((await api.pedir('admin', 'PATCH', `/api/ese/itens/${criado.id}`, { soNoEditar: true })).status).toBe(400);
    expect((await api.pedir('admin', 'PATCH', '/api/ese/itens/00000000-0000-4000-8000-000000000000', { ativo: false })).status).toBe(404);
    expect((await api.pedir('admin', 'DELETE', `/api/ese/itens/${criado.id}`)).status).toBe(404);
  });

  it('não se troca o item de cima de quem já está marcado em algum cadastro (409)', async () => {
    const turnoDoEse = await item('turno', '1º TURNO - 08:00 às 20:00');
    const s = await criarServico('Serviço de item em uso');
    const com = await criarTurno(s.id, 'A');
    expect((await marcar('escalante', `/api/turnos/${com.turnos[0]!.id}/ese`, { itemId: turnoDoEse.id })).status).toBe(200);
    // um turno não tem pai: o que está em uso e muda de pai é a função marcada na guarnição
    const g = await criarGuarnicao('Guarnição do item em uso');
    const lanc = await lancamento('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR');
    expect((await lancar(g.id, lanc.id)).status).toBe(200);
    const outroGrupo = await item('grupo', 'APOIO OPERACIONAL');
    const r = await api.pedir('admin', 'PATCH', `/api/ese/itens/${lanc.id}`, { paiId: outroGrupo.id });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Este item já está marcado em algum cadastro.');
    // sem uso, o item muda de grupo
    const livre = await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'lancamento', nome: 'LANÇAMENTO LIVRE', paiId: outroGrupo.id });
    const semUso: ItemDoEse = await livre.json();
    const salvamento = await item('grupo', 'SALVAMENTO');
    expect((await api.pedir('admin', 'PATCH', `/api/ese/itens/${semUso.id}`, { paiId: salvamento.id })).status).toBe(200);
  });
});

describe('a categoria do serviço', () => {
  it('um item de outro tipo é 400; o certo grava; null limpa', async () => {
    const s = await criarServico('Serviço da categoria');
    expect(s.eseCategoriaId).toBeNull();
    const turnoDoEse = await item('turno', '1º TURNO - 08:00 às 20:00');
    const errado = await marcar('escalante', `/api/servicos/${s.id}/ese`, { itemId: turnoDoEse.id });
    expect(errado.status).toBe(400);
    expect((await errado.json()).erro).toBe('O item do ESE não é do tipo certo para este campo.');
    const pronto = await item('categoria', 'PRONTO');
    const r = await marcar('escalante', `/api/servicos/${s.id}/ese`, { itemId: pronto.id });
    expect(r.status).toBe(200);
    expect(((await r.json()) as Servico).eseCategoriaId).toBe(pronto.id);
    const lista: Servico[] = await (await api.pedir('escalante', 'GET', `${secao()}/servicos`)).json();
    expect(lista.find((x) => x.id === s.id)?.eseCategoriaId).toBe(pronto.id);
    expect(((await (await marcar('escalante', `/api/servicos/${s.id}/ese`, { itemId: null })).json()) as Servico).eseCategoriaId).toBeNull();
  });

  it('renomear o serviço não mexe na equivalência, e o item que não existe é 400', async () => {
    const s = await criarServico('Serviço que se renomeia');
    const saldo = await item('categoria', 'SALDO');
    await marcar('escalante', `/api/servicos/${s.id}/ese`, { itemId: saldo.id });
    const r = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, { nome: 'Serviço renomeado', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' });
    expect(r.status).toBe(200);
    expect(((await r.json()) as Servico).eseCategoriaId).toBe(saldo.id);
    expect((await marcar('escalante', `/api/servicos/${s.id}/ese`, { itemId: '00000000-0000-4000-8000-000000000000' })).status).toBe(400);
    expect((await marcar('escalante', `/api/servicos/${s.id}/ese`, {})).status).toBe(400);
  });

  it('o serviço que não existe é 404 e quem não tem nível de acesso na unidade é 403', async () => {
    const pjes = await item('categoria', 'PJES');
    expect((await marcar('escalante', '/api/servicos/00000000-0000-4000-8000-000000000000/ese', { itemId: pjes.id })).status).toBe(404);
    const alheio = await inserir(api.banco, 'servico', { unidade_id: outraSecao, nome: 'Serviço alheio', tipo: 'ordinario', cor: '#2F8F5B' });
    expect((await marcar('escalante', `/api/servicos/${alheio}/ese`, { itemId: pjes.id })).status).toBe(403);
    expect((await marcar('semPapel', `/api/servicos/${alheio}/ese`, { itemId: pjes.id })).status).toBe(403);
  });
});

describe('o turno do ESE', () => {
  it('um item de outro tipo é 400; o certo grava e o serviço volta com o turno marcado; null limpa', async () => {
    const s = await criarServico('Serviço do turno');
    const com = await criarTurno(s.id, 'A');
    const t = com.turnos[0]!;
    expect(t.eseTurnoId).toBeNull();
    const pronto = await item('categoria', 'PRONTO');
    expect((await marcar('escalante', `/api/turnos/${t.id}/ese`, { itemId: pronto.id })).status).toBe(400);
    const primeiro = await item('turno', '1º TURNO - 08:00 às 20:00');
    const r = await marcar('escalante', `/api/turnos/${t.id}/ese`, { itemId: primeiro.id });
    expect(r.status).toBe(200);
    expect(((await r.json()) as Servico).turnos[0]!.eseTurnoId).toBe(primeiro.id);
    const limpo = (await (await marcar('escalante', `/api/turnos/${t.id}/ese`, { itemId: null })).json()) as Servico;
    expect(limpo.turnos[0]!.eseTurnoId).toBeNull();
  });

  it('mudar o horário do turno não apaga o "Turno (ESE)"', async () => {
    const s = await criarServico('Serviço do horário');
    const t = (await criarTurno(s.id, 'B')).turnos[0]!;
    const segundo = await item('turno', '2º TURNO - 20:00 às 08:00');
    await marcar('escalante', `/api/turnos/${t.id}/ese`, { itemId: segundo.id });
    expect((await api.pedir('escalante', 'PATCH', `/api/turnos/${t.id}`, { letra: 'B', inicio: '20:00', fim: '08:00' })).status).toBe(200);
    const lista: Servico[] = await (await api.pedir('escalante', 'GET', `${secao()}/servicos`)).json();
    expect(lista.find((x) => x.id === s.id)!.turnos[0]!.eseTurnoId).toBe(segundo.id);
  });
});

describe('a OME e o Ponto-base da unidade', () => {
  it('qualquer unidade pode ter os dois (o tipo da unidade não importa); o item do tipo errado é 400', async () => {
    const ome = await item('ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS');
    const ponto = await item('ponto_base', '1ªSB / CARUARU');
    for (const unidade of [api.ids.gb, api.ids.secao, divisao]) {
      const r = await marcar('admin', `/api/unidades/${unidade}/ese`, { omeId: ome.id, pontoBaseId: ponto.id });
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ omeId: ome.id, pontoBaseId: ponto.id });
    }
    const errado = await marcar('admin', `/api/unidades/${api.ids.gb}/ese`, { omeId: ponto.id });
    expect(errado.status).toBe(400);
    expect((await errado.json()).erro).toBe('O item do ESE não é do tipo certo para este campo.');
    for (const unidade of [api.ids.gb, api.ids.secao, divisao]) await marcar('admin', `/api/unidades/${unidade}/ese`, { omeId: null, pontoBaseId: null });
  });

  it('o campo que não vem não muda, null tira a marca, e a árvore da Estrutura traz os dois campos', async () => {
    const ome = await item('ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS');
    await marcar('admin', `/api/unidades/${api.ids.gb}/ese`, { omeId: ome.id });
    const arvore = await (await api.pedir('admin', 'GET', `/api/estrutura?raiz=${api.ids.gb}`)).json();
    expect(arvore).toMatchObject({ eseOmeId: ome.id, esePontoBaseId: null });
    expect(arvore.filhas.find((f: { id: string }) => f.id === api.ids.secao)).toMatchObject({ eseOmeId: null });
    expect(await (await marcar('admin', `/api/unidades/${api.ids.gb}/ese`, { omeId: null })).json()).toEqual({ omeId: null, pontoBaseId: null });
    expect((await marcar('admin', `/api/unidades/${api.ids.gb}/ese`, {})).status).toBe(400);
  });

  it('quem só escala (escalante) recebe 403, como no PATCH da unidade; o gestor da unidade marca', async () => {
    const ponto = await item('ponto_base', '1ªSB / CARUARU');
    expect((await marcar('escalante', `/api/unidades/${api.ids.secao}/ese`, { pontoBaseId: ponto.id })).status).toBe(403);
    expect((await api.pedir('escalante', 'PATCH', `/api/unidades/${api.ids.secao}`, { nome: 'Nome novo' })).status).toBe(403);
    expect((await marcar('gestorGb', `/api/unidades/${api.ids.secao}/ese`, { pontoBaseId: ponto.id })).status).toBe(200);
    expect((await marcar('admin', '/api/unidades/00000000-0000-4000-8000-000000000000/ese', { omeId: null })).status).toBe(404);
    await marcar('admin', `/api/unidades/${api.ids.secao}/ese`, { pontoBaseId: null });
  });

  it('o banco recusa o item do tipo errado, sem passar pela rota; mudar o tipo da unidade marcada não é recusado', async () => {
    const ponto = await item('ponto_base', '1ªSB / CARUARU');
    const categoria = await item('categoria', 'PRONTO');
    await expect(api.banco.query('update unidade set ese_ponto_base_id = $2 where id = $1', [api.ids.secao, categoria.id])).rejects.toThrow(/não é do tipo certo/);
    await expect(api.banco.query('update unidade set ese_ome_id = $2 where id = $1', [api.ids.secao, ponto.id])).rejects.toThrow(/não é do tipo certo/);
    await marcar('admin', `/api/unidades/${api.ids.secao}/ese`, { pontoBaseId: ponto.id });
    expect((await api.pedir('admin', 'PATCH', `/api/unidades/${api.ids.secao}`, { tipo: 'divisao' })).status).toBe(200);
    await api.pedir('admin', 'PATCH', `/api/unidades/${api.ids.secao}`, { tipo: 'secao' });
    await marcar('admin', `/api/unidades/${api.ids.secao}/ese`, { pontoBaseId: null });
  });
});

describe('o grupo e o lançamento da guarnição', () => {
  it('um item de outro tipo é 400 (o grupo, por exemplo); o lançamento grava; null limpa', async () => {
    const g = await criarGuarnicao('Guarnição do lançamento');
    expect(await lido(g.id)).toMatchObject({ normal: { lancamentoId: null, lancamentoDe: null, funcoes: [] }, acumulada: { lancamentoId: null, lancamentoDe: null, funcoes: [] } });
    const grupo = await item('grupo', 'INCÊNDIO');
    expect((await lancar(g.id, grupo.id)).status).toBe(400);
    const lanc = await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
    const r = await lancar(g.id, lanc.id);
    expect(r.status).toBe(200);
    expect(((await r.json()) as BlocosDoEse).normal.lancamentoId).toBe(lanc.id);
    expect((await lido(g.id)).normal.lancamentoId).toBe(lanc.id);
    expect(((await (await lancar(g.id, null)).json()) as BlocosDoEse).normal.lancamentoId).toBeNull();
  });

  it('o escalante de outra seção recebe 403 no PUT da guarnição alheia, igual ao PATCH', async () => {
    const alheia = await criarGuarnicao('Guarnição alheia');
    // a guarnição passa a ser da 2ª SB: o escalante da 1ª SB não alcança
    await api.banco.query('update modelo_guarnicao set unidade_id = $2 where id = $1', [alheia.id, outraSecao]);
    const lanc = await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
    expect((await api.pedir('escalante', 'PATCH', `/api/guarnicoes/${alheia.id}`, { nome: 'Outro nome' })).status).toBe(403);
    expect((await marcar('escalante', `/api/guarnicoes/${alheia.id}/ese/normal`, { lancamentoId: lanc.id })).status).toBe(403);
    expect((await marcar('escalante', `/api/guarnicoes/${alheia.id}/ese/normal/funcoes`, { itens: [] })).status).toBe(403);
    expect((await marcar('escalante', '/api/guarnicoes/00000000-0000-4000-8000-000000000000/ese/normal', { lancamentoId: lanc.id })).status).toBe(404);
  });
});

describe('a função do ESE em cada função da guarnição', () => {
  it('sem lançamento na guarnição o PUT das funções é 409', async () => {
    const g = await criarGuarnicao('Guarnição sem lançamento');
    const motorista = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA');
    const r = await funcoesDe(g.id, [{ funcaoId: funcaoMotorista, eseFuncaoId: motorista.id }]);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Marque antes o grupo e o lançamento do ESE da guarnição.');
    expect(await marcasNoBanco(g.id)).toEqual([]);
  });

  it('a função do ESE de outro lançamento é 400; a do lançamento certo grava; o null apaga', async () => {
    const g = await criarGuarnicao('Guarnição das funções');
    const ut = await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
    await lancar(g.id, ut.id);
    const doOutroLancamento = await funcaoDoEse('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', 'SOCORRISTA');
    const errada = await funcoesDe(g.id, [{ funcaoId: funcaoMotorista, eseFuncaoId: doOutroLancamento.id }]);
    expect(errada.status).toBe(400);
    expect((await errada.json()).erro).toBe('Esta função do ESE não pertence ao lançamento da guarnição.');
    const motorista = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA');
    const combatente = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'COMBATENTE');
    const r = await funcoesDe(g.id, [{ funcaoId: funcaoMotorista, eseFuncaoId: motorista.id }, { funcaoId: funcaoCombatente, eseFuncaoId: combatente.id }]);
    expect(r.status).toBe(200);
    expect(((await r.json()) as BlocosDoEse).normal.funcoes.map((f) => [f.funcaoId, f.eseFuncaoId]).sort()).toEqual([[funcaoMotorista, motorista.id], [funcaoCombatente, combatente.id]].sort());
    // muda só o que vem: o null apaga aquela função, as outras ficam, e a lista vazia não muda nada
    const so = await funcoesDe(g.id, [{ funcaoId: funcaoCombatente, eseFuncaoId: null }]);
    expect(((await so.json()) as BlocosDoEse).normal.funcoes.map((f) => [f.funcaoId, f.eseFuncaoId])).toEqual([[funcaoMotorista, motorista.id]]);
    expect(((await (await funcoesDe(g.id, [])).json()) as BlocosDoEse).normal.funcoes.map((f) => [f.funcaoId, f.eseFuncaoId])).toEqual([[funcaoMotorista, motorista.id]]);
  });

  it('duas gravações de funções diferentes, vindas de "abas" diferentes, mantêm as duas marcas', async () => {
    const g = await criarGuarnicao('Guarnição de duas abas');
    const ut = await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
    await lancar(g.id, ut.id);
    const motorista = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA');
    const combatente = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'COMBATENTE');
    // cada aba conhecia a guarnição sem marca nenhuma e manda só a função dela
    await funcoesDe(g.id, [{ funcaoId: funcaoMotorista, eseFuncaoId: motorista.id }]);
    await funcoesDe(g.id, [{ funcaoId: funcaoCombatente, eseFuncaoId: combatente.id }]);
    expect((await marcasNoBanco(g.id)).sort((x, y) => x.funcao_id.localeCompare(y.funcao_id))).toEqual([{ funcao_id: funcaoMotorista, ese_funcao_id: motorista.id }, { funcao_id: funcaoCombatente, ese_funcao_id: combatente.id }].sort((x, y) => x.funcao_id.localeCompare(y.funcao_id)));
  });

  it('só entram funções da composição da guarnição; a função repetida na lista é 400', async () => {
    const g = await criarGuarnicao('Guarnição da composição');
    const ut = await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
    await lancar(g.id, ut.id);
    const motorista = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA');
    const fora = await funcoesDe(g.id, [{ funcaoId: funcaoForaDaGuarnicao, eseFuncaoId: motorista.id }]);
    expect(fora.status).toBe(400);
    expect((await fora.json()).erro).toBe('A função não faz parte desta guarnição.');
    const repetida = await funcoesDe(g.id, [{ funcaoId: funcaoMotorista, eseFuncaoId: motorista.id }, { funcaoId: funcaoMotorista, eseFuncaoId: null }]);
    expect(repetida.status).toBe(400);
  });

  it('trocar o lançamento da guarnição não apaga as marcações: elas ficam guardadas', async () => {
    const g = await criarGuarnicao('Guarnição que troca de lançamento');
    const ut = await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
    await lancar(g.id, ut.id);
    const motorista = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA');
    await funcoesDe(g.id, [{ funcaoId: funcaoMotorista, eseFuncaoId: motorista.id }]);
    const aph = await lancamento('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR');
    const r = await lancar(g.id, aph.id);
    expect(r.status).toBe(200);
    expect(await marcasNoBanco(g.id)).toEqual([{ funcao_id: funcaoMotorista, ese_funcao_id: motorista.id }]);
    // as funções do lançamento antigo ficam guardadas e deixam de valer
    expect(((await r.json()) as BlocosDoEse).normal.funcoes).toEqual([]);
    // voltar a seguir a de cima (lançamento nulo) apaga o bloco da unidade, com as funções dele
    await lancar(g.id, null);
    expect(await marcasNoBanco(g.id)).toHaveLength(0);
    await lancar(g.id, aph.id);
    const socorrista = await funcaoDoEse('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', 'SOCORRISTA');
    const nova = await funcoesDe(g.id, [{ funcaoId: funcaoCombatente, eseFuncaoId: socorrista.id }]);
    expect(nova.status).toBe(200);
    expect(await marcasNoBanco(g.id)).toEqual([{ funcao_id: funcaoCombatente, ese_funcao_id: socorrista.id }]);
  });

  it('o banco recusa a função do ESE de outro lançamento, sem passar pela rota', async () => {
    const g = await criarGuarnicao('Guarnição do gatilho');
    const ut = await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
    await lancar(g.id, ut.id);
    const doAph = await funcaoDoEse('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', 'SOCORRISTA');
    const bloco = (await api.banco.query<{ id: string }>('select id from modelo_guarnicao_ese where modelo_id = $1', [g.id])).rows[0]!.id;
    await expect(api.banco.query('insert into modelo_guarnicao_ese_funcao (modelo_ese_id, funcao_id, ese_funcao_id) values ($1, $2, $3)', [bloco, funcaoMotorista, doAph.id])).rejects.toThrow(/não pertence ao lançamento/);
    const categoria = await item('categoria', 'PRONTO');
    await expect(api.banco.query('insert into modelo_guarnicao_ese_funcao (modelo_ese_id, funcao_id, ese_funcao_id) values ($1, $2, $3)', [bloco, funcaoMotorista, categoria.id])).rejects.toThrow(/não é do tipo certo/);
    await expect(api.banco.query('update modelo_guarnicao_ese set lancamento_id = $2 where id = $1', [bloco, categoria.id])).rejects.toThrow(/não é do tipo certo/);
    await expect(api.banco.query('update servico set ese_categoria_id = $1', [ut.id])).rejects.toThrow(/não é do tipo certo/);
    await expect(api.banco.query('update turno set ese_turno_id = $1', [categoria.id])).rejects.toThrow(/não é do tipo certo/);
  });
});

describe('o item desativado', () => {
  it('escolher agora é 400; o que já estava marcado continua e pode ser mantido', async () => {
    const criado: ItemDoEse = await (await api.pedir('admin', 'POST', '/api/ese/itens', { tipo: 'categoria', nome: 'CATEGORIA QUE SAI' })).json();
    const s = await criarServico('Serviço da categoria que sai');
    const outro = await criarServico('Outro serviço da categoria que sai');
    expect((await marcar('escalante', `/api/servicos/${s.id}/ese`, { itemId: criado.id })).status).toBe(200);
    expect((await api.pedir('admin', 'PATCH', `/api/ese/itens/${criado.id}`, { ativo: false })).status).toBe(200);
    const recusa = await marcar('escalante', `/api/servicos/${outro.id}/ese`, { itemId: criado.id });
    expect(recusa.status).toBe(400);
    expect((await recusa.json()).erro).toBe('Este item do ESE está desativado.');
    // o que já estava marcado continua valendo, e mandar o mesmo item de novo não é recusa
    const lista: Servico[] = await (await api.pedir('escalante', 'GET', `${secao()}/servicos`)).json();
    expect(lista.find((x) => x.id === s.id)?.eseCategoriaId).toBe(criado.id);
    expect((await marcar('escalante', `/api/servicos/${s.id}/ese`, { itemId: criado.id })).status).toBe(200);
    // o item inativo continua na lista do catálogo, para a tela mostrá-lo
    expect((await itens()).find((i) => i.id === criado.id)?.ativo).toBe(false);
  });
});

describe('a trava de serviços', () => {
  it('recusa o PUT do serviço e o do turno ao escalante, e o administrador passa', async () => {
    const s = await criarServico('Serviço da trava');
    const t = (await criarTurno(s.id, 'C')).turnos[0]!;
    const pronto = await item('categoria', 'PRONTO');
    const turnoDoEse = await item('turno', '1º TURNO - 08:00 às 20:00');
    expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/travas`, { assunto: 'servicos' })).status).toBe(201);
    const servico = await marcar('escalante', `/api/servicos/${s.id}/ese`, { itemId: pronto.id });
    expect(servico.status).toBe(409);
    expect((await servico.json()).erro).toMatch(/Travado/i);
    expect((await marcar('escalante', `/api/turnos/${t.id}/ese`, { itemId: turnoDoEse.id })).status).toBe(409);
    expect((await marcar('admin', `/api/servicos/${s.id}/ese`, { itemId: pronto.id })).status).toBe(200);
    expect((await marcar('admin', `/api/turnos/${t.id}/ese`, { itemId: turnoDoEse.id })).status).toBe(200);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.gb}/travas/servicos`)).status).toBeLessThan(300);
  });
});

describe('a revisão: marcas órfãs e adaptação', () => {
  it('a função tirada da composição deixa a marca guardada, e isso não trava as outras funções da guarnição', async () => {
    const g = await criarGuarnicao('Guarnição da marca órfã');
    const ut = await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
    await lancar(g.id, ut.id);
    const motorista = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA');
    const combatente = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'COMBATENTE');
    expect((await funcoesDe(g.id, [{ funcaoId: funcaoMotorista, eseFuncaoId: motorista.id }])).status).toBe(200);
    // a mesma versão volta só com o Combatente: o Motorista sai da composição, e a marca dele fica na tabela
    const composicao = [{ funcaoId: funcaoCombatente, minimo: 1, maximo: 1, cnhExigida: null }];
    expect((await api.pedir('escalante', 'PUT', `/api/guarnicoes/${g.id}/versoes/${atual}`, { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao })).status).toBe(200);
    // o site manda a lista inteira, com a marca órfã: a que não muda não é recusada
    const r = await funcoesDe(g.id, [{ funcaoId: funcaoMotorista, eseFuncaoId: motorista.id }, { funcaoId: funcaoCombatente, eseFuncaoId: combatente.id }]);
    expect(r.status).toBe(200);
    expect(await marcasNoBanco(g.id)).toHaveLength(2);
    // marcar uma função nova que não está na composição continua recusado, e tirar a marca da órfã é possível
    const fora = await funcoesDe(g.id, [{ funcaoId: funcaoForaDaGuarnicao, eseFuncaoId: motorista.id }]);
    expect(fora.status).toBe(400);
    const sem = await funcoesDe(g.id, [{ funcaoId: funcaoMotorista, eseFuncaoId: null }]);
    expect(sem.status).toBe(200);
    expect(await marcasNoBanco(g.id)).toEqual([{ funcao_id: funcaoCombatente, ese_funcao_id: combatente.id }]);
  });

  it('a adaptação leva as marcas do ESE do serviço, dos turnos e da guarnição, e desfazê-la antes de valer não falha', async () => {
    const prox = (await api.banco.query<{ m: string }>("select to_char(date_trunc('month', now() at time zone 'America/Recife') + interval '1 month', 'YYYY-MM') as m")).rows[0]!.m;
    const pronto = await item('categoria', 'PRONTO');
    const turnoDoEse = await item('turno', '1º TURNO - 08:00 às 20:00');
    const origem: { id: string } = await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/servicos`, { nome: 'Serviço de cima do ESE', tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json();
    const comTurno = await (await api.pedir('admin', 'POST', `/api/servicos/${origem.id}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json() as Servico;
    await marcar('admin', `/api/servicos/${origem.id}/ese`, { itemId: pronto.id });
    await marcar('admin', `/api/turnos/${comTurno.turnos[0]!.id}/ese`, { itemId: turnoDoEse.id });
    const a = await api.pedir('admin', 'POST', `/api/servicos/${origem.id}/adaptar`, { unidadeId: api.ids.secao, desde: prox });
    expect(a.status).toBe(201);
    const copia = ((await a.json()) as { id: string }).id;
    const lida: Servico[] = await (await api.pedir('admin', 'GET', `${secao()}/servicos`)).json();
    const daCopia = lida.find((s) => s.id === copia)!;
    expect(daCopia.eseCategoriaId).toBe(pronto.id);
    expect(daCopia.turnos[0]!.eseTurnoId).toBe(turnoDoEse.id);

    const ut = await lancamento('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
    const motorista = await funcaoDoEse('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', 'MOTORISTA');
    const composicao = [{ funcaoId: funcaoMotorista, minimo: 1, maximo: 1, cnhExigida: null }];
    const gOrigem: FichaGuarnicao = await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/guarnicoes`, { nome: 'Guarnição de cima do ESE', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao } })).json();
    // a função da seção entra na composição da guarnição do GB só pela herança (a do GB é a Motorista)
    await marcar('admin', `/api/guarnicoes/${gOrigem.id}/ese/normal`, { lancamentoId: ut.id });
    await marcar('admin', `/api/guarnicoes/${gOrigem.id}/ese/normal/funcoes`, { itens: [{ funcaoId: funcaoMotorista, acumuladas: [], eseFuncaoId: motorista.id }] });
    const b = await api.pedir('admin', 'POST', `/api/guarnicoes/${gOrigem.id}/adaptar`, { unidadeId: api.ids.secao, desde: prox });
    expect(b.status).toBe(201);
    const gCopia = ((await b.json()) as { id: string }).id;
    // a cópia leva o que vale para a 1ª SB, já como bloco dela
    const blocosDaCopia = (await (await api.pedir('admin', 'GET', `/api/guarnicoes/${gCopia}/ese?unidade=${api.ids.secao}`)).json()) as BlocosDoEse;
    expect(blocosDaCopia.normal).toEqual({ lancamentoId: ut.id, lancamentoDe: null, funcoes: [{ funcaoId: funcaoMotorista, acumuladas: [], eseFuncaoId: motorista.id, de: null }] });
    // desfazer a adaptação que ainda não valeu apaga a cópia e as marcas dela, sem esbarrar na chave estrangeira
    const d = await api.pedir('admin', 'POST', `/api/guarnicoes/${gCopia}/desfazer-adaptacao`, { desde: prox });
    expect(d.status).toBe(200);
    expect((await api.banco.query('select 1 from modelo_guarnicao_ese where modelo_id = $1', [gCopia])).rows).toHaveLength(0);
  });
});
