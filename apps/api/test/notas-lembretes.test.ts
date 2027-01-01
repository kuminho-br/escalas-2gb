import type { MinhasMissoes, NotaDoMilitar, SugestoesDeLembrete } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.130, Task 2: os lembretes da nota viram Missão. Cenário fictício (D7), com o relógio injetado em 2027:
//   1ª SB (a unidade do militar da nota): ESCALANTE e ANA (auxiliares administrativos) e BIA (gestora);
//   2ª SB: CLEO e EVA (auxiliares administrativas), que recebem a competência de Pecúlio sobre a 1ª SB (a 2ª SB é a dona dela);
//   a divisão de operações do 2º GB: DINA (auxiliar administrativa), que recebe a competência de Escalas sobre a 1ª SB (a divisão é a dona);
//   o 2º GB tem o GESTORGB e a raiz tem o ADMIN: nenhum dos dois deve receber o lembrete da unidade.
let api: ApiDeTeste;
const relogio = new Date('2027-03-10T15:00:00Z');
let sb: string;
let sb2: string;
let alvo: string;
const gente: Record<string, Pessoa> = {};
let seq = 0;
async function pessoa(nome: string, posto: string, nivel?: { papel: string; unidadeId: string }, lotada?: string) {
  seq++;
  const p = await entrarComo(api, { matricula: `100${String(830 + seq)}-${seq}`, nome, posto, nivel });
  await api.banco.query('delete from rastreio where militar_id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: lotada ?? nivel?.unidadeId ?? sb, jornada: 'adm', desde: '2020-01-01' });
  gente[nome] = p;
  return p;
}
const m = (nome: string) => gente[nome]!.militarId;
const escrever = (corpo: Record<string, unknown>, militar = alvo, quem: 'admin' | 'escalante' | 'gestorGb' | 'semPapel' = 'escalante') =>
  api.pedir(quem, 'POST', `/api/militares/${militar}/notas`, { modulo: 'peculio', texto: 'Pedir a cópia da certidão', prazo: '2027-03-20', lembrar: [], ...corpo });
const gravar = async (corpo: Record<string, unknown>, militar = alvo) => {
  const r = await escrever(corpo, militar);
  expect(r.status, await r.clone().text()).toBe(201);
  return (await r.json()) as { id: string; semDestinatarios: string[] };
};
const lista = async (quem: 'admin' | 'escalante' | 'gestorGb' | 'semPapel' = 'escalante', militar = alvo) => (await (await api.pedir(quem, 'GET', `/api/militares/${militar}/notas`)).json()) as NotaDoMilitar[];
const nota = async (id: string, quem: 'admin' | 'escalante' | 'gestorGb' | 'semPapel' = 'escalante') => (await lista(quem)).find((n) => n.id === id)!;
const DO_API: Record<string, 'admin' | 'escalante' | 'gestorGb'> = { ADMIN: 'admin', ESCALANTE: 'escalante', GESTORGB: 'gestorGb' };
const painel = async (nome: string) => (await (await (DO_API[nome] ? api.pedir(DO_API[nome]!, 'GET', '/api/missoes') : gente[nome]!.pedir('GET', '/api/missoes'))).json()) as MinhasMissoes;
const abertas = async (nome: string) => (await painel(nome)).abertas;
/** Quem recebeu a missão do lembrete, por nome de guerra, em ordem. */
const quemRecebeu = async (notaId: string) =>
  (await api.banco.query<{ nome_guerra: string }>(
    `select distinct mi.nome_guerra from nota_lembrete l join missao_destinatario d on d.missao_id = l.missao_id join militar mi on mi.id = d.militar_id where l.nota_id = $1 order by mi.nome_guerra`,
    [notaId],
  )).rows.map((r) => r.nome_guerra);
const erro = async (r: Response, status: number, frase: string) => {
  expect(r.status, await r.clone().text()).toBe(status);
  expect(((await r.json()) as { erro: string }).erro).toBe(frase);
};

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  sb = api.ids.secao;
  // a 2ª SB já vem da carga de teste, irmã da 1ª SB
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  // a competência de Pecúlio da 2ª SB e a de Escalas da divisão de operações, as duas sobre a 1ª SB (sem as unidades de baixo)
  const { divOp } = await divisoesDoGb(api);
  await inserir(api.banco, 'competencia', { unidade_id: sb2, assunto: 'peculio', alcance_unidade_id: sb, inclui_abaixo: false, desde: '2026-01-01' });
  await inserir(api.banco, 'competencia', { unidade_id: divOp, assunto: 'escalas', alcance_unidade_id: sb, inclui_abaixo: false, desde: '2026-01-01' });
  alvo = await criarMilitar(api, { matricula: '100820-1', email: null, unidadeId: sb });
  await pessoa('ANA', 'CB', { papel: 'escalante', unidadeId: sb });
  await pessoa('BIA', 'CAP', { papel: 'gestor', unidadeId: sb });
  await pessoa('CLEO', 'CB', { papel: 'escalante', unidadeId: sb2 });
  await pessoa('EVA', 'CB', { papel: 'escalante', unidadeId: sb2 });
  await pessoa('DINA', 'CB', { papel: 'escalante', unidadeId: divOp });
  await pessoa('ZECA', 'SD', undefined, sb);
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.exec('delete from nota_lembrete; delete from nota_do_militar; delete from missao_destinatario; delete from missao');
});

