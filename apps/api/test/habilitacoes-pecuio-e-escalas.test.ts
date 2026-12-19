import { MSG_SEM_PECULIO, type PedidoDaFicha, type PedidoNaFicha } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.130, item 144: as Habilitações (motorista e CNH) são decididas tanto pelo Pecúlio como pelas Escalas, nos dois caminhos: a edição direta da ficha (6.93.1) e o pedido do militar (6.116).
// O resto da ficha segue do Pecúlio. Cenário fictício (D7): CLEO só tem a competência de Pecúlio sobre a 1ª SB (a 2ª SB é a dona); DINA só tem a de Escalas (a divisão de operações é a dona).
let api: ApiDeTeste;
let sb: string;
let cleo: Pessoa;
let dina: Pessoa;
let seq = 0;

async function novoMilitar(): Promise<Pessoa> {
  seq++;
  const p = await entrarComo(api, { matricula: `1008${String(40 + seq).padStart(2, '0')}-${seq % 10}`, nome: `PEDINTE${seq}`, posto: 'CB' });
  await api.banco.query('delete from rastreio where militar_id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: sb, jornada: 'adm', desde: '2020-01-01' });
  return p;
}
const pedirAtualizacao = (p: Pessoa, campos: { secao: string; campo: string; valor: unknown }[]) => p.pedir('POST', '/api/eu/ficha/pedido', { campos });
const doMilitar = async (quem: Pessoa | 'semPapel' | 'escalante', militarId: string): Promise<{ status: number; corpo: PedidoNaFicha }> => {
  const r = quem === 'semPapel' || quem === 'escalante' ? await api.pedir(quem, 'GET', `/api/militares/${militarId}/pedido-da-ficha`) : await quem.pedir('GET', `/api/militares/${militarId}/pedido-da-ficha`);
  return { status: r.status, corpo: (await r.json()) as PedidoNaFicha };
};
const campoDe = (pedido: PedidoDaFicha, nome: string) => pedido.campos.find((c) => c.campo === nome)!;
const valorGravado = async (id: string) => (await api.banco.query<{ v: unknown }>('select valor_pedido as v from pedido_campo where id = $1', [id])).rows[0]!.v ?? null;
const decidir = async (p: Pessoa, campoId: string, acao: 'aprovar' | 'recusar') => {
  const valor = await valorGravado(campoId);
  return p.pedir('POST', `/api/pedidos-da-ficha/campos/${campoId}/${acao}`, acao === 'recusar' ? { valor, motivo: 'Confira no boletim.' } : { valor });
};

beforeAll(async () => {
  api = await montarApi();
  sb = api.ids.secao;
  const sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  const { divOp } = await divisoesDoGb(api);
  await inserir(api.banco, 'competencia', { unidade_id: sb2, assunto: 'peculio', alcance_unidade_id: sb, inclui_abaixo: false, desde: '2026-01-01' });
  await inserir(api.banco, 'competencia', { unidade_id: divOp, assunto: 'escalas', alcance_unidade_id: sb, inclui_abaixo: false, desde: '2026-01-01' });
  cleo = await entrarComo(api, { matricula: '100830-1', nome: 'CLEO', posto: 'CB', nivel: { papel: 'escalante', unidadeId: sb2 } });
  dina = await entrarComo(api, { matricula: '100831-2', nome: 'DINA', posto: 'CB', nivel: { papel: 'escalante', unidadeId: divOp } });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('Habilitações: Pecúlio e Escalas mudam direto na ficha (item 144, edição direta)', () => {
  it('quem só cuida do Pecúlio muda motorista e CNH, e quem só cuida das Escalas também', async () => {
    const p = await novoMilitar();
    const peloPeculio = await cleo.pedir('PATCH', `/api/militares/${p.militarId}`, { motorista: true, cnh: ['B'] });
    expect(peloPeculio.status, await peloPeculio.clone().text()).toBe(200);
    expect(await peloPeculio.json()).toMatchObject({ noQuadroDeMotoristas: true, cnh: ['B'] });
    const pelasEscalas = await dina.pedir('PATCH', `/api/militares/${p.militarId}`, { cnh: ['B', 'D'] });
    expect(pelasEscalas.status, await pelasEscalas.clone().text()).toBe(200);
    expect(await pelasEscalas.json()).toMatchObject({ cnh: ['B', 'D'] });
  });

  it('o resto da ficha segue do Pecúlio: quem só cuida das Escalas não muda o nome, e quem não cuida de nada não muda nada', async () => {
    const p = await novoMilitar();
    const negado = await dina.pedir('PATCH', `/api/militares/${p.militarId}`, { nomeCompleto: 'Outro Nome' });
    expect(negado.status).toBe(403);
    expect(((await negado.json()) as { erro: string }).erro).toBe(MSG_SEM_PECULIO);
    // um corpo com habilitações e um campo do Pecúlio, de quem só tem as Escalas, grava nada
    expect((await dina.pedir('PATCH', `/api/militares/${p.militarId}`, { motorista: true, nomeCompleto: 'Outro Nome' })).status).toBe(403);
    expect((await api.pedir('semPapel', 'PATCH', `/api/militares/${p.militarId}`, { motorista: true })).status).toBe(403);
    const ficha = (await (await api.pedir('admin', 'GET', `/api/militares/${p.militarId}`)).json()) as { noQuadroDeMotoristas: boolean };
    expect(ficha.noQuadroDeMotoristas).toBe(false);
  });
});

describe('Habilitações: Pecúlio e Escalas decidem o pedido do militar (item 144, pedido 6.116)', () => {
  it('o pedido de habilitações é decidido por quem só cuida das Escalas e por quem só cuida do Pecúlio', async () => {
    const p = await novoMilitar();
    const feito = await pedirAtualizacao(p, [{ secao: 'habilitacoes', campo: 'motorista', valor: true }, { secao: 'habilitacoes', campo: 'cnh', valor: ['B'] }]);
    expect(feito.status, await feito.clone().text()).toBe(201);
    const pedido = (await doMilitar(dina, p.militarId)).corpo.pedido!;
    const motorista = campoDe(pedido, 'motorista');
    const cnh = campoDe(pedido, 'cnh');
    // as Escalas assumem, largam e aprovam o campo; o Pecúlio recusa o outro
    expect((await dina.pedir('POST', `/api/pedidos-da-ficha/campos/${motorista.id}/assumir`)).status).toBe(200);
    expect((await dina.pedir('POST', `/api/pedidos-da-ficha/campos/${motorista.id}/largar`)).status).toBe(200);
    const aprovado = await decidir(dina, motorista.id, 'aprovar');
    expect(aprovado.status, await aprovado.clone().text()).toBe(200);
    const recusado = await decidir(cleo, cnh.id, 'recusar');
    expect(recusado.status, await recusado.clone().text()).toBe(200);
    // o campo aprovado vale na hora, pela mesma edição da ficha
    const ficha = (await (await api.pedir('admin', 'GET', `/api/militares/${p.militarId}`)).json()) as { noQuadroDeMotoristas: boolean; cnh: string[] };
    expect(ficha).toMatchObject({ noQuadroDeMotoristas: true, cnh: [] });
  });

  it('o que não é habilitação segue do Pecúlio: as Escalas não decidem nem assumem o nome', async () => {
    const p = await novoMilitar();
    await pedirAtualizacao(p, [{ secao: 'identificacao', campo: 'nomeCompleto', valor: 'Fulano de Tal Novo' }, { secao: 'habilitacoes', campo: 'motorista', valor: true }]);
    const pedido = (await doMilitar(cleo, p.militarId)).corpo.pedido!;
    const nome = campoDe(pedido, 'nomeCompleto');
    for (const acao of ['aprovar', 'recusar'] as const) {
      const r = await decidir(dina, nome.id, acao);
      expect(r.status, acao).toBe(403);
      expect(((await r.json()) as { erro: string }).erro).toBe(MSG_SEM_PECULIO);
    }
    expect((await dina.pedir('POST', `/api/pedidos-da-ficha/campos/${nome.id}/assumir`)).status).toBe(403);
    expect((await dina.pedir('POST', `/api/pedidos-da-ficha/campos/${nome.id}/largar`)).status).toBe(403);
    // o Pecúlio decide o nome
    expect((await decidir(cleo, nome.id, 'aprovar')).status).toBe(200);
    // e quem não cuida de nada não decide as habilitações
    const motorista = campoDe((await doMilitar(cleo, p.militarId)).corpo.pedido!, 'motorista');
    expect((await decidir(p, motorista.id, 'aprovar')).status).toBe(403);
  });
});

// Review final: quem só escala decide só as Habilitações, e a resposta da decisão não leva o CPF, o nascimento nem o endereço (nem o pedido nem o valor de hoje)
describe('a resposta da decisão não leva dados pessoais a quem só escala (revisão final)', () => {
  const CPF_ATUAL = '52998224725';
  const CPF_PEDIDO = '11144477735';
  const comCpf = async (cpfAtual = CPF_ATUAL) => {
    const p = await novoMilitar();
    await api.banco.query('update militar set cpf = $2 where id = $1', [p.militarId, cpfAtual]);
    await pedirAtualizacao(p, [{ secao: 'dados_pessoais', campo: 'cpf', valor: CPF_PEDIDO }, { secao: 'habilitacoes', campo: 'motorista', valor: true }, { secao: 'habilitacoes', campo: 'cnh', valor: ['B'] }]);
    const pedido = (await doMilitar(cleo, p.militarId)).corpo.pedido!;
    return { p, motorista: campoDe(pedido, 'motorista'), cnh: campoDe(pedido, 'cnh'), cpf: campoDe(pedido, 'cpf') };
  };

  it('aprovar, recusar, assumir e largar devolvem só o que a pessoa vê', async () => {
    const { motorista, cnh } = await comCpf();
    const respostas: string[] = [];
    const assumir = await dina.pedir('POST', `/api/pedidos-da-ficha/campos/${motorista.id}/assumir`);
    expect(assumir.status).toBe(200);
    respostas.push(await assumir.text());
    const largar = await dina.pedir('POST', `/api/pedidos-da-ficha/campos/${motorista.id}/largar`);
    expect(largar.status).toBe(200);
    respostas.push(await largar.text());
    const aprovar = await decidir(dina, motorista.id, 'aprovar');
    expect(aprovar.status, await aprovar.clone().text()).toBe(200);
    respostas.push(await aprovar.text());
    const recusar = await decidir(dina, cnh.id, 'recusar');
    expect(recusar.status, await recusar.clone().text()).toBe(200);
    respostas.push(await recusar.text());
    for (const corpo of respostas) {
      expect(corpo).not.toContain(CPF_ATUAL);
      expect(corpo).not.toContain(CPF_PEDIDO);
      expect(JSON.parse(corpo).campos.map((c: { campo: string }) => c.campo).sort()).toEqual(['cnh', 'motorista']);
    }
  });

  it('quem cuida do Pecúlio segue vendo o pedido inteiro na resposta', async () => {
    const { motorista } = await comCpf('39053344705');
    const r = await decidir(cleo, motorista.id, 'aprovar');
    expect(r.status, await r.clone().text()).toBe(200);
    const pedido = (await r.json()) as PedidoDaFicha;
    expect(pedido.campos.map((c) => c.campo).sort()).toEqual(['cnh', 'cpf', 'motorista']);
  });
});

describe('o pedido do militar na ficha (GET /militares/:id/pedido-da-ficha)', () => {
  it('traz o pedido que espera e o que cada seção deixa a pessoa decidir', async () => {
    const p = await novoMilitar();
    await pedirAtualizacao(p, [{ secao: 'habilitacoes', campo: 'motorista', valor: true }, { secao: 'contato', campo: 'telefone', valor: '(81) 98888-2222' }]);
    const peloPeculio = await doMilitar(cleo, p.militarId);
    expect(peloPeculio.status).toBe(200);
    expect(peloPeculio.corpo.podeDecidir).toEqual({ identificacao: true, contato: true, dados_pessoais: true, habilitacoes: true, voluntariado: true });
    expect(peloPeculio.corpo.pedido!.campos.map((c) => [c.campo, c.situacao]).sort()).toEqual([['motorista', 'pendente'], ['telefone', 'pendente']]);
    expect(peloPeculio.corpo.pedido!.situacao).toBe('aguardando');
    // as Escalas veem o pedido, mas só decidem as habilitações
    const pelasEscalas = await doMilitar(dina, p.militarId);
    expect(pelasEscalas.corpo.podeDecidir).toEqual({ identificacao: false, contato: false, dados_pessoais: false, habilitacoes: true, voluntariado: false });
    expect(pelasEscalas.corpo.pedido!.campos).toHaveLength(2);
  });

  it('sem pedido, devolve pedido nulo; quem não tem acesso ao militar recebe 403', async () => {
    const p = await novoMilitar();
    expect((await doMilitar(cleo, p.militarId)).corpo.pedido).toBeNull();
    expect((await doMilitar('semPapel', p.militarId)).status).toBe(403);
  });

  it('os dados pessoais pedidos só aparecem para quem vê dados restritos (o Pecúlio), nunca para as Escalas', async () => {
    const p = await novoMilitar();
    await pedirAtualizacao(p, [{ secao: 'dados_pessoais', campo: 'cpf', valor: '52998224725' }, { secao: 'habilitacoes', campo: 'motorista', valor: true }]);
    expect((await doMilitar(cleo, p.militarId)).corpo.pedido!.campos.map((c) => c.campo).sort()).toEqual(['cpf', 'motorista']);
    expect((await doMilitar(dina, p.militarId)).corpo.pedido!.campos.map((c) => c.campo)).toEqual(['motorista']);
  });
});
