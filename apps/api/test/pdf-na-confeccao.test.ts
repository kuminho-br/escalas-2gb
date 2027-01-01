import { somarMeses, type DocumentoNoHistorico } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { consultaDaUltimaMudanca, documentosDaEscala, documentosDoDia, guardarDocumento } from '../src/documentos/historico.ts';
import { gravarMetaDoDia } from '../src/efetivo/meta.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.229: o PDF é gerado na Confecção (só por quem confecciona), a Visualização lista os PDFs da escala e do mês ou do dia, e o que ficou para trás leva "Desatualizado".
// Cenário fictício: na 1ª SB, a escala Ordinária (publicada) e a JES (prévia); a 2ª SB é a irmã; a "Filha" é uma unidade abaixo da 1ª SB. Contas: o auxiliar da 1ª SB (`escalante`),
// um militar comum lotado na 1ª SB e outro na 2ª SB, o auxiliar da 2ª SB e um oficial que só consulta (a camada "oficial" vê a escala em montagem, sem nível de acesso).
let api: ApiDeTeste;
let outraSecao: string;
let filha: string;
let ordinaria: string;
let jes: string;
let daA: Pessoa;
let daB: Pessoa;
let escalanteB: Pessoa;
let soConsulta: Pessoa;
const militar: Record<string, string> = {};
let abt = '';
let chefe = '';
const servico: Record<string, { id: string; turno: string }> = {};
const mes = somarMeses(hojeRecife().slice(0, 7), 1);
const outroMes = somarMeses(mes, 1);
const dia = (n: number, m = mes) => `${m}-${String(n).padStart(2, '0')}`;
const secao = () => api.ids.secao;
const PDF = new Uint8Array([37, 80, 68, 70]);
const esperar = (ms = 25) => new Promise((r) => setTimeout(r, ms));
const gerarPor = (quem: Pessoa | 'escalante', corpo: unknown) => (quem === 'escalante' ? api.pedir('escalante', 'POST', '/api/visualizacao/documentos', corpo) : quem.pedir('POST', '/api/visualizacao/documentos', corpo));
const dosPdfs = async (quem: Pessoa, consulta: string) => quem.pedir('GET', `/api/visualizacao/documentos?${consulta}`);