describe('lembrar vira Missão (6.130)', () => {
  it('lembrar a pessoa cria a missão para ela', async () => {
    const { id } = await gravar({ texto: 'Ligar para o militar sobre o atestado', prazo: '2027-03-20', lembrar: [{ pessoa: m('ZECA') }] });
    const dela = await abertas('ZECA');
    expect(dela).toHaveLength(1);
    expect(dela[0]).toMatchObject({ texto: 'Ligar para o militar sobre o atestado', prazo: '2027-03-20', modo: 'cada_um', cumpridaEm: null, atrasada: false });
    expect(dela[0]!.autor).toMatchObject({ nomeGuerra: 'ESCALANTE' });
    // a missão é "cada um", de lista, na unidade do militar da nota e em nome de quem escreveu
    const missao = (await api.banco.query<{ modo: string; destino: string; unidade_id: string; autor_id: string; texto: string }>(
      'select m.modo, m.destino, m.unidade_id, m.autor_id, m.texto from nota_lembrete l join missao m on m.id = l.missao_id where l.nota_id = $1', [id])).rows;
    expect(missao).toEqual([{ modo: 'cada_um', destino: 'lista', unidade_id: sb, autor_id: api.usuarios.escalante, texto: 'Ligar para o militar sobre o atestado' }]);
    // a nota diz quem foi lembrado e que ainda não cumpriu
    const n = await nota(id);
    expect(n.lembretes).toEqual([{ tipo: 'pessoa', missaoId: expect.any(String), militarId: m('ZECA'), nome: 'SD ZECA', cumpriu: false, cumpridaEm: null }]);
    // quem não foi lembrado não recebe nada
    expect(await abertas('ANA')).toEqual([]);
  });

  it('a nota sem prazo vira missão sem prazo', async () => {
    await gravar({ prazo: null, lembrar: [{ pessoa: m('ZECA') }] });
    expect((await abertas('ZECA'))[0]).toMatchObject({ prazo: null, atrasada: false });
  });

  it('lembrar a unidade no Pecúlio cria a missão para quem cuida do Pecúlio dela, e não para o administrador nem para as de cima', async () => {
    const { id } = await gravar({ lembrar: [{ unidade: sb, assunto: 'peculio' }] });
    // o nível de acesso na própria unidade (gestora e auxiliares) e quem recebe a competência de Pecúlio que a alcança (a 2ª SB: CLEO e EVA). DINA tem só a de Escalas.
    // O GESTORGB (acima), o ADMIN e quem não tem nível (ZECA) ficam de fora.
    expect(await quemRecebeu(id)).toEqual(['ANA', 'BIA', 'CLEO', 'ESCALANTE', 'EVA']);
    expect(await abertas('DINA')).toEqual([]);
    expect(await abertas('GESTORGB')).toEqual([]);
    expect(await abertas('ADMIN')).toEqual([]);
    expect(await abertas('ZECA')).toEqual([]);
    expect((await abertas('CLEO'))[0]!.texto).toBe('Pedir a cópia da certidão');
    const n = await nota(id);
    expect(n.lembretes).toEqual([
      { tipo: 'unidade', missaoId: expect.any(String), unidadeId: sb, sigla: '1ª SB', assunto: 'peculio', rotulo: 'Pecúlio da 1ª SB', destinatarios: 5, cumpriram: 0 },
    ]);
  });

  it('nas Escalas, para o escalante', async () => {
    const { id } = await gravar({ modulo: 'escalas', lembrar: [{ unidade: sb, assunto: 'escalas' }] });
    // os auxiliares administrativos da 1ª SB e quem recebe a competência de Escalas (DINA). A gestora (BIA) não é escalante, e CLEO e EVA só têm a de Pecúlio.
    expect(await quemRecebeu(id)).toEqual(['ANA', 'DINA', 'ESCALANTE']);
    expect(await abertas('BIA')).toEqual([]);
    expect(await abertas('CLEO')).toEqual([]);
    expect((await nota(id)).lembretes[0]).toMatchObject({ rotulo: 'Escalante da 1ª SB', destinatarios: 3 });
  });

  it('"2 pessoas, 1 cumpriu"', async () => {
    const { id } = await gravar({ lembrar: [{ unidade: sb2, assunto: 'escalas' }] });
    expect(await quemRecebeu(id)).toEqual(['CLEO', 'EVA']);
    const missaoDela = (await abertas('CLEO'))[0]!.id;
    expect((await gente.CLEO!.pedir('POST', `/api/missoes/${missaoDela}/cumprir`, {})).status).toBe(204);
    const n = await nota(id);
    expect(n.lembretes[0]).toMatchObject({ tipo: 'unidade', rotulo: 'Escalante da 2ª SB', destinatarios: 2, cumpriram: 1 });
    // a nota segue aberta, e a missão da outra pessoa também
    expect(n.encerrada).toBeNull();
    expect(await abertas('EVA')).toHaveLength(1);
    expect(await abertas('CLEO')).toHaveLength(0);
  });

  // Review Focus 2
  it('uma nota com uma pessoa e duas unidades cria três missões; cumprir uma não encerra a nota nem tira a missão dos outros', async () => {
    const { id } = await gravar({ lembrar: [{ pessoa: m('ZECA') }, { unidade: sb, assunto: 'peculio' }, { unidade: sb2, assunto: 'escalas' }] });
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from nota_lembrete where nota_id = $1', [id])).rows[0]!.n).toBe(3);
    expect((await api.banco.query<{ n: number }>('select count(distinct missao_id)::int as n from nota_lembrete where nota_id = $1', [id])).rows[0]!.n).toBe(3);
    const dela = (await abertas('ZECA'))[0]!.id;
    expect((await gente.ZECA!.pedir('POST', `/api/missoes/${dela}/cumprir`, {})).status).toBe(204);
    const n = await nota(id);
    expect(n.encerrada).toBeNull();
    expect(n.lembretes.map((l) => (l.tipo === 'pessoa' ? l.cumpriu : l.cumpriram))).toEqual([true, 0, 0]);
    // a pessoa que cumpriu tem o dia do cumprimento (hoje, de Recife)
    expect(n.lembretes[0]).toMatchObject({ cumpridaEm: '2027-03-10' });
    // CLEO está nas duas unidades: recebe as duas missões (a de Pecúlio da 1ª SB e a de Escalante da 2ª SB), e a cumprida de ZECA não tirou nada dela
    expect(await abertas('CLEO')).toHaveLength(2);
    expect(await abertas('ANA')).toHaveLength(1);
  });

  // Review Focus 3
  it('encerrar a nota tira as missões abertas do painel de todos, e quem já cumpriu fica registrado', async () => {
    const { id } = await gravar({ lembrar: [{ pessoa: m('ZECA') }, { unidade: sb2, assunto: 'escalas' }] });
    const dela = (await abertas('ZECA'))[0]!.id;
    await gente.ZECA!.pedir('POST', `/api/missoes/${dela}/cumprir`, {});
    const cleo = (await abertas('CLEO'))[0]!.id;
    await gente.CLEO!.pedir('POST', `/api/missoes/${cleo}/cumprir`, {});
    const r = await api.pedir('escalante', 'POST', `/api/notas/${id}/encerrar`, { como: 'A certidão chegou' });
    expect(r.status, await r.clone().text()).toBe(204);
    // nenhuma missão aberta para ninguém (EVA ainda não tinha cumprido: a dela some)
    for (const nome of ['ZECA', 'CLEO', 'EVA', 'ANA', 'ESCALANTE']) expect((await abertas(nome)).map((x) => x.texto), nome).toEqual([]);
    // as missões ficam canceladas (e não apagadas) e o registro de quem cumpriu continua
    const linhas = (await api.banco.query<{ cancelada: boolean; cumpridas: number }>(
      `select (m.cancelada_em is not null) as cancelada, (select count(*)::int from missao_destinatario d where d.missao_id = m.id and d.cumprida_em is not null) as cumpridas
         from nota_lembrete l join missao m on m.id = l.missao_id where l.nota_id = $1 order by l.tipo`,
      [id],
    )).rows;
    expect(linhas).toEqual([{ cancelada: true, cumpridas: 1 }, { cancelada: true, cumpridas: 1 }]);
    // a nota fica encerrada, com quem encerrou, quando e o que foi feito, e ainda conta quem cumpriu
    const n = await nota(id);
    expect(n.encerrada).toEqual({ em: '2027-03-10', por: 'SD ESCALANTE', como: 'A certidão chegou' });
    expect(n.podeEncerrar).toBe(false);
    expect(n.lembretes.map((l) => (l.tipo === 'pessoa' ? l.cumpriu : `${l.cumpriram}/${l.destinatarios}`))).toEqual([true, '1/2']);
    // encerrar de novo é recusado
    await erro(await api.pedir('escalante', 'POST', `/api/notas/${id}/encerrar`, {}), 409, 'Esta nota já foi encerrada.');
  });

  it('as encerradas vão para o fim da lista', async () => {
    const velha = await gravar({ texto: 'A primeira', prazo: '2027-03-11' });
    await gravar({ texto: 'A segunda', prazo: '2027-03-30' });
    expect((await api.pedir('escalante', 'POST', `/api/notas/${velha.id}/encerrar`, {})).status).toBe(204);
    expect((await lista()).map((n) => [n.texto, n.encerrada !== null])).toEqual([['A segunda', false], ['A primeira', true]]);
  });

  // Review Focus 4
  it('quem não pode encerrar recebe 403 com a frase de quem encerra, e a lista diz que ele não pode', async () => {
    const doPeculio = await gravar({ modulo: 'peculio', texto: 'Nota do Pecúlio', lembrar: [{ pessoa: m('ZECA') }] });
    const dasEscalas = await gravar({ modulo: 'escalas', texto: 'Nota das Escalas', lembrar: [{ pessoa: m('ZECA') }] });
    // DINA só tem a competência de Escalas sobre a 1ª SB: encerra a das Escalas, não a do Pecúlio
    await erro(await gente.DINA!.pedir('POST', `/api/notas/${doPeculio.id}/encerrar`, {}), 403, 'Quem cuida do Pecúlio encerra esta nota.');
    expect((await (await gente.DINA!.pedir('GET', `/api/militares/${alvo}/notas`)).json() as NotaDoMilitar[]).map((n) => [n.modulo, n.podeEncerrar]).sort()).toEqual([['escalas', true], ['peculio', false]]);
    // e CLEO, com a de Pecúlio, ao contrário
    await erro(await gente.CLEO!.pedir('POST', `/api/notas/${dasEscalas.id}/encerrar`, {}), 403, 'Quem escala o militar encerra esta nota.');
    expect((await gente.CLEO!.pedir('POST', `/api/notas/${doPeculio.id}/encerrar`, {})).status).toBe(204);
    // quem não tem acesso ao militar nem acha a nota para encerrar; o que a recusa não encerra nada
    expect((await api.pedir('semPapel', 'POST', `/api/notas/${dasEscalas.id}/encerrar`, {})).status).toBe(403);
    expect((await nota(dasEscalas.id)).encerrada).toBeNull();
    expect((await abertas('ZECA')).map((x) => x.texto)).toEqual(['Nota das Escalas']);
    expect((await api.pedir('escalante', 'POST', '/api/notas/00000000-0000-4000-8000-000000000000/encerrar', {})).status).toBe(404);
  });

  it('a unidade sem ninguém não cria lembrete: a nota fica só na ficha e a resposta diz qual unidade ficou sem', async () => {
    const vazia = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: 'Seção sem ninguém', mae_id: api.ids.gb, desde: '2020-01-01' });
    const r = await gravar({ lembrar: [{ unidade: vazia, assunto: 'peculio' }, { pessoa: m('ZECA') }] });
    expect(r.semDestinatarios).toEqual(['Pecúlio da 9ª SB']);
    expect((await nota(r.id)).lembretes.map((l) => l.tipo)).toEqual(['pessoa']);
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from missao')).rows[0]!.n).toBe(1);
  });

  it('o próprio militar da nota não é lembrado, nem recebe a missão da unidade', async () => {
    const ela = await pessoa('ELA', 'CB', { papel: 'escalante', unidadeId: sb });
    // lembrar o militar da nota é recusado, no campo
    const r = await escrever({ lembrar: [{ pessoa: ela.militarId }] }, ela.militarId);
    expect(r.status, await r.clone().text()).toBe(400);
    // a unidade dele lembra os outros, não ele
    const { id } = await gravar({ lembrar: [{ unidade: sb, assunto: 'peculio' }] }, ela.militarId);
    expect(await quemRecebeu(id)).toEqual(['ANA', 'BIA', 'CLEO', 'ESCALANTE', 'EVA']);
    expect(await abertas('ELA')).toEqual([]);
    await api.banco.query('delete from papel_usuario where usuario_id = $1', [ela.usuarioId]);
  });

  it('pessoa ou unidade que não existe mais dá 400, e nada é gravado', async () => {
    const fantasma = '00000000-0000-4000-8000-000000000000';
    expect((await escrever({ lembrar: [{ pessoa: fantasma }] })).status).toBe(400);
    expect((await escrever({ lembrar: [{ unidade: fantasma, assunto: 'peculio' }] })).status).toBe(400);
    expect((await escrever({ lembrar: [{ unidade: sb, assunto: 'instrucao' }] })).status).toBe(400);
    expect(await lista()).toEqual([]);
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from missao')).rows[0]!.n).toBe(0);
  });
});

