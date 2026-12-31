import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, ligarNomeUnicoNaLinha } from './banco-teste.ts';
import { formulario, planilha } from './planilha-teste.ts';

// 6.306.1: na importação, o nome que bate com um item que a unidade herda de cima liga a ele (nada é criado, nada de cima muda). Árvore fictícia da carga de teste: CBMPE (raiz) › 2º GB › 1ª SB e 2ª SB.
let api: ApiDeTeste;
let sb2: string;
const CAB_T = ['SERVIÇO', 'TURNO', 'HORÁRIO INÍCIO', 'HORÁRIO FIM', 'DURAÇÃO', 'TIPO DE SERVIÇO', 'ORIGEM'];
const CAB_E = ['ESCALA', 'SERVIÇOS', 'TÍTULO', 'MILITARES', 'DIAS'];
const CAB_V = ['VIGÊNCIA (A PARTIR DE)', 'ESCALA', 'TURNO', 'GUARNIÇÃO'];
const CAB_G = ['VIGÊNCIA', 'GUARNIÇÃO', 'VIATURA', 'TIPO', 'ATIVAR', 'PRIORIDADE', 'CNH', 'FUNÇÃO', 'MÍNIMO', 'MÁXIMO'];
type Previa = { novos: { chave: string }[]; alterados: { chave: string }[]; iguais: number; problemas: { aba: string; linha: number; mensagem: string }[]; avisos: string[] };
type Celula = string | number;

beforeAll(async () => {
  api = await montarApi();
  await ligarNomeUnicoNaLinha(api.banco);
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
});
afterAll(async () => {
  await api.fechar();
});

const siglaDe = async (id: string) => (await api.banco.query<{ sigla: string }>('select sigla from unidade where id = $1', [id])).rows[0]!.sigla;
async function importar(caminho: string, abas: Record<string, Celula[][]>, confirmar = false, unidade = api.ids.secao, quem: 'escalante' | 'admin' = 'escalante'): Promise<Previa> {
  const r = await api.pedir(quem, 'POST', `/api/unidades/${unidade}/importacao/${caminho}${confirmar ? '?confirmar=1' : ''}`, formulario(await planilha(abas)));
  expect(r.status).toBe(200);
  return (await r.json()) as Previa;
}
const servicosEscalas = (t: Celula[][], e: Celula[][] = [], v: Celula[][] = [], confirmar = false, unidade = api.ids.secao, quem: 'escalante' | 'admin' = 'escalante') =>
  importar('servicos-escalas', { TURNOS: [CAB_T, ...t], ESCALAS: [CAB_E, ...e], 'GUARNIÇÕES POR ESCALA': [CAB_V, ...v] }, confirmar, unidade, quem);
const conta = async (tabela: string, unidade: string, nome: string) =>
  (await api.banco.query<{ n: number }>(`select count(*)::int as n from ${tabela} where unidade_id = $1 and lower(btrim(nome)) = lower($2)`, [unidade, nome])).rows[0]!.n;
const turnosDe = async (servicoId: string) => (await api.banco.query<{ letra: string; inicio: string; fim: string }>("select letra, to_char(inicio, 'HH24:MI') as inicio, to_char(fim, 'HH24:MI') as fim from turno where servico_id = $1 order by letra", [servicoId])).rows;
async function servicoDeCima(unidade: string, nome: string, tipo = 'ordinario', turnos: [string, string, string][] = [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]) {
  const id = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B' });
  for (const [letra, inicio, fim] of turnos) await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  return id;
}

