import { somarMeses } from 'contratos';
import type { Consulta } from '../src/banco/banco.ts';
import { podeVerEscala } from '../src/escala/visibilidade.ts';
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

  it('a prévia da escala da 1ª SB não aparece para a conta da 2ª SB, a irmã, que não a abre; o efetivo do dia que a leva, a publicada e o efetivo do dia sem prévia, sim (6.229; decisão de 16/12/2026)', async () => {
    const previa = await guardar({ previa: true, titulo: 'Escala ordinária (prévia)' }, '2026-12-03T10:00:00Z');
    const doDia = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: `${mes}-09`, previa: true, titulo: 'Efetivo do dia · 1ª SB (prévia)' }, '2026-12-04T10:00:00Z');
    const publicada = await guardar({ escalaId: escalaPublicada, titulo: 'Escala ordinária (publicada)' }, '2026-12-05T10:00:00Z');
    const semPrevia = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: `${mes}-10`, titulo: 'Efetivo do dia · 1ª SB (sem prévia)' }, '2026-12-04T11:00:00Z');
    const deB = (await historicoDaUnidade(api.banco, daB.usuarioId, secao())).map((d) => d.id);
    expect(deB).toContain(publicada);
    expect(deB).not.toContain(previa);
    expect(deB).toContain(doDia);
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

// revisão final (I4): a busca da tela inicial confere a escala de cada documento; num lote de 100, o número de consultas não cresce com os documentos (os estados vêm de uma consulta só, e a
// visibilidade de cada mês é calculada uma vez). As respostas são as de `podeVerEscala` documento a documento.
describe('a busca da inicial faz um número fixo de consultas', () => {
  const contando = () => {
    const c = { n: 0, query: ((...a: Parameters<Consulta['query']>) => (c.n++, api.banco.query(...a))) as Consulta['query'] } as unknown as Consulta & { n: number };
    return c;
  };
  let filha: string;
  let doFilha: Pessoa;
  const escalas: Record<string, string> = {};
  const meses = [mes, somarMeses(mes, 1)];
  const ESTADOS: Record<string, [string | null, string | null]> = { A: ['previa', 'previa'], B: ['publicada', 'publicada'], C: [null, 'previa'], D: ['retificada', 'previa'], E: ['previa', null] };
  async function guardarNaFilha(escalaId: string | null, referencia: string, previas: { escalaId: string; mes: string; oficiais: boolean }[], em: number) {
    return (
      await guardarDocumento(api.banco, {
        documento: escalaId ? 'escala_publicada' : 'efetivo_dia', unidadeId: filha, escalaId, referencia, previa: previas.length > 0, titulo: `Doc ${em}`, pdf: PDF, geradoPor: gerador.usuarioId, previas, geradoEm: new Date(Date.UTC(2026, 11, 20, 8, 0, em)),
      })
    ).id;
  }
  /** O que a regra por documento (podeVerEscala, um a um) diz que a conta abre. */
  async function esperados(usuarioId: string, ids: { id: string; escalaId: string | null; referencia: string; previas: { escalaId: string; mes: string }[] }[]) {
    const abertos: string[] = [];
    for (const d of ids) {
      // o do dia abre para toda conta, com a prévia que leva (RN-118, decisão de 16/12/2026); o da escala, para quem abre a escala
      const confere = d.escalaId ? [[d.escalaId, d.referencia.slice(0, 7)] as const] : [];
      let ok = true;
      for (const [e, m] of confere) ok &&= await podeVerEscala(api.banco, usuarioId, e, m, filha);
      if (ok) abertos.push(d.id);
    }
    return abertos;
  }

  beforeAll(async () => {
    filha = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'Filha', nome: 'Unidade abaixo da 1ª SB', mae_id: secao(), desde: '2026-11-01' });
    for (const nome of Object.keys(ESTADOS)) {
      escalas[nome] = await inserir(api.banco, 'escala', { unidade_id: filha, nome: `Escala ${nome}`, titulo: `Escala ${nome}`, militares_doc: 'todos', dias_doc: 'todos' });
      for (const [i, estado] of ESTADOS[nome]!.entries()) if (estado) await api.banco.query('insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, $3, false)', [escalas[nome], `${meses[i]}-01`, estado]);
    }
    doFilha = await entrarComo(api, { matricula: '100983-3', nome: 'DAFILHA' });
    await lotar(doFilha, filha);
  });

  /** n documentos, variados: da escala (cada escala e mês) e do dia (com as prévias de escalas e meses variados). */
  async function guardarVarios(n: number) {
    const docs: { id: string; escalaId: string | null; referencia: string; previas: { escalaId: string; mes: string }[] }[] = [];
    const nomes = Object.keys(ESTADOS);
    for (let i = 0; i < n; i++) {
      if (i % 4 === 3) {
        const previas = [{ escalaId: escalas[nomes[i % 5]!]!, mes: meses[i % 2]!, oficiais: false }, { escalaId: escalas[nomes[(i + 1) % 5]!]!, mes: meses[(i + 1) % 2]!, oficiais: i % 3 === 0 }];
        docs.push({ id: await guardarNaFilha(null, `${meses[i % 2]}-15`, previas, i), escalaId: null, referencia: `${meses[i % 2]}-15`, previas });
      } else {
        const e = escalas[nomes[i % 5]!]!;
        docs.push({ id: await guardarNaFilha(e, `${meses[i % 2]}-01`, [], i), escalaId: e, referencia: `${meses[i % 2]}-01`, previas: [] });
      }
    }
    return docs;
  }

  it('99 documentos de escalas e meses variados fazem as mesmas consultas que 20, e as respostas são as da regra documento a documento', async () => {
    const docs = await guardarVarios(99);
    for (const quem of [doFilha, daB, gerador]) {
      const todos = await esperados(quem.usuarioId, docs.slice().reverse());
      const c = contando();
      const lista = await historicoDaUnidade(c, quem.usuarioId, filha);
      expect(lista.map((d) => d.id)).toEqual(todos.slice(0, 20));
      // 2 (os documentos e os estados de todos os pares) mais a visibilidade de cada um dos 2 meses; eram 64 só para a conta da unidade, uma por documento
      expect(c.n).toBeLessThanOrEqual(20);
    }
    // as consultas não crescem com os documentos: os mesmos pares, 99 ou 20 documentos
    const grande = contando();
    await historicoDaUnidade(grande, daB.usuarioId, filha);
    await api.banco.query('delete from documento_gerado where unidade_id = $1 and gerado_em < $2', [filha, new Date(Date.UTC(2026, 11, 20, 8, 1, 20))]);
    const pequeno = contando();
    await historicoDaUnidade(pequeno, daB.usuarioId, filha);
    expect(grande.n).toBe(pequeno.n);
  });
});
