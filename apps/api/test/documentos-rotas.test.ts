import { somarMeses, type DocumentoNoHistorico } from 'contratos';
import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarApp } from '../src/app.ts';
import { hojeRecife } from '../src/datas.ts';
import { diaPorExtenso } from '../src/documentos/comum.ts';
import { horarioProprio } from '../src/documentos/efetivo-do-dia.ts';
import { linhasDaFaixa, temVariasGuarnicoes } from '../src/documentos/escala-do-mes.ts';
import type { Documento } from '../src/documentos/folha.ts';
import { gravarMetaDoDia } from '../src/efetivo/meta.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';

// O espião do desenho: guarda o que cada documento manda desenhar e desenha de verdade.
const desenhados = vi.hoisted(() => [] as Documento[]);
vi.mock('../src/documentos/folha.ts', async (original) => {
  const real = await original<typeof import('../src/documentos/folha.ts')>();
  return { ...real, desenharFolhas: (d: Documento, o?: Parameters<typeof real.desenharFolhas>[1]) => (desenhados.push(d), real.desenharFolhas(d, o)) };
});

// 6.161, Task 3: o PDF da escala do mês e do efetivo do dia. Cenário fictício: na 1ª SB, a guarnição ABT (Chefe 1, Motorista 1) e quatro escalas: a Ordinária (publicada; só os dias com escalados e
// todas as vagas), a Completa (publicada; todos os dias e só os escalados), a JES (prévia) e a Rascunho. ROCHA, SOUSA e LIMA são da 1ª SB; LIMA não é escalado no mês. No dia 3 a ABT tem só o
// Chefe (não ativada); no dia 14, os dois (ativada). Contas sem nível de acesso: uma lotada na 1ª SB e uma na 2ª SB, a irmã.
let api: ApiDeTeste;
let outraSecao: string;
let ordinaria: string;
let completa: string;
let jes: string;
let oficiais: string;
let virada: string;
let abt: string;
let daA: Pessoa;
let daB: Pessoa;
// 6.229: quem gera é quem confecciona (nível de acesso de auxiliar na 1ª SB); as contas daA e daB só leem
let gerador: Pessoa;
// o relógio das rotas: o de verdade, até um teste fixar a hora (6.161.4)
let relogio: Date | null = null;
const funcao: Record<string, string> = {};
const militar: Record<string, string> = {};
const servico: Record<string, { id: string; turno: string }> = {};
const mes = somarMeses(hojeRecife().slice(0, 7), 1);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const secao = () => api.ids.secao;
const gerar = (quem: Pessoa, corpo: unknown) => quem.pedir('POST', '/api/visualizacao/documentos', corpo);
const ultimo = () => desenhados.at(-1)!;

