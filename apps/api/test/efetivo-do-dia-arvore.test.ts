// 6.255: o Efetivo do dia com as unidades de baixo: a árvore (uma consulta para todas) e o PDF de várias unidades num arquivo só. Cenário fictício, sem sigla de verdade no código: a DivOp (a unidade de
// cima) com a "SB Alfa" (2 guarnições; dentro dela a "Seç Alfa 1", com 1), a "SB Bravo" (nada no dia), a "SB Charlie" (1 guarnição, de uma escala em prévia) e a "SB Delta" (extinta).
import type { ArvoreDoEfetivo, DocumentoNoHistorico } from 'contratos';
import { PDFDocument } from 'pdf-lib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import type { Consulta } from '../src/banco/banco.ts';
import { documentoDaArvore } from '../src/documentos/efetivo-do-dia.ts';
import { documentosDoDia } from '../src/documentos/historico.ts';
import { arvoreDoEfetivo } from '../src/escala/efetivo-da-corporacao.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-17');
const MES = '2026-12';
const DIA = `${MES}-20`;
let api: ApiDeTeste;
let divOp: string;
let sd: string;
const unidade: Record<string, string> = {};
let seq = 0;

/** Uma unidade com `n` guarnições escaladas no dia (uma militar em cada), numa escala em `estado`. */
async function criarUnidade(sigla: string, mae: string, n: number, estado: 'publicada' | 'previa' = 'publicada', extra: { ate?: string } = {}) {
  unidade[sigla] = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla, nome: `${sigla} de teste`, mae_id: mae, desde: '2026-01-01', ...(extra.ate ? { ate: extra.ate } : {}) });
  if (!n) return;
  const u = unidade[sigla]!;
  const funcao = await inserir(api.banco, 'funcao', { unidade_id: u, nome: 'Chefe' });
  const servico = await inserir(api.banco, 'servico', { unidade_id: u, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  const escala = await inserir(api.banco, 'escala', { unidade_id: u, nome: `Ordinário ${sigla}`, titulo: `Ordinário ${sigla}`, militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: servico, ordem: 1 }, 'escala_id');
  await api.banco.query('insert into escala_estado (escala_id, mes, estado) values ($1, $2::date, $3)', [escala, `${MES}-01`, estado]);
  for (let i = 1; i <= n; i++) {
    seq++;
    const guarnicao = await inserir(api.banco, 'guarnicao', { unidade_id: u, nome: `Guarnição ${sigla} ${i}` });
    const versao = await inserir(api.banco, 'guarnicao_versao', { guarnicao_id: guarnicao, vigencia_desde: `${MES}-01`, ativa: true, prioridade: i });
    await inserir(api.banco, 'composicao', { guarnicao_versao_id: versao, funcao_id: funcao, minimo: 1, maximo: 1 });
    const militar = await inserir(api.banco, 'militar', { matricula: `${String(111000 + seq)}-${seq % 10}`, posto_grad_id: sd, nome_guerra: `FIC${seq}`, de_teste: true });
    await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: u, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
    await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: escala, servico_id: servico, turno_id: turno, data: DIA, guarnicao_id: guarnicao, funcao_id: funcao, origem: 'manual' });
  }
}

const arvoreDe = async (quem: 'admin' | 'semPapel', u = divOp): Promise<ArvoreDoEfetivo> => {
  const r = await api.pedir(quem, 'GET', `/api/visualizacao/unidades/${u}/efetivo/${DIA}/arvore`);
  expect(r.status).toBe(200);
  return r.json();
};
const siglas = (a: Pick<ArvoreDoEfetivo, 'unidades'>) => a.unidades.map((u) => `${u.sigla}:${u.guarnicoes}`);
const pdfDe = async (corpo: unknown) => {
  const r = await api.pedir('admin', 'POST', '/api/visualizacao/documentos', corpo);
  return { r, doc: r.status === 201 ? ((await r.json()) as DocumentoNoHistorico) : null };
};
const paginasDe = async (id: string) => (await PDFDocument.load(new Uint8Array(await (await api.pedir('admin', 'GET', `/api/visualizacao/documentos/${id}/pdf`)).arrayBuffer()))).getPageCount();

