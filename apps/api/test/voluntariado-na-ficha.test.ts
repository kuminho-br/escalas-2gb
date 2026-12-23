import { MSG_SEM_PECULIO, type FichaMilitar, type VoluntariadoDoMilitar } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { formulario, planilha } from './planilha-teste.ts';

// 6.115: a seção Voluntariado da ficha: a caixa "Voluntariado PJES", o número do processo e o "Conferido" (um controle temporário de atualização). Dados fictícios (D7); matrículas 1009xx-x.
let api: ApiDeTeste;
let sd: string;
let alfa: string;
let acima: Pessoa;
let conferidor: Pessoa;
let soEscalas: Pessoa;
const hoje = hojeRecife();
const mes = hoje.slice(0, 7);
let seq = 0;

async function criar(extra: Record<string, unknown> = {}): Promise<FichaMilitar> {
  seq++;
  const matricula = `1009${String(10 + seq).padStart(2, '0')}-${seq % 10}`;
  const r = await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.secao}/militares`, {
    matricula, postoGradId: sd, nomeCompleto: `Fulano de Tal ${matricula}`, nomeGuerra: `VOL${matricula.slice(4, 6)}`, antiguidade: 100 + seq, motorista: false, cnh: [], voluntarioPjes: false,
    lotacao: { equipeId: alfa, jornada: 'pronto', desde: `${mes}-01` }, ...extra,
  });
  expect(r.status, await r.clone().text()).toBe(201);
  return r.json();
}
const ficha = async (id: string, quem: 'gestorGb' | 'escalante' = 'gestorGb'): Promise<FichaMilitar> => (await api.pedir(quem, 'GET', `/api/militares/${id}`)).json();
const patch = (id: string, corpo: Record<string, unknown>, quem: 'gestorGb' | 'escalante' = 'gestorGb') => api.pedir(quem, 'PATCH', `/api/militares/${id}`, corpo);
const conferir = (id: string, conferido: boolean, quem: 'gestorGb' | 'escalante' | 'semPapel' = 'gestorGb') => api.pedir(quem, 'PUT', `/api/militares/${id}/voluntariado/conferido`, { conferido });
const conferidoNoBanco = async (id: string) =>
  (await api.banco.query<{ c: boolean; por: string | null; em: string | null }>('select voluntario_pjes_conferido as c, voluntario_pjes_conferido_por as por, voluntario_pjes_conferido_em::text as em from militar where id = $1', [id])).rows[0]!;

beforeAll(async () => {
  api = await montarApi();
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  alfa = await equipePadrao(api.banco, 'Alfa');
  // quem tem o nível de gestor numa unidade ACIMA do 2º GB (o poder sobe): confere o militar de uma seção de baixo
  const dinter = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
  acima = await entrarComo(api, { matricula: '100961-1', nome: 'GESTORACIMA', nivel: { papel: 'gestor', unidadeId: dinter } });
  conferidor = await entrarComo(api, { matricula: '100962-2', nome: 'CONFERIDOR', nivel: { papel: 'gestor', unidadeId: api.ids.gb } });
  // quem vê a ficha do militar da 1ª SB só pela competência Escalas (o escalante da 2ª SB cuida das Escalas da 1ª SB) e NÃO tem o Pecúlio dele; o escalante da própria 1ª SB tem o Pecúlio pela hierarquia (6.93.1)
  const outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  soEscalas = await entrarComo(api, { matricula: '100963-3', nome: 'SOESCALAS', nivel: { papel: 'escalante', unidadeId: outra } });
  await inserir(api.banco, 'competencia', { unidade_id: outra, assunto: 'escalas', alcance_unidade_id: api.ids.secao, desde: '2026-01-01' });
});
afterAll(async () => {
  await api.fechar();
});

describe('os campos do voluntariado na ficha', () => {
  it('a ficha traz o bloco `voluntariado`, sem o processo nem o "Conferido" de quem acabou de entrar', async () => {
    const f = await criar();
    expect(f.voluntariado).toEqual({ pjes: false, processo: null, conferido: false, conferidoPor: null, conferidoEm: null, saiuEm: null });
  });

  it('PATCH grava a caixa e o número do processo (sem os espaços das pontas; vazio vira nada) e a ficha volta com eles', async () => {
    const f = await criar();
    const r = await patch(f.id, { voluntarioPjes: true, voluntarioPjesProcesso: '  23.456/2026  ' });
    expect(r.status).toBe(200);
    expect(((await r.json()) as FichaMilitar).voluntariado).toMatchObject({ pjes: true, processo: '23.456/2026' });
    const vazio = await patch(f.id, { voluntarioPjesProcesso: '   ' });
    expect(((await vazio.json()) as FichaMilitar).voluntariado.processo).toBeNull();
    expect(((await (await patch(f.id, { voluntarioPjesProcesso: null })).json()) as FichaMilitar).voluntariado.processo).toBeNull();
  });

  // 6.295 (item 256): sair do voluntariado guarda o dia da saída e mantém o processo; voltar apaga o dia
  it('PATCH tirando a caixa grava o dia da saída e mantém o processo; voltar a marcar apaga o dia; quem nunca foi voluntário não tem dia', async () => {
    const f = await criar();
    expect((await ficha(f.id)).voluntariado.saiuEm).toBeNull();
    expect((await patch(f.id, { voluntarioPjes: true, voluntarioPjesProcesso: '11/2026' })).status).toBe(200);
    expect((await ficha(f.id)).voluntariado).toMatchObject({ pjes: true, processo: '11/2026', saiuEm: null });
    expect((await patch(f.id, { voluntarioPjes: false })).status).toBe(200);
    expect((await ficha(f.id)).voluntariado).toMatchObject({ pjes: false, processo: '11/2026', saiuEm: hoje });
    expect((await patch(f.id, { voluntarioPjes: true, voluntarioPjesProcesso: '12/2026' })).status).toBe(200);
    expect((await ficha(f.id)).voluntariado).toMatchObject({ pjes: true, processo: '12/2026', saiuEm: null });
  });

  it('o número do processo tem até 60 caracteres: com 61 o pedido é recusado e nada é gravado', async () => {
    const f = await criar();
    const r = await patch(f.id, { voluntarioPjes: true, voluntarioPjesProcesso: 'x'.repeat(61) });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { campos: Record<string, string> }).campos).toHaveProperty('voluntarioPjesProcesso');
    expect((await ficha(f.id)).voluntariado).toMatchObject({ pjes: false, processo: null });
    expect((await patch(f.id, { voluntarioPjesProcesso: 'x'.repeat(60) })).status).toBe(200);
  });

  it('quem só tem as Escalas do militar (sem o Pecúlio) não grava o processo: 403, como a caixa; o escalante da própria seção tem o Pecúlio pela hierarquia e grava', async () => {
    const f = await criar();
    const negado = await soEscalas.pedir('PATCH', `/api/militares/${f.id}`, { voluntarioPjesProcesso: '1/2026' });
    expect(negado.status).toBe(403);
    expect(((await negado.json()) as { erro: string }).erro).toBe(MSG_SEM_PECULIO);
    expect((await ficha(f.id)).voluntariado.processo).toBeNull();
    expect((await patch(f.id, { voluntarioPjesProcesso: '1/2026' }, 'escalante')).status).toBe(200);
    expect((await ficha(f.id)).voluntariado.processo).toBe('1/2026');
  });
});

describe('o "Conferido"', () => {
  it('quem cuida do Pecúlio marca: grava quem e quando (o dia de Recife), e a ficha diz "posto e nome"; desmarcar limpa os dois', async () => {
    const f = await criar({ voluntarioPjes: true });
    const r = await conferir(f.id, true);
    expect(r.status, await r.clone().text()).toBe(200);
    const marcado = ((await r.json()) as FichaMilitar).voluntariado;
    expect(marcado).toMatchObject({ pjes: true, conferido: true, conferidoPor: 'SD GESTORGB', conferidoEm: hoje });
    const desmarcado = ((await (await conferir(f.id, false)).json()) as FichaMilitar).voluntariado;
    expect(desmarcado).toMatchObject({ conferido: false, conferidoPor: null, conferidoEm: null });
    expect(await conferidoNoBanco(f.id)).toEqual({ c: false, por: null, em: null });
  });

  it('Review Focus 2: quem tem o Pecúlio acima do 2º GB marca o "Conferido" de um militar da 1ª SB; quem só vê a ficha pelas Escalas, sem o Pecúlio, recebe 403; quem não tem nível nenhum, 403', async () => {
    const f = await criar({ voluntarioPjes: true });
    const deCima = await acima.pedir('PUT', `/api/militares/${f.id}/voluntariado/conferido`, { conferido: true });
    expect(deCima.status, await deCima.clone().text()).toBe(200);
    expect(((await deCima.json()) as FichaMilitar).voluntariado).toMatchObject({ conferido: true, conferidoPor: 'SD GESTORACIMA' });
    const negado = await soEscalas.pedir('PUT', `/api/militares/${f.id}/voluntariado/conferido`, { conferido: false });
    expect(negado.status).toBe(403);
    expect(((await negado.json()) as { erro: string }).erro).toBe(MSG_SEM_PECULIO);
    expect((await ficha(f.id)).voluntariado.conferido).toBe(true);
    expect((await conferir(f.id, true, 'semPapel')).status).toBe(403);
    // o escalante da própria seção tem o Pecúlio pela hierarquia (6.93.1): marca e desmarca
    expect((await conferir(f.id, false, 'escalante')).status).toBe(200);
    expect((await ficha(f.id)).voluntariado.conferido).toBe(false);
  });

  it('o pedido sem o `conferido` booleano é recusado; militar que não existe é 404', async () => {
    const f = await criar();
    expect((await api.pedir('gestorGb', 'PUT', `/api/militares/${f.id}/voluntariado/conferido`, { conferido: 'sim' })).status).toBe(400);
    expect((await conferir('00000000-0000-0000-0000-000000000000', true)).status).toBe(404);
  });

  it('Review Focus 1: mudar só o processo com o "Conferido" marcado desmarca; gravar sem mudar nada (ou mudar outro campo) o mantém', async () => {
    const f = await criar({ voluntarioPjes: true });
    await patch(f.id, { voluntarioPjesProcesso: '10/2026' });
    await conferir(f.id, true);
    // o mesmo valor, o mesmo processo, outro campo da ficha: continua conferido
    await patch(f.id, { voluntarioPjes: true, voluntarioPjesProcesso: '10/2026' });
    await patch(f.id, { telefone: '(81) 99999-0001' });
    expect((await ficha(f.id)).voluntariado).toMatchObject({ conferido: true, conferidoPor: 'SD GESTORGB' });
    // outro processo: desmarca, limpando quem e quando
    const r = await patch(f.id, { voluntarioPjesProcesso: '11/2026' });
    expect(((await r.json()) as FichaMilitar).voluntariado).toMatchObject({ processo: '11/2026', conferido: false, conferidoPor: null, conferidoEm: null });
    expect(await conferidoNoBanco(f.id)).toEqual({ c: false, por: null, em: null });
  });

  it('mudar a caixa "Voluntariado PJES" também desmarca (marcar ou desmarcar)', async () => {
    const f = await criar({ voluntarioPjes: true });
    await conferir(f.id, true);
    expect(((await (await patch(f.id, { voluntarioPjes: false })).json()) as FichaMilitar).voluntariado).toMatchObject({ pjes: false, conferido: false });
    await conferir(f.id, true);
    expect(((await (await patch(f.id, { voluntarioPjes: true })).json()) as FichaMilitar).voluntariado).toMatchObject({ pjes: true, conferido: false });
  });

  it('"Atualizar em lote" que muda a caixa de um militar também desmarca o "Conferido" dele', async () => {
    const mudou = await criar({ voluntarioPjes: true });
    const igual = await criar({ voluntarioPjes: true });
    await conferir(mudou.id, true);
    await conferir(igual.id, true);
    const mudando = { militarIds: [mudou.id], campos: { voluntarioPjes: false } };
    const previa = (await (await api.pedir('gestorGb', 'POST', '/api/peculio/lote/previa', mudando)).json()) as { assinatura: string };
    const r = await api.pedir('gestorGb', 'POST', '/api/peculio/lote/aplicar', { ...mudando, assinatura: previa.assinatura });
    expect(r.status, await r.clone().text()).toBe(200);
    // um lote que repete o valor que o militar já tem não mexe nele (e não desmarca)
    const mesmo = (await (await api.pedir('gestorGb', 'POST', '/api/peculio/lote/previa', { militarIds: [igual.id], campos: { voluntarioPjes: true } })).json()) as { assinatura: string };
    await api.pedir('gestorGb', 'POST', '/api/peculio/lote/aplicar', { militarIds: [igual.id], campos: { voluntarioPjes: true }, assinatura: mesmo.assinatura });
    expect((await conferidoNoBanco(mudou.id)).c).toBe(false);
    expect((await conferidoNoBanco(igual.id)).c).toBe(true);
    // 6.295: a saída pelo lote também grava o dia; quem ficou igual, não
    expect((await ficha(mudou.id)).voluntariado.saiuEm).toBe(hoje);
    expect((await ficha(igual.id)).voluntariado.saiuEm).toBeNull();
  });

  it('Review Focus 5: a importação do Pecúlio com a coluna VOLUNTÁRIO PJES mudando o valor desmarca; com o mesmo valor ou a célula vazia, não', async () => {
    const muda = await criar({ voluntarioPjes: true });
    const igual = await criar({ voluntarioPjes: true });
    const vazia = await criar({ voluntarioPjes: true });
    for (const f of [muda, igual, vazia]) await conferir(f.id, true);
    const cab = ['MATRÍCULA', 'VOLUNTÁRIO PJES'];
    const linha = (f: FichaMilitar, v: string) => [f.matricula, v];
    const arquivo = await planilha({ 'PECÚLIO': [cab, linha(muda, 'NÃO'), linha(igual, 'SIM'), linha(vazia, '')] });
    const r = await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/importacao/peculio?confirmar=1`, formulario(arquivo));
    expect(r.status, await r.clone().text()).toBe(200);
    expect((await conferidoNoBanco(muda.id)).c).toBe(false);
    expect((await ficha(muda.id)).voluntariado.pjes).toBe(false);
    // 6.295: a saída pela importação também grava o dia
    expect((await ficha(muda.id)).voluntariado.saiuEm).toBe(hoje);
    expect((await ficha(igual.id)).voluntariado.saiuEm).toBeNull();
    expect((await conferidoNoBanco(igual.id)).c).toBe(true);
    expect((await conferidoNoBanco(vazia.id)).c).toBe(true);
  });

  it('apagar o militar de quem conferiu não apaga nem desfaz o "Conferido" dos outros: fica o dia, sem o nome', async () => {
    const f = await criar({ voluntarioPjes: true });
    const r = await conferidor.pedir('PUT', `/api/militares/${f.id}/voluntariado/conferido`, { conferido: true });
    expect(r.status, await r.clone().text()).toBe(200);
    expect((await conferidoNoBanco(f.id)).por).not.toBeNull();
    const apagar = await api.pedir('admin', 'DELETE', `/api/militares/${conferidor.militarId}`, { matricula: '100962-2' });
    expect(apagar.status, await apagar.clone().text()).toBe(204);
    const depois = await conferidoNoBanco(f.id);
    expect(depois).toMatchObject({ c: true, por: null });
    expect(depois.em).not.toBeNull();
    expect((await ficha(f.id)).voluntariado).toMatchObject({ conferido: true, conferidoPor: null, conferidoEm: hoje });
  });
});

