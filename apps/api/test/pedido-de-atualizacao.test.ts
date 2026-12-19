import type { MeuPedidoDaFicha, PedidoDaFicha, PedidoNaFila } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.116: o militar pede a atualização da própria ficha e quem cuida do Pecúlio aprova ou recusa campo a campo. Dados fictícios (D7); CPF fictício com dígitos válidos; matrículas 1009xx-x.
let api: ApiDeTeste;
let sb2: string;
let militar: Pessoa;
let gestorSb2: Pessoa;
const hoje = hojeRecife();
let seq = 0;

/** Um militar com conta, lotado na 1ª SB (do 2º GB), para cada teste que precisa de um pedido limpo. */
async function novoMilitar(extra: Record<string, unknown> = {}): Promise<Pessoa> {
  seq++;
  const p = await entrarComo(api, { matricula: `1009${String(60 + seq).padStart(2, '0')}-${seq % 10}`, nome: `PEDINTE${seq}` });
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: api.ids.secao, jornada: 'adm', desde: '2026-01-01', situacao_id: (await api.banco.query<{ id: string }>("select id from situacao_militar where nome = 'Ativa'")).rows[0]!.id });
  if (Object.keys(extra).length) await api.banco.query(`update militar set ${Object.keys(extra).map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1`, [p.militarId, ...Object.values(extra)]);
  return p;
}
const pedir = (p: Pessoa, campos: { secao: string; campo: string; valor: unknown }[]) => p.pedir('POST', '/api/eu/ficha/pedido', { campos });
const meu = async (p: Pessoa): Promise<MeuPedidoDaFicha> => (await p.pedir('GET', '/api/eu/ficha/pedido')).json();
const fila = async (quem: 'gestorGb' | 'escalante' | Pessoa, unidade = api.ids.gb): Promise<Response> =>
  typeof quem === 'string' ? api.pedir(quem, 'GET', `/api/unidades/${unidade}/pedidos-da-ficha`) : quem.pedir('GET', `/api/unidades/${unidade}/pedidos-da-ficha`);
const filaDe = async (p: Pessoa, quem: 'gestorGb' | 'escalante' | Pessoa = 'gestorGb', unidade = api.ids.gb): Promise<PedidoNaFila | undefined> =>
  ((await (await fila(quem, unidade)).json()) as PedidoNaFila[]).find((x) => x.militar.id === p.militarId);
/** Decide um campo mandando o valor que a tela mostrava (`valor`; por padrão o que está gravado no pedido agora). */
async function decidir(quem: 'gestorGb' | 'escalante' | 'semPapel' | Pessoa, campoId: string, acao: 'aprovar' | 'recusar', corpo: Record<string, unknown> = {}, valor?: unknown): Promise<Response> {
  const vista = valor !== undefined ? valor : (await api.banco.query<{ v: unknown }>('select valor_pedido as v from pedido_campo where id = $1', [campoId])).rows[0]?.v ?? null;
  const dados = { valor: vista, ...corpo };
  return typeof quem === 'string' ? api.pedir(quem, 'POST', `/api/pedidos-da-ficha/campos/${campoId}/${acao}`, dados) : quem.pedir('POST', `/api/pedidos-da-ficha/campos/${campoId}/${acao}`, dados);
}
const doMilitar = async (p: Pessoa) => (await api.banco.query<Record<string, unknown>>('select telefone, nome_guerra, nome_completo, sexo, cpf, motorista, cnh, nascimento_dia, nascimento_mes, cep, cidade, uf, matricula from militar where id = $1', [p.militarId])).rows[0]!;
const campoDe = (pedido: PedidoDaFicha, nome: string) => pedido.campos.find((c) => c.campo === nome)!;

beforeAll(async () => {
  api = await montarApi();
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  gestorSb2 = await entrarComo(api, { matricula: '100959-9', nome: 'GESTORSB2', nivel: { papel: 'gestor', unidadeId: sb2 } });
  militar = await novoMilitar({ telefone: '(81) 90000-0001', nome_completo: 'Pedinte Original de Teste' });
});
afterAll(async () => {
  await api.fechar();
});