beforeAll(async () => {
  api = await montarApi();
  divOp = (await divisoesDoGb(api)).divOp;
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  await criarUnidade('SB Alfa', divOp, 2);
  await criarUnidade('Seç Alfa 1', unidade['SB Alfa']!, 1);
  await criarUnidade('SB Bravo', divOp, 0);
  await criarUnidade('SB Charlie', divOp, 1, 'previa');
  await criarUnidade('SB Delta', divOp, 1, 'publicada', { ate: '2026-06-30' });
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('a árvore do Efetivo do dia (6.255)', () => {
  it('traz as unidades de baixo na ordem da árvore (a mãe antes das filhas), com as guarnições do dia de cada uma; a extinta não vem', async () => {
    const a = await arvoreDe('admin');
    expect(siglas(a)).toEqual(['SB Alfa:2', 'Seç Alfa 1:1', 'SB Bravo:0', 'SB Charlie:1']);
    expect(a.unidades.map((u) => u.maeId)).toEqual([divOp, unidade['SB Alfa'], divOp, divOp]);
    expect(a.unidades.map((u) => u.id)).toEqual([unidade['SB Alfa'], unidade['Seç Alfa 1'], unidade['SB Bravo'], unidade['SB Charlie']]);
  });

  it('a própria unidade conta as guarnições dela (o PDF só leva a de cima se tem guarnição); a conta que confecciona pode gerar o PDF, a outra não', async () => {
    expect((await arvoreDe('admin')).proprias).toBe(0);
    expect((await arvoreDe('admin', unidade['SB Alfa']!)).proprias).toBe(2);
    expect((await arvoreDe('admin')).podeGerarPdf).toBe(true);
    expect((await arvoreDe('semPapel')).podeGerarPdf).toBe(false);
    // sem unidades de baixo, não há o que marcar: nada de PDF de várias
    expect((await arvoreDe('admin', unidade['Seç Alfa 1']!)).podeGerarPdf).toBe(false);
  });

  it('a unidade sem nada embaixo devolve a árvore vazia; a unidade que não existe dá 404; o dia inválido, 400', async () => {
    expect((await arvoreDe('admin', unidade['SB Bravo'])).unidades).toEqual([]);
    expect((await api.pedir('admin', 'GET', `/api/visualizacao/unidades/00000000-0000-4000-8000-000000000000/efetivo/${DIA}/arvore`)).status).toBe(404);
    expect((await api.pedir('admin', 'GET', `/api/visualizacao/unidades/${divOp}/efetivo/ontem/arvore`)).status).toBe(400);
  });

  it('a prévia segue a regra de hoje: quem não a vê conta a SB Charlie sem guarnição; a publicada, toda conta vê', async () => {
    expect(siglas(await arvoreDe('semPapel'))).toEqual(['SB Alfa:2', 'Seç Alfa 1:1', 'SB Bravo:0', 'SB Charlie:0']);
  });

  it('só as unidades de baixo da pedida: a árvore da SB Alfa tem a Seç Alfa 1 e mais nada', async () => {
    expect(siglas(await arvoreDe('admin', unidade['SB Alfa']!))).toEqual(['Seç Alfa 1:1']);
  });

  it('o número de consultas não cresce com o número de unidades: com 12 unidades a mais, são as mesmas', async () => {
    const antes = await noPedido(() => arvoreDoEfetivo(api.banco, api.usuarios.semPapel, divOp, DIA));
    for (let i = 1; i <= 12; i++) await criarUnidade(`SB Extra ${i}`, i % 2 ? divOp : unidade['SB Alfa']!, 1);
    const depois = await noPedido(() => arvoreDoEfetivo(api.banco, api.usuarios.semPapel, divOp, DIA));
    // quem lê por nível a unidade de cima lê as de baixo: a prévia dele também não custa por unidade (6.255, achado da revisão)
    const adminAntes = await noPedido(() => arvoreDoEfetivo(api.banco, api.usuarios.admin, divOp, DIA));
    for (let i = 1; i <= 6; i++) await criarUnidade(`SB Previa ${i}`, divOp, 1, 'previa');
    const adminDepois = await noPedido(() => arvoreDoEfetivo(api.banco, api.usuarios.admin, divOp, DIA));
    expect(adminDepois.resultado.unidades).toHaveLength(adminAntes.resultado.unidades.length + 6);
    expect(adminDepois.medida.consultas).toBe(adminAntes.medida.consultas);
    expect(depois.resultado.unidades).toHaveLength(antes.resultado.unidades.length + 12);
    expect(depois.medida.consultas).toBe(antes.medida.consultas);
    expect(antes.medida.consultas).toBeLessThanOrEqual(10);
    // a medida: duas consultas (as unidades e as guarnições do dia) mais as da regra de visibilidade da prévia (a conta sem nível as gasta uma vez, qualquer que seja o número de unidades); a publicada não gasta nenhuma
    expect(depois.medida.linhas).toBeLessThanOrEqual(80);
  });
});

describe('o PDF de várias unidades num arquivo só (6.255)', () => {
  it('junta as unidades marcadas, cada uma numa página nova, na ordem pedida, com um registro só na unidade de cima', async () => {
    const sozinha = async (sigla: string) => (await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: unidade[sigla], dia: DIA })).doc!;
    const alfa = await paginasDe((await sozinha('SB Alfa')).id);
    const filha = await paginasDe((await sozinha('Seç Alfa 1')).id);
    expect(alfa).toBeGreaterThanOrEqual(1);
    const { r, doc } = await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: divOp, dia: DIA, unidades: [unidade['SB Alfa'], unidade['Seç Alfa 1']] });
    expect(r.status).toBe(201);
    expect(doc!.titulo).toBe('Efetivo do dia · DivOp (2 unidades)');
    expect(doc!.referencia).toBe(DIA);
    // as páginas das duas, na ordem (cada unidade começa a sua)
    expect(await paginasDe(doc!.id)).toBe(alfa + filha);
    // a ordem pedida vale: o inverso dá o mesmo número de páginas, em outra ordem, e o título é o mesmo
    const invertido = await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: divOp, dia: DIA, unidades: [unidade['Seç Alfa 1'], unidade['SB Alfa']] });
    expect(await paginasDe(invertido.doc!.id)).toBe(alfa + filha);
  });

  it('a unidade sem nada aberto para a conta fica de fora (a SB Bravo não tem guarnição), e com todas vazias o dia é "sem nada"', async () => {
    const um = await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: divOp, dia: DIA, unidades: [unidade['SB Bravo'], unidade['SB Alfa']] });
    expect(um.r.status).toBe(201);
    expect(um.doc!.titulo).toBe('Efetivo do dia · DivOp (1 unidade)');
    const nada = await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: divOp, dia: DIA, unidades: [unidade['SB Bravo']] });
    expect(nada.r.status).toBe(400);
  });

  it('a prévia de uma unidade marca o PDF como prévia; a regra de hoje vale (quem gera é quem confecciona)', async () => {
    const { doc } = await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: divOp, dia: DIA, unidades: [unidade['SB Alfa'], unidade['SB Charlie']] });
    expect(doc!.previa).toBe(true);
    const publicada = await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: divOp, dia: DIA, unidades: [unidade['SB Alfa']] });
    expect(publicada.doc!.previa).toBe(false);
    // quem não confecciona recebe 403, como no PDF de uma unidade
    const r = await api.pedir('semPapel', 'POST', '/api/visualizacao/documentos', { tipo: 'efetivo_do_dia', unidadeId: divOp, dia: DIA, unidades: [unidade['SB Alfa']] });
    expect(r.status).toBe(403);
  });

  it('mais de 30 unidades dá 400 com a frase do limite; uma unidade fora da árvore da pedida, 400', async () => {
    const trinta = Array.from({ length: 31 }, (_, i) => `00000000-0000-4000-8000-${String(i + 100).padStart(12, '0')}`);
    const r = await api.pedir('admin', 'POST', '/api/visualizacao/documentos', { tipo: 'efetivo_do_dia', unidadeId: divOp, dia: DIA, unidades: trinta });
    expect(r.status).toBe(400);
    expect(JSON.stringify(await r.json())).toContain('Marque até 30 unidades para gerar o PDF.');
    const fora = await api.pedir('admin', 'POST', '/api/visualizacao/documentos', { tipo: 'efetivo_do_dia', unidadeId: unidade['SB Alfa'], dia: DIA, unidades: [unidade['SB Charlie']] });
    expect(fora.status).toBe(400);
  });

  it('sem `unidades`, o pedido é o de sempre (uma unidade, o título dela)', async () => {
    const { doc } = await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: unidade['SB Alfa'], dia: DIA });
    expect(doc!.titulo).toBe('Efetivo do dia · SB Alfa');
  });

  it('as unidades são montadas uma de cada vez e o que é de todas é lido uma vez: nunca duas consultas ao mesmo tempo, e o teto de consultas para duas unidades', async () => {
    let correndo = 0;
    let maximo = 0;
    const vigiado: Consulta = {
      query: async (...args: Parameters<Consulta['query']>) => {
        correndo++;
        maximo = Math.max(maximo, correndo);
        try {
          return await (api.banco.query as (...a: unknown[]) => Promise<never>)(...args);
        } finally {
          correndo--;
        }
      },
    } as unknown as Consulta;
    const m = await noPedido(() => documentoDaArvore(vigiado, api.usuarios.admin, divOp, [unidade['SB Alfa']!, unidade['Seç Alfa 1']!], DIA));
    expect(m.resultado).not.toBe('vazio');
    expect(maximo).toBe(1);
    const sozinha = await noPedido(() => documentoDaArvore(api.banco, api.usuarios.admin, divOp, [unidade['SB Alfa']!], DIA));
    // 6.255, a medida neste cenário: uma unidade, 16 consultas, 34 linhas e 1.663 bytes; duas, 29 consultas, 55 linhas e 2.640 bytes (quem gerou é lido uma vez: a segunda unidade custa 13, e não 16)
    expect(sozinha.medida.consultas).toBeLessThanOrEqual(16);
    expect(m.medida.consultas).toBeLessThanOrEqual(29);
    expect(m.medida.linhas).toBeLessThanOrEqual(60);
    expect(m.medida.bytesLidos).toBeLessThanOrEqual(3_000);
  });
});

