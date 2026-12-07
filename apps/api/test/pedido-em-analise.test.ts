import { MSG_PEDIDO_MUDOU, type MeuPedidoDaFicha, type PedidoDaFicha, type PedidoNaFila } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.127: o "Em análise" por campo (quem e desde quando) e o "Ciente" de cada campo decidido. Dados fictícios (D7); matrículas 1009xx-x (faixa de teste desta suíte: 1009[0-9]{2}-x).
let api: ApiDeTeste;
const hoje = hojeRecife();
let seq = 0;

/** Um militar com conta, lotado na 1ª SB (do 2º GB), para cada teste que precisa de um pedido limpo. */
async function novoMilitar(extra: Record<string, unknown> = {}): Promise<Pessoa> {
  seq++;
  const p = await entrarComo(api, { matricula: `1009${String(10 + seq).padStart(2, '0')}-${seq % 10}`, nome: `ANALISADO${seq}` });
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: api.ids.secao, jornada: 'adm', desde: '2026-01-01', situacao_id: (await api.banco.query<{ id: string }>("select id from situacao_militar where nome = 'Ativa'")).rows[0]!.id });
  if (Object.keys(extra).length) await api.banco.query(`update militar set ${Object.keys(extra).map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1`, [p.militarId, ...Object.values(extra)]);
  return p;
}
const pedir = (p: Pessoa, campos: { secao: string; campo: string; valor: unknown }[]) => p.pedir('POST', '/api/eu/ficha/pedido', { campos });
const meu = async (p: Pessoa): Promise<MeuPedidoDaFicha> => (await p.pedir('GET', '/api/eu/ficha/pedido')).json();
const filaDe = async (p: Pessoa, quem: 'gestorGb' | 'escalante' = 'gestorGb', unidade = api.ids.gb): Promise<PedidoNaFila | undefined> =>
  ((await (await api.pedir(quem, 'GET', `/api/unidades/${unidade}/pedidos-da-ficha`)).json()) as PedidoNaFila[]).find((x) => x.militar.id === p.militarId);
