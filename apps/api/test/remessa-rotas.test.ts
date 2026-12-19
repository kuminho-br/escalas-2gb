import type { EscalaDoMes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.273, Task 5: as rotas da remessa e o campo `remessa` da escala do mês. Cenário fictício (D7): escalas da 1ª SB (e uma do 2º GB que desce para ela) em novembro de 2026; o relógio das rotas é fixado em cada teste.
let api: ApiDeTeste;
let relogio: Date | (() => Date) | null = null;
let servico: string;
let manha: string;
let militar: string;
const MES = '2026-11';
let n = 0;
type Quem = 'admin' | 'escalante' | 'gestorGb' | 'semPapel';
const FIM_DO_MES = new Date('2026-11-30T12:00:00Z');
const DEPOIS = new Date('2026-12-02T12:00:00Z');

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => (typeof relogio === 'function' ? relogio() : (relogio ?? new Date())) }));
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar = await inserir(api.banco, 'militar', { matricula: '100275-0', posto_grad_id: posto, nome_guerra: 'TESTE', de_teste: true });
  servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto da remessa', tipo: 'ordinario', cor: '#2F8F5B' });
  manha = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '16:00' });
}, 600000);
afterAll(async () => {
  relogio = null;
  await api.fechar();
});

const rota = (escala: string, resto: string, unidade?: string) => `/api/escalas/${escala}/mes/${MES}/${resto}${unidade ? `?unidade=${unidade}` : ''}`;
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
async function novaPublicada(unidade = api.ids.secao): Promise<string> {
  const e = (await (await api.pedir(unidade === api.ids.secao ? 'escalante' : 'gestorGb', 'POST', `/api/unidades/${unidade}/escalas`, { nome: `Remessa ${++n}` })).json()).id as string;
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1) on conflict do nothing', [e, servico]);
  await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: e, unidade_id: unidade, servico_id: servico, turno_id: manha, data: `2026-11-${String(2 + n).padStart(2, '0')}`, origem: 'manual' });
  expect((await api.pedir('gestorGb', 'POST', rota(e, 'publicar'))).status).toBe(200);
  return e;
}
const doMes = async (e: string, quem: Quem = 'gestorGb', unidade?: string): Promise<EscalaDoMes> => (await api.pedir(quem, 'GET', `/api/escalas/${e}/mes/${MES}${unidade ? `?unidade=${unidade}` : ''}`)).json();

describe('o campo remessa da escala do mês', () => {
  it('vem nulo no rascunho e na prévia, e preenchido na publicada, com quem pode remessar e desfazer', async () => {
    relogio = DEPOIS;
    const e = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: `Remessa ${++n}` })).json()).id as string;
    expect((await doMes(e)).remessa ?? null).toBeNull();
    expect((await api.pedir('escalante', 'POST', rota(e, 'previa'))).status).toBe(200);
    expect((await doMes(e)).remessa ?? null).toBeNull();
    expect((await api.pedir('gestorGb', 'POST', rota(e, 'publicar'))).status).toBe(200);
    const gestor = (await doMes(e, 'gestorGb')).remessa!;
    expect(gestor).toMatchObject({ liberaEm: '2026-12-01T03:00:00.000Z', prazo: '2026-12-05', sei: null, em: null, por: null, podeRemessar: true, podeDesfazer: false });
    expect((await doMes(e, 'escalante')).remessa).toMatchObject({ podeRemessar: false, podeDesfazer: false });
    expect((await doMes(e, 'admin')).remessa).toMatchObject({ podeRemessar: true });
  });

  it('o resumo da confirmação conta o mês e diz se está em retificação', async () => {
    relogio = DEPOIS;
    const e = await novaPublicada();
    const r = await api.pedir('gestorGb', 'GET', rota(e, 'remessa'));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ servicos: 1, dias: 1, permutas: 0, alteracoes: 0, emRetificacao: false });
    expect((await api.pedir('semPapel', 'GET', rota(e, 'remessa'))).status).toBe(403);
  });
});

