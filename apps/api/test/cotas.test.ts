import { mesPorExtenso, somarMeses, type Cota, type CotasDaUnidadeAbaixo } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

let api: ApiDeTeste;
let outraSecao: string;
let jes: string; // pjes
let peSeguro: string; // diária
let bioma: string; // diária
let pronto: string; // ordinário
let alheio: string; // serviço de outra seção
const atual = hojeRecife().slice(0, 7);
const anterior = somarMeses(atual, -1);
const secao = () => `/api/unidades/${api.ids.secao}`;
const lista = async (mes: string): Promise<Cota[]> => (await api.pedir('escalante', 'GET', `${secao()}/cotas?mes=${mes}`)).json();
const corpo = (servicoId: string, extra: Record<string, unknown> = {}) => ({ mes: atual, servicoId, quantidade: 10, prioridade: 1, ...extra });
async function criar(servicoId: string, extra: Record<string, unknown> = {}): Promise<Cota> {
  const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, corpo(servicoId, extra));
  expect(r.status).toBe(201);
  return r.json();
}
const servico = (unidade: string, nome: string, tipo: string, cor: string) => inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor });
const desativar = (id: string) => api.banco.query('update servico set ativo = false where id = $1', [id]);
const reativar = (id: string) => api.banco.query('update servico set ativo = true where id = $1', [id]);

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id; // a 2ª SB da carga base (a sigla não se repete entre irmãs)
  jes = await servico(api.ids.secao, 'JES', 'pjes', '#6E56A8');
  peSeguro = await servico(api.ids.secao, 'PE Seguro', 'diaria', '#3C5F9C');
  bioma = await servico(api.ids.secao, 'Bioma', 'diaria', '#C08A1E');
  pronto = await servico(api.ids.secao, 'Pronto', 'ordinario', '#2F8F5B');
  alheio = await servico(outraSecao, 'Alheio', 'diaria', '#000000');
});
afterAll(async () => {
  await api.fechar();
});