describe('o pedido do militar', () => {
  it('envia só os campos que mudaram, guarda o valor de antes e o pedido, e a ficha NÃO muda até a aprovação', async () => {
    const p = await novoMilitar({ telefone: '(81) 90000-1111' });
    const r = await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 98888-2222' }, { secao: 'identificacao', campo: 'nomeGuerra', valor: 'novonome' }]);
    expect(r.status, await r.clone().text()).toBe(201);
    const pedido = (await r.json()) as PedidoDaFicha;
    expect(pedido).toMatchObject({ situacao: 'aguardando', pedidoEm: hoje, concluidoEm: null });
    expect(campoDe(pedido, 'telefone')).toMatchObject({ secao: 'contato', pedido: '(81) 98888-2222', atual: '(81) 90000-1111', noPedido: '(81) 90000-1111', situacao: 'pendente', motivo: null });
    // o valor sai normalizado como a ficha o grava (o nome de guerra em maiúsculas)
    expect(campoDe(pedido, 'nomeGuerra')).toMatchObject({ pedido: 'NOVONOME' });
    expect((await doMilitar(p)).telefone).toBe('(81) 90000-1111');
    expect((await meu(p)).aguardando?.id).toBe(pedido.id);
  });

  it('o campo igual ao que a ficha já tem não vai; se nada mudou, o pedido é recusado', async () => {
    const p = await novoMilitar({ telefone: '(81) 90000-3333' });
    const r = await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 90000-3333' }]);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe('Nenhuma mudança para pedir.');
    const misto = await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 90000-3333' }, { secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
    expect(misto.status).toBe(201);
    expect(((await misto.json()) as PedidoDaFicha).campos.map((c) => c.campo)).toEqual(['sexo']);
  });

  it('Review Focus 5 (API): a validação é a da ficha: telefone, CPF, e-mail, nascimento e CNH inválidos são recusados, no campo, e nada é guardado', async () => {
    const p = await novoMilitar();
    const casos: [string, string, unknown][] = [
      ['contato', 'telefone', 'x'.repeat(21)],
      ['dados_pessoais', 'cpf', '11111111111'],
      ['contato', 'email', 'fulano@gmail.com'],
      ['dados_pessoais', 'nascimento', { dia: 31, mes: 2 }],
      ['habilitacoes', 'cnh', ['Z']],
      ['identificacao', 'sexo', 'X'],
    ];
    for (const [secao, campo, valor] of casos) {
      const r = await pedir(p, [{ secao, campo, valor }]);
      expect(r.status, campo).toBe(400);
      expect(Object.keys(((await r.json()) as { campos: Record<string, string> }).campos)[0], campo).toContain(campo);
    }
    expect((await meu(p)).aguardando).toBeNull();
  });

  it('campo que não é da seção, campo que não existe e seção desconhecida são recusados', async () => {
    const p = await novoMilitar();
    expect((await pedir(p, [{ secao: 'contato', campo: 'nomeGuerra', valor: 'X' }])).status).toBe(400);
    expect((await pedir(p, [{ secao: 'identificacao', campo: 'matricula', valor: '999999-9' }])).status).toBe(400);
    expect((await pedir(p, [{ secao: 'identificacao', campo: 'voluntarioPjes', valor: true }])).status).toBe(400);
    // 6.272: só a seção Voluntariado pede o voluntário PJES, e o processo não é campo do pedido
    expect((await pedir(p, [{ secao: 'habilitacoes', campo: 'voluntarioPjes', valor: true }])).status).toBe(400);
    expect((await pedir(p, [{ secao: 'voluntariado', campo: 'voluntarioPjesProcesso', valor: '2026.1' }])).status).toBe(400);
    expect((await pedir(p, [{ secao: 'lotacao', campo: 'unidadeId', valor: 'x' }])).status).toBe(400);
    expect((await pedir(p, [])).status).toBe(400);
  });

  it('Review Focus 1: dois pedidos seguidos antes da análise viram um só, com o valor mais novo de cada campo', async () => {
    const p = await novoMilitar({ telefone: '(81) 90000-4444' });
    const primeiro = (await (await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 91111-1111' }, { secao: 'identificacao', campo: 'sexo', valor: 'F' }])).json()) as PedidoDaFicha;
    const r = await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 92222-2222' }, { secao: 'dados_pessoais', campo: 'cpf', valor: '529.982.247-25' }]);
    expect(r.status).toBe(200);
    const junto = (await r.json()) as PedidoDaFicha;
    expect(junto.id).toBe(primeiro.id);
    expect(junto.campos.map((c) => c.campo).sort()).toEqual(['cpf', 'sexo', 'telefone']);
    expect(campoDe(junto, 'telefone').pedido).toBe('(81) 92222-2222');
    expect(campoDe(junto, 'cpf').pedido).toBe('52998224725');
    expect((await api.banco.query('select 1 from pedido_de_atualizacao where militar_id = $1', [p.militarId])).rows).toHaveLength(1);
  });

  it('pedir de novo o valor que a ficha já tem tira o campo do pedido que espera (o pedido que ficar sem campo some)', async () => {
    const p = await novoMilitar({ telefone: '(81) 90000-5555' });
    await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 93333-3333' }, { secao: 'identificacao', campo: 'sexo', valor: 'M' }]);
    const r = await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 90000-5555' }]);
    expect(r.status).toBe(200);
    expect(((await r.json()) as PedidoDaFicha).campos.map((c) => c.campo)).toEqual(['sexo']);
    // o último campo que sai leva o pedido junto: 204, e nada fica esperando
    const tirando = await pedir(p, [{ secao: 'identificacao', campo: 'sexo', valor: null }]);
    expect(tirando.status).toBe(204);
    expect((await meu(p)).aguardando).toBeNull();
  });

  it('só o militar da sessão vê o próprio pedido; quem não tem militar ou não está logado não pede', async () => {
    const p = await novoMilitar();
    await pedir(p, [{ secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
    expect((await meu(militar)).aguardando).toBeNull();
    const semSessao = await api.app.request('http://localhost:8787/api/eu/ficha/pedido');
    expect(semSessao.status).toBe(401);
  });
});

describe('as decisões de quem cuida do Pecúlio', () => {
  it('a fila traz os pedidos aguardando, com quem pediu (posto, nome, matrícula, lotação pelo rótulo) e o valor atual ao lado do pedido', async () => {
    const p = await novoMilitar({ telefone: '(81) 90000-6666' });
    await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 94444-4444' }]);
    const item = await filaDe(p);
    expect(item).toBeDefined();
    expect(item!.militar).toMatchObject({ id: p.militarId, posto: 'SD', nomeGuerra: expect.stringContaining('PEDINTE'), lotacao: '1ª SB / 2º GB' });
    expect(item!.campos).toEqual([expect.objectContaining({ campo: 'telefone', pedido: '(81) 94444-4444', atual: '(81) 90000-6666', situacao: 'pendente' })]);
    // o escalante da própria 1ª SB tem o Pecúlio dela pela hierarquia (6.93.1)
    expect(await filaDe(p, 'escalante', api.ids.secao)).toBeDefined();
  });

  it('aprovar grava o campo na ficha na hora (com a auditoria de sempre), e o pedido conclui quando todos os campos estão decididos', async () => {
    const p = await novoMilitar({ telefone: '(81) 90000-7777' });
    await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 95555-5555' }, { secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
    const item = (await filaDe(p))!;
    const tel = campoDe(item, 'telefone');
    const antes = Number((await api.banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = 'militar' and registro_id = $1::text", [p.militarId])).rows[0]!.n);
    const r = await decidir('gestorGb', tel.id, 'aprovar');
    expect(r.status, await r.clone().text()).toBe(200);
    const depois = (await r.json()) as PedidoNaFila;
    expect(depois.situacao).toBe('aguardando');
    expect(campoDe(depois, 'telefone')).toMatchObject({ situacao: 'aprovado', decididoEm: hoje });
    expect((await doMilitar(p)).telefone).toBe('(81) 95555-5555');
    const quem = (await api.banco.query<{ usuario_id: string | null }>("select usuario_id from auditoria where tabela = 'militar' and registro_id = $1::text order by id desc limit 1", [p.militarId])).rows[0]!;
    expect(quem.usuario_id).toBe(api.usuarios.gestorGb);
    expect(Number((await api.banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = 'militar' and registro_id = $1::text", [p.militarId])).rows[0]!.n)).toBeGreaterThan(antes);
    // falta o sexo: o pedido ainda espera
    expect((await meu(p)).aguardando?.id).toBe(item.id);
    const fim = await decidir('gestorGb', campoDe(item, 'sexo').id, 'recusar', { motivo: 'Confira no boletim.' });
    expect(fim.status).toBe(200);
    const concluido = (await fim.json()) as PedidoNaFila;
    expect(concluido).toMatchObject({ situacao: 'concluido', concluidoEm: hoje });
    expect(campoDe(concluido, 'sexo')).toMatchObject({ situacao: 'recusado', motivo: 'Confira no boletim.' });
    expect((await doMilitar(p)).sexo).toBeNull();
    // sai da fila; o militar vê o resultado e a marca de "analisado, não visto"
    expect(await filaDe(p)).toBeUndefined();
    const dele = await meu(p);
    expect(dele.aguardando).toBeNull();
    expect(dele.analisadoNaoVisto).toBe(true);
    expect(dele.ultimo?.campos.map((c) => [c.campo, c.situacao, c.motivo]).sort()).toEqual([['sexo', 'recusado', 'Confira no boletim.'], ['telefone', 'aprovado', null]]);
  });

  it('recusar pede o motivo (obrigatório); sem ele, 400 e o campo continua pendente', async () => {
    const p = await novoMilitar();
    await pedir(p, [{ secao: 'identificacao', campo: 'sexo', valor: 'M' }]);
    const campo = campoDe((await filaDe(p))!, 'sexo');
    for (const corpo of [{}, { motivo: '   ' }, { motivo: 'x'.repeat(301) }]) expect((await decidir('gestorGb', campo.id, 'recusar', corpo)).status).toBe(400);
    expect(campoDe((await filaDe(p))!, 'sexo').situacao).toBe('pendente');
    expect((await decidir('gestorGb', campo.id, 'recusar', { motivo: 'Sem boletim.' })).status).toBe(200);
  });

  it('Review Focus 2: se a SP mexeu no campo entre o pedido e a aprovação, a fila mostra o valor de agora ao lado, e aprovar grava o pedido', async () => {
    const p = await novoMilitar({ telefone: '(81) 90000-8888' });
    await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 96666-6666' }]);
    await api.pedir('gestorGb', 'PATCH', `/api/militares/${p.militarId}`, { telefone: '(81) 97777-7777' });
    const campo = campoDe((await filaDe(p))!, 'telefone');
    expect(campo).toMatchObject({ pedido: '(81) 96666-6666', atual: '(81) 97777-7777', noPedido: '(81) 90000-8888' });
    expect((await decidir('gestorGb', campo.id, 'aprovar')).status).toBe(200);
    expect((await doMilitar(p)).telefone).toBe('(81) 96666-6666');
  });

  it('campo já decidido não se decide de novo (409); campo que não existe é 404', async () => {
    const p = await novoMilitar();
    await pedir(p, [{ secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
    const campo = campoDe((await filaDe(p))!, 'sexo');
    expect((await decidir('gestorGb', campo.id, 'aprovar')).status).toBe(200);
    expect((await decidir('gestorGb', campo.id, 'aprovar')).status).toBe(409);
    expect((await decidir('gestorGb', campo.id, 'recusar', { motivo: 'Tarde demais.' })).status).toBe(409);
    expect((await decidir('gestorGb', '00000000-0000-0000-0000-000000000000', 'aprovar')).status).toBe(404);
  });

  it('um valor que a ficha não aceita mais na hora de aprovar (CPF que passou a ser de outro) é recusado no campo, sem gravar nada, e o campo segue pendente', async () => {
    const p = await novoMilitar();
    const outro = await novoMilitar({ cpf: '52998224725' });
    await pedir(p, [{ secao: 'dados_pessoais', campo: 'cpf', valor: '52998224725' }, { secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
    const item = (await filaDe(p))!;
    const r = await decidir('gestorGb', campoDe(item, 'cpf').id, 'aprovar');
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toContain('Este CPF já é de');
    expect(campoDe((await filaDe(p))!, 'cpf').situacao).toBe('pendente');
    expect((await doMilitar(p)).cpf).toBeNull();
    expect((await doMilitar(outro)).cpf).toBe('52998224725');
  });

  it('Review Focus 4: quem cuida do Pecúlio só da 2ª SB não vê nem decide os pedidos da 1ª SB; sem o Pecúlio na unidade, a fila é 403', async () => {
    const p = await novoMilitar();
    await pedir(p, [{ secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
    const campo = campoDe((await filaDe(p))!, 'sexo');
    expect((await fila(gestorSb2, api.ids.gb)).status).toBe(403);
    expect((await fila(gestorSb2, api.ids.secao)).status).toBe(403);
    const dela = (await (await fila(gestorSb2, sb2)).json()) as PedidoNaFila[];
    expect(dela.find((x) => x.militar.id === p.militarId)).toBeUndefined();
    expect((await decidir(gestorSb2, campo.id, 'aprovar')).status).toBe(403);
    expect((await decidir(gestorSb2, campo.id, 'recusar', { motivo: 'Não é seu.' })).status).toBe(403);
    expect((await decidir('semPapel', campo.id, 'aprovar')).status).toBe(403);
    expect((await fila('escalante', api.ids.gb)).status).toBe(403);
    expect(campoDe((await filaDe(p))!, 'sexo').situacao).toBe('pendente');
  });

  it('quem tem o Pecúlio acima do 2º GB aprova o pedido de um militar da 1ª SB', async () => {
    const dinter = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
    const acima = await entrarComo(api, { matricula: '100958-8', nome: 'GESTORACIMA', nivel: { papel: 'gestor', unidadeId: dinter } });
    const p = await novoMilitar();
    await pedir(p, [{ secao: 'identificacao', campo: 'sexo', valor: 'M' }]);
    const campo = campoDe((await filaDe(p, acima))!, 'sexo');
    expect((await decidir(acima, campo.id, 'aprovar')).status).toBe(200);
  });

  it('Review (achado 1): se o militar mudou o pedido depois de a SP abrir a fila, aprovar o valor que ela viu é recusado (409) e nada é gravado; com o valor novo, passa', async () => {
    const p = await novoMilitar({ telefone: '(81) 90000-1212' });
    await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 91111-1111' }]);
    const visto = campoDe((await filaDe(p))!, 'telefone');
    expect(visto.pedido).toBe('(81) 91111-1111');
    // o militar troca o pedido (o mesmo campo, a mesma linha) enquanto a SP olha a fila
    await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 92222-2222' }]);
    const aprovando = await decidir('gestorGb', visto.id, 'aprovar', {}, visto.pedido);
    expect(aprovando.status).toBe(409);
    expect(((await aprovando.json()) as { erro: string }).erro).toBe('O militar mudou o pedido. Confira o valor novo e decida de novo.');
    expect((await decidir('gestorGb', visto.id, 'recusar', { motivo: 'Não.' }, visto.pedido)).status).toBe(409);
    expect((await doMilitar(p)).telefone).toBe('(81) 90000-1212');
    expect(campoDe((await filaDe(p))!, 'telefone')).toMatchObject({ pedido: '(81) 92222-2222', situacao: 'pendente' });
    expect((await decidir('gestorGb', visto.id, 'aprovar', {}, '(81) 92222-2222')).status).toBe(200);
    expect((await doMilitar(p)).telefone).toBe('(81) 92222-2222');
  });

  it('a decisão sem o valor que a tela mostrava é recusada (400)', async () => {
    const p = await novoMilitar();
    await pedir(p, [{ secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
    const campo = campoDe((await filaDe(p))!, 'sexo');
    expect((await api.pedir('gestorGb', 'POST', `/api/pedidos-da-ficha/campos/${campo.id}/aprovar`, {})).status).toBe(400);
    expect((await api.pedir('gestorGb', 'POST', `/api/pedidos-da-ficha/campos/${campo.id}/recusar`, { motivo: 'x' })).status).toBe(400);
  });

  it('Review (achado 3): o segundo pedido do endereço soma ao primeiro, e o ano do nascimento que já espera continua', async () => {
    const p = await novoMilitar();
    await api.banco.query("update militar set logradouro = 'Rua A', bairro = 'Centro', nascimento_dia = 3, nascimento_mes = 7 where id = $1", [p.militarId]);
    await pedir(p, [{ secao: 'dados_pessoais', campo: 'endereco', valor: { logradouro: 'Rua B' } }, { secao: 'dados_pessoais', campo: 'nascimento', valor: { dia: 4, mes: 7, ano: 1990 } }]);
    const r = await pedir(p, [{ secao: 'dados_pessoais', campo: 'endereco', valor: { bairro: 'Boa Viagem' } }, { secao: 'dados_pessoais', campo: 'nascimento', valor: { dia: 5, mes: 7 } }]);
    expect(r.status).toBe(200);
    const junto = (await r.json()) as PedidoDaFicha;
    expect(campoDe(junto, 'endereco').pedido).toMatchObject({ logradouro: 'Rua B', bairro: 'Boa Viagem' });
    expect(campoDe(junto, 'nascimento').pedido).toEqual({ dia: 5, mes: 7, ano: 1990 });
    // o valor de antes é o da ficha (não o do pedido anterior)
    expect(campoDe(junto, 'endereco').noPedido).toMatchObject({ logradouro: 'Rua A', bairro: 'Centro' });
  });

  it('o militar dá ciente no campo decidido (e a marca some); um pedido novo depois do concluído abre outro (6.127: o ciente é por campo)', async () => {
    const p = await novoMilitar();
    await pedir(p, [{ secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
    const sexo = campoDe((await filaDe(p))!, 'sexo');
    await decidir('gestorGb', sexo.id, 'aprovar');
    expect((await meu(p)).analisadoNaoVisto).toBe(true);
    expect((await p.pedir('POST', `/api/eu/ficha/pedido/campos/${sexo.id}/ciente`)).status).toBe(204);
    const visto = await meu(p);
    expect(visto.analisadoNaoVisto).toBe(false);
    expect(visto.ultimo?.situacao).toBe('concluido');
    const novo = await pedir(p, [{ secao: 'identificacao', campo: 'sexo', valor: 'M' }]);
    expect(novo.status).toBe(201);
    expect((await meu(p)).aguardando?.id).not.toBe(visto.ultimo?.id);
  });

  it('pedir de novo um campo já decidido dentro do pedido que ainda espera o põe de volta como pendente, com o valor novo', async () => {
    const p = await novoMilitar({ telefone: '(81) 90000-9999' });
    await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 91212-1212' }, { secao: 'identificacao', campo: 'sexo', valor: 'F' }]);
    const item = (await filaDe(p))!;
    await decidir('gestorGb', campoDe(item, 'telefone').id, 'recusar', { motivo: 'Número errado.' });
    const r = await pedir(p, [{ secao: 'contato', campo: 'telefone', valor: '(81) 91313-1313' }]);
    expect(r.status).toBe(200);
    const refeito = (await r.json()) as PedidoDaFicha;
    expect(campoDe(refeito, 'telefone')).toMatchObject({ pedido: '(81) 91313-1313', situacao: 'pendente', motivo: null, decididoEm: null });
    expect(refeito.id).toBe(item.id);
  });
});