describe('remessar', () => {
  it('o escalante recebe 403 com a frase de quem publica', async () => {
    relogio = DEPOIS;
    const e = await novaPublicada();
    const r = await api.pedir('escalante', 'POST', rota(e, 'remessar'), {});
    expect(r.status).toBe(403);
    expect(await erro(r)).toBe('Só o gestor publica a escala.');
  });

  it('o gestor remessa e recebe o documento; o PDF abre com o nome escala-executada-…', async () => {
    relogio = DEPOIS;
    const e = await novaPublicada();
    const r = await api.pedir('gestorGb', 'POST', rota(e, 'remessar'), { sei: ' 0000000-00.2026.6.00.0000 ' });
    expect(r.status, await r.clone().text()).toBe(201);
    const corpo = (await r.json()) as { escala: EscalaDoMes; documentoId: string };
    expect(corpo.escala.estado.estado).toBe('remessada');
    expect(corpo.escala.remessa).toMatchObject({ sei: '0000000-00.2026.6.00.0000', podeRemessar: true, podeDesfazer: false });
    expect(corpo.documentoId).toEqual(expect.any(String));
    const pdf = await api.pedir('gestorGb', 'GET', `/api/visualizacao/documentos/${corpo.documentoId}/pdf`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('Content-Disposition')).toMatch(/^attachment; filename="escala-executada-.*-2026-11\.pdf"$/);
    expect(new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 4))).toBe('%PDF');
    // repetir não gera outro PDF
    const de_novo = await api.pedir('gestorGb', 'POST', rota(e, 'remessar'), {});
    expect(de_novo.status).toBe(200);
    expect(((await de_novo.json()) as { documentoId: string | null }).documentoId).toBeNull();
    expect(Number((await api.banco.query<{ n: string }>("select count(*) as n from documento_gerado where escala_id = $1 and documento = 'escala_executada'", [e])).rows[0]!.n)).toBe(1);
  });

  it('antes do fim do mês é 409 com a frase; o rascunho também é 409', async () => {
    relogio = FIM_DO_MES;
    const e = await novaPublicada();
    const r = await api.pedir('gestorGb', 'POST', rota(e, 'remessar'), {});
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('O mês ainda não terminou: remessa a partir de 01/12 às 00:00.');
    const rascunho = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: `Remessa ${++n}` })).json()).id as string;
    relogio = DEPOIS;
    const s = await api.pedir('gestorGb', 'POST', rota(rascunho, 'remessar'), {});
    expect(s.status).toBe(409);
    expect(await erro(s)).toBe('Esta escala ainda não foi publicada.');
  });

  it('o SEI muda depois sem destravar; a escala continua remessada', async () => {
    relogio = DEPOIS;
    const e = await novaPublicada();
    await api.pedir('gestorGb', 'POST', rota(e, 'remessar'), {});
    const r = await api.pedir('gestorGb', 'PUT', rota(e, 'remessa/sei'), { sei: '0000000-00.2026.6.00.0000' });
    expect(r.status).toBe(200);
    const escala = (await r.json()) as EscalaDoMes;
    expect(escala.remessa!.sei).toBe('0000000-00.2026.6.00.0000');
    expect(escala.estado.estado).toBe('remessada');
    expect((await api.pedir('escalante', 'PUT', rota(e, 'remessa/sei'), { sei: '1' })).status).toBe(403);
    expect((await api.pedir('gestorGb', 'PUT', rota(e, 'remessa/sei'), { sei: null })).status).toBe(200);
    expect((await doMes(e)).remessa!.sei).toBeNull();
  });

  it('a remessa da unidade de baixo não muda o estado da unidade dona', async () => {
    relogio = DEPOIS;
    const e = (await (await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/escalas`, { nome: `Desce ${++n}` })).json()).id as string;
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1) on conflict do nothing', [e, servico]);
    for (const u of [undefined, api.ids.secao]) expect((await api.pedir('gestorGb', 'POST', rota(e, 'publicar', u))).status).toBe(200);
    const r = await api.pedir('gestorGb', 'POST', rota(e, 'remessar', api.ids.secao), {});
    expect(r.status, await r.clone().text()).toBe(201);
    expect((await doMes(e, 'gestorGb', api.ids.secao)).estado.estado).toBe('remessada');
    expect((await doMes(e, 'gestorGb')).estado.estado).toBe('publicada');
  });
});

describe('desfazer a remessa', () => {
  it('o gestor não desfaz (403); o administrador desfaz com justificativa, e a escala volta a publicada', async () => {
    relogio = DEPOIS;
    const e = await novaPublicada();
    await api.pedir('gestorGb', 'POST', rota(e, 'remessar'), {});
    const negado = await api.pedir('gestorGb', 'POST', rota(e, 'remessa/desfazer'), { justificativa: 'Faltava lançar um serviço do dia 30' });
    expect(negado.status).toBe(403);
    expect(await erro(negado)).toBe('Só o administrador desfaz a remessa.');
    const curta = await api.pedir('admin', 'POST', rota(e, 'remessa/desfazer'), { justificativa: 'curta' });
    expect(curta.status).toBe(400);
    expect(await erro(curta)).toBe('Diga o motivo da alteração (pelo menos 10 letras).');
    const r = await api.pedir('admin', 'POST', rota(e, 'remessa/desfazer'), { justificativa: 'Faltava lançar um serviço do dia 30' });
    expect(r.status, await r.clone().text()).toBe(200);
    const escala = (await r.json()) as EscalaDoMes;
    expect(escala.estado.estado).toBe('publicada');
    expect(escala.remessa).toMatchObject({ sei: null, em: null });
    // sem remessa viva, desfazer de novo é 409
    expect((await api.pedir('admin', 'POST', rota(e, 'remessa/desfazer'), { justificativa: 'Faltava lançar um serviço do dia 30' })).status).toBe(409);
    expect((await doMes(e, 'admin')).remessa!.podeDesfazer).toBe(false);
  });

  it('numa escala remessada o administrador vê podeDesfazer', async () => {
    relogio = DEPOIS;
    const e = await novaPublicada();
    await api.pedir('gestorGb', 'POST', rota(e, 'remessar'), {});
    expect((await doMes(e, 'admin')).remessa).toMatchObject({ podeDesfazer: true, podeRemessar: true });
    expect((await doMes(e, 'gestorGb')).remessa).toMatchObject({ podeDesfazer: false });
  });
});

describe('o PDF da executada depois de uma remessa em retificação', () => {
  it('não nasce desatualizado: a hora do documento vem depois da republicação que a remessa faz', async () => {
    // o relógio anda: a primeira leitura (o começo do pedido) fica antes da auditoria da transação, e as seguintes depois dela; o mês de novembro de 2026 já terminou
    let leituras = 0;
    relogio = () => new Date(Date.now() + (leituras++ === 0 ? -5000 : 5000));
    const e = await novaPublicada();
    await api.banco.query("update escala_estado set em_retificacao = true where escala_id = $1", [e]);
    const r = await api.pedir('gestorGb', 'POST', rota(e, 'remessar'), {});
    expect(r.status, await r.clone().text()).toBe(201);
    const lista = (await (await api.pedir('gestorGb', 'GET', `/api/visualizacao/documentos?escala=${e}&mes=${MES}`)).json()) as { tipo: string; desatualizado: boolean }[];
    expect(lista.map((x) => [x.tipo, x.desatualizado])).toEqual([['escala_executada', false]]);
  });
});