describe('cotas', () => {
  it('cria e lista por prioridade, com o serviço, a cor e zero distribuídas', async () => {
    await criar(peSeguro, { prioridade: 2, quantidade: 12 });
    await criar(jes, { prioridade: 1, quantidade: 30 });
    const l = await lista(atual);
    expect(l.map((c) => c.servico)).toEqual(['JES', 'PE Seguro']);
    expect(l[0]).toMatchObject({ mes: atual, servicoId: jes, quantidade: 30, prioridade: 1, cor: '#6E56A8', distribuidas: 0, dias: [] });
    expect(l[0]).not.toHaveProperty('origem');
    expect(l[0]).not.toHaveProperty('contaMeta');
    expect(l[1]).toMatchObject({ servico: 'PE Seguro', quantidade: 12, cor: '#3C5F9C' });
  });

  it('a lista traz só o mês pedido (e o corrente quando o mês não vem)', async () => {
    // com a opção desligada: a que acumula deixa a sobra (sem alocação, a cota inteira) no mês seguinte, o que a 6.178 mostra e `cota-sobra.test.ts` confere
    await criar(bioma, { mes: anterior, quantidade: 5, acumula: false });
    expect((await lista(anterior)).map((c) => c.servico)).toEqual(['Bioma']);
    expect((await lista(atual)).map((c) => c.servico)).not.toContain('Bioma');
    const sem = await (await api.pedir('escalante', 'GET', `${secao()}/cotas`)).json();
    expect(sem.map((c: Cota) => c.servico)).toEqual(['JES', 'PE Seguro']);
  });

  // [foco 3]
  it('cota de serviço ordinário é 409 com a mensagem do banco', async () => {
    const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, corpo(pronto));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Cota só existe para serviço PJES ou diária');
    const c = await criar(bioma, { prioridade: 3 });
    const e = await api.pedir('escalante', 'PATCH', `/api/cotas/${c.id}`, { servicoId: pronto });
    expect(e.status).toBe(409);
  });

  it('a mesma cota (o mesmo serviço) duas vezes no mês é 409, sem distinguir origem (6.72)', async () => {
    const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, corpo(bioma, { prioridade: 4 }));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(`Já existe uma cota de Bioma em ${mesPorExtenso(atual)}.`);
  });

  it('um cliente antigo que ainda manda contaMeta é atendido, e o campo não volta na leitura', async () => {
    const c = await criar(jes, { mes: somarMeses(atual, 5), contaMeta: false });
    expect(c).not.toHaveProperty('contaMeta');
    const e = await api.pedir('escalante', 'PATCH', `/api/cotas/${c.id}`, { quantidade: 4, contaMeta: true });
    expect(e.status).toBe(200);
    expect(await e.json()).not.toHaveProperty('contaMeta');
  });

  it('editar quantidade e prioridade; trocar para um serviço que já tem cota no mês é 409', async () => {
    const mes = somarMeses(atual, 4);
    const c = await criar(peSeguro, { mes, quantidade: 3, prioridade: 5 });
    await criar(bioma, { mes, quantidade: 3, prioridade: 6 });
    const e = await api.pedir('escalante', 'PATCH', `/api/cotas/${c.id}`, { quantidade: 8, prioridade: 2 });
    expect(e.status).toBe(200);
    expect(await e.json()).toMatchObject({ quantidade: 8, prioridade: 2, servico: 'PE Seguro' });
    const igual = await api.pedir('escalante', 'PATCH', `/api/cotas/${c.id}`, { servicoId: bioma });
    expect(igual.status).toBe(409);
    expect((await igual.json()).erro).toBe(`Já existe uma cota de Bioma em ${mesPorExtenso(mes)}.`);
  });

  it('apagar a cota', async () => {
    const c = await criar(jes, { mes: somarMeses(atual, 10), prioridade: 9 });
    expect((await api.pedir('escalante', 'DELETE', `/api/cotas/${c.id}`)).status).toBe(204);
    expect((await lista(somarMeses(atual, 10))).find((x) => x.id === c.id)).toBeUndefined();
  });

  it('serviço de outra seção é 400 no campo servicoId', async () => {
    const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, corpo(alheio));
    expect(r.status).toBe(400);
    expect((await r.json()).campos).toEqual({ servicoId: 'Use um serviço cadastrado nesta seção.' });
  });

  it('quantidade e prioridade fora do limite são 400, nunca erro do banco', async () => {
    for (const ruim of [{ quantidade: -1 }, { quantidade: 99999999999 }, { prioridade: 0 }, { prioridade: 5000000000 }, { mes: '2026-13' }, { mes: '0000-05' }]) {
      const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, corpo(bioma, { ...ruim }));
      expect(r.status).toBe(400);
    }
  });

  // 6.296 (item 260): a cota de quantidade 0 vale, no cadastro e na edição
  it('a cota de quantidade 0 é criada e a quantidade de uma cota vai a 0 na edição, sem metas; o -1 continua recusado', async () => {
    const mes = somarMeses(atual, 7);
    const zero = await api.pedir('escalante', 'POST', `${secao()}/cotas`, corpo(bioma, { mes, quantidade: 0 }));
    expect(zero.status).toBe(201);
    expect(await zero.json()).toMatchObject({ quantidade: 0, disponivel: 0, distribuidas: 0, dias: [], sobra: null });
    const id = ((await (await api.pedir('escalante', 'POST', `${secao()}/cotas`, corpo(jes, { mes, quantidade: 4 }))).json()) as Cota).id!;
    const editada = await api.pedir('escalante', 'PATCH', `/api/cotas/${id}`, { quantidade: 0 });
    expect(editada.status).toBe(200);
    expect(await editada.json()).toMatchObject({ quantidade: 0, disponivel: 0 });
    expect((await api.pedir('escalante', 'PATCH', `/api/cotas/${id}`, { quantidade: -1 })).status).toBe(400);
    await api.banco.query('delete from cota where unidade_id = $1 and mes = $2::date', [api.ids.secao, `${mes}-01`]);
  });

  it('o mês do ano 0000 é 400 ao listar e ao copiar', async () => {
    expect((await api.pedir('escalante', 'GET', `${secao()}/cotas?mes=0000-01`)).status).toBe(400);
    expect((await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: '0000-01', para: atual })).status).toBe(400);
  });

  it('copiar do mês anterior não duplica o que o mês já tem', async () => {
    const dest = somarMeses(atual, 3);
    await criar(jes, { mes: somarMeses(atual, 2), quantidade: 7, prioridade: 1 });
    await criar(peSeguro, { mes: somarMeses(atual, 2), quantidade: 4, prioridade: 2 });
    await criar(jes, { mes: dest, quantidade: 99, prioridade: 1 }); // já existe a JES no destino
    const r = await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: somarMeses(atual, 2), para: dest });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ copiados: 1, puladas: 0 });
    const l = await lista(dest);
    expect(l.map((c) => [c.servico, c.quantidade])).toEqual([['JES', 99], ['PE Seguro', 4]]);
    // copiar de novo não duplica
    expect(await (await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: somarMeses(atual, 2), para: dest })).json()).toEqual({ copiados: 0, puladas: 0 });
  });

  it('criar cota de serviço desativado é 400 no campo servicoId', async () => {
    await desativar(bioma);
    try {
      const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, corpo(bioma, { mes: somarMeses(atual, 35) }));
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({
        erro: 'Confira os campos destacados.',
        campos: { servicoId: 'O serviço Bioma está desativado. Reative-o na tela de Turnos ou escolha outro.' },
      });
    } finally {
      await reativar(bioma);
    }
  });

  it('trocar o serviço da cota para um desativado é 400; mudar só a quantidade de uma cota antiga dele passa', async () => {
    const mes = somarMeses(atual, 30);
    const antiga = await criar(bioma, { mes, quantidade: 5 }); // criada quando o Bioma ainda estava ativo
    const outra = await criar(jes, { mes, quantidade: 3, prioridade: 2 });
    await desativar(bioma);
    try {
      const troca = await api.pedir('escalante', 'PATCH', `/api/cotas/${outra.id}`, { servicoId: bioma });
      expect(troca.status).toBe(400);
      expect((await troca.json()).campos).toEqual({ servicoId: 'O serviço Bioma está desativado. Reative-o na tela de Turnos ou escolha outro.' });
      const soQuantidade = await api.pedir('escalante', 'PATCH', `/api/cotas/${antiga.id}`, { quantidade: 12 });
      expect(soQuantidade.status).toBe(200);
      expect(await soQuantidade.json()).toMatchObject({ servico: 'Bioma', quantidade: 12 });
    } finally {
      await reativar(bioma);
    }
  });

  it('editar uma cota antiga de serviço desativado mandando o mesmo servicoId (como a tela faz) passa', async () => {
    const mes = somarMeses(atual, 36);
    const antiga = await criar(bioma, { mes, quantidade: 5, prioridade: 1 });
    await desativar(bioma);
    try {
      const r = await api.pedir('escalante', 'PATCH', `/api/cotas/${antiga.id}`, { servicoId: bioma, quantidade: 12, prioridade: 2 });
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ servico: 'Bioma', quantidade: 12, prioridade: 2 });
    } finally {
      await reativar(bioma);
    }
  });

  it('copiar pula as cotas de serviço desativado e diz quantas', async () => {
    const origem = somarMeses(atual, 31);
    const destino = somarMeses(atual, 32);
    await criar(jes, { mes: origem, quantidade: 7, prioridade: 1 });
    await criar(bioma, { mes: origem, quantidade: 5, prioridade: 2 });
    await desativar(bioma);
    try {
      const r = await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: origem, para: destino });
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ copiados: 1, puladas: 1 });
      expect((await lista(destino)).map((c) => c.servico)).toEqual(['JES']);
    } finally {
      await reativar(bioma);
    }
  });

  it('copiar quando todas são de serviço desativado', async () => {
    const origem = somarMeses(atual, 33);
    const destino = somarMeses(atual, 34);
    await criar(bioma, { mes: origem, quantidade: 5, prioridade: 1 });
    await desativar(bioma);
    try {
      const r = await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: origem, para: destino });
      expect(await r.json()).toEqual({ copiados: 0, puladas: 1 });
      expect(await lista(destino)).toEqual([]);
    } finally {
      await reativar(bioma);
    }
  });

  it('distribuídas conta as alocações do serviço no mês, em escalas da seção (a cota única do serviço recebe todas, mesmo as que passam dela)', async () => {
    const mes = somarMeses(atual, 5);
    const cota = await criar(peSeguro, { mes, quantidade: 2, prioridade: 1 });
    const escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Escala PE', titulo: 'ESCALA', militares_doc: 'todos', dias_doc: 'todos' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, peSeguro]);
    const turno = await inserir(api.banco, 'turno', { servico_id: peSeguro, letra: 'A', inicio: '08:00', fim: '16:00' });
    const posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-C', nome: 'Soldado C', ordem: 960 });
    for (const [i, dia] of ['01', '02', '03', '04'].entries()) {
      const militar = await inserir(api.banco, 'militar', { matricula: `10120${i}-${i}`, posto_grad_id: posto, nome_guerra: `COTA${i}` });
      await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: escala, servico_id: peSeguro, turno_id: turno, data: `${mes}-${dia}`, origem: 'manual' });
    }
    // uma alocação em outro mês não conta
    const fora = await inserir(api.banco, 'militar', { matricula: '101299-9', posto_grad_id: posto, nome_guerra: 'FORA' });
    await inserir(api.banco, 'alocacao', { militar_id: fora, escala_id: escala, servico_id: peSeguro, turno_id: turno, data: `${somarMeses(mes, 1)}-01`, origem: 'manual' });
    const l = await lista(mes);
    expect(l.find((c) => c.id === cota.id)!.distribuidas).toBe(4);
  });

  it('sem papel na unidade: 403 em listar, criar, editar, apagar e copiar', async () => {
    const c = await criar(bioma, { mes: somarMeses(atual, 6), prioridade: 1 });
    expect((await api.pedir('semPapel', 'GET', `${secao()}/cotas?mes=${atual}`)).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `${secao()}/cotas`, corpo(bioma, { mes: somarMeses(atual, 7) }))).status).toBe(403);
    expect((await api.pedir('semPapel', 'PATCH', `/api/cotas/${c.id}`, { quantidade: 1 })).status).toBe(403);
    expect((await api.pedir('semPapel', 'DELETE', `/api/cotas/${c.id}`)).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `${secao()}/cotas/copiar`, { de: atual, para: somarMeses(atual, 8) })).status).toBe(403);
    expect((await api.pedir('escalante', 'POST', `/api/unidades/${outraSecao}/cotas`, corpo(alheio))).status).toBe(403);
  });

  it('cota inexistente é 404 antes de 403', async () => {
    const nada = '00000000-0000-0000-0000-000000000000';
    expect((await api.pedir('semPapel', 'PATCH', `/api/cotas/${nada}`, { quantidade: 1 })).status).toBe(404);
    expect((await api.pedir('semPapel', 'DELETE', `/api/cotas/${nada}`)).status).toBe(404);
  });

  it('quem grava deixa o próprio usuario_id na auditoria', async () => {
    const c = await criar(jes, { mes: somarMeses(atual, 9), prioridade: 1 });
    const { rows } = await api.banco.query<{ usuario_id: string }>("select usuario_id from auditoria where tabela = 'cota' and registro_id = $1", [c.id]);
    expect(rows[0]?.usuario_id).toBe(api.usuarios.escalante);
  });
});