let seq = 0;
async function lotado(nome: string) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(7100 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: secao(), jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
async function conta(matricula: string, nome: string, lotacao: string): Promise<Pessoa> {
  const p = await entrarComo(api, { matricula, nome });
  await api.banco.query('update militar set de_teste = true where id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: lotacao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  return p;
}
const alocar = (nome: string, escala: string, s: string, data: string, fn = 'Chefe') =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico[s]!.id, turno_id: servico[s]!.turno, data, origem: 'manual', guarnicao_id: abt, funcao_id: funcao[fn] });

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio ?? new Date() }));
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  for (const nome of ['Chefe', 'Motorista']) funcao[nome] = await inserir(api.banco, 'funcao', { unidade_id: secao(), nome });
  for (const [nome, tipo, cor] of [['Pronto', 'ordinario', '#2F8F5B'], ['JES', 'pjes', '#6E56A8']] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: secao(), nome, tipo, cor });
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' }) };
  }
  const madrugada = await inserir(api.banco, 'servico', { unidade_id: secao(), nome: 'Madrugada', tipo: 'ordinario', cor: '#3C5F9C' });
  servico.Madrugada = { id: madrugada, turno: await inserir(api.banco, 'turno', { servico_id: madrugada, letra: 'C', inicio: '06:00', fim: '08:00' }) };
  const g = await api.pedir('escalante', 'POST', `/api/unidades/${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: mes, versao: { viatura: 'ABT 01', tipoViatura: 'Auto bomba tanque', prioridade: 1, ativa: true, composicao: [{ funcaoId: funcao.Chefe, minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: funcao.Motorista, minimo: 1, maximo: 1, cnhExigida: null }] },
  });
  abt = ((await g.json()) as { id: string }).id;
  const escala = async (nome: string, titulo: string, s: string, militares: 'todos' | 'escalados', dias: 'todos' | 'com_escalados', estado: string | null) => {
    const id = await inserir(api.banco, 'escala', { unidade_id: secao(), nome, titulo, militares_doc: militares, dias_doc: dias });
    await inserir(api.banco, 'escala_servico', { escala_id: id, servico_id: servico[s]!.id, ordem: 1 }, 'escala_id');
    if (estado) await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao, mudou_em) values ($1, $2::date, $3, false, '2026-11-28T15:00:00Z')", [id, `${mes}-01`, estado]);
    return id;
  };
  ordinaria = await escala('Ordinária', 'Escala Ordinária Caruaru', 'Pronto', 'todos', 'com_escalados', 'publicada');
  completa = await escala('Completa', 'Escala Completa', 'Pronto', 'escalados', 'todos', 'publicada');
  // 6.161.2: a ABT ligada à Ordinária e à Completa no mês (a Escala do mês mostra as funções dela, com as vagas)
  for (const e of [ordinaria, completa]) {
    const v = await inserir(api.banco, 'escala_vinculo_versao', { escala_id: e, vigencia_desde: `${mes}-01` });
    await inserir(api.banco, 'escala_guarnicao', { versao_id: v, guarnicao_id: abt, inicio: '08:00', fim: '20:00' });
  }
  jes = await escala('JES', 'Escala JES', 'JES', 'escalados', 'com_escalados', 'previa');
  const rascunho = await escala('Rascunho', 'Escala Rascunho', 'Pronto', 'todos', 'todos', null);
  for (const n of ['ROCHA', 'SOUSA', 'LIMA']) await lotado(n);
  await alocar('ROCHA', ordinaria, 'Pronto', dia(3));
  await alocar('SOUSA', ordinaria, 'Pronto', dia(14));
  await alocar('ROCHA', ordinaria, 'Pronto', dia(14), 'Motorista');
  await alocar('SOUSA', completa, 'Pronto', dia(5));
  await alocar('SOUSA', jes, 'JES', dia(20));
  await alocar('LIMA', rascunho, 'Pronto', dia(21));
  // a escala dos oficiais da 1ª SB em prévia no dia 22 (o escalante vê pelo nível; o soldado lotado não é oficial)
  oficiais = await inserir(api.banco, 'escala', { unidade_id: secao(), nome: 'Oficiais', titulo: 'Escala dos oficiais', militares_doc: 'escalados', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
  await inserir(api.banco, 'escala_servico', { escala_id: oficiais, servico_id: servico.Pronto!.id, ordem: 1 }, 'escala_id');
  await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'previa', false)", [oficiais, `${mes}-01`]);
  await alocar('ROCHA', oficiais, 'Pronto', dia(22));
  // a virada do mês: a Virada está publicada no mês e em prévia no seguinte; no último dia, o turno das 08h é do mês, e o das 06h do dia 1 seguinte, da prévia
  virada = await inserir(api.banco, 'escala', { unidade_id: secao(), nome: 'Virada', titulo: 'Escala da virada', militares_doc: 'escalados', dias_doc: 'todos' });
  await inserir(api.banco, 'escala_servico', { escala_id: virada, servico_id: servico.Pronto!.id, ordem: 1 }, 'escala_id');
  await inserir(api.banco, 'escala_servico', { escala_id: virada, servico_id: servico.Madrugada!.id, ordem: 2 }, 'escala_id');
  await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, 'publicada', false), ($1, $3::date, 'previa', false)", [virada, `${mes}-01`, `${somarMeses(mes, 1)}-01`]);
  await alocar('ROCHA', virada, 'Pronto', diasDoMes(mes).at(-1)!);
  await alocar('SOUSA', virada, 'Madrugada', `${somarMeses(mes, 1)}-01`);
  daA = await conta('100991-1', 'DAPRIMEIRA', secao());
  daB = await conta('100992-2', 'DASEGUNDA', outraSecao);
  gerador = await entrarComo(api, { matricula: '100993-3', nome: 'GERADOR', nivel: { papel: 'escalante', unidadeId: secao() } });
});
afterAll(async () => {
  await api.fechar();
});
beforeEach(() => {
  desenhados.length = 0;
});

describe('o PDF da escala do mês', () => {
  it('gerar a publicada responde 201 com o documento, e o histórico da unidade o lista', async () => {
    const r = await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
    expect(r.status).toBe(201);
    const doc = (await r.json()) as DocumentoNoHistorico;
    expect(doc).toMatchObject({ tipo: 'escala_do_mes', titulo: 'Escala Ordinária Caruaru', referencia: `${mes}-01`, previa: false, por: 'SD GERADOR' });
    const lista = (await (await daA.pedir('GET', `/api/visualizacao/unidades/${secao()}/documentos`)).json()) as DocumentoNoHistorico[];
    expect(lista.map((d) => d.id)).toContain(doc.id);
  });

  // 6.161.4 (Review Focus 1): a hora do documento é uma só; o rodapé do PDF e o histórico a mostram igual
  it('a hora do rodapé do PDF e o geradoEm do histórico são a mesma, a do relógio da rota', async () => {
    relogio = new Date('2026-12-11T17:32:00.000Z'); // 14h32 em Recife
    try {
      const doc = (await (await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes })).json()) as DocumentoNoHistorico;
      expect(ultimo().rodape.geradoEm).toBe('11/12/2026 às 14:32');
      expect(doc.geradoEm).toBe('2026-12-11T17:32:00.000Z');
      const lista = (await (await daA.pedir('GET', `/api/visualizacao/unidades/${secao()}/documentos`)).json()) as DocumentoNoHistorico[];
      expect(lista.find((d) => d.id === doc.id)!.geradoEm).toBe('2026-12-11T17:32:00.000Z');
    } finally {
      relogio = null;
    }
  });

  it('o PDF baixado começa com %PDF e tem o nome do arquivo sem acento nem espaço', async () => {
    const doc = (await (await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes })).json()) as DocumentoNoHistorico;
    const r = await daB.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`);
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toBe('application/pdf');
    expect(r.headers.get('Content-Disposition')).toBe(`attachment; filename="escala-ordinaria-${mes}.pdf"`);
    expect(new TextDecoder().decode(new Uint8Array(await r.arrayBuffer()).slice(0, 4))).toBe('%PDF');
  });

  it('"Todos" no cadastro: a vaga sem ninguém sai com o traço, e não há mais a lista dos militares (6.161.2)', async () => {
    await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
    const d = ultimo();
    expect(d.titulo).toBe('Escala Ordinária Caruaru');
    expect(d.subtitulo).toMatch(/ · 2 dias com escalados$/);
    const tabela = d.blocos.find((b) => b.tipo === 'tabela-do-mes')!;
    expect(tabela.tipo === 'tabela-do-mes' && tabela.dias.map((x) => x.dia)).toEqual([3, 14]);
    expect(d.blocos.map((b) => b.tipo)).toEqual(['tabela-do-mes', 'resumo']);
    const dia3 = tabela.tipo === 'tabela-do-mes' ? tabela.dias.find((x) => x.dia === 3)! : null;
    expect(dia3!.turnos[0]!.linhas).toEqual([
      { guarnicao: 'ABT', funcao: 'Chefe', posto: 'SD', nome: 'ROCHA', matricula: expect.any(String), servico: 'Pronto' },
      { guarnicao: 'ABT', funcao: 'Motorista', posto: '', nome: '', matricula: '', servico: '' },
    ]);
    expect(d.assinatura).toEqual({ nome: null, posto: null, cargo: 'Comandante da 1ª SB' });
    expect(d.cabecalho.estado).toEqual({ previa: false, em: '28/11/2026' });
  });

  // 6.161.1: a assinatura é de quem o cadastro da escala indica
  describe('quem assina (6.161.1)', () => {
    let assina: string;
    const assinante = (id: string, militarId: string | null, funcao: string | null) => api.banco.query('update escala set assinante_id = $2, assinante_funcao = $3 where id = $1', [id, militarId, funcao]);
    beforeAll(async () => {
      await lotado('ASSINA');
      assina = militar.ASSINA!;
      await api.banco.query("update militar set nome_completo = 'JOAO DA SILVA ASSINA' where id = $1", [assina]);
    });
    afterAll(async () => {
      for (const e of [ordinaria, oficiais]) await assinante(e, null, null);
    });
    it('com o militar e a função, a assinatura traz "NOME COMPLETO · Posto" e a função', async () => {
      await assinante(ordinaria, assina, 'Comandante da 1ª SB');
      await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
      expect(ultimo().assinatura).toEqual({ nome: 'JOAO DA SILVA ASSINA', posto: 'SD', cargo: 'Comandante da 1ª SB' });
    });
    it('com o militar e sem a função, só a primeira linha', async () => {
      await assinante(ordinaria, assina, null);
      await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
      expect(ultimo().assinatura).toEqual({ nome: 'JOAO DA SILVA ASSINA', posto: 'SD', cargo: null });
    });
    it('sem o militar, "Comandante da {sigla}", e a função digitada é ignorada', async () => {
      await assinante(ordinaria, null, 'Chefe da seção');
      await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
      expect(ultimo().assinatura).toEqual({ nome: null, posto: null, cargo: 'Comandante da 1ª SB' });
    });
    it('o militar sem nome completo assina pelo nome de guerra', async () => {
      await api.banco.query('update militar set nome_completo = null where id = $1', [assina]);
      try {
        await assinante(ordinaria, assina, null);
        await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
        expect(ultimo().assinatura).toMatchObject({ nome: 'ASSINA', posto: 'SD' });
      } finally {
        await api.banco.query("update militar set nome_completo = 'JOAO DA SILVA ASSINA' where id = $1", [assina]);
      }
    });
    it('o militar apagado deixa a escala sem assinante, e o PDF volta a "Comandante da {sigla}" (Review Focus 3)', async () => {
      const apagado = await inserir(api.banco, 'militar', { matricula: '107777-7', posto_grad_id: (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id, nome_guerra: 'APAGADO', de_teste: true });
      await assinante(ordinaria, apagado, 'Comandante');
      await api.banco.query('delete from militar where id = $1', [apagado]);
      await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
      expect(ultimo().assinatura).toEqual({ nome: null, posto: null, cargo: 'Comandante da 1ª SB' });
    });
    it('a escala que desce da unidade de cima não imprime o assinante da dona na de baixo: lá sai "Comandante da {sigla}" (revisão final)', async () => {
      const dela = await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: 'Ordinária do GB', titulo: 'Escala do GB', militares_doc: 'escalados', dias_doc: 'todos', assinante_id: assina, assinante_funcao: 'Comandante do 2º GB' });
      await inserir(api.banco, 'escala_servico', { escala_id: dela, servico_id: servico.Pronto!.id, ordem: 1 }, 'escala_id');
      await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao, unidade_id) values ($1, $2::date, 'publicada', false, $3)", [dela, `${mes}-01`, secao()]);
      const r = await api.pedir('escalante', 'POST', '/api/visualizacao/documentos', { tipo: 'escala_do_mes', escalaId: dela, mes, unidadeId: secao() });
      expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
      expect(ultimo().assinatura).toEqual({ nome: null, posto: null, cargo: 'Comandante da 1ª SB' });
    });
    it('a escala dos oficiais também imprime o assinante dela (Review Focus 5)', async () => {
      await assinante(oficiais, assina, 'Presidente da rodada');
      // a prévia dos oficiais não abre para o soldado: quem gera é o escalante, pelo nível dele
      const r = await api.pedir('escalante', 'POST', '/api/visualizacao/documentos', { tipo: 'escala_do_mes', escalaId: oficiais, mes });
      expect(r.status).toBe(201);
      expect(ultimo().assinatura).toEqual({ nome: 'JOAO DA SILVA ASSINA', posto: 'SD', cargo: 'Presidente da rodada' });
    });
  });

  it('o cabeçalho diz a unidade e a de cima, a cidade e a próxima unidade de cima que aparece (achada pela posição na árvore, não pelo tipo)', async () => {
    await api.banco.query("update unidade set cidade = 'Caruaru', uf = 'PE' where id = $1", [secao()]);
    const acima = (await api.banco.query<{ sigla: string }>('select m.sigla from unidade g join unidade m on m.id = g.mae_id where g.id = $1', [api.ids.gb])).rows[0]!.sigla;
    await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
    expect(ultimo().cabecalho.linhaDaUnidade).toBe(`1ª SB / 2º GB · Caruaru · ${acima}`);
    await api.banco.query('update unidade set cidade = null, uf = null where id = $1', [secao()]);
  });

  it('"Só os escalados" no cadastro: só as linhas com militar; o dia vazio leva uma linha só, com traço (6.161.2)', async () => {
    await gerar(gerador, { tipo: 'escala_do_mes', escalaId: completa, mes });
    const d = ultimo();
    expect(d.subtitulo).toMatch(/ · todos os dias do mês$/);
    const tabela = d.blocos.find((b) => b.tipo === 'tabela-do-mes');
    expect(tabela?.tipo === 'tabela-do-mes' && tabela.dias.length).toBe(diasDoMes(mes).length);
    expect(d.blocos.map((b) => b.tipo)).toEqual(['tabela-do-mes', 'resumo']);
    const doDia = (n: number) => (tabela?.tipo === 'tabela-do-mes' ? tabela.dias.find((x) => x.dia === n)!.turnos[0]!.linhas : []);
    expect(doDia(5)).toEqual([{ guarnicao: 'ABT', funcao: 'Chefe', posto: 'SD', nome: 'SOUSA', matricula: expect.any(String), servico: 'Pronto' }]);
    expect(doDia(1)).toEqual([{ guarnicao: '', funcao: '', posto: '', nome: '', matricula: '', servico: '' }]);
  });

  it('a prévia: quem confecciona gera com a marca; a conta da irmã recebe 403 ao gerar e 404 ao baixar, e a lista dela não a traz', async () => {
    const r = await gerar(gerador, { tipo: 'escala_do_mes', escalaId: jes, mes });
    expect(r.status).toBe(201);
    const doc = (await r.json()) as DocumentoNoHistorico;
    expect(doc.previa).toBe(true);
    expect(ultimo().cabecalho.estado).toEqual({ previa: true, sigla: '1ª SB', aviso: true });
    expect((await gerar(daB, { tipo: 'escala_do_mes', escalaId: jes, mes })).status).toBe(403);
    expect((await daB.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`)).status).toBe(404);
    const deB = (await (await daB.pedir('GET', `/api/visualizacao/unidades/${secao()}/documentos`)).json()) as DocumentoNoHistorico[];
    expect(deB.map((x) => x.id)).not.toContain(doc.id);
  });
});

// 6.180: na tabela da guarnição, a função lista quem a ocupa do mais antigo ao mais moderno (RN-101), e as vagas vazias vêm depois dos ocupantes.
describe('a tabela da guarnição no PDF segue a ordem da antiguidade (6.180)', () => {
  it('os militares da função saem do mais antigo ao mais moderno, e a vaga vazia da função seguinte vem depois', async () => {
    const postoAlto = await inserir(api.banco, 'posto_grad', { sigla: 'ST-PDF', nome: 'Subtenente PDF', ordem: 951 });
    const postoBaixo = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const novos: Record<string, string> = {};
    // lançados na ordem inversa da esperada: o sem antiguidade, o mais moderno, o mais antigo do posto baixo e o de posto alto
    for (const [nome, matricula, posto, antiguidade] of [['SEM', '102101-1', postoBaixo, null], ['MODERNO', '102102-2', postoBaixo, 30], ['ANTIGO', '102103-3', postoBaixo, 10], ['CHEFE', '102104-4', postoAlto, 99]] as const) {
      novos[nome] = await inserir(api.banco, 'militar', { matricula, posto_grad_id: posto, nome_guerra: nome, antiguidade, de_teste: true });
      await inserir(api.banco, 'rastreio', { militar_id: novos[nome], unidade_id: secao(), jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
    }
    const ids = [] as string[];
    for (const nome of ['SEM', 'MODERNO', 'ANTIGO', 'CHEFE']) {
      ids.push(await inserir(api.banco, 'alocacao', { militar_id: novos[nome], escala_id: ordinaria, servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno, data: dia(25), origem: 'manual', guarnicao_id: abt, funcao_id: funcao.Chefe }));
    }
    try {
      await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
      const tabela = ultimo().blocos.find((b) => b.tipo === 'tabela-do-mes')!;
      const linhas = tabela.tipo === 'tabela-do-mes' ? tabela.dias.find((x) => x.dia === 25)!.turnos[0]!.linhas : [];
      expect(linhas.map((l) => [l.funcao, l.nome])).toEqual([['Chefe', 'CHEFE'], ['Chefe', 'ANTIGO'], ['Chefe', 'MODERNO'], ['Chefe', 'SEM'], ['Motorista', '']]);
    } finally {
      await api.banco.query('delete from alocacao where id = any($1::uuid[])', [ids]);
      await api.banco.query('delete from rastreio where militar_id = any($1::uuid[])', [Object.values(novos)]);
      await api.banco.query('delete from militar where id = any($1::uuid[])', [Object.values(novos)]);
      await api.banco.query('delete from posto_grad where id = $1', [postoAlto]);
    }
  });
});

describe('o resumo por militar no PDF da escala do mês (6.173)', () => {
  const linhasDoResumo = () => {
    const b = ultimo().blocos.find((x) => x.tipo === 'resumo');
    return b?.tipo === 'resumo' ? b.linhas : null;
  };

  it('depois da tabela, uma linha por militar com os serviços dele nesta escala, por antiguidade (a do cadastro, e não a ordem em que aparecem)', async () => {
    // na tabela o ROCHA aparece primeiro (dia 3), mas o SOUSA é o mais antigo
    await api.banco.query('update militar set antiguidade = case id when $1 then 1 when $2 then 5 end where id in ($1, $2)', [militar.SOUSA, militar.ROCHA]);
    try {
      await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
      expect(ultimo().blocos.map((b) => b.tipo)).toEqual(['tabela-do-mes', 'resumo']);
      // só os serviços desta escala: o ROCHA tem outros na Virada e nos oficiais, que não entram
      expect(linhasDoResumo()).toEqual([
        { posto: 'SD', nome: 'SOUSA', matricula: expect.any(String), servicos: [{ dia: 14, turno: '1º' }] },
        { posto: 'SD', nome: 'ROCHA', matricula: expect.any(String), servicos: [{ dia: 3, turno: '1º' }, { dia: 14, turno: '1º' }] },
      ]);
    } finally {
      await api.banco.query('update militar set antiguidade = null where id in ($1, $2)', [militar.SOUSA, militar.ROCHA]);
    }
  });

  it('o resumo não depende de "Militares no documento": com "só os escalados" ele também vem', async () => {
    await gerar(gerador, { tipo: 'escala_do_mes', escalaId: completa, mes });
    expect(linhasDoResumo()).toEqual([{ posto: 'SD', nome: 'SOUSA', matricula: expect.any(String), servicos: [{ dia: 5, turno: '1º' }] }]);
  });

  // 6.285 (item 244): a coluna Serviço, depois da Matrícula, vem ligada; o campo da escala a desliga
  const tabelaDoPdf = () => {
    const b = ultimo().blocos.find((x) => x.tipo === 'tabela-do-mes');
    return b?.tipo === 'tabela-do-mes' ? b : null;
  };
  it('a coluna Serviço vem ligada, e cada linha leva o nome do serviço dela; a vaga vazia, sem serviço', async () => {
    await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
    expect(tabelaDoPdf()!.comServico).toBe(true);
    const linhas = tabelaDoPdf()!.dias.flatMap((d) => d.turnos.flatMap((t) => t.linhas));
    expect(linhas.filter((l) => l.nome).map((l) => l.servico)).toEqual(linhas.filter((l) => l.nome).map(() => 'Pronto'));
    expect(linhas.filter((l) => !l.nome).every((l) => l.servico === '')).toBe(true);
    await gerar(gerador, { tipo: 'escala_do_mes', escalaId: jes, mes });
    expect(tabelaDoPdf()!.dias.flatMap((d) => d.turnos.flatMap((t) => t.linhas)).find((l) => l.nome === 'SOUSA')!.servico).toBe('JES');
  });

  it('com "Informar o serviço do militar no PDF" em Não, o PDF não leva a coluna', async () => {
    await api.banco.query('update escala set servico_no_pdf = false where id = $1', [ordinaria]);
    try {
      await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
      expect(tabelaDoPdf()!.comServico).toBe(false);
    } finally {
      await api.banco.query('update escala set servico_no_pdf = true where id = $1', [ordinaria]);
    }
  });

  it('com "Resumo por militar no documento" em Não, o PDF fica como antes: só a tabela', async () => {
    await api.banco.query('update escala set resumo_por_militar = false where id = $1', [ordinaria]);
    try {
      await gerar(gerador, { tipo: 'escala_do_mes', escalaId: ordinaria, mes });
      expect(ultimo().blocos.map((b) => b.tipo)).toEqual(['tabela-do-mes']);
    } finally {
      await api.banco.query('update escala set resumo_por_militar = true where id = $1', [ordinaria]);
    }
  });

  it('Review Focus 4: a escala publicada sem ninguém escalado no mês não leva o resumo (nem o título): só a tabela', async () => {
    const vazia = await inserir(api.banco, 'escala', { unidade_id: secao(), nome: 'Vazia', titulo: 'Escala Vazia', militares_doc: 'todos', dias_doc: 'todos' });
    await inserir(api.banco, 'escala_servico', { escala_id: vazia, servico_id: servico.Pronto!.id, ordem: 1 }, 'escala_id');
    await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao, mudou_em) values ($1, $2::date, 'publicada', false, '2026-11-28T15:00:00Z')", [vazia, `${mes}-01`]);
    expect((await gerar(gerador, { tipo: 'escala_do_mes', escalaId: vazia, mes })).status).toBe(201);
    expect(ultimo().blocos.map((b) => b.tipo)).toEqual(['tabela-do-mes']);
    expect(linhasDoResumo()).toBeNull();
  });

  it('a prévia leva o resumo, com o carimbo no cabeçalho', async () => {
    await gerar(gerador, { tipo: 'escala_do_mes', escalaId: jes, mes });
    expect(ultimo().cabecalho.estado).toEqual({ previa: true, sigla: '1ª SB', aviso: true });
    expect(linhasDoResumo()).toEqual([{ posto: 'SD', nome: 'SOUSA', matricula: expect.any(String), servicos: [{ dia: 20, turno: '1º' }] }]);
  });

  it('o PDF do efetivo do dia não leva o resumo', async () => {
    const r = await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(14) });
    expect(r.status).toBe(201);
    expect(ultimo().blocos.map((b) => b.tipo)).not.toContain('resumo');
  });
});

describe('o PDF do efetivo do dia', () => {
  it('o dia sem nada visível responde 400 com a frase, e não guarda documento', async () => {
    const r = await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(21) });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe('Nenhuma escala está aberta para você neste dia.');
    expect(desenhados).toHaveLength(0);
  });

  it('cada cartão obedece aos "Dias no documento" da escala dele: com "só os dias com escalados", só a guarnição ativada entra', async () => {
    const r14 = await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(14) });
    expect(r14.status).toBe(201);
    expect(((await r14.json()) as DocumentoNoHistorico)).toMatchObject({ tipo: 'efetivo_do_dia', titulo: 'Efetivo do dia · 1ª SB', referencia: dia(14) });
    const d14 = ultimo();
    const guarnicoes14 = d14.blocos.flatMap((b) => (b.tipo === 'turno' ? b.guarnicoes : []));
    expect(guarnicoes14.map((g) => [g.nome, g.viatura, g.horario])).toEqual([['ABT', 'ABT 01', null]]);
    expect(guarnicoes14[0]!.linhas.map((l) => (l.vaga ? [l.funcao, 'vaga'] : [l.funcao, l.nome, l.servico]))).toEqual([['Chefe', 'SOUSA', 'Pronto'], ['Motorista', 'ROCHA', 'Pronto']]);
    // 6.161.3: sem a linha "Escalas do dia", sem o horário no título e sem a assinatura
    expect(d14.blocos.map((b) => b.tipo)).toEqual(['turno']);
    expect(d14.blocos[0]).toMatchObject({ titulo: 'Turno A', horario: '8h às 20h' });
    expect(d14.titulo).toBe('Efetivo do dia · 1ª SB');
    expect(d14.subtitulo).toBe(diaPorExtenso(dia(14)));
    expect(d14.assinatura).toBeNull();
    desenhados.length = 0;
    await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(3) });
    expect(ultimo().blocos.flatMap((b) => (b.tipo === 'turno' ? b.guarnicoes : []))).toEqual([]);
  });

  // 6.181 (decisão B, ajustada pela DESIGN em 13/12): a guarnição abaixo do mínimo por quem saiu por afastamento continua no PDF, com todas as linhas, mesmo na escala dos "dias com escalados";
  // as outras guarnições incompletas continuam fora
  it('a guarnição abaixo do mínimo por quem saiu por afastamento continua no PDF, com todas as linhas, inclusive as vagas comuns', async () => {
    const curso = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Curso'")).rows[0]!.id;
    // dia 26: só o ROCHA, na função Motorista da ABT (a Chefe fica sem ninguém), afastado por Curso; a escala Ordinária mostra só os dias com escalados
    const a = await alocar('ROCHA', ordinaria, 'Pronto', dia(26), 'Motorista');
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.ROCHA, tipo_afastamento_id: curso, inicio: dia(26), fim: dia(26) });
    try {
      expect((await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(26) })).status).toBe(201);
      const guarnicoes = ultimo().blocos.flatMap((b) => (b.tipo === 'turno' ? b.guarnicoes : []));
      expect(guarnicoes.map((g) => g.nome)).toEqual(['ABT']);
      expect(guarnicoes[0]!.linhas).toEqual([
        { funcao: 'Chefe', vaga: true },
        { funcao: 'Motorista', vaga: true, saiuPorAfastamento: { posto: 'SD', nome: 'ROCHA', matricula: expect.any(String), motivo: 'Curso' } },
      ]);
    } finally {
      await api.banco.query('delete from afastamento where id = $1', [af]);
      await api.banco.query('delete from alocacao where id = $1', [a]);
    }
  });

  it('a guarnição incompleta sem ninguém que saiu continua fora do PDF, nas escalas dos dias com escalados', async () => {
    // dia 27: só o SOUSA, na Chefe da ABT; falta o Motorista, e ninguém saiu por afastamento
    const a = await alocar('SOUSA', ordinaria, 'Pronto', dia(27), 'Chefe');
    try {
      expect((await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(27) })).status).toBe(201);
      expect(ultimo().blocos.flatMap((b) => (b.tipo === 'turno' ? b.guarnicoes : []))).toEqual([]);
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [a]);
    }
  });

  it('o efetivo com a prévia dos oficiais, gerado por quem a vê, abre também para o soldado da unidade: o PDF é a foto do que o gerador via (RN-118, decisão de 16/12/2026)', async () => {
    const r = await api.pedir('escalante', 'POST', '/api/visualizacao/documentos', { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(22) });
    expect(r.status).toBe(201);
    const doc = (await r.json()) as DocumentoNoHistorico;
    expect(doc.previa).toBe(true);
    expect((await daA.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`)).status).toBe(200);
    const deA = (await (await daA.pedir('GET', `/api/visualizacao/unidades/${secao()}/documentos`)).json()) as DocumentoNoHistorico[];
    expect(deA.map((d) => d.id)).toContain(doc.id);
    expect((await gerador.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`)).status).toBe(200);
  });

  it('no último dia do mês, o turno das 06h do dia 1 em prévia faz o documento ser prévia, e o efetivo do dia abre para toda conta, a de outra unidade inclusive (revisão final, achado 2; 6.229; decisão de 16/12/2026)', async () => {
    const r = await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: diasDoMes(mes).at(-1)! });
    expect(r.status).toBe(201);
    const doc = (await r.json()) as DocumentoNoHistorico;
    expect(doc.previa).toBe(true);
    // 6.161.3: a prévia só com o carimbo e a marca d'água; o turno das 06h do dia seguinte é do Turno B, com o horário dele, e a linha não diz "· prévia"
    expect(ultimo().cabecalho.estado).toEqual({ previa: true, sigla: '1ª SB', aviso: false });
    const turnos = ultimo().blocos.flatMap((b) => (b.tipo === 'turno' ? [b] : []));
    expect(turnos.map((t) => [t.titulo, t.horario])).toEqual([['Turno A', '8h às 20h'], ['Turno B', '20h às 8h']]);
    expect(turnos[1]!.guarnicoes.map((g) => [g.nome, g.horario])).toEqual([['ABT', '6h às 8h']]);
    expect(turnos[1]!.guarnicoes[0]!.linhas.flatMap((l) => (l.vaga ? [] : [[l.nome, l.servico]]))).toEqual([['SOUSA', 'Madrugada']]);
    expect((await daA.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`)).status).toBe(200);
    expect((await daB.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`)).status).toBe(200);
  });

  // 6.202 (item 166): o serviço das 07h às 19h é do próprio dia, no Turno A, antes do das 08h, com o horário dele
  it('o das 07h às 19h sai no PDF do próprio dia, no Turno A e na frente', async () => {
    const cedo = await inserir(api.banco, 'servico', { unidade_id: secao(), nome: 'Cedo', tipo: 'ordinario', cor: '#8C4A7A' });
    const turnoCedo = await inserir(api.banco, 'turno', { servico_id: cedo, letra: 'A', inicio: '07:00', fim: '19:00' });
    await inserir(api.banco, 'escala_servico', { escala_id: completa, servico_id: cedo, ordem: 8 }, 'escala_id');
    const ids = [
      await inserir(api.banco, 'alocacao', { militar_id: militar.LIMA, escala_id: completa, servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno, data: dia(27), origem: 'manual', guarnicao_id: abt, funcao_id: funcao.Chefe }),
      await inserir(api.banco, 'alocacao', { militar_id: militar.ROCHA, escala_id: completa, servico_id: cedo, turno_id: turnoCedo, data: dia(27), origem: 'manual', guarnicao_id: abt, funcao_id: funcao.Chefe }),
    ];
    try {
      expect((await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(27) })).status).toBe(201);
      const linhas = ultimo().blocos.flatMap((b) => (b.tipo === 'turno' ? b.guarnicoes.map((g) => [b.titulo, g.nome, g.horario]) : []));
      expect(linhas).toEqual([['Turno A', 'ABT', '7h às 19h'], ['Turno A', 'ABT', null]]);
    } finally {
      await api.banco.query('delete from alocacao where id = any($1::uuid[])', [ids]);
    }
  });

  it('a ordem no turno: a meta do dia primeiro, depois a hora de início (6.161.3)', async () => {
    // a APH (prioridade 2) às 08h, fora da meta; a ABT (prioridade 1) às 10h, na meta do dia 9; no dia 10, sem meta, vem a das 08h
    const aph = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${secao()}/guarnicoes`, {
      nome: 'APH', vigencia: mes, versao: { viatura: 'APH 01', tipoViatura: null, prioridade: 2, ativa: true, composicao: [{ funcaoId: funcao.Chefe, minimo: 1, maximo: 1, cnhExigida: null }] },
    })).json()) as { id: string }).id;
    const reforco = await inserir(api.banco, 'servico', { unidade_id: secao(), nome: 'Reforço', tipo: 'ordinario', cor: '#1F6F8B' });
    const turnoDoReforco = await inserir(api.banco, 'turno', { servico_id: reforco, letra: 'A', inicio: '10:00', fim: '18:00' });
    await inserir(api.banco, 'escala_servico', { escala_id: completa, servico_id: reforco, ordem: 2 }, 'escala_id');
    for (const d of [dia(9), dia(10)]) {
      await inserir(api.banco, 'alocacao', { militar_id: militar.LIMA, escala_id: completa, servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno, data: d, origem: 'manual', guarnicao_id: aph, funcao_id: funcao.Chefe });
      await inserir(api.banco, 'alocacao', { militar_id: militar.ROCHA, escala_id: completa, servico_id: reforco, turno_id: turnoDoReforco, data: d, origem: 'manual', guarnicao_id: abt, funcao_id: funcao.Chefe });
    }
    await gravarMetaDoDia(api.banco, secao(), dia(9), [abt]);
    const ordem = () => ultimo().blocos.flatMap((b) => (b.tipo === 'turno' ? b.guarnicoes.map((g) => [b.titulo, g.nome, g.horario]) : []));
    expect((await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(9) })).status).toBe(201);
    expect(ordem()).toEqual([['Turno A', 'ABT', '10h às 18h'], ['Turno A', 'APH', null]]);
    expect((await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(10) })).status).toBe(201);
    expect(ordem()).toEqual([['Turno A', 'APH', null], ['Turno A', 'ABT', '10h às 18h']]);
  });

  // o turno A ou B do documento é testado em dia-de-servico.test.ts (6.202)
  it('o horário próprio (6.161.3)', () => {
    expect(horarioProprio('08:00', '20:00', 'A')).toBeNull();
    expect(horarioProprio('20:00', '08:00', 'B')).toBeNull();
    expect(horarioProprio('08:00', '16:00', 'A')).toBe('8h às 16h');
  });

  it('6.196: o número do SEI da permuta vai à linha do PDF e não à tela; a permuta sem número não o leva', async () => {
    const entrou = await alocar('SOUSA', ordinaria, 'Pronto', dia(24), 'Chefe');
    await alocar('ROCHA', ordinaria, 'Pronto', dia(24), 'Motorista');
    // a permuta tem sempre dois itens: o outro é o serviço que o LIMA ganhou em troca, noutro dia
    const devolvida = await alocar('LIMA', ordinaria, 'Pronto', dia(25));
    const permuta = await api.banco.transacao(async (tx) => {
      const id = await inserir(tx, 'permuta', { mes: `${mes}-01`, unidade_id: secao(), numero: 71, ano: Number(mes.slice(0, 4)), motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
      await inserir(tx, 'permuta_item', { permuta_id: id, alocacao_id: entrou, militar_original_id: militar.LIMA, militar_novo_id: militar.SOUSA, data: dia(24), servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno });
      await inserir(tx, 'permuta_item', { permuta_id: id, alocacao_id: devolvida, militar_original_id: militar.SOUSA, militar_novo_id: militar.LIMA, data: dia(25), servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno });
      return id;
    });
    const doChefe = async () => {
      expect((await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(24) })).status).toBe(201);
      return ultimo().blocos.flatMap((b) => (b.tipo === 'turno' ? b.guarnicoes : []))[0]!.linhas[0]!;
    };
    expect(await doChefe()).toMatchObject({ nome: 'SOUSA', saiu: { nome: 'LIMA', sei: null } });
    await api.banco.query("update permuta set numero_sei = '9999999999.000000/2026-00' where id = $1", [permuta]);
    expect(await doChefe()).toMatchObject({ nome: 'SOUSA', saiu: { nome: 'LIMA', sei: '9999999999.000000/2026-00' } });
    const tela = await daA.pedir('GET', `/api/visualizacao/unidades/${secao()}/efetivo/${dia(24)}`);
    const corpo = await tela.text();
    expect(corpo).toContain('LIMA');
    expect(corpo).not.toContain('9999999999');
  });

  it('o arquivo do efetivo se chama efetivo-{sigla}-{dia}.pdf', async () => {
    const doc = (await (await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: secao(), dia: dia(14) })).json()) as DocumentoNoHistorico;
    const r = await daA.pedir('GET', `/api/visualizacao/documentos/${doc.id}/pdf`);
    expect(r.headers.get('Content-Disposition')).toBe(`attachment; filename="efetivo-1a-sb-${dia(14)}.pdf"`);
  });

  it('o pedido inválido responde 400; a escala ou a unidade que não existe, 404', async () => {
    expect((await gerar(gerador, { tipo: 'escala_do_mes', escalaId: 'nao-e-id', mes })).status).toBe(400);
    expect((await gerar(gerador, { tipo: 'escala_do_mes', escalaId: '00000000-0000-4000-8000-000000000000', mes })).status).toBe(404);
    expect((await gerar(gerador, { tipo: 'efetivo_do_dia', unidadeId: '00000000-0000-4000-8000-000000000000', dia: dia(14) })).status).toBe(404);
    expect((await daA.pedir('GET', '/api/visualizacao/documentos/00000000-0000-4000-8000-000000000000/pdf')).status).toBe(404);
  });