describe('serviços e escalas herdados (6.306.1)', () => {
  it('ligaServicoHerdado: o Pronto do CBMPE, na planilha da 1ª SB, não vira problema nem serviço novo, e a escala nova o pede', async () => {
    const pronto = await servicoDeCima(api.ids.raiz, 'Pronto');
    const t: Celula[][] = [['Pronto', 'A', '08:00', '20:00', 12, 'Ordinário', ''], ['Pronto', 'B', '20:00', '08:00', 12, 'Ordinário', '']];
    const e: Celula[][] = [['Ordinário LH', 'Pronto', '', 'TODOS', 'TODOS']];
    const previa = await servicosEscalas(t, e);
    expect(previa.problemas).toEqual([]);
    expect(previa.novos.map((n) => n.chave)).not.toContain('Serviço Pronto');
    expect(previa.novos.map((n) => n.chave)).toContain('Escala Ordinário LH');
    expect(previa.iguais).toBeGreaterThanOrEqual(1);
    await servicosEscalas(t, e, [], true);
    expect(await conta('servico', api.ids.secao, 'pronto')).toBe(0);
    const escala = (await api.banco.query<{ id: string }>("select id from escala where unidade_id = $1 and nome = 'Ordinário LH'", [api.ids.secao])).rows[0]!.id;
    expect((await api.banco.query<{ servico_id: string }>('select servico_id from escala_servico where escala_id = $1', [escala])).rows).toEqual([{ servico_id: pronto }]);
  });

  it('avisaHerdadoComTurnosDiferentes: a planilha com outro horário avisa com o texto exato, e o turno de cima não muda', async () => {
    const jes = await servicoDeCima(api.ids.raiz, 'JES', 'pjes', [['A', '08:00', '20:00']]);
    const previa = await servicosEscalas([['JES', 'A', '07:00', '19:00', 12, 'PJES', '']]);
    expect(previa.problemas).toEqual([]);
    expect(previa.avisos).toContain(`Serviço JES: é herdado de ${await siglaDe(api.ids.raiz)}; os turnos e o tipo da planilha não mudam o cadastro de lá.`);
    await servicosEscalas([['JES', 'A', '07:00', '19:00', 12, 'PJES', '']], [], [], true);
    expect(await turnosDe(jes)).toEqual([{ letra: 'A', inicio: '08:00', fim: '20:00' }]);
    expect(await conta('servico', api.ids.secao, 'jes')).toBe(0);
  });

  it('avisoUmaVez: o serviço herdado em várias linhas da planilha avisa uma vez só', async () => {
    await servicoDeCima(api.ids.raiz, 'Saldo Uma Vez', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
    const previa = await servicosEscalas([['Saldo Uma Vez', 'A', '09:00', '19:00', 10, '', ''], ['Saldo Uma Vez', 'B', '19:00', '09:00', 14, '', '']]);
    expect(previa.avisos.filter((a) => a.startsWith('Serviço Saldo Uma Vez:'))).toHaveLength(1);
  });

  it('escalaHerdada: a escala do 2º GB, na planilha da 1ª SB, entra em iguais com o aviso, e nada é gravado na 1ª SB', async () => {
    await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: 'Ordinário GB', titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
    const t: Celula[][] = [['Bioma LH', 'A', '08:00', '20:00', 12, 'Diária', '']];
    const e: Celula[][] = [['Ordinário GB', 'Bioma LH', '', 'TODOS', 'TODOS']];
    const v: Celula[][] = [['', 'Ordinário GB', 'A', 'Qualquer']];
    const previa = await servicosEscalas(t, e, v);
    expect(previa.problemas).toEqual([]);
    expect(previa.novos.map((n) => n.chave)).not.toContain('Escala Ordinário GB');
    expect(previa.avisos).toContain(`Escala Ordinário GB: é herdada de ${await siglaDe(api.ids.gb)}; os dados e os serviços da planilha não mudam o cadastro de lá.`);
    await servicosEscalas(t, e, v, true);
    expect(await conta('escala', api.ids.secao, 'Ordinário GB')).toBe(0);
  });

  describe('o aviso da escala herdada só sai quando a planilha difere (6.306.1.1)', () => {
    const avisosDa = (previa: Previa, nome: string) => previa.avisos.filter((a) => a.startsWith(`Escala ${nome}:`));
    /** a escala do 2º GB com um serviço de cima (turno A) e, se pedido, o vínculo de uma guarnição do 2º GB desde sempre */
    async function escalaDeCima(nome: string, titulo: string, comVinculo = false, vinculoDesde = '2000-01-01', guarnicaoAtiva = true) {
      const servico = await servicoDeCima(api.ids.raiz, `Svc ${nome}`, 'ordinario', [['A', '08:00', '20:00']]);
      const escala = await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome, titulo, militares_doc: 'todos', dias_doc: 'todos' });
      await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: servico, ordem: 1 }, 'escala_id');
      if (comVinculo) {
        const guarnicao = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: api.ids.gb, nome: `G ${nome}` });
        await inserir(api.banco, 'modelo_guarnicao_versao', { modelo_id: guarnicao, vigencia_desde: '2000-01-01', ativa: guarnicaoAtiva });
        const versao = await inserir(api.banco, 'escala_vinculo_versao', { escala_id: escala, vigencia_desde: vinculoDesde });
        await inserir(api.banco, 'escala_modelo_guarnicao', { versao_id: versao, modelo_id: guarnicao, inicio: '08:00', fim: '20:00' });
      }
      return { escala, servico };
    }

    it('escalaHerdadaIgualSemAviso: a mesma escala, igual à de cima, conta em iguais e não avisa', async () => {
      await escalaDeCima('Igual LH', 'ESCALA IGUAL');
      const previa = await servicosEscalas([], [['Igual LH', 'Svc Igual LH', 'ESCALA IGUAL', 'TODOS', 'TODOS']]);
      expect(previa.problemas).toEqual([]);
      expect(avisosDa(previa, 'Igual LH')).toEqual([]);
      expect(previa.iguais).toBeGreaterThanOrEqual(1);
    });

    it('escalaHerdadaCampoVazioNaoDifere: título, militares e dias vazios na planilha não contam como diferença', async () => {
      await escalaDeCima('Vazio LH', 'ESCALA VAZIO');
      const previa = await servicosEscalas([], [['Vazio LH', '', '', '', '']]);
      expect(avisosDa(previa, 'Vazio LH')).toEqual([]);
    });

    it('escalaHerdadaDiferenteAvisa: outro título sai com o aviso exato', async () => {
      await escalaDeCima('Titulo LH', 'ESCALA TITULO');
      const previa = await servicosEscalas([], [['Titulo LH', 'Svc Titulo LH', 'OUTRO TÍTULO', 'TODOS', 'TODOS']]);
      expect(avisosDa(previa, 'Titulo LH')).toEqual([`Escala Titulo LH: é herdada de ${await siglaDe(api.ids.gb)}; os dados e os serviços da planilha não mudam o cadastro de lá.`]);
    });

    it('escalaHerdadaComOutroServicoAvisa: um serviço a mais na planilha sai com o aviso', async () => {
      await escalaDeCima('Servico LH', 'ESCALA SERVICO');
      await servicoDeCima(api.ids.raiz, 'Extra LH', 'diaria', [['A', '08:00', '20:00']]);
      const previa = await servicosEscalas([], [['Servico LH', 'Svc Servico LH, Extra LH', 'ESCALA SERVICO', 'TODOS', 'TODOS']]);
      expect(avisosDa(previa, 'Servico LH')).toHaveLength(1);
    });

    it('vinculoDeCimaCriadoDepoisDaUnidade: o vínculo de cima que só começa neste mês, com a vigência vazia da planilha igual a ele, não avisa', async () => {
      await escalaDeCima('Mes LH', 'ESCALA MES', true, `${hojeRecife().slice(0, 7)}-01`);
      const previa = await servicosEscalas([], [], [['', 'Mes LH', 'A', 'G Mes LH']]);
      expect(previa.problemas).toEqual([]);
      expect(avisosDa(previa, 'Mes LH')).toEqual([]);
    });

    it('vinculoHerdadoNaoAvisaDeDesativada: a guarnição de cima desativada, num vínculo de escala herdada, não gera o aviso "o vínculo fica gravado" (nada se grava lá)', async () => {
      await escalaDeCima('Parada LH', 'ESCALA PARADA', true, '2000-01-01', false);
      const previa = await servicosEscalas([], [], [['', 'Parada LH', 'A', 'G Parada LH']]);
      expect(previa.avisos.filter((a) => a.includes('o vínculo fica gravado'))).toEqual([]);
    });

    it('escalaHerdadaSoNaAbaDeVinculos: a escala herdada que só aparece na aba de vínculos, igual à de cima, não avisa nem vira problema', async () => {
      await escalaDeCima('Vinc LH', 'ESCALA VINC', true);
      const previa = await servicosEscalas([], [], [['', 'Vinc LH', 'A', 'G Vinc LH']]);
      expect(previa.problemas).toEqual([]);
      expect(avisosDa(previa, 'Vinc LH')).toEqual([]);
      const diferente = await servicosEscalas([], [], [['', 'Vinc LH', '07:00-19:00', 'G Vinc LH']]);
      expect(diferente.problemas).toEqual([]);
      expect(avisosDa(diferente, 'Vinc LH')).toHaveLength(1);
    });
  });

  it('nomeDeBaixoContinuaRecusado: o nome de um serviço da 1ª SB, na planilha do 2º GB, segue sendo problema da 6.306', async () => {
    await servicoDeCima(api.ids.secao, 'Rotina LH', 'diaria', [['A', '08:00', '20:00']]);
    const previa = await servicosEscalas([['Rotina LH', 'A', '08:00', '20:00', 12, 'Diária', '']], [], [], false, api.ids.gb, 'admin');
    expect(previa.problemas).toEqual([expect.objectContaining({ aba: 'TURNOS', linha: 2, mensagem: expect.stringMatching(/^Já existe "Rotina LH" em .+, na mesma linha da árvore\. Escolha outro nome\.$/) })]);
  });

  it('escalaPedeHerdadoForaDeTurnos: a escala nova pede serviços de cima que a aba TURNOS nem lista, e a confirmação grava os ids deles', async () => {
    const pedido = await servicoDeCima(api.ids.raiz, 'Pedido LH');
    const previa = await servicosEscalas([['Bioma LH2', 'A', '08:00', '20:00', 12, 'Diária', '']], [['Escala Pede LH', 'Pedido LH, Bioma LH2', '', 'TODOS', 'TODOS']]);
    expect(previa.problemas).toEqual([]);
    await servicosEscalas([['Bioma LH2', 'A', '08:00', '20:00', 12, 'Diária', '']], [['Escala Pede LH', 'Pedido LH, Bioma LH2', '', 'TODOS', 'TODOS']], [], true);
    const ids = (await api.banco.query<{ servico_id: string }>("select es.servico_id from escala_servico es join escala e on e.id = es.escala_id where e.unidade_id = $1 and e.nome = 'Escala Pede LH' order by es.ordem", [api.ids.secao])).rows.map((r) => r.servico_id);
    const bioma = (await api.banco.query<{ id: string }>("select id from servico where unidade_id = $1 and nome = 'Bioma LH2'", [api.ids.secao])).rows[0]!.id;
    expect(ids).toEqual([pedido, bioma]);
  });

  it('vinculosDaEscalaHerdada: as linhas da aba de vínculos de uma escala herdada que nem está na aba ESCALAS são ignoradas, sem "não cadastrada"', async () => {
    await inserir(api.banco, 'escala', { unidade_id: api.ids.gb, nome: 'Só Vínculo LH', titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
    const previa = await servicosEscalas([['Bioma LH3', 'A', '08:00', '20:00', 12, 'Diária', '']], [], [['', 'Só Vínculo LH', 'A', 'Qualquer']]);
    expect(previa.problemas).toEqual([]);
  });

  it('proprioVemPrimeiro: o serviço que a própria unidade já tem (de antes da regra) é o da planilha: com horário novo, é alterado, e não há aviso de herdado', async () => {
    await servicoDeCima(api.ids.raiz, 'Saldo LH', 'ordinario', [['A', '08:00', '20:00']]);
    await api.banco.exec('alter table servico disable trigger nome_unico_na_linha');
    const proprio = await servicoDeCima(sb2, 'Saldo LH', 'ordinario', [['A', '08:00', '20:00']]);
    await api.banco.exec('alter table servico enable trigger nome_unico_na_linha');
    const previa = await servicosEscalas([['Saldo LH', 'A', '07:00', '19:00', 12, 'Ordinário', '']], [], [], false, sb2, 'admin');
    expect(previa.avisos.filter((a) => a.startsWith('Serviço Saldo LH'))).toEqual([]);
    expect(previa.alterados.map((a) => a.chave)).toContain('Serviço Saldo LH');
    await servicosEscalas([['Saldo LH', 'A', '07:00', '19:00', 12, 'Ordinário', '']], [], [], true, sb2, 'admin');
    expect(await turnosDe(proprio)).toEqual([{ letra: 'A', inicio: '07:00', fim: '19:00' }]);
  });

  it('herdadoInativoNaoLiga: o serviço de cima desativado não é ligado, e cai na recusa da 6.306', async () => {
    const id = await servicoDeCima(api.ids.raiz, 'Parado LH', 'diaria', [['A', '08:00', '20:00']]);
    await api.banco.query('update servico set ativo = false where id = $1', [id]);
    const previa = await servicosEscalas([['Parado LH', 'A', '08:00', '20:00', 12, 'Diária', '']]);
    expect(previa.problemas).toEqual([expect.objectContaining({ aba: 'TURNOS', mensagem: expect.stringContaining('Já existe "Parado LH"') })]);
  });

  it('variasLinhasHerdadas: várias linhas herdadas na planilha não viram problema (o herdado entra por uma consulta de candidatos por cadastro; a contagem de consultas é a do teste de tráfego)', async () => {
    const nomes = ['Lote A', 'Lote B', 'Lote C'];
    for (const n of nomes) await servicoDeCima(api.ids.raiz, n, 'diaria', [['A', '08:00', '20:00']]);
    const previa = await servicosEscalas(nomes.map((n) => [n, 'A', '08:00', '20:00', 12, 'Diária', '']));
    expect(previa.problemas).toEqual([]);
    expect(previa.iguais).toBeGreaterThanOrEqual(3);
  });
});