describe('copiar sem o índice único (antes da migração 0013 ser aplicada)', () => {
  it('copia do mesmo jeito, sem erro do banco', async () => {
    await api.banco.query('drop index cota_unica');
    try {
      const mes = somarMeses(atual, 20);
      await criar(jes, { mes, quantidade: 3, prioridade: 1 });
      const r = await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: mes, para: somarMeses(mes, 1) });
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ copiados: 1, puladas: 0 });
    } finally {
      await api.banco.query('create unique index cota_unica on cota (unidade_id, mes, servico_id)');
    }
  });
});

// 6.178.1: uma cota só por serviço em vigor no mês. O serviço do GB e a adaptação dele pela seção (6.98.6) dão no mesmo serviço a partir de abril de 2031; antes, são dois serviços.
describe('uma cota por serviço em vigor (6.178.1)', () => {
  let deCima: string;
  let adaptada: string;
  // 6.218: a frase diz o serviço e a unidade dona de cada lado (o de cima é do 2º GB; a adaptação, da 1ª SB)
  const mensagem = (outra: string, dona: string, nova: string, donaDaNova: string, mes: string) => `Já existe uma cota de ${outra} (${dona}) em ${mesPorExtenso(mes)}, que vale para o mesmo serviço que ${nova} (${donaDaNova}). Aumente a quantidade dela.`;
  const cotaInserida = (mes: string, servicoId: string, prioridade: number) =>
    inserir(api.banco, 'cota', { mes: `${mes}-01`, unidade_id: api.ids.secao, servico_id: servicoId, quantidade: 5, prioridade });
  const nova = (mes: string, servicoId: string, prioridade = 1) => api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId, quantidade: 5, prioridade });

  beforeAll(async () => {
    deCima = await servico(api.ids.gb, 'Diária do GB', 'diaria', '#C08A1E');
    adaptada = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Diária adaptada', tipo: 'diaria', cor: '#C08A1E', adapta_id: deCima, adaptacao_desde: '2031-04-01' });
  });

  it('a cota na adaptação é recusada quando o mês já tem a do serviço de cima, e o contrário', async () => {
    expect((await nova('2031-05', deCima)).status).toBe(201);
    const r = await nova('2031-05', adaptada, 2);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(mensagem('Diária do GB', '2º GB', 'Diária adaptada', '1ª SB', '2031-05'));
    expect((await nova('2031-06', adaptada)).status).toBe(201);
    const contrario = await nova('2031-06', deCima, 2);
    expect(contrario.status).toBe(409);
    expect((await contrario.json()).erro).toBe(mensagem('Diária adaptada', '1ª SB', 'Diária do GB', '2º GB', '2031-06'));
    expect((await lista('2031-05')).map((c) => c.servico)).toEqual(['Diária do GB']);
  });

  it('a cota do mesmo serviço continua com a frase de hoje', async () => {
    expect((await nova('2031-07', deCima)).status).toBe(201);
    const r = await nova('2031-07', deCima, 2);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(`Já existe uma cota de Diária do GB em ${mesPorExtenso('2031-07')}.`);
  });

  it('a adaptação que só começa no mês seguinte não conflita: as duas cotas de março são aceitas', async () => {
    expect((await nova('2031-03', deCima)).status).toBe(201);
    expect((await nova('2031-03', adaptada, 2)).status).toBe(201);
    expect((await lista('2031-03')).map((c) => c.servico)).toEqual(['Diária do GB', 'Diária adaptada']);
  });

  it('o PATCH que troca o serviço para um que vale para o mesmo serviço de outra cota é recusado; o que mantém o serviço da própria cota passa', async () => {
    const dela = (await (await nova('2031-08', deCima)).json()) as Cota;
    const outra = (await (await nova('2031-08', peSeguro, 2)).json()) as Cota;
    const troca = await api.pedir('escalante', 'PATCH', `/api/cotas/${outra.id}`, { servicoId: adaptada });
    expect(troca.status).toBe(409);
    expect((await troca.json()).erro).toBe(mensagem('Diária do GB', '2º GB', 'Diária adaptada', '1ª SB', '2031-08'));
    const mantem = await api.pedir('escalante', 'PATCH', `/api/cotas/${dela.id}`, { servicoId: deCima, quantidade: 9 });
    expect(mantem.status).toBe(200);
    expect(await mantem.json()).toMatchObject({ servico: 'Diária do GB', quantidade: 9 });
    // a cota que é a única do serviço em vigor pode passar para a adaptação dele
    const paraAdaptada = await api.pedir('escalante', 'PATCH', `/api/cotas/${dela.id}`, { servicoId: adaptada });
    expect(paraAdaptada.status).toBe(200);
  });

  it('a cópia não leva a cota que dá no mesmo serviço em vigor de uma que o destino já tem', async () => {
    await criar(deCima, { mes: '2031-09', quantidade: 5 });
    await criar(adaptada, { mes: '2031-10', quantidade: 7 });
    const r = await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: '2031-09', para: '2031-10' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ copiados: 0, puladas: 0 });
    expect((await lista('2031-10')).map((c) => [c.servico, c.quantidade])).toEqual([['Diária adaptada', 7]]);
  });

  it('a origem com duas cotas no mesmo serviço em vigor do destino (dado antigo) leva só a do serviço mais adaptado', async () => {
    // a de cima tem a prioridade 1 e a da adaptação, a 2: vale a adaptação, e não a de menor número; gravadas direto, como as que já existiam antes da regra
    await cotaInserida('2031-11', deCima, 1);
    await cotaInserida('2031-11', adaptada, 2);
    const r = await api.pedir('escalante', 'POST', `${secao()}/cotas/copiar`, { de: '2031-11', para: '2031-12' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ copiados: 1, puladas: 0 });
    expect((await lista('2031-12')).map((c) => [c.servico, c.prioridade])).toEqual([['Diária adaptada', 2]]);
  });
});

