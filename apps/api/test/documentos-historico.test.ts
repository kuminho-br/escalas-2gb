import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { guardarDocumento, historicoDaUnidade } from '../src/documentos/historico.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.161, Task 1: o histórico dos documentos gerados. Cenário fictício: na 1ª SB, uma escala com o mês em prévia; quem gera é o 2º SGT FICTICIO, lotado na 1ª SB; a conta da 2ª SB (irmã) não vê a
// prévia da 1ª SB. Nenhum PDF de verdade: os bytes são só para guardar.
let api: ApiDeTeste;
let outraSecao: string;
let escala: string;
let escalaPublicada: string;
let gerador: Pessoa;
let daB: Pessoa;
const mes = somarMeses(hojeRecife().slice(0, 7), 1);
const PDF = new Uint8Array([37, 80, 68, 70]);
const secao = () => api.ids.secao;

async function lotar(p: Pessoa, unidade: string) {
  await api.banco.query('update militar set de_teste = true where id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: unidade, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
/** Guarda com a hora de gerado dada (6.161.4: a rota a passa): o histórico ordena por ela. */
async function guardar(d: Partial<Parameters<typeof guardarDocumento>[1]>, em: string) {
  const r = await guardarDocumento(api.banco, {
    documento: 'escala_publicada', unidadeId: secao(), escalaId: escala, referencia: `${mes}-01`, previa: false, titulo: 'Escala ordinária', pdf: PDF, geradoPor: gerador.usuarioId,
    previas: d.previa ? [{ escalaId: escala, mes, oficiais: false }] : [], geradoEm: new Date(em), ...d,
  });
  return r.id;
}

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  escala = await inserir(api.banco, 'escala', { unidade_id: secao(), nome: 'Ordinária', titulo: 'Escala ordinária', militares_doc: 'todos', dias_doc: 'todos' });
  await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'previa', false)", [escala, `${mes}-01`]);
  // 6.229: o PDF abre para quem abre a escala; a prévia da escala acima só para quem a vê, e esta, publicada, para toda conta
  escalaPublicada = await inserir(api.banco, 'escala', { unidade_id: secao(), nome: 'Publicada', titulo: 'Escala publicada', militares_doc: 'todos', dias_doc: 'todos' });
  await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'publicada', false)", [escalaPublicada, `${mes}-01`]);
  gerador = await entrarComo(api, { matricula: '100981-1', nome: 'FICTICIO', posto: '2º SGT' });
  await lotar(gerador, secao());
  daB = await entrarComo(api, { matricula: '100982-2', nome: 'DASEGUNDA' });
  await lotar(daB, outraSecao);
});
afterAll(async () => {
  await api.fechar();
});

describe('o histórico dos documentos gerados', () => {
  it('guarda e lista o mais novo primeiro, com quem gerou', async () => {
    const velho = await guardar({ titulo: 'Escala ordinária' }, '2026-12-01T10:00:00Z');
    const novo = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: `${mes}-08`, titulo: 'Efetivo do dia · 1ª SB' }, '2026-12-02T10:00:00Z');
    const lista = await historicoDaUnidade(api.banco, gerador.usuarioId, secao());
    expect(lista.map((d) => d.id).slice(0, 2)).toEqual([novo, velho]);
    expect(lista[0]).toMatchObject({ tipo: 'efetivo_do_dia', titulo: 'Efetivo do dia · 1ª SB', referencia: `${mes}-08`, previa: false, por: '2º SGT FICTICIO' });
    expect(lista[1]).toMatchObject({ tipo: 'escala_do_mes', referencia: `${mes}-01` });
    expect(new Date(lista[0]!.geradoEm).toISOString()).toBe('2026-12-02T10:00:00.000Z');
  });

  it('a prévia da escala da 1ª SB não aparece para a conta da 2ª SB, a irmã, que não a abre, nem o efetivo do dia que a leva; a publicada e o efetivo do dia sem prévia, sim (6.229, C1)', async () => {
    const previa = await guardar({ previa: true, titulo: 'Escala ordinária (prévia)' }, '2026-12-03T10:00:00Z');
    const doDia = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: `${mes}-09`, previa: true, titulo: 'Efetivo do dia · 1ª SB (prévia)' }, '2026-12-04T10:00:00Z');
    const publicada = await guardar({ escalaId: escalaPublicada, titulo: 'Escala ordinária (publicada)' }, '2026-12-05T10:00:00Z');
    const semPrevia = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: `${mes}-10`, titulo: 'Efetivo do dia · 1ª SB (sem prévia)' }, '2026-12-04T11:00:00Z');
    const deB = (await historicoDaUnidade(api.banco, daB.usuarioId, secao())).map((d) => d.id);
    expect(deB).toContain(publicada);
    expect(deB).not.toContain(previa);
    expect(deB).not.toContain(doDia);
    expect(deB).toContain(semPrevia);
    const daUnidade = (await historicoDaUnidade(api.banco, gerador.usuarioId, secao())).map((d) => d.id);
    expect(daUnidade).toEqual(expect.arrayContaining([previa, doDia, publicada]));
  });

  it('lista no máximo os 20 mais novos', async () => {
    for (let i = 0; i < 22; i++) await guardar({ titulo: `Cópia ${i}` }, `2026-12-10T10:${String(i).padStart(2, '0')}:00Z`);
    const lista = await historicoDaUnidade(api.banco, gerador.usuarioId, secao());
    expect(lista).toHaveLength(20);
    expect(lista[0]!.titulo).toBe('Cópia 21');
  });

  // 6.161.4 (Review Focus 2): as prévias que a conta não vê não escondem o documento que ela vê
  it('mais de 100 prévias escondidas, mais novas que um documento publicado: o publicado aparece', async () => {
    const publicado = await guardar({ escalaId: escalaPublicada, titulo: 'Publicada antes das prévias' }, '2026-12-11T08:00:00Z');
    for (let i = 0; i < 120; i++) await guardar({ previa: true, titulo: `Prévia ${i}` }, new Date(Date.UTC(2026, 11, 11, 9, i)).toISOString());
    const daB_ = (await historicoDaUnidade(api.banco, daB.usuarioId, secao())).map((d) => d.id);
    expect(daB_).toContain(publicado);
    // quem as vê continua com os 20 mais novos (as prévias)
    const doGerador = await historicoDaUnidade(api.banco, gerador.usuarioId, secao());
    expect(doGerador).toHaveLength(20);
    expect(doGerador[0]!.titulo).toBe('Prévia 119');
  });
});