// 6.161.4 (o achado da revisão da 6.161.2): as linhas de uma faixa do mês, com nomes fictícios
describe('as linhas de uma faixa do documento do mês (6.161.4)', () => {
  const ocupanteDe = (nome: string) => ({ alocacaoId: `a-${nome}`, acumuloId: null, acumulaCom: [], militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, motorista: false, cnh: [], matricula: '102300-0', servico: { id: 's1', nome: 'Pronto', cor: '#2F8F5B' }, letra: 'A' as const });
  const funcaoDe = (nome: string, minimo: number, ocupantes: string[]) => ({ funcaoId: `f-${nome}`, funcao: nome, minimo, maximo: null, cnhExigida: null, ocupantes: ocupantes.map(ocupanteDe) });
  const faixaDe = (funcoes: ReturnType<typeof funcaoDe>[], semPosto: string[] = []) => ({
    inicio: '08:00', fim: '20:00', noturna: false, turnos: [], guarnicoes: [{ guarnicaoId: 'g1', nome: 'ABT', viatura: null, prioridade: 1, funcoes, completa: true, faltam: [] }], semPosto: semPosto.map(ocupanteDe), removidos: [],
  });

  it('com "todos", a função de mínimo 2 com um ocupante dá o ocupante e uma vaga', () => {
    const linhas = linhasDaFaixa(faixaDe([funcaoDe('Socorrista', 2, ['ROCHA'])]), 'todos');
    // a vaga é a linha vazia de sempre (a da faixa sem nada), com o nome da função
    const vazia = linhasDaFaixa(faixaDe([]), 'todos')[0]!;
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toMatchObject({ funcao: 'Socorrista', nome: 'ROCHA' });
    expect(linhas[1]).toEqual({ ...vazia, guarnicao: 'ABT', funcao: 'Socorrista' });
  });

  it('com "todos", a função de mínimo 0 sem ninguém não dá linha; a faixa sem nada leva uma só, vazia', () => {
    const linhas = linhasDaFaixa(faixaDe([funcaoDe('Apoio', 0, [])]), 'todos');
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.funcao).not.toBe('Apoio');
    // com outra função que tem gente, a de mínimo 0 continua sem linha
    expect(linhasDaFaixa(faixaDe([funcaoDe('Apoio', 0, []), funcaoDe('Chefe', 1, ['ROCHA'])]), 'todos').map((l) => l.funcao)).toEqual(['Chefe']);
  });

  it('quem está sem posto vem depois das funções, como "Sem posto"', () => {
    const linhas = linhasDaFaixa(faixaDe([funcaoDe('Chefe', 1, ['ROCHA'])], ['LIMA']), 'escalados');
    expect(linhas.map((l) => [l.funcao, l.nome])).toEqual([['Chefe', 'ROCHA'], ['', 'LIMA']]);
  });

  // 6.269: a guarnição vai à parte da função (o PDF ganha a coluna Guarnição quando algum turno tem mais de uma)
  const guarnicaoDe = (nome: string, funcoes: ReturnType<typeof funcaoDe>[]) => ({ guarnicaoId: `g-${nome}`, nome, viatura: null, prioridade: 1, funcoes, completa: true, faltam: [] });
  const faixaCom = (guarnicoes: ReturnType<typeof guarnicaoDe>[], semPosto: string[] = []) => ({ ...faixaDe([], semPosto), guarnicoes });
  const diaCom = (faixas: ReturnType<typeof faixaCom>[]) => ({ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: faixas.map((f, i) => ({ turno: `${i + 1}º turno`, linhas: linhasDaFaixa(f, 'escalados') })) });

  it('a linha leva a guarnição à parte e a função sozinha', () => {
    const linhas = linhasDaFaixa(faixaCom([guarnicaoDe('Incêndio', [funcaoDe('Chefe', 1, ['SILVA'])]), guarnicaoDe('Apoio Aquartelado', [funcaoDe('Adjunto', 1, ['LIMA'])])]), 'escalados');
    expect(linhas.map((l) => [l.guarnicao, l.funcao, l.nome])).toEqual([['Incêndio', 'Chefe', 'SILVA'], ['Apoio Aquartelado', 'Adjunto', 'LIMA']]);
  });

  it('sem posto é o último grupo, com a função vazia', () => {
    const linhas = linhasDaFaixa(faixaCom([guarnicaoDe('Incêndio', [funcaoDe('Chefe', 1, ['SILVA'])])], ['LIMA']), 'escalados');
    expect(linhas.map((l) => [l.guarnicao, l.funcao, l.nome])).toEqual([['Incêndio', 'Chefe', 'SILVA'], ['Sem posto', '', 'LIMA']]);
  });

  it('6.285: quem está sem posto leva o serviço dele (a função fica vazia)', () => {
    const linhas = linhasDaFaixa(faixaCom([guarnicaoDe('Incêndio', [funcaoDe('Chefe', 1, ['SILVA'])])], ['LIMA']), 'escalados');
    expect(linhas.map((l) => [l.nome, l.servico])).toEqual([['SILVA', expect.any(String)], ['LIMA', expect.any(String)]]);
    expect(linhas.every((l) => l.servico !== '')).toBe(true);
  });

  it('a linha vazia única da faixa leva a guarnição vazia', () => {
    expect(linhasDaFaixa(faixaCom([]), 'todos')).toEqual([{ guarnicao: '', funcao: '', posto: '', nome: '', matricula: '', servico: '' }]);
  });

  it('com só escalados, a guarnição vazia não gera linha e não conta em temVariasGuarnicoes', () => {
    const f = faixaCom([guarnicaoDe('Incêndio', [funcaoDe('Chefe', 1, ['SILVA'])]), guarnicaoDe('Apoio', [funcaoDe('Adjunto', 1, [])])]);
    expect(linhasDaFaixa(f, 'escalados').map((l) => l.guarnicao)).toEqual(['Incêndio']);
    expect(temVariasGuarnicoes([diaCom([f])])).toBe(false);
  });

  it('temVariasGuarnicoes: uma faixa com duas guarnições em um dia basta; o sem posto não conta como guarnição', () => {
    const uma = faixaCom([guarnicaoDe('Incêndio', [funcaoDe('Chefe', 1, ['SILVA'])])]);
    const duas = faixaCom([guarnicaoDe('Incêndio', [funcaoDe('Chefe', 1, ['SILVA'])]), guarnicaoDe('Apoio', [funcaoDe('Adjunto', 1, ['LIMA'])])]);
    expect(temVariasGuarnicoes([diaCom([uma]), diaCom([uma, uma])])).toBe(false);
    expect(temVariasGuarnicoes([diaCom([uma]), diaCom([uma, duas])])).toBe(true);
    expect(temVariasGuarnicoes([diaCom([faixaCom([guarnicaoDe('Incêndio', [funcaoDe('Chefe', 1, ['SILVA'])])], ['LIMA'])])])).toBe(false);
  });
});
});