describe('as sugestões do "Lembrar" (6.130)', () => {
  const sugestoes = async (q: string, quem: 'admin' | 'escalante' | 'semPapel' = 'escalante') => {
    const r = await api.pedir(quem, 'GET', `/api/militares/${alvo}/notas/sugestoes?q=${encodeURIComponent(q)}`);
    expect(r.status, await r.clone().text()).toBe(200);
    return (await r.json()) as SugestoesDeLembrete;
  };

  it('as unidades vêm duas vezes, "Pecúlio da 1ª SB" e "Escalante da 1ª SB", com o subtexto e quantas pessoas recebem', async () => {
    const s = await sugestoes('1ª SB');
    expect(s.unidades).toEqual([
      { unidadeId: sb, sigla: '1ª SB', assunto: 'peculio', rotulo: 'Pecúlio da 1ª SB', detalhe: 'Quem cuida do Pecúlio na 1ª SB', pessoas: 5 },
      { unidadeId: sb, sigla: '1ª SB', assunto: 'escalas', rotulo: 'Escalante da 1ª SB', detalhe: 'Quem escala na 1ª SB', pessoas: 3 },
    ]);
  });

  it('o artigo acompanha a sigla ("do 2º GB") e quem busca "Pecúlio" acha o Pecúlio de cada unidade', async () => {
    const s = await sugestoes('Pecúlio');
    expect(s.unidades.every((u) => u.assunto === 'peculio')).toBe(true);
    expect(s.unidades.map((u) => u.rotulo)).toEqual(expect.arrayContaining(['Pecúlio da 1ª SB', 'Pecúlio da 2ª SB', 'Pecúlio do 2º GB']));
    // o 2º GB tem o GESTORGB: ele recebe o Pecúlio do 2º GB, e só esse
    expect(s.unidades.find((u) => u.rotulo === 'Pecúlio do 2º GB')).toMatchObject({ detalhe: 'Quem cuida do Pecúlio no 2º GB', pessoas: 1 });
  });

  it('as pessoas vêm pelo nome, com o nível de acesso e a unidade, sem o próprio militar e sem quem não tem acesso ao sistema', async () => {
    const s = await sugestoes('ANA');
    expect(s.pessoas).toEqual([{ militarId: m('ANA'), nome: 'CB ANA', detalhe: 'Auxiliar administrativo, 1ª SB' }]);
    expect((await sugestoes('BIA')).pessoas[0]).toMatchObject({ nome: 'CAP BIA', detalhe: 'Gestor, 1ª SB' });
    expect((await sugestoes('ZECA')).pessoas).toEqual([]);
  });

  it('as unidades vêm na ordem dos números das siglas: a 7ª SB antes da 10ª SB (6.206)', async () => {
    const gb = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2º GB'")).rows[0]!.id;
    const decima = await inserir(api.banco, 'unidade', { mae_id: gb, sigla: '10ª SB', nome: '10ª Seção de Bombeiros', tipo: 'secao', desde: '2026-01-01' });
    try {
      const rotulos = (await sugestoes('Pecúlio da')).unidades.map((u) => u.rotulo).filter((r) => /\dª SB$/.test(r));
      // a do militar vem primeiro (a cadeia dele); as outras, na ordem dos números
      expect(rotulos.indexOf('Pecúlio da 7ª SB')).toBeGreaterThan(rotulos.indexOf('Pecúlio da 2ª SB'));
      expect(rotulos.at(-1)).toBe('Pecúlio da 10ª SB');
    } finally {
      await api.banco.query('delete from unidade where id = $1', [decima]);
    }
  });

  it('sem busca, traz a unidade do militar e as de cima, e quem pede sem poder recebe 403', async () => {
    const s = await sugestoes('');
    expect(s.unidades.map((u) => u.rotulo)).toEqual(['Pecúlio da 1ª SB', 'Escalante da 1ª SB', 'Pecúlio do 2º GB', 'Escalante do 2º GB']);
    expect((await api.pedir('semPapel', 'GET', `/api/militares/${alvo}/notas/sugestoes?q=ANA`)).status).toBe(403);
  });
});