async function lotado(nome: string, unidade = secao()) {
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const n = Object.keys(militar).length + 1;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `11${String(5200 + n).padStart(4, '0')}-${n % 10}`, posto_grad_id: posto, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
async function conta(matricula: string, nome: string, lotacao: string, nivel?: { papel: string; unidadeId: string }, posto?: string): Promise<Pessoa> {
  const p = await entrarComo(api, { matricula, nome, ...(nivel ? { nivel } : {}), ...(posto ? { posto } : {}) });
  await api.banco.query('update militar set de_teste = true where id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: lotacao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  return p;
}
/** Uma escala nova da 1ª SB com o serviço dela, publicada no mês (ou no estado dado). */
async function escalaNova(nome: string, s = 'Pronto', estado: string | null = 'publicada', unidade = secao()) {
  const id = await inserir(api.banco, 'escala', { unidade_id: unidade, nome, titulo: `Escala ${nome}`, militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(api.banco, 'escala_servico', { escala_id: id, servico_id: servico[s]!.id, ordem: 1 }, 'escala_id');
  if (estado) await api.banco.query('insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, $3, false)', [id, `${mes}-01`, estado]);
  return id;
}
const alocar = (nome: string, escala: string, data: string, s = 'Pronto', extra: Record<string, unknown> = {}) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico[s]!.id, turno_id: servico[s]!.turno, data, origem: 'manual', modelo_id: abt, funcao_id: chefe, ...extra });
const afastar = async (nome: string, inicio: string, fim: string) =>
  inserir(api.banco, 'afastamento', { militar_id: militar[nome]!, tipo_afastamento_id: (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id, inicio, fim });
/** Guarda um PDF da escala (ou do dia) à hora dada: a lista é de quem fica depois dela. */
async function guardar(d: Partial<Parameters<typeof guardarDocumento>[1]>, em = new Date()) {
  const r = await guardarDocumento(api.banco, {
    documento: 'escala_publicada', unidadeId: secao(), escalaId: ordinaria, referencia: `${mes}-01`, previa: false, titulo: 'Escala', pdf: PDF, geradoPor: api.usuarios.escalante, previas: [], geradoEm: em, ...d,
  });
  return r.id;
}
/** Tira a foto da escala: espera, guarda o PDF com a hora de agora e espera de novo, para que a mudança que vier depois seja de verdade depois. */
async function fotografar(escala: string, m = mes) {
  await esperar();
  const id = await guardar({ escalaId: escala, referencia: `${m}-01` });
  await esperar();
  return id;
}
const listaDaEscala = (escala: string, m = mes) => documentosDaEscala(api.banco, { escalaId: escala, unidadeId: secao(), mes: m });
const marcado = async (escala: string, id: string, m = mes) => (await listaDaEscala(escala, m)).find((d) => d.id === id)!.desatualizado;

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  filha = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'Filha', nome: 'Unidade abaixo da 1ª SB', mae_id: secao(), desde: '2026-11-01' });
  for (const [nome, tipo, cor] of [['Pronto', 'ordinario', '#2F8F5B'], ['JES', 'pjes', '#6E56A8']] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: secao(), nome, tipo, cor });
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' }) };
  }
  for (const n of ['ROCHA', 'SOUSA', 'LIMA', 'MARTINS', 'NUNES']) await lotado(n);
  chefe = await inserir(api.banco, 'funcao', { unidade_id: secao(), nome: 'Chefe' });
  const g = await api.pedir('escalante', 'POST', `/api/unidades/${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: mes, versao: { viatura: 'ABT 01', tipoViatura: 'Auto bomba tanque', prioridade: 1, ativa: true, composicao: [{ funcaoId: chefe, minimo: 1, maximo: 1, cnhExigida: null }] },
  });
  abt = ((await g.json()) as { id: string }).id;
  ordinaria = await escalaNova('Ordinária');
  jes = await escalaNova('JES', 'JES', 'previa');
  for (const e of [ordinaria, jes]) {
    const v = await inserir(api.banco, 'escala_vinculo_versao', { escala_id: e, vigencia_desde: `${mes}-01` });
    await inserir(api.banco, 'escala_modelo_guarnicao', { versao_id: v, modelo_id: abt, inicio: '08:00', fim: '20:00' });
  }
  await alocar('ROCHA', ordinaria, dia(3));
  await alocar('SOUSA', jes, dia(20), 'JES');
  daA = await conta('110981-1', 'DAPRIMEIRA', secao());
  daB = await conta('110982-2', 'DASEGUNDA', outraSecao);
  escalanteB = await conta('110983-3', 'AUXILIARB', outraSecao, { papel: 'escalante', unidadeId: outraSecao });
  // só consulta: oficial lotado na 1ª SB, sem nível de acesso, que vê a escala em montagem pela camada "oficial"
  const quadro = (await api.banco.query<{ id: string }>("select id from quadro where sigla = 'QOC'")).rows[0]!.id;
  soConsulta = await conta('110984-4', 'SOCONSULTA', secao(), undefined, 'CAP');
  await api.banco.query('update rastreio set quadro_id = $2 where militar_id = $1', [soConsulta.militarId, quadro]);
  await api.banco.query("update visao_bloco set ve = true where bloco = 'escala_em_montagem' and camada = 'oficial'");
});
afterAll(async () => {
  await api.fechar();
});

describe('quem gera o PDF: só quem confecciona', () => {
  it('o auxiliar da 1ª SB gera a escala do mês (201) e o efetivo do dia (201)', async () => {
    expect((await gerarPor('escalante', { tipo: 'escala_do_mes', escalaId: ordinaria, mes })).status).toBe(201);
    expect((await gerarPor('escalante', { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(3) })).status).toBe(201);
  });

  it('o militar comum e quem só consulta recebem 403 com a frase, na escala e no dia', async () => {
    for (const quem of [daA, soConsulta]) {
      for (const corpo of [{ tipo: 'escala_do_mes', escalaId: ordinaria, mes }, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(3) }]) {
        const r = await gerarPor(quem, corpo);
        expect(r.status).toBe(403);
        expect(await r.json()).toEqual({ erro: 'Só quem confecciona a escala gera o PDF.' });
      }
    }
  });

  it('o auxiliar de outra unidade também recebe 403 (o nível de acesso é o da unidade da escala)', async () => {
    expect((await gerarPor(escalanteB, { tipo: 'escala_do_mes', escalaId: ordinaria, mes })).status).toBe(403);
    expect((await gerarPor(escalanteB, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(3) })).status).toBe(403);
  });

  it('a recusa não guarda documento', async () => {
    const antes = Number((await api.banco.query<{ n: string }>('select count(*) as n from documento_gerado')).rows[0]!.n);
    await gerarPor(daA, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
    await gerarPor(soConsulta, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(3) });
    expect(Number((await api.banco.query<{ n: string }>('select count(*) as n from documento_gerado')).rows[0]!.n)).toBe(antes);
  });

  it('a escala ou a unidade que não existe segue 404, e o pedido inválido, 400', async () => {
    expect((await gerarPor('escalante', { tipo: 'escala_do_mes', escalaId: '00000000-0000-4000-8000-000000000000', mes })).status).toBe(404);
    expect((await gerarPor('escalante', { tipo: 'efetivo_do_dia', unidadeId: '00000000-0000-4000-8000-000000000000', dia: dia(3) })).status).toBe(404);
    expect((await gerarPor('escalante', { tipo: 'escala_do_mes', escalaId: 'nao-e-id', mes })).status).toBe(400);
  });
});

describe('quem vê a lista e abre o PDF (a foto do que o gerador via, inclusive a prévia)', () => {
  let daPrevia: DocumentoNoHistorico;
  let doDiaComPrevia: DocumentoNoHistorico;
  beforeAll(async () => {
    daPrevia = (await (await gerarPor('escalante', { tipo: 'escala_do_mes', escalaId: jes, mes })).json()) as DocumentoNoHistorico;
    doDiaComPrevia = (await (await gerarPor('escalante', { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(20) })).json()) as DocumentoNoHistorico;
  });

  it('o PDF gerado já nasce sem "desatualizado"', () => {
    expect(daPrevia).toMatchObject({ previa: true, desatualizado: false });
  });

  it('o militar comum da 1ª SB, que abre a prévia da escala, vê o PDF com prévia na lista e o abre', async () => {
    const lista = await dosPdfs(daA, `escala=${jes}&mes=${mes}`);
    expect(lista.status).toBe(200);
    expect(((await lista.json()) as DocumentoNoHistorico[]).map((d) => d.id)).toContain(daPrevia.id);
    const pdf = await daA.pedir('GET', `/api/visualizacao/documentos/${daPrevia.id}/pdf`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('Content-Type')).toBe('application/pdf');
  });

  it('o militar de outra unidade, que não abre aquela escala, recebe 404 na lista e no PDF', async () => {
    expect((await dosPdfs(daB, `escala=${jes}&mes=${mes}`)).status).toBe(404);
    expect((await daB.pedir('GET', `/api/visualizacao/documentos/${daPrevia.id}/pdf`)).status).toBe(404);
  });

  it('quem só consulta vê a lista da escala em prévia; a da publicada é de toda conta', async () => {
    expect((await dosPdfs(soConsulta, `escala=${jes}&mes=${mes}`)).status).toBe(200);
    expect((await dosPdfs(daB, `escala=${ordinaria}&mes=${mes}`)).status).toBe(200);
  });

  // decisão do usuário de 16/12/2026: o PDF do dia é a foto pura e abre para toda conta que abre o Efetivo do dia, com a prévia dentro (o do mês segue a regra da escala)
  it('o efetivo do dia com a prévia da JES abre para toda conta: o lotado na 1ª SB, quem só consulta e a conta de outra unidade', async () => {
    expect(doDiaComPrevia.previa).toBe(true);
    for (const quem of [daA, soConsulta, daB]) {
      const lista = (await (await dosPdfs(quem, `unidade=${secao()}&dia=${dia(20)}`)).json()) as DocumentoNoHistorico[];
      expect(lista.map((d) => d.id)).toContain(doDiaComPrevia.id);
      expect((await quem.pedir('GET', `/api/visualizacao/documentos/${doDiaComPrevia.id}/pdf`)).status).toBe(200);
    }
  });

  it('o efetivo do dia com a prévia da escala dos oficiais abre para toda conta, o soldado lotado na 1ª SB e a de outra unidade inclusive', async () => {
    const oficiais = await inserir(api.banco, 'escala', { unidade_id: secao(), nome: 'Oficiais', titulo: 'Escala dos oficiais', militares_doc: 'escalados', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    await inserir(api.banco, 'escala_servico', { escala_id: oficiais, servico_id: servico.Pronto!.id, ordem: 1 }, 'escala_id');
    await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'previa', false)", [oficiais, `${mes}-01`]);
    await alocar('LIMA', oficiais, dia(22));
    const doc = (await (await gerarPor('escalante', { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(22) })).json()) as DocumentoNoHistorico;
    expect(doc.previa).toBe(true);
    const idsDa = async (quem: Pessoa) => ((await (await dosPdfs(quem, `unidade=${secao()}&dia=${dia(22)}`)).json()) as DocumentoNoHistorico[]).map((d) => d.id);
    // a busca da tela inicial segue a mesma regra
    const busca = async (quem: Pessoa) => ((await (await quem.pedir('GET', `/api/visualizacao/unidades/${secao()}/documentos`)).json()) as DocumentoNoHistorico[]).map((d) => d.id);
    for (const quem of [daA, soConsulta, daB]) {
      expect((await quem.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`)).status).toBe(200);
      expect(await idsDa(quem)).toContain(doc.id);
      expect(await busca(quem)).toContain(doc.id);
    }
  });

  // 16/12/2026: o gerador do PDF dos oficiais é o da Confecção; o do mês segue a regra da escala (a prévia dos oficiais só os oficiais abrem)
  it('a escala dos oficiais em prévia: quem confecciona gera o PDF do mês, e só os oficiais o abrem (o soldado lotado na 1ª SB recebe 404 na lista e no PDF)', async () => {
    const oficiais = await inserir(api.banco, 'escala', { unidade_id: secao(), nome: 'Oficiais do mês', titulo: 'Escala dos oficiais do mês', militares_doc: 'escalados', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    await inserir(api.banco, 'escala_servico', { escala_id: oficiais, servico_id: servico.Pronto!.id, ordem: 1 }, 'escala_id');
    await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'previa', false)", [oficiais, `${mes}-01`]);
    const r = await gerarPor('escalante', { tipo: 'escala_do_mes', escalaId: oficiais, mes });
    expect(r.status).toBe(201);
    const doc = (await r.json()) as DocumentoNoHistorico;
    expect(doc).toMatchObject({ previa: true, desatualizado: false });
    expect((await gerarPor(soConsulta, { tipo: 'escala_do_mes', escalaId: oficiais, mes })).status).toBe(403);
    expect((await dosPdfs(daA, `escala=${oficiais}&mes=${mes}`)).status).toBe(404);
    expect((await daA.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`)).status).toBe(404);
    expect((await soConsulta.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`)).status).toBe(200);
  });

  it('o efetivo do dia sem prévia abre para toda conta, a de outra unidade inclusive', async () => {
    const doc = (await (await gerarPor('escalante', { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(3) })).json()) as DocumentoNoHistorico;
    expect(doc.previa).toBe(false);
    for (const quem of [daA, daB]) {
      expect(((await (await dosPdfs(quem, `unidade=${secao()}&dia=${dia(3)}`)).json()) as DocumentoNoHistorico[]).map((d) => d.id)).toContain(doc.id);
      expect((await quem.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`)).status).toBe(200);
    }
  });

  it('a lista é só da escala e do mês, ou só do dia: o PDF de outra escala, de outro mês e de outro dia não entra', async () => {
    const doMes = (await (await dosPdfs(daA, `escala=${jes}&mes=${mes}`)).json()) as DocumentoNoHistorico[];
    expect(doMes.every((d) => d.tipo === 'escala_do_mes' && d.referencia === `${mes}-01`)).toBe(true);
    expect(doMes.map((d) => d.id)).not.toContain(doDiaComPrevia.id);
    const doDia = (await (await dosPdfs(daA, `unidade=${secao()}&dia=${dia(21)}`)).json()) as DocumentoNoHistorico[];
    expect(doDia).toEqual([]);
  });

  it('os parâmetros: sem escala e mês, nem unidade e dia, é 400; a escala ou a unidade que não existe, 404', async () => {
    expect((await dosPdfs(daA, '')).status).toBe(400);
    expect((await dosPdfs(daA, `escala=${jes}`)).status).toBe(400);
    expect((await dosPdfs(daA, `escala=${jes}&mes=2026-13`)).status).toBe(400);
    expect((await dosPdfs(daA, `unidade=${secao()}&dia=2026-02-31x`)).status).toBe(400);
    expect((await dosPdfs(daA, `escala=00000000-0000-4000-8000-000000000000&mes=${mes}`)).status).toBe(404);
    expect((await dosPdfs(daA, `unidade=00000000-0000-4000-8000-000000000000&dia=${dia(20)}`)).status).toBe(404);
  });
});

describe('"Desatualizado": a escala mudou depois do PDF', () => {
  it('uma alocação nova, mudada ou apagada depois do PDF marca; antes dele, não', async () => {
    const e = await escalaNova('Aloc');
    const a = await alocar('MARTINS', e, dia(4));
    const pdf = await fotografar(e);
    expect(await marcado(e, pdf)).toBe(false);
    await alocar('NUNES', e, dia(5));
    expect(await marcado(e, pdf)).toBe(true);
    const outro = await fotografar(e);
    expect(await marcado(e, outro)).toBe(false);
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [a, militar.LIMA]);
    expect(await marcado(e, outro)).toBe(true);
    const terceiro = await fotografar(e);
    await api.banco.query('delete from alocacao where id = $1', [a]);
    expect(await marcado(e, terceiro)).toBe(true);
  });

  // revisão final (M2): o id da escala em maiúsculas (a URL aceita) marca igual: a comparação é de uuid, não de texto
  it('o id da escala em maiúsculas marca como em minúsculas', async () => {
    const e = await escalaNova('Maiusculas');
    await alocar('SOUSA', e, dia(28));
    const pdf = await fotografar(e);
    const emMaiusculas = () => documentosDaEscala(api.banco, { escalaId: e.toUpperCase(), unidadeId: secao().toUpperCase(), mes });
    expect((await emMaiusculas()).find((d) => d.id === pdf)!.desatualizado).toBe(false);
    await alocar('ROCHA', e, dia(28));
    expect((await emMaiusculas()).find((d) => d.id === pdf)!.desatualizado).toBe(true);
  });

  it('a escala que passa de prévia a publicada depois do PDF fica desatualizada (Review Focus 3)', async () => {
    const e = await escalaNova('Previa', 'Pronto', 'previa');
    await alocar('MARTINS', e, dia(6));
    const pdf = await fotografar(e);
    expect(await marcado(e, pdf)).toBe(false);
    await api.banco.query("update escala_estado set estado = 'publicada' where escala_id = $1", [e]);
    expect(await marcado(e, pdf)).toBe(true);
  });

  it('a mudança em outra escala da mesma unidade não marca (Review Focus 4)', async () => {
    const e = await escalaNova('Uma');
    const outra = await escalaNova('Outra');
    await alocar('MARTINS', e, dia(7));
    const pdf = await fotografar(e);
    await alocar('NUNES', outra, dia(7));
    await api.banco.query("update escala_estado set estado = 'retificada' where escala_id = $1", [outra]);
    expect(await marcado(e, pdf)).toBe(false);
  });

  it('a mudança na mesma escala, em outro mês, não marca; a do próprio mês, sim', async () => {
    const e = await escalaNova('Meses');
    await alocar('MARTINS', e, dia(8));
    const pdf = await fotografar(e);
    await alocar('NUNES', e, dia(9, outroMes));
    expect(await marcado(e, pdf)).toBe(false);
    await alocar('NUNES', e, dia(9));
    expect(await marcado(e, pdf)).toBe(true);
  });

  it('o acúmulo de funções depois do PDF marca', async () => {
    const e = await escalaNova('Acumulo');
    const aloc = await alocar('MARTINS', e, dia(10));
    const guarnicao = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: secao(), nome: 'ABT-acumulo' });
    const funcao = await inserir(api.banco, 'funcao', { unidade_id: secao(), nome: 'Chefe-acumulo' });
    const pdf = await fotografar(e);
    expect(await marcado(e, pdf)).toBe(false);
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: aloc, modelo_id: guarnicao, funcao_id: funcao });
    expect(await marcado(e, pdf)).toBe(true);
  });

  it('a permuta autorizada depois do PDF marca; a de outra escala, não', async () => {
    const e = await escalaNova('Permuta');
    const outra = await escalaNova('PermutaOutra');
    const a1 = await alocar('MARTINS', e, dia(11));
    const a2 = await alocar('NUNES', e, dia(12));
    const b1 = await alocar('MARTINS', outra, dia(13));
    const b2 = await alocar('NUNES', outra, dia(14));
    const permutar = (x: string, y: string, d1: string, d2: string, numero: number) =>
      api.banco.transacao(async (tx) => {
        const id = await inserir(tx, 'permuta', { mes: `${mes}-01`, unidade_id: secao(), numero, ano: Number(mes.slice(0, 4)), motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
        await inserir(tx, 'permuta_item', { permuta_id: id, alocacao_id: x, militar_original_id: militar.MARTINS, militar_novo_id: militar.NUNES, data: d1, servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno });
        await inserir(tx, 'permuta_item', { permuta_id: id, alocacao_id: y, militar_original_id: militar.NUNES, militar_novo_id: militar.MARTINS, data: d2, servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno });
        return id;
      });
    const pdf = await fotografar(e);
    await permutar(b1, b2, dia(13), dia(14), 901);
    expect(await marcado(e, pdf)).toBe(false);
    const id = await permutar(a1, a2, dia(11), dia(12), 902);
    expect(await marcado(e, pdf)).toBe(true);
    const depois = await fotografar(e);
    await api.banco.query("update permuta set situacao = 'desfeita' where id = $1", [id]);
    expect(await marcado(e, depois)).toBe(true);
  });

  it('o afastamento que toca o mês, de quem está escalado nela, marca; o de quem não está, ou fora do mês, não', async () => {
    const e = await escalaNova('Afast');
    await alocar('MARTINS', e, dia(15));
    const pdf = await fotografar(e);
    await afastar('LIMA', dia(10), dia(20));
    await afastar('MARTINS', dia(10, outroMes), dia(15, outroMes));
    expect(await marcado(e, pdf)).toBe(false);
    await afastar('MARTINS', dia(25), dia(28));
    expect(await marcado(e, pdf)).toBe(true);
  });

  it('no dia: a alocação do dia na unidade e na de baixo marca; a de outro dia e a de outra unidade, não', async () => {
    const e = await escalaNova('Dia');
    const outroServico = await inserir(api.banco, 'servico', { unidade_id: outraSecao, nome: 'ProntoB', tipo: 'ordinario', cor: '#2F8F5B' });
    const turnoB = await inserir(api.banco, 'turno', { servico_id: outroServico, letra: 'A', inicio: '08:00', fim: '20:00' });
    const escalaB = await inserir(api.banco, 'escala', { unidade_id: outraSecao, nome: 'DiaB', titulo: 'Escala DiaB', militares_doc: 'todos', dias_doc: 'todos' });
    await inserir(api.banco, 'escala_servico', { escala_id: escalaB, servico_id: outroServico, ordem: 1 }, 'escala_id');
    const lista = () => documentosDoDia(api.banco, { unidadeId: secao(), dia: dia(16) });
    await esperar();
    const pdf = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: dia(16), titulo: 'Efetivo do dia' });
    await esperar();
    expect((await lista()).find((d) => d.id === pdf)!.desatualizado).toBe(false);
    await alocar('MARTINS', e, dia(19));
    await inserir(api.banco, 'alocacao', { militar_id: militar.NUNES, escala_id: escalaB, servico_id: outroServico, turno_id: turnoB, data: dia(16), origem: 'manual' });
    expect((await lista()).find((d) => d.id === pdf)!.desatualizado).toBe(false);
    await alocar('MARTINS', e, dia(16));
    expect((await lista()).find((d) => d.id === pdf)!.desatualizado).toBe(true);
  });

  // revisão final (I1): o Efetivo do dia lê de D-1 a D+1 e o dia de serviço é decidido pela hora; a mudança numa unidade de baixo não aparece nele (a consulta é só da unidade)
  it('no dia: a mudança só numa unidade de baixo (alocação e estado do mês) não marca; na própria unidade, sim', async () => {
    const e = await escalaNova('DiaBaixo');
    await esperar();
    const pdf = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: dia(23), titulo: 'Efetivo do dia' });
    await esperar();
    const marcadoDoDia = async () => (await documentosDoDia(api.banco, { unidadeId: secao(), dia: dia(23) })).find((d) => d.id === pdf)!.desatualizado;
    await alocar('MARTINS', e, dia(23), 'Pronto', { unidade_id: filha });
    await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao, unidade_id) values ($1, $2::date, 'publicada', false, $3)", [e, `${mes}-01`, filha]);
    expect(await marcadoDoDia()).toBe(false);
    await alocar('NUNES', e, dia(23));
    expect(await marcadoDoDia()).toBe(true);
  });

  it('no dia: o serviço das 02h às 08h de D+1, que é do dia de serviço D, marca', async () => {
    const madrugada = await inserir(api.banco, 'servico', { unidade_id: secao(), nome: 'Madrugada2', tipo: 'ordinario', cor: '#3C5F9C' });
    servico.Madrugada2 = { id: madrugada, turno: await inserir(api.banco, 'turno', { servico_id: madrugada, letra: 'C', inicio: '02:00', fim: '08:00' }) };
    const e = await escalaNova('DiaMadrugada', 'Madrugada2');
    await esperar();
    const pdf = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: dia(24), titulo: 'Efetivo do dia' });
    await esperar();
    const marcadoDoDia = async () => (await documentosDoDia(api.banco, { unidadeId: secao(), dia: dia(24) })).find((d) => d.id === pdf)!.desatualizado;
    expect(await marcadoDoDia()).toBe(false);
    await alocar('MARTINS', e, dia(25), 'Madrugada2');
    expect(await marcadoDoDia()).toBe(true);
  });

  it('no dia: a mudança de estado do mês seguinte (a virada do mês) marca, e a do mês anterior também', async () => {
    const e = await escalaNova('DiaVirada');
    await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'previa', false)", [e, `${outroMes}-01`]);
    const ultimo = somarDias(`${outroMes}-01`, -1);
    await esperar();
    const pdf = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: ultimo, titulo: 'Efetivo do dia' });
    const pdfDia1 = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: `${mes}-01`, titulo: 'Efetivo do dia 1' });
    await esperar();
    const marcadoEm = async (d: string, id: string) => (await documentosDoDia(api.banco, { unidadeId: secao(), dia: d })).find((x) => x.id === id)!.desatualizado;
    expect(await marcadoEm(ultimo, pdf)).toBe(false);
    await api.banco.query("update escala_estado set estado = 'publicada' where escala_id = $1 and mes = $2::date", [e, `${outroMes}-01`]);
    expect(await marcadoEm(ultimo, pdf)).toBe(true);
    // o dia 1 do mês: o estado do mês anterior entra no recorte (D-1)
    expect(await marcadoEm(`${mes}-01`, pdfDia1)).toBe(false);
    await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'previa', false)", [e, `${somarMeses(mes, -1)}-01`]);
    expect(await marcadoEm(`${mes}-01`, pdfDia1)).toBe(true);
  });

  it('no dia: a meta do dia (as guarnições ativadas) mudada depois do PDF marca, nos itens também; a de outro dia, não', async () => {
    const abt2 = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: secao(), nome: 'ABT-meta' });
    await gravarMetaDoDia(api.banco, secao(), dia(26), [abt]);
    await esperar();
    const pdf = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: dia(26), titulo: 'Efetivo do dia' });
    await esperar();
    const marcadoDoDia = async () => (await documentosDoDia(api.banco, { unidadeId: secao(), dia: dia(26) })).find((d) => d.id === pdf)!.desatualizado;
    expect(await marcadoDoDia()).toBe(false);
    await gravarMetaDoDia(api.banco, secao(), dia(27), [abt]);
    await gravarMetaDoDia(api.banco, outraSecao, dia(26), []);
    expect(await marcadoDoDia()).toBe(false);
    // só um item novo na meta do dia (a linha meta_dia não muda)
    const metaId = (await api.banco.query<{ id: string }>('select id from meta_dia where unidade_id = $1 and data = $2::date', [secao(), dia(26)])).rows[0]!.id;
    await api.banco.query('insert into meta_dia_item (meta_dia_id, modelo_id, ordem) values ($1, $2, 2)', [metaId, abt2]);
    expect(await marcadoDoDia()).toBe(true);
    const outro = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: dia(26), titulo: 'Efetivo do dia 2' });
    await esperar();
    expect((await documentosDoDia(api.banco, { unidadeId: secao(), dia: dia(26) })).find((d) => d.id === outro)!.desatualizado).toBe(false);
    await gravarMetaDoDia(api.banco, secao(), dia(26), []);
    expect((await documentosDoDia(api.banco, { unidadeId: secao(), dia: dia(26) })).find((d) => d.id === outro)!.desatualizado).toBe(true);
  });

  it('no dia: o afastamento que toca o dia, de quem está escalado nele, marca', async () => {
    const e = await escalaNova('DiaAfast');
    await alocar('ROCHA', e, dia(18));
    await esperar();
    const pdf = await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: dia(18), titulo: 'Efetivo do dia' });
    await esperar();
    await afastar('SOUSA', dia(18), dia(19));
    expect((await documentosDoDia(api.banco, { unidadeId: secao(), dia: dia(18) })).find((d) => d.id === pdf)!.desatualizado).toBe(false);
    await afastar('ROCHA', dia(18), dia(22));
    expect((await documentosDoDia(api.banco, { unidadeId: secao(), dia: dia(18) })).find((d) => d.id === pdf)!.desatualizado).toBe(true);
  });
});

// revisão final (I2): a consulta do "Desatualizado" não varre a auditoria inteira: cada ramo usa um índice dela (a unidade e a hora; a tabela do afastamento). Com a varredura sequencial desligada
// (as tabelas do teste são pequenas demais para o planejador escolher índice), o plano não pode ter "Seq Scan on auditoria".
describe('o Desatualizado lê a auditoria pelos índices', () => {
  it.each([
    ['da escala', { tipo: 'escala' as const, escalaId: '00000000-0000-4000-8000-000000000001', unidadeId: '00000000-0000-4000-8000-000000000002', mes: '2026-12' }],
    ['do dia', { tipo: 'dia' as const, unidadeId: '00000000-0000-4000-8000-000000000002', dia: '2026-12-20' }],
    // 6.257: o PDF de várias unidades olha a subárvore da unidade de cima, e o plano segue pelos mesmos índices
    ['do dia, pela árvore', { tipo: 'dia' as const, unidadeId: '00000000-0000-4000-8000-000000000002', dia: '2026-12-20', arvore: true }],
  ])('a consulta %s usa auditoria_unidade_em e auditoria_registro, sem Seq Scan na auditoria', async (_nome, alvo) => {
    const { sql, parametros } = consultaDaUltimaMudanca(alvo, new Date('2026-12-01T00:00:00Z'));
    const plano = await api.banco.transacao(async (tx) => {
      await tx.query('set local enable_seqscan = off');
      return (await tx.query<Record<string, string>>(`explain ${sql}`, parametros)).rows.map((r) => Object.values(r)[0]).join('\n');
    });
    expect(plano).not.toMatch(/Seq Scan on auditoria/);
    // a unidade é condição do índice (unidade_id, em), e não só a hora: o ramo do afastamento fica fora do filtro da unidade, e um OR com subconsulta não usa o índice
    expect(plano).toMatch(/Index Scan on auditoria_unidade_em[^\n]*\n\s*Index Cond: \(\(unidade_id = [^\n]*em > /);
    expect(plano).toMatch(/Index Scan on auditoria_registro[^\n]*\n\s*Index Cond: \(tabela = 'afastamento'::text\)/);
  });
});

describe('a lista: do mais novo ao mais velho, sem limite, e um número fixo de consultas (Review Focus 5)', () => {
  /** A consulta que conta quantas vezes o banco foi chamado. */
  const contando = () => {
    const c = { n: 0, query: ((...a: Parameters<Consulta['query']>) => (c.n++, api.banco.query(...a))) as Consulta['query'] } as unknown as Consulta & { n: number };
    return c;
  };

  it('50 PDFs: a lista traz os 50, do mais novo ao mais velho, e faz as mesmas consultas que a de 3', async () => {
    const e = await escalaNova('Grande');
    const base = Date.now() - 3_600_000;
    for (let i = 0; i < 3; i++) await guardar({ escalaId: e, titulo: `P${i}` }, new Date(base + i * 1000));
    const pequena = contando();
    expect(await documentosDaEscala(pequena, { escalaId: e, unidadeId: secao(), mes })).toHaveLength(3);
    for (let i = 3; i < 50; i++) await guardar({ escalaId: e, titulo: `P${i}` }, new Date(base + i * 1000));
    const grande = contando();
    const lista = await documentosDaEscala(grande, { escalaId: e, unidadeId: secao(), mes });
    expect(lista).toHaveLength(50);
    expect(lista[0]!.titulo).toBe('P49');
    expect(lista.at(-1)!.titulo).toBe('P0');
    expect(grande.n).toBe(pequena.n);
    expect(grande.n).toBe(2);
    // o dia também: um número fixo. O dia 17 nunca é o último dia do mês, e nenhum outro teste deste arquivo guarda PDF do efetivo nele (no dia 28, com o mês seguinte sendo fevereiro, o teste do último dia caía na mesma data: 31 no lugar de 30)
    for (let i = 0; i < 30; i++) await guardar({ documento: 'efetivo_dia', escalaId: null, referencia: dia(17), titulo: `D${i}` }, new Date(base + i * 1000));
    const doDia = contando();
    expect(await documentosDoDia(doDia, { unidadeId: secao(), dia: dia(17) })).toHaveLength(30);
    expect(doDia.n).toBe(2);
  });
});