const campoDe = (pedido: PedidoDaFicha, nome: string) => pedido.campos.find((c) => c.campo === nome)!;
const assumir = (quem: 'gestorGb' | 'escalante' | 'semPapel', campoId: string) => api.pedir(quem, 'POST', `/api/pedidos-da-ficha/campos/${campoId}/assumir`);
const largar = (quem: 'gestorGb' | 'escalante' | 'semPapel', campoId: string) => api.pedir(quem, 'POST', `/api/pedidos-da-ficha/campos/${campoId}/largar`);
const ciente = (p: Pessoa, campoId: string) => p.pedir('POST', `/api/eu/ficha/pedido/campos/${campoId}/ciente`);
/** Decide um campo mandando o valor que a tela mostrava (por padrão, o que está gravado no pedido agora). */
async function decidir(campoId: string, acao: 'aprovar' | 'recusar', valor?: unknown): Promise<Response> {
  const vista = valor !== undefined ? valor : (await api.banco.query<{ v: unknown }>('select valor_pedido as v from pedido_campo where id = $1', [campoId])).rows[0]?.v ?? null;
  return api.pedir('gestorGb', 'POST', `/api/pedidos-da-ficha/campos/${campoId}/${acao}`, acao === 'recusar' ? { valor: vista, motivo: 'Confira no boletim.' } : { valor: vista });
}
/** Um pedido com telefone e sexo, e a fila dele (o gestor do 2º GB e o escalante da 1ª SB cuidam do Pecúlio dele). */
async function comDoisCampos() {
  const p = await novoMilitar({ telefone: '(81) 90000-1111' });
  await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 98888-2222' }, { secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
  const item = (await filaDe(p))!;
  return { p, item, tel: campoDe(item, 'telefone'), sexo: campoDe(item, 'sexo') };
}

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('o "Em análise" por campo', () => {
  it('um campo recém-pedido não está em análise de ninguém', async () => {
    const { item, tel } = await comDoisCampos();
    expect(tel.emAnalise).toBeNull();
    expect(item.campos.every((c) => c.emAnalise === null && c.cienteEm === null)).toBe(true);
  });

  it('assumir marca quem e desde quando (o posto sem BM e o nome de guerra), e todo o setor vê na fila', async () => {
    const { p, tel } = await comDoisCampos();
    const r = await assumir('gestorGb', tel.id);
    expect(r.status, await r.clone().text()).toBe(200);
    const devolvido = (await r.json()) as PedidoNaFila;
    expect(devolvido.militar).toMatchObject({ id: p.militarId, posto: 'SD' });
    expect(campoDe(devolvido, 'telefone').emAnalise).toEqual({ por: 'SD GESTORGB', desde: hoje });
    // o outro campo do mesmo pedido não muda
    expect(campoDe(devolvido, 'sexo').emAnalise).toBeNull();
    // quem cuida do Pecúlio só da 1ª SB vê o mesmo
    expect(campoDe((await filaDe(p, 'escalante', api.ids.secao))!, 'telefone').emAnalise).toEqual({ por: 'SD GESTORGB', desde: hoje });
    // o militar também vê quem analisa
    expect(campoDe((await meu(p)).aguardando!, 'telefone').emAnalise).toEqual({ por: 'SD GESTORGB', desde: hoje });
  });

  it('largar limpa; largar o que outra pessoa assumiu não tira dela (200, sem mudar nada)', async () => {
    const { p, tel } = await comDoisCampos();
    await assumir('gestorGb', tel.id);
    const r = await largar('gestorGb', tel.id);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(campoDe((await r.json()) as PedidoNaFila, 'telefone').emAnalise).toBeNull();
    // a outra pessoa assume; quem largou antes tenta largar de novo: a análise continua da outra
    await assumir('escalante', tel.id);
    const sobra = await largar('gestorGb', tel.id);
    expect(sobra.status).toBe(200);
    expect(campoDe((await filaDe(p))!, 'telefone').emAnalise?.por).toBe('SD ESCALANTE');
  });

  it('assumir o que outra pessoa assumiu troca quem analisa', async () => {
    const { p, tel } = await comDoisCampos();
    await assumir('gestorGb', tel.id);
    expect((await assumir('escalante', tel.id)).status).toBe(200);
    expect(campoDe((await filaDe(p))!, 'telefone').emAnalise).toEqual({ por: 'SD ESCALANTE', desde: hoje });
  });

  it('aprovar limpa o em análise; recusar também', async () => {
    const { p, tel, sexo } = await comDoisCampos();
    await assumir('gestorGb', tel.id);
    await assumir('escalante', sexo.id);
    const aprovado = await decidir(tel.id, 'aprovar');
    expect(aprovado.status, await aprovado.clone().text()).toBe(200);
    expect(campoDe((await aprovado.json()) as PedidoDaFicha, 'telefone')).toMatchObject({ situacao: 'aprovado', emAnalise: null });
    const recusado = await decidir(sexo.id, 'recusar');
    expect(campoDe((await recusado.json()) as PedidoDaFicha, 'sexo')).toMatchObject({ situacao: 'recusado', emAnalise: null });
    // lido de novo pelo militar (os dois campos decididos), ninguém aparece analisando
    expect((await meu(p)).ultimo!.campos.every((c) => c.emAnalise === null)).toBe(true);
  });

  it('assumir e largar valem só para quem cuida do Pecúlio (403), em campo que existe (404) e que ainda espera (409)', async () => {
    const { tel } = await comDoisCampos();
    expect((await assumir('semPapel', tel.id)).status).toBe(403);
    expect((await largar('semPapel', tel.id)).status).toBe(403);
    const desconhecido = '00000000-0000-4000-8000-000000000000';
    expect((await assumir('gestorGb', desconhecido)).status).toBe(404);
    expect((await largar('gestorGb', 'nao-e-uuid')).status).toBe(404);
    await decidir(tel.id, 'aprovar');
    const jaDecidido = await assumir('gestorGb', tel.id);
    expect(jaDecidido.status).toBe(409);
    expect(((await jaDecidido.json()) as { erro: string }).erro).toBe('Este campo já foi decidido.');
    expect((await largar('gestorGb', tel.id)).status).toBe(409);
  });

  it('Review Focus 1: dois analistas assumem o mesmo campo ao mesmo tempo: fica o último, sem erro 500, e os dois leem quem é', async () => {
    const { p, tel } = await comDoisCampos();
    const respostas = await Promise.all([assumir('gestorGb', tel.id), assumir('escalante', tel.id)]);
    expect(respostas.map((r) => r.status)).toEqual([200, 200]);
    const porGestor = campoDe((await filaDe(p, 'gestorGb'))!, 'telefone').emAnalise;
    const porEscalante = campoDe((await filaDe(p, 'escalante', api.ids.secao))!, 'telefone').emAnalise;
    expect(porGestor).not.toBeNull();
    expect(porGestor).toEqual(porEscalante);
    expect(['SD GESTORGB', 'SD ESCALANTE']).toContain(porGestor!.por);
  });

  it('Review Focus 2: o militar pede de novo um campo em análise: o valor pedido muda, o em análise continua, e a decisão com o valor velho recebe o 409 de sempre', async () => {
    const { p, tel } = await comDoisCampos();
    await assumir('gestorGb', tel.id);
    const outra = await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 97777-3333' }]);
    expect(outra.status).toBe(200);
    const refeito = campoDe((await outra.json()) as PedidoDaFicha, 'telefone');
    expect(refeito).toMatchObject({ pedido: '(81) 97777-3333', situacao: 'pendente' });
    expect(refeito.emAnalise).toEqual({ por: 'SD GESTORGB', desde: hoje });
    const velha = await decidir(tel.id, 'aprovar', '(81) 98888-2222');
    expect(velha.status).toBe(409);
    expect(((await velha.json()) as { erro: string }).erro).toBe(MSG_PEDIDO_MUDOU);
    expect((await decidir(tel.id, 'aprovar')).status).toBe(200);
  });
});

