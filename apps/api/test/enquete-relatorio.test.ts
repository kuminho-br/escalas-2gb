import type { Acompanhamento } from 'contratos';
import { PDFDocument } from 'pdf-lib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { desenharFolhas, type TextoNaFolha } from '../src/documentos/folha.ts';
import { enquetePorId } from '../src/enquete/quem.ts';
import { documentoDoRelatorio, relatorioDaEnquete, type RelatorioDaEnquete } from '../src/enquete/relatorio.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';
import { militarSemConta, novaEnqueteDeTeste, pessoaDaEnquete, unidadesDaEnquete, type CenarioDaEnquete } from './apoio-enquete.ts';

// 6.233: o relatório da enquete em PDF, para quem acompanha a enquete. Cenário fictício (apoio-enquete). O PDF é binário: os dados e o documento (o que o desenhador recebe) são conferidos pelas
// funções de montagem, e a rota, pelo cabeçalho e pelo arquivo.
let api: ApiDeTeste;
let cenario: CenarioDaEnquete;
let e: { id: string; op: string; adm: string };
const relogio = new Date('2027-03-12T12:00:00-03:00');
const HOJE = '2027-03-12';

const pedir = (quem: string, metodo: string, caminho: string, corpo?: unknown) => cenario.gente[quem]!.pedir(metodo, caminho, corpo);
const relatorioHttp = (quem: string, id = e.id) => pedir(quem, 'GET', `/api/enquetes/${id}/relatorio`);
async function votar(quem: string, op?: string, adm?: string, id = e.id, cats = { op: e.op, adm: e.adm }) {
  const votos = [...(op ? [{ categoriaId: cats.op, votadoId: cenario.militares[op]! }] : []), ...(adm ? [{ categoriaId: cats.adm, votadoId: cenario.militares[adm]! }] : [])];
  expect((await pedir(quem, 'POST', `/api/enquetes/${id}/voto`, { votos })).status, quem).toBe(201);
}
const montar = async (id = e.id, quem = 'TENDELTA', agora = relogio): Promise<RelatorioDaEnquete> => relatorioDaEnquete(api.banco, (await enquetePorId(api.banco, id))!, cenario.gente[quem]!.usuarioId, HOJE, agora);
const nome = (p: { posto: string; nomeGuerra: string }) => `${p.posto} ${p.nomeGuerra}`;
async function textosDoDocumento(r: RelatorioDaEnquete) {
  const registro: TextoNaFolha[] = [];
  const doc = documentoDoRelatorio(r, { linhaDaUnidade: '1ª SB / 2º GB · Caruaru', por: 'TEN FICTICIO' });
  await desenharFolhas(doc, { registro });
  return registro.map((t) => t.texto);
}
const afastar = async (militar: string, tipo: string, inicio: string, fim: string) => {
  const t = (await api.banco.query<{ id: string }>('select id from tipo_afastamento where nome = $1', [tipo])).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: cenario.militares[militar], tipo_afastamento_id: t, inicio, fim });
};

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  cenario = await unidadesDaEnquete(api);
  const pronto = { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' as const };
  await pessoaDaEnquete(api, cenario, 'SDALFA', pronto);
  await pessoaDaEnquete(api, cenario, 'CBBETA', { ...pronto, posto: 'CB' });
  await pessoaDaEnquete(api, cenario, 'SGTGAMA', { posto: '3º SGT', quadro: 'QBMG', unidade: 'SECADM', jornada: 'adm' });
  await pessoaDaEnquete(api, cenario, 'TENDELTA', { posto: '2º TEN', quadro: 'QOC', unidade: 'GB', jornada: 'adm' });
  await pessoaDaEnquete(api, cenario, 'CAPOMEGA', { posto: 'CAP', quadro: 'QOA', unidade: 'SB1', jornada: 'adm' });
  await militarSemConta(api, cenario, 'SEMCONTA', pronto);
  const provisoria = await pessoaDaEnquete(api, cenario, 'PROVISORIA', pronto);
  await api.banco.query("update usuario set senha_provisoria_ate = '2099-01-01T00:00:00Z' where id = $1", [provisoria.usuarioId]);
  await pessoaDaEnquete(api, cenario, 'SDETA', pronto);
  await pessoaDaEnquete(api, cenario, 'SDZETA', pronto);
  e = await novaEnqueteDeTeste(api, cenario, 'Destaques do 2º GB');
  // o afastado que ainda não votou (SDETA, férias até 20/03), o afastado que votou (SDZETA), o afastamento que já acabou (PROVISORIA) e o que ainda não começou (SEMCONTA)
  await afastar('SDETA', 'Férias', '2027-03-01', '2027-03-20');
  await afastar('SDZETA', 'LTS', '2027-03-05', '2027-03-30');
  await afastar('PROVISORIA', 'Curso', '2027-02-01', '2027-02-10');
  await afastar('SEMCONTA', 'Férias', '2027-04-01', '2027-04-10');
  await votar('SDALFA', 'CBBETA', 'SGTGAMA');
  await votar('CBBETA', 'SDALFA', 'SGTGAMA');
  await votar('SGTGAMA', 'SDALFA');
  await votar('SDZETA', 'SDALFA', 'SGTGAMA');
}, 180_000);
afterAll(async () => {
  await api.fechar();
});