// 6.202 (item 202): a unidade de cima vê as cotas de todas as unidades abaixo, separadas por unidade, só para ver
describe('as cotas das unidades de baixo', () => {
  const abaixo = async (unidadeId: string, mes: string, quem: 'gestorGb' | 'escalante' | 'semPapel' = 'gestorGb') => api.pedir(quem, 'GET', `/api/unidades/${unidadeId}/cotas/abaixo?mes=${mes}`);
  const MES = '2044-07';
  const limpar = () => api.banco.query("delete from cota where mes >= '2044-01-01' and mes < '2045-01-01'");

  it('cada unidade abaixo com cota vem separada, na ordem da árvore, com a sigla; a própria não entra', async () => {
    const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Operação de cima', tipo: 'diaria', cor: '#123456' });
    try {
      for (const [u, quantidade] of [[api.ids.gb, 9], [outraSecao, 3], [api.ids.secao, 5]] as const) await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: u, servico_id: servico, quantidade, prioridade: 1 });
      const r = await abaixo(api.ids.gb, MES);
      expect(r.status).toBe(200);
      const corpo = (await r.json()) as CotasDaUnidadeAbaixo[];
      expect(corpo.map((x) => [x.sigla, x.unidadeId, x.cotas.map((c) => c.quantidade)])).toEqual([['1ª SB', api.ids.secao, [5]], ['2ª SB', outraSecao, [3]]]);
      // a leitura de sempre continua só com as da unidade
      expect(((await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/cotas?mes=${MES}`)).json()) as Cota[]).map((c) => c.quantidade)).toEqual([9]);
    } finally {
      await limpar();
      await api.banco.query('delete from servico where id = $1', [servico]);
    }
  });

  it('a unidade já extinta continua com o nome no mês em que ainda existia', async () => {
    const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Operação antiga', tipo: 'diaria', cor: '#123456' });
    const antes = (await api.banco.query<{ desde: string; ate: string | null }>("select to_char(desde, 'YYYY-MM-DD') as desde, to_char(ate, 'YYYY-MM-DD') as ate from unidade where id = $1", [outraSecao])).rows[0]!;
    try {
      await api.banco.query("update unidade set desde = '2020-01-01', ate = '2020-06-30' where id = $1", [outraSecao]);
      await inserir(api.banco, 'cota', { mes: '2020-03-01', unidade_id: outraSecao, servico_id: servico, quantidade: 4, prioridade: 1 });
      const corpo = (await (await abaixo(api.ids.gb, '2020-03')).json()) as CotasDaUnidadeAbaixo[];
      expect(corpo.map((x) => x.sigla)).toEqual(['2ª SB']);
    } finally {
      await api.banco.query('update unidade set desde = $2::date, ate = $3::date where id = $1', [outraSecao, antes.desde, antes.ate]);
      await api.banco.query('delete from cota where servico_id = $1', [servico]);
      await api.banco.query('delete from servico where id = $1', [servico]);
    }
  });

  it('a unidade sem unidades abaixo, e o mês sem cota nas de baixo, vêm vazios', async () => {
    expect(await (await abaixo(api.ids.secao, MES, 'escalante')).json()).toEqual([]);
    expect(await (await abaixo(api.ids.gb, MES)).json()).toEqual([]);
  });

  it('quem não vê a unidade não vê as de baixo', async () => {
    expect((await abaixo(api.ids.gb, MES, 'semPapel')).status).toBe(403);
  });
});

// 6.206: as siglas na ordem dos números: a "10ª SB" vem depois da "2ª SB"
describe('a ordem das unidades de baixo (6.206)', () => {
  it('1ª, 2ª e 10ª SB, nessa ordem', async () => {
    const MES = '2045-07';
    const decima = await inserir(api.banco, 'unidade', { mae_id: api.ids.gb, sigla: '10ª SB', nome: '10ª Seção de Bombeiros', tipo: 'secao', desde: '2026-01-01' });
    const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Operação da ordem', tipo: 'diaria', cor: '#123456' });
    try {
      for (const u of [decima, outraSecao, api.ids.secao]) await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: u, servico_id: servico, quantidade: 1, prioridade: 1 });
      const corpo = (await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/cotas/abaixo?mes=${MES}`)).json()) as CotasDaUnidadeAbaixo[];
      expect(corpo.map((x) => x.sigla)).toEqual(['1ª SB', '2ª SB', '10ª SB']);
    } finally {
      await api.banco.query('delete from cota where servico_id = $1', [servico]);
      await api.banco.query('delete from servico where id = $1', [servico]);
      await api.banco.query('delete from unidade where id = $1', [decima]);
    }
  });
});