describe('o "Ciente" de cada campo decidido', () => {
  it('ciente tira a marca do campo: o campo ganha o dia do ciente (204), e os outros campos continuam marcados', async () => {
    const { p, tel, sexo } = await comDoisCampos();
    await decidir(tel.id, 'aprovar');
    await decidir(sexo.id, 'recusar');
    const antes = (await meu(p)).ultimo!;
    expect(antes.campos.map((c) => c.cienteEm)).toEqual([null, null]);
    const r = await ciente(p, tel.id);
    expect(r.status, await r.clone().text()).toBe(204);
    const depois = (await meu(p)).ultimo!;
    expect(campoDe(depois, 'telefone').cienteEm).toBe(hoje);
    expect(campoDe(depois, 'sexo').cienteEm).toBeNull();
    // de novo, no mesmo campo: segue 204 e o dia não muda
    expect((await ciente(p, tel.id)).status).toBe(204);
    expect(campoDe((await meu(p)).ultimo!, 'telefone').cienteEm).toBe(hoje);
  });

  it('Review Focus 3: o aviso fica até o último ciente (analisadoNaoVisto = há campo decidido sem ciente)', async () => {
    const { p, tel, sexo } = await comDoisCampos();
    expect((await meu(p)).analisadoNaoVisto).toBe(false);
    await decidir(tel.id, 'aprovar');
    // um decidido, outro pendente: o decidido pede ciente
    expect((await meu(p)).analisadoNaoVisto).toBe(true);
    await ciente(p, tel.id);
    expect((await meu(p)).analisadoNaoVisto).toBe(false);
    await decidir(sexo.id, 'recusar');
    expect((await meu(p)).analisadoNaoVisto).toBe(true);
    // com o pedido concluído e um dos dois campos ainda sem ciente: o aviso fica
    const dele = await meu(p);
    expect(dele.ultimo?.situacao).toBe('concluido');
    expect(campoDe(dele.ultimo!, 'telefone').cienteEm).toBe(hoje);
    await ciente(p, sexo.id);
    expect((await meu(p)).analisadoNaoVisto).toBe(false);
  });

  it('outro militar não dá ciente no campo alheio (403), e o campo continua marcado', async () => {
    const { p, tel } = await comDoisCampos();
    await decidir(tel.id, 'aprovar');
    const intruso = await novoMilitar();
    expect((await ciente(intruso, tel.id)).status).toBe(403);
    expect(campoDe((await meu(p)).ultimo ?? (await meu(p)).aguardando!, 'telefone').cienteEm).toBeNull();
  });

  it('ciente em campo pendente dá 409; campo que não existe dá 404; quem não é militar da conta não dá ciente', async () => {
    const { p, tel } = await comDoisCampos();
    const pendente = await ciente(p, tel.id);
    expect(pendente.status).toBe(409);
    expect(((await pendente.json()) as { erro: string }).erro).toBe('Este campo ainda não foi decidido.');
    expect((await ciente(p, '00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await ciente(p, 'nao-e-uuid')).status).toBe(404);
  });

  it('o POST /eu/ficha/pedido/visto não existe mais (404): abrir a ficha não tira o aviso', async () => {
    const { p, tel } = await comDoisCampos();
    await decidir(tel.id, 'aprovar');
    expect((await p.pedir('POST', '/api/eu/ficha/pedido/visto')).status).toBe(404);
    expect((await meu(p)).analisadoNaoVisto).toBe(true);
  });

  it('pedir de novo um campo já decidido (e com ciente) o põe de volta como pendente, sem o ciente de antes', async () => {
    const { p, tel } = await comDoisCampos();
    await decidir(tel.id, 'recusar');
    await ciente(p, tel.id);
    const r = await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 91313-1313' }]);
    expect(r.status).toBe(200);
    expect(campoDe((await r.json()) as PedidoDaFicha, 'telefone')).toMatchObject({ situacao: 'pendente', cienteEm: null, emAnalise: null });
  });

  it('Final (Importante 1): pedir de novo um campo decidido que ainda pedia ciente, num pedido novo, vale como ter visto: o aviso não fica preso sem nenhum "Ciente" à vista', async () => {
    const { p, tel, sexo } = await comDoisCampos();
    await decidir(tel.id, 'recusar');
    await decidir(sexo.id, 'aprovar');
    await ciente(p, sexo.id);
    // o telefone recusado segue sem ciente; o militar pede o telefone de novo: nasce o pedido novo, e o do telefone recusado passa a ver-se como visto
    expect((await meu(p)).analisadoNaoVisto).toBe(true);
    const r = await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 97777-2222' }]);
    expect(r.status).toBe(201);
    const depois = await meu(p);
    expect(depois.aguardando?.campos.map((c) => c.campo)).toEqual(['telefone']);
    expect(campoDe(depois.ultimo!, 'telefone').cienteEm).toBe(hoje);
    expect(depois.analisadoNaoVisto).toBe(false);
  });
});