describe('o calendário do voluntariado do mês, só para ler', () => {
  const ler = async (id: string, m: string, quem: 'gestorGb' | 'escalante' | 'semPapel' = 'gestorGb') => api.pedir(quem, 'GET', `/api/militares/${id}/voluntariado?mes=${m}`);

  it('os dias marcados no mês escolhido, os blocos da seção e a folga; mês sem marcação vem vazio', async () => {
    const f = await criar({ voluntarioPjes: true });
    const dia = `${mes}-10`;
    await api.banco.query(`insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values ($1, $2::date, 480, 960, 'manual')`, [f.id, dia]);
    const r = await ler(f.id, mes);
    expect(r.status).toBe(200);
    const v = (await r.json()) as VoluntariadoDoMilitar;
    expect(v).toMatchObject({ militarId: f.id, mes, faixas: [{ data: dia, inicio: '08:00', fim: '16:00' }] });
    expect(Array.isArray(v.blocos)).toBe(true);
    const vazio = (await (await ler(f.id, '2020-03')).json()) as VoluntariadoDoMilitar;
    expect(vazio.faixas).toEqual([]);
  });

  it('é só de leitura (a rota não aceita gravar), o mês quebrado é 400, e quem não tem nível sobre o militar recebe 403', async () => {
    const f = await criar();
    expect((await ler(f.id, '2026-13')).status).toBe(400);
    expect((await ler(f.id, mes, 'semPapel')).status).toBe(403);
    expect((await api.pedir('gestorGb', 'PUT', `/api/militares/${f.id}/voluntariado?mes=${mes}`, { faixas: [] })).status).toBeGreaterThanOrEqual(404);
  });

  it('o escalante da seção também lê (a mesma porta da ficha)', async () => {
    const f = await criar();
    expect((await ler(f.id, mes, 'escalante')).status).toBe(200);
  });
});