describe('o PDF de várias unidades fica "Desatualizado" pela árvore inteira (6.257)', () => {
  /** Uma alocação a mais, no dia, numa unidade: a mudança que o PDF não viu. */
  async function mudar(sigla: string) {
    // o relógio do teste é fixo (e o do banco o segue): um minuto depois do PDF, para a mudança ser depois dele
    vi.setSystemTime(new Date(Date.now() + 60_000));
    const u = unidade[sigla]!;
    const { rows } = await api.banco.query<{ escala_id: string; servico_id: string; turno_id: string; guarnicao_id: string; funcao_id: string }>(
      'select escala_id, servico_id, turno_id, guarnicao_id, funcao_id from alocacao where unidade_id = $1 and data = $2::date limit 1',
      [u, DIA],
    );
    seq++;
    const militar = await inserir(api.banco, 'militar', { matricula: `${String(112000 + seq)}-${seq % 10}`, posto_grad_id: sd, nome_guerra: `NOVO${seq}`, de_teste: true });
    await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: u, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
    await inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: rows[0]!.escala_id, servico_id: rows[0]!.servico_id, turno_id: rows[0]!.turno_id, data: DIA, guarnicao_id: rows[0]!.guarnicao_id, funcao_id: rows[0]!.funcao_id, origem: 'manual' });
  }
  const lista = (u: string) => documentosDoDia(api.banco, { unidadeId: unidade[u]!, dia: DIA });
  const marcado = async (u: string, id: string) => (await lista(u)).find((d) => d.id === id)!.desatualizado;

  it('uma unidade de baixo muda depois: o PDF de várias unidades fica desatualizado, e o de uma só (da própria unidade de cima) não, quando a mudança é só de dentro dela', async () => {
    const sozinho = (await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: unidade['SB Alfa'], dia: DIA })).doc!;
    const varios = (await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: unidade['SB Alfa'], dia: DIA, unidades: [unidade['SB Alfa'], unidade['Seç Alfa 1']] })).doc!;
    expect(await marcado('SB Alfa', varios.id)).toBe(false);
    expect(await marcado('SB Alfa', sozinho.id)).toBe(false);
    await mudar('Seç Alfa 1');
    expect(await marcado('SB Alfa', varios.id)).toBe(true);
    // o de uma unidade só segue a regra de hoje: olha só a SB Alfa, e a mudança foi na seção de dentro
    expect(await marcado('SB Alfa', sozinho.id)).toBe(false);
    expect(sozinho.titulo).toBe('Efetivo do dia · SB Alfa');
  });

  it('uma unidade de outro ramo muda: o PDF de várias não marca; a mudança na própria unidade de cima marca', async () => {
    const varios = (await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: unidade['SB Alfa'], dia: DIA, unidades: [unidade['SB Alfa'], unidade['Seç Alfa 1']] })).doc!;
    await mudar('SB Charlie');
    expect(await marcado('SB Alfa', varios.id)).toBe(false);
    await mudar('SB Alfa');
    expect(await marcado('SB Alfa', varios.id)).toBe(true);
  });

  it('o PDF de uma unidade só do alto (a DivOp não gera sozinha, mas a unidade que tem as próprias guarnições): igual a hoje', async () => {
    const sozinho = (await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: unidade['Seç Alfa 1'], dia: DIA })).doc!;
    await mudar('SB Charlie');
    expect(await marcado('Seç Alfa 1', sozinho.id)).toBe(false);
    await mudar('Seç Alfa 1');
    expect(await marcado('Seç Alfa 1', sozinho.id)).toBe(true);
  });

  it('a lista continua com poucas consultas: 2 para os PDFs de uma unidade e 3 quando há de várias (uma a mais para a subárvore), qualquer que seja o número de PDFs', async () => {
    const umaSo = await noPedido(() => documentosDoDia(api.banco, { unidadeId: unidade['Seç Alfa 1']!, dia: DIA }));
    expect(umaSo.medida.consultas).toBe(2);
    for (let i = 0; i < 3; i++) await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: unidade['SB Alfa'], dia: DIA, unidades: [unidade['SB Alfa'], unidade['Seç Alfa 1']] });
    const poucas = await noPedido(() => documentosDoDia(api.banco, { unidadeId: unidade['SB Alfa']!, dia: DIA }));
    for (let i = 0; i < 4; i++) await pdfDe({ tipo: 'efetivo_do_dia', unidadeId: unidade['SB Alfa'], dia: DIA, unidades: [unidade['SB Alfa'], unidade['Seç Alfa 1']] });
    const muitas = await noPedido(() => documentosDoDia(api.banco, { unidadeId: unidade['SB Alfa']!, dia: DIA }));
    expect(muitas.resultado.length).toBeGreaterThan(poucas.resultado.length);
    expect(muitas.medida.consultas).toBe(poucas.medida.consultas);
    // a medida: a lista só com PDFs de uma unidade lê 2 consultas; com PDFs de várias, 3 (as de uma unidade e as de várias, cada uma com a sua conferência), com ou sem mais PDFs
    expect(poucas.medida.consultas).toBe(3);
  });
});