describe('quem baixa o relatório', () => {
  it('o QBMG recebe 403, com a mesma mensagem do acompanhamento, e nenhum arquivo', async () => {
    const r = await relatorioHttp('SDALFA');
    expect([r.status, r.headers.get('Content-Type'), await r.json()]).toEqual([403, expect.stringContaining('application/json'), { erro: 'Só os oficiais acompanham a votação.' }]);
  });

  it('a enquete que não existe dá 404', async () => {
    expect((await relatorioHttp('TENDELTA', '00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });

  it('o oficial recebe o PDF, como anexo, com o nome da enquete e o dia', async () => {
    const r = await relatorioHttp('TENDELTA');
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toBe('application/pdf');
    expect(r.headers.get('Content-Disposition')).toBe('attachment; filename="relatorio-destaques-do-2o-gb-2027-03-12.pdf"');
    const bytes = new Uint8Array(await r.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('%PDF');
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it('o oficial que vota e ainda não votou recebe o mesmo 403 do acompanhamento', async () => {
    const quem = await novaEnqueteDeTeste(api, cenario, 'Com oficiais', { oficiaisVotam: true });
    const [r, tela] = [await relatorioHttp('TENDELTA', quem.id), await pedir('TENDELTA', 'GET', `/api/enquetes/${quem.id}/acompanhamento`)];
    expect([r.status, await r.json()]).toEqual([403, { erro: 'Vote primeiro para acompanhar a votação.' }]);
    expect(tela.status).toBe(403);
  });

  it('o PDF não é guardado como documento gerado', async () => {
    expect((await api.banco.query('select 1 from documento_gerado')).rows).toHaveLength(0);
  });
});

describe('os dados do relatório', () => {
  it('o ranking e os votos nominais são os mesmos que o acompanhamento mostra', async () => {
    const tela: Acompanhamento = await (await pedir('TENDELTA', 'GET', `/api/enquetes/${e.id}/acompanhamento`)).json();
    const r = await montar();
    expect(r.participacao).toEqual(tela.participacao);
    for (const k of r.categorias) expect(k.ranking, k.nome).toEqual(tela.apuracao.find((a) => a.categoriaId === k.id)!.ranking);
    const daTela = tela.votos.map((v) => [nome(v.votante), v.votante.grupo, v.escolhas.map((x) => [x.categoriaId, nome(x.votado)])]);
    const doRelatorio = r.votos.map((v) => [nome(v.votante), v.votante.grupo, v.escolhas.map((x) => [x.categoriaId, nome(x.votado)])]);
    expect(doRelatorio).toHaveLength(4);
    expect(doRelatorio).toEqual(expect.arrayContaining(daTela));
    expect(daTela).toEqual(expect.arrayContaining(doRelatorio));
    expect(r.faltam.map((f) => f.pessoa.id).sort()).toEqual(tela.faltam.map((f) => f.id).sort());
  });

  it('o ranking total sai do mais votado ao menos votado', async () => {
    const r = await montar();
    const op = r.categorias.find((k) => k.id === e.op)!;
    const adm = r.categorias.find((k) => k.id === e.adm)!;
    expect(op.ranking.map((x) => [x.votado.nomeGuerra, x.votos])).toEqual([['SDALFA', 3], ['CBBETA', 1]]);
    expect(adm.ranking.map((x) => [x.votado.nomeGuerra, x.votos])).toEqual([['SGTGAMA', 3]]);
    expect(op.semCandidatos || adm.semCandidatos).toBe(false);
  });

  it('quem não votou entra por unidade, com a conta; o afastado que não votou leva a marca e o que votou não entra', async () => {
    const r = await montar();
    const por = new Map(r.faltam.map((f) => [f.pessoa.nomeGuerra, f]));
    expect([...por.keys()].sort()).toEqual(['PROVISORIA', 'SDETA', 'SEMCONTA']);
    expect(por.has('SDZETA')).toBe(false);
    expect(por.get('SDETA')).toMatchObject({ conta: 'ativa', afastado: 'afastado (Férias, até 20/03)' });
    expect(por.get('SEMCONTA')).toMatchObject({ conta: 'sem-conta', afastado: null });
    expect(por.get('PROVISORIA')).toMatchObject({ conta: 'nao-ativada', afastado: null });
  });

  it('a votação por unidade traz "votaram N de M" e o ranking dos votos de cada unidade', async () => {
    const r = await montar();
    const sb1 = r.grupos.find((g) => g.nome === 'SB1 / GB')!;
    const secoes = r.grupos.find((g) => g.nome === 'Seções administrativas')!;
    expect([sb1.votaram, sb1.total]).toEqual([3, 6]);
    expect([secoes.votaram, secoes.total]).toEqual([1, 1]);
    const op = (g: typeof sb1) => g.rankings.find((x) => x.categoriaId === e.op)!.ranking.map((x) => [x.votado.nomeGuerra, x.votos]);
    expect(op(sb1)).toEqual([['SDALFA', 2], ['CBBETA', 1]]);
    expect(op(secoes)).toEqual([['SDALFA', 1]]);
    const adm = (g: typeof sb1) => g.rankings.find((x) => x.categoriaId === e.adm)!.ranking.map((x) => [x.votado.nomeGuerra, x.votos]);
    expect(adm(sb1)).toEqual([['SGTGAMA', 3]]);
    expect(adm(secoes)).toEqual([]);
  });

  it('o relatório de votos traz um militar por linha, em ordem de unidade e antiguidade, com as duas escolhas', async () => {
    const r = await montar();
    expect(r.votos.map((v) => [v.votante.grupo, nome(v.votante)])).toEqual([
      ['SB1 / GB', 'CB CBBETA'],
      ['SB1 / GB', 'SD SDALFA'],
      ['SB1 / GB', 'SD SDZETA'],
      ['Seções administrativas', '3º SGT SGTGAMA'],
    ]);
    const beta = r.votos[0]!;
    expect(beta.escolhas.map((x) => nome(x.votado))).toEqual(['SD SDALFA', '3º SGT SGTGAMA']);
  });

  it('com a votação aberta o relatório é parcial; depois do encerramento, é o resultado final', async () => {
    expect((await montar()).parcial).toBe(true);
    const depois = await montar(e.id, 'TENDELTA', new Date('2027-03-18T09:00:00-03:00'));
    expect(depois.parcial).toBe(false);
  });
});

describe('o documento que o desenhador recebe', () => {
  it('as quatro partes na ordem, com a marca de parcial e a data e a hora', async () => {
    const textos = await textosDoDocumento(await montar());
    const ordem = ['Ranking total', 'Quem não votou', 'Votação por unidade', 'Relatório de votos'].map((t) => textos.indexOf(t));
    expect(ordem.every((i) => i >= 0), String(ordem)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
    expect(textos).toContain('Relatório parcial: a votação ainda está aberta.');
    expect(textos.some((t) => t.includes('12/03/2027 às 12:00'))).toBe(true);
    expect(textos).not.toContain('Resultado final');
    // o militar afastado que não votou leva a marca, e o que votou, não aparece na parte de quem não votou
    expect(textos).toContain('afastado (Férias, até 20/03)');
    expect(textos).toContain('votaram 3 de 6');
  });

  it('encerrada, o documento diz "Resultado final" e não diz "parcial"', async () => {
    const textos = await textosDoDocumento(await montar(e.id, 'TENDELTA', new Date('2027-03-18T09:00:00-03:00')));
    expect(textos).toContain('Resultado final');
    expect(textos.some((t) => t.includes('parcial'))).toBe(false);
  });
});

describe('a categoria sem candidatos', () => {
  let solo: { id: string; op: string; adm: string };
  beforeAll(async () => {
    // a enquete da SB1: só há militares do Pronto; ninguém da jornada administrativa para ser votado
    const id = await inserir(api.banco, 'enquete', { titulo: 'Só o Pronto', unidade_id: cenario.ids.SB1, abre_em: '2027-03-10T08:00:00-03:00', fecha_em: '2027-03-17T18:00:00-03:00', de_teste: false, oficiais_votam: false, criada_por: api.usuarios.admin });
    const op = await inserir(api.banco, 'enquete_categoria', { enquete_id: id, nome: 'Destaque operacional', ordem: 1, jornada: 'pronto', arte: 'operacional' });
    const adm = await inserir(api.banco, 'enquete_categoria', { enquete_id: id, nome: 'Destaque administrativo', ordem: 2, jornada: 'adm', arte: 'administrativo' });
    solo = { id, op, adm };
    await votar('SDALFA', 'CBBETA', undefined, id, solo);
  });

  it('sai "Ninguém para escolher nesta categoria" e o ranking da outra continua', async () => {
    const r = await montar(solo.id, 'CAPOMEGA');
    const adm = r.categorias.find((k) => k.id === solo.adm)!;
    expect([adm.semCandidatos, adm.ranking]).toEqual([true, []]);
    expect(r.categorias.find((k) => k.id === solo.op)!.ranking.map((x) => [x.votado.nomeGuerra, x.votos])).toEqual([['CBBETA', 1]]);
    const textos = await textosDoDocumento(r);
    expect(textos).toContain('Ninguém para escolher nesta categoria');
    expect(textos).toContain('CB CBBETA');
    expect((await relatorioHttp('CAPOMEGA', solo.id)).status).toBe(200);
  });
});

describe('o relatório de uma votação grande', () => {
  it('passa de uma folha, cada texto fica dentro da folha e nenhum voto some', async () => {
    const pessoa = (i: number, nomeGuerra = `FICTICIO${i} COMPRIDO`, lotacao = 'Seção de Operações do 1º Grupamento de Bombeiros') => ({ id: `p${i}`, posto: i % 2 ? 'SD' : '3º SGT', nomeGuerra, lotacao });
    const n = 240;
    const grupos = Array.from({ length: 12 }, (_, g) => `Unidade ${g} / Grupamento fictício`);
    const votos = Array.from({ length: n }, (_, i) => ({ votante: { ...pessoa(i, `VOTANTE${i}`), grupo: grupos[i % 12]! }, escolhas: [{ categoriaId: 'k1', votado: pessoa(i + 1) }, { categoriaId: 'k2', votado: pessoa(i + 2) }], votadoEm: '2027-03-12T15:00:00.000Z' }));
    const r: RelatorioDaEnquete = {
      titulo: 'Destaques do 2º GB', abreEm: '2027-03-10T11:00:00.000Z', fechaEm: '2027-03-17T21:00:00.000Z', parcial: true, naoAbriu: false, geradoEm: '2027-03-12T15:00:00.000Z', participacao: { votaram: n, total: 300 },
      categorias: [
        { id: 'k1', nome: 'Destaque operacional', ordem: 1, jornada: 'pronto', arte: 'operacional', semCandidatos: false, ranking: Array.from({ length: 100 }, (_, i) => ({ votado: pessoa(i), votos: 100 - i })) },
        { id: 'k2', nome: 'Destaque administrativo', ordem: 2, jornada: 'adm', arte: 'administrativo', semCandidatos: false, ranking: [] },
      ],
      faltam: Array.from({ length: 60 }, (_, i) => ({ pessoa: pessoa(i), grupo: grupos[i % 12]!, conta: 'sem-conta' as const, afastado: i % 5 ? null : 'afastado (Licença para tratamento de saúde, até 20/03)' })),
      grupos: grupos.map((nome) => ({ nome, votaram: 20, total: 25, rankings: [{ categoriaId: 'k1', ranking: Array.from({ length: 15 }, (_, i) => ({ votado: pessoa(i), votos: 15 - i })) }, { categoriaId: 'k2', ranking: [] }] })),
      votos,
    };
    const registro: TextoNaFolha[] = [];
    const pdf = await desenharFolhas(documentoDoRelatorio(r, { linhaDaUnidade: '1ª SB / 2º GB · Caruaru', por: 'TEN FICTICIO' }), { registro });
    expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(5);
    // a margem da direita e a de baixo (o conteúdo não desce abaixo do chão da folha; o rodapé fica abaixo dele)
    const rodape = (t: TextoNaFolha) => t.y < 30;
    expect(registro.filter((t) => t.x + t.largura > 595.28 - 40 + 0.5 && t.texto !== '').map((t) => t.texto)).toEqual([]);
    expect(registro.filter((t) => !rodape(t) && t.y < 50).map((t) => t.texto)).toEqual([]);
    expect(registro.filter(rodape).length).toBeGreaterThan(5);
    // cada um dos 240 votantes aparece exatamente uma vez, e depois do título da parte dos votos
    const titulo = registro.findIndex((t) => t.texto === 'Relatório de votos');
    expect(titulo).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const nome = `${i % 2 ? 'SD' : '3º SGT'} VOTANTE${i}`;
      const onde = registro.map((t, k) => (t.texto === nome ? k : -1)).filter((k) => k >= 0);
      expect(onde, nome).toHaveLength(1);
      expect(onde[0]!, nome).toBeGreaterThan(titulo);
    }
  }, 60_000);
});


describe('as correções da revisão', () => {
  let militarId = '';
  beforeAll(async () => {
    // o afastamento que passa para o ano seguinte, de quem ainda não votou na enquete da SB1
    await militarSemConta(api, cenario, 'SDETAAN', { posto: 'SD', quadro: 'QBMG', unidade: 'SB1', jornada: 'pronto' });
    militarId = cenario.militares.SDETAAN!;
    const t = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militarId, tipo_afastamento_id: t, inicio: '2027-03-01', fim: '2028-01-15' });
  });
  const faltaDoSolo = async () => (await montar((await api.banco.query<{ id: string }>("select id from enquete where titulo = 'Só o Pronto'")).rows[0]!.id, 'CAPOMEGA')).faltam;

  it('o afastamento que termina em outro ano diz o ano; no mesmo ano, só o dia e o mês', async () => {
    const faltam = await faltaDoSolo();
    expect(faltam.find((f) => f.pessoa.nomeGuerra === 'SDETAAN')!.afastado).toBe('afastado (Férias, até 15/01/2028)');
    expect(faltam.find((f) => f.pessoa.nomeGuerra === 'SDETA')!.afastado).toBe('afastado (Férias, até 20/03)');
  });

  it('antes de abrir o relatório não é parcial: a marca é a própria, "A votação ainda não abriu."', async () => {
    const id = await inserir(api.banco, 'enquete', { titulo: 'Ainda não abriu', unidade_id: cenario.ids.GB, abre_em: '2027-04-01T08:00:00-03:00', fecha_em: '2027-04-08T18:00:00-03:00', de_teste: false, oficiais_votam: false, criada_por: api.usuarios.admin });
    await inserir(api.banco, 'enquete_categoria', { enquete_id: id, nome: 'Destaque operacional', ordem: 1, jornada: 'pronto', arte: 'operacional' });
    await inserir(api.banco, 'enquete_categoria', { enquete_id: id, nome: 'Destaque administrativo', ordem: 2, jornada: 'adm', arte: 'administrativo' });
    const r = await montar(id);
    expect([r.parcial, r.naoAbriu]).toEqual([false, true]);
    const textos = await textosDoDocumento(r);
    expect(textos).toContain('A votação ainda não abriu.');
    expect(textos.some((t) => t.includes('parcial') || t.includes('Resultado final'))).toBe(false);
    // aberta ou encerrada, não é "não abriu"
    expect((await montar()).naoAbriu).toBe(false);
  });

  it('sem voto: "Nenhum voto ainda" com a votação aberta e "Nenhum voto" depois do encerramento', async () => {
    const vazia = await novaEnqueteDeTeste(api, cenario, 'Sem voto nenhum');
    const aberta = await textosDoDocumento(await montar(vazia.id));
    expect(aberta).toContain('Nenhum voto ainda');
    const encerrada = await textosDoDocumento(await montar(vazia.id, 'TENDELTA', new Date('2027-03-18T09:00:00-03:00')));
    expect(encerrada).toContain('Nenhum voto');
    expect(encerrada).not.toContain('Nenhum voto ainda');
  });

  it('duas categorias da mesma arte: os títulos das colunas dos votos passam a ser os nomes delas', async () => {
    const r = await montar();
    const igual: RelatorioDaEnquete = { ...r, categorias: r.categorias.map((k, i) => ({ ...k, arte: 'operacional' as const, nome: `Categoria ${i + 1}` })) };
    const colunas = (x: RelatorioDaEnquete) => {
      const bloco = documentoDoRelatorio(x, { linhaDaUnidade: 'U', por: 'P' }).blocos.find((b) => b.tipo === 'parte' && b.titulo === 'Relatório de votos');
      return bloco && bloco.tipo === 'parte' ? bloco.tabelas[0]!.colunas.map((c) => c.titulo) : [];
    };
    expect(colunas(igual)).toEqual(['Militar', 'Categoria 1', 'Categoria 2', 'Quando']);
    expect(colunas(r)).toEqual(['Militar', 'Operacional', 'Administrativo', 'Quando']);
  });
});