describe('guarnições herdadas (6.306.1)', () => {
  const linhas = (nome: string, minimo = 1): Celula[][] => [['', nome, 'ABT-01', 'Auto Bomba', 'SIM', 1, '', 'Função LH', minimo, minimo]];
  async function guarnicaoDeCima(nome: string, desde = hojeRecife().slice(0, 7)) {
    const funcao = (await api.banco.query<{ id: string }>("select id from funcao where nome = 'Função LH'")).rows[0]?.id ?? (await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Função LH' }));
    const g = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: api.ids.gb, nome });
    const v = await inserir(api.banco, 'modelo_guarnicao_versao', { modelo_id: g, vigencia_desde: `${desde}-01`, viatura: 'ABT-01', tipo_viatura: 'Auto Bomba', prioridade: 1, ativa: true });
    await inserir(api.banco, 'composicao', { modelo_versao_id: v, funcao_id: funcao, minimo: 1, maximo: 1, ordem: 1 });
    return g;
  }
  const versoes = async (guarnicao: string) => (await api.banco.query<{ n: number }>('select count(*)::int as n from modelo_guarnicao_versao where modelo_id = $1', [guarnicao])).rows[0]!.n;

  it('ligaGuarnicaoHerdada: a ABT 1 do 2º GB, na planilha da 1ª SB com a mesma composição, entra em iguais, sem problema, e nada é gravado na 1ª SB', async () => {
    const g = await guarnicaoDeCima('ABT 1 LH');
    const previa = await importar('guarnicoes', { 'GUARNIÇÕES': [CAB_G, ...linhas('ABT 1 LH')] });
    expect(previa.problemas).toEqual([]);
    expect(previa.novos).toEqual([]);
    expect(previa.iguais).toBeGreaterThanOrEqual(1);
    await importar('guarnicoes', { 'GUARNIÇÕES': [CAB_G, ...linhas('ABT 1 LH')] }, true);
    expect(await conta('modelo_guarnicao', api.ids.secao, 'ABT 1 LH')).toBe(0);
    expect(await versoes(g)).toBe(1);
  });

  it('guarnicaoDeCimaDoMesQueVem: a guarnição de cima em vigor só no mês da planilha também é ligada (o mês olhado é o da planilha, e não o de hoje)', async () => {
    const mes = somarMeses(hojeRecife().slice(0, 7), 1);
    await guarnicaoDeCima('ABT 3 LH', mes);
    const previa = await importar('guarnicoes', { 'GUARNIÇÕES': [CAB_G, [mes, 'ABT 3 LH', 'ABT-01', 'Auto Bomba', 'SIM', 1, '', 'Função LH', 1, 1]] });
    expect(previa.problemas).toEqual([]);
    expect(previa.novos).toEqual([]);
  });

  it('guarnicaoHerdadaIgualSemAviso: a mesma composição da de cima conta em iguais e não avisa', async () => {
    await guarnicaoDeCima('ABT Igual LH');
    const previa = await importar('guarnicoes', { 'GUARNIÇÕES': [CAB_G, ...linhas('ABT Igual LH')] });
    expect(previa.problemas).toEqual([]);
    expect(previa.avisos.filter((a) => a.startsWith('Guarnição ABT Igual LH'))).toEqual([]);
    expect(previa.iguais).toBeGreaterThanOrEqual(1);
  });

  it('guarnicaoHerdadaComHistorico: a planilha com a versão antiga e a de hoje, igual ao histórico de cima, não avisa', async () => {
    const hoje = hojeRecife().slice(0, 7);
    const funcao = (await api.banco.query<{ id: string }>("select id from funcao where nome = 'Função LH'")).rows[0]!.id;
    const g = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: api.ids.gb, nome: 'ABT Hist LH' });
    for (const [desde, minimo] of [['2000-01-01', 2], [`${hoje}-01`, 1]] as const) {
      const v = await inserir(api.banco, 'modelo_guarnicao_versao', { modelo_id: g, vigencia_desde: desde, viatura: 'ABT-01', tipo_viatura: 'Auto Bomba', prioridade: 1, ativa: true });
      await inserir(api.banco, 'composicao', { modelo_versao_id: v, funcao_id: funcao, minimo, maximo: minimo, ordem: 1 });
    }
    const previa = await importar('guarnicoes', { 'GUARNIÇÕES': [CAB_G, ['', 'ABT Hist LH', 'ABT-01', 'Auto Bomba', 'SIM', 1, '', 'Função LH', 2, 2], [hoje, 'ABT Hist LH', 'ABT-01', 'Auto Bomba', 'SIM', 1, '', 'Função LH', 1, 1]] });
    expect(previa.problemas).toEqual([]);
    expect(previa.avisos.filter((a) => a.startsWith('Guarnição ABT Hist LH'))).toEqual([]);
  });

  it('guarnicaoDeCimaSoDoMesQueVem: a de cima que só começa no mês que vem, com a planilha de vigência vazia e a do mês que vem diferentes dela, avisa (e a comparação usa a primeira versão de cima)', async () => {
    const mes = somarMeses(hojeRecife().slice(0, 7), 1);
    await guarnicaoDeCima('ABT Futura LH', mes);
    const previa = await importar('guarnicoes', { 'GUARNIÇÕES': [CAB_G, ...linhas('ABT Futura LH', 3), [mes, 'ABT Futura LH', 'ABT-01', 'Auto Bomba', 'SIM', 1, '', 'Função LH', 3, 3]] });
    expect(previa.problemas).toEqual([]);
    expect(previa.avisos.filter((a) => a.startsWith('Guarnição ABT Futura LH'))).toHaveLength(1);
  });

  it('guarnicaoHerdadaInvalidaContinuaProblema: a composição com CNH que não cabe numa categoria segue como linha com problema (decisão de 25/12)', async () => {
    await guarnicaoDeCima('ABT Ruim LH');
    const previa = await importar('guarnicoes', { 'GUARNIÇÕES': [CAB_G, ['', 'ABT Ruim LH', 'ABT-01', 'Auto Bomba', 'SIM', 1, 'A/B', 'Função LH', 1, 1]] });
    expect(previa.problemas).toEqual([expect.objectContaining({ aba: 'GUARNIÇÕES', mensagem: expect.stringContaining('CNH "A/B" não cabe numa categoria só') })]);
  });

  it('guarnicaoHerdadaComposicaoDiferente: o aviso exato, e nenhuma versão nova é gravada', async () => {
    const g = await guarnicaoDeCima('ABT 2 LH');
    const previa = await importar('guarnicoes', { 'GUARNIÇÕES': [CAB_G, ...linhas('ABT 2 LH', 3)] });
    expect(previa.problemas).toEqual([]);
    expect(previa.avisos).toContain(`Guarnição ABT 2 LH: é herdada de ${await siglaDe(api.ids.gb)}; a composição da planilha não muda o cadastro de lá.`);
    await importar('guarnicoes', { 'GUARNIÇÕES': [CAB_G, ...linhas('ABT 2 LH', 3)] }, true);
    expect(await versoes(g)).toBe(1);
    expect(await conta('modelo_guarnicao', api.ids.secao, 'ABT 2 LH')).toBe(0);
  });
});
