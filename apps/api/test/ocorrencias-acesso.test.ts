import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { podeEditar, podeVerOcorrencia, quemDespacha, type OcorrenciaNoAcesso } from '../src/ocorrencias/acesso.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes das datas de 2027 escritas à mão neste arquivo, como era quando foi escrito (o dia de verdade depois delas dava 403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.210.1: quem despacha, quem vê e quem edita (decisões 1, 3, 4 e 6 do usuário, 14/12). O estado das vítimas é dado de saúde: o "quem vê" é a porta de tudo. Dados fictícios.
// O serviço 24h começa às 08h do dia 10/03/2027 e vai até as 08h do dia 11 (Recife é UTC−3).
let api: ApiDeTeste;
const p: Record<string, Pessoa> = {};
const ids: Record<string, string> = {};
const em = (iso: string) => new Date(iso);
const NO_SERVICO = em('2027-03-10T15:00:00Z'); // 12:00 do dia 10
const FIM_DO_SERVICO = em('2027-03-11T11:00:00Z'); // 08:00 do dia 11: o turno acabou

const ver = (quem: string, o: OcorrenciaNoAcesso, agora = NO_SERVICO) => podeVerOcorrencia(api.banco, p[quem]!.usuarioId, o, agora);
const edita = (quem: string, o: OcorrenciaNoAcesso, parte: Parameters<typeof podeEditar>[3], agora = NO_SERVICO) => podeEditar(api.banco, p[quem]!.usuarioId, o, parte, agora);
const despacha = (quem: string, agora = NO_SERVICO) => quemDespacha(api.banco, p[quem]!.usuarioId, agora);
/** Uma ocorrência gravada na 1ª SB (ou em `unidade`), no dia de serviço 10/03. */
async function ocorrencia(extra: Record<string, unknown> = {}): Promise<OcorrenciaNoAcesso> {
  const id = await inserir(api.banco, 'ocorrencia', { unidade_id: ids.sb, codigo_ibge: '2600001', natureza_id: ids.natureza, acionada_em: '2027-03-10T13:00:00Z', dia_de_servico: '2027-03-10', turno_do_mapa: 1, registrada_por: p.desp!.usuarioId, ...extra });
  const r = (await api.banco.query<{ unidade_id: string; dia: string; estado: OcorrenciaNoAcesso['estado']; encerrada_em: Date | string | null }>(
    "select unidade_id, to_char(dia_de_servico, 'YYYY-MM-DD') as dia, estado, encerrada_em from ocorrencia where id = $1", [id])).rows[0]!;
  return { id, unidadeId: r.unidade_id, diaDeServico: r.dia, estado: r.estado, encerradaEm: r.encerrada_em ? new Date(r.encerrada_em).toISOString() : null };
}
const empenhar = (o: OcorrenciaNoAcesso, extra: Record<string, unknown> = {}) => inserir(api.banco, 'ocorrencia_empenho', { ocorrencia_id: o.id, modelo_id: ids.abt, empenhada_em: '2027-03-10T13:05:00Z', ...extra });
/** Põe o militar na lista de quem estava no empenho. */
const naLista = (empenhoId: string, quem: string) => inserir(api.banco, 'ocorrencia_empenho_militar', { empenho_id: empenhoId, militar_id: p[quem]!.militarId });

beforeAll(async () => {
  api = await montarApi();
  ids.sb = api.ids.secao;
  ids.outraSb = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção fictícia', mae_id: api.ids.gb, desde: '2026-01-01' });
  ids.divop = await inserir(api.banco, 'unidade', { tipo: 'divisao', sigla: 'DivOpX', nome: 'Divisão fictícia', mae_id: api.ids.gb, desde: '2026-01-01' });
  ids.natureza = await inserir(api.banco, 'ocorrencia_natureza', { nome: 'Salvamento' });
  await inserir(api.banco, 'municipio', { codigo_ibge: '2600001', nome: 'Vila Fictícia' });
  ids.funcaoDesp = await inserir(api.banco, 'funcao', { unidade_id: ids.sb, nome: 'Despachante 1', despacha_ocorrencias: true });
  ids.funcaoChefe = await inserir(api.banco, 'funcao', { unidade_id: ids.sb, nome: 'Chefe', chefe_da_guarnicao: true });
  ids.funcaoAux = await inserir(api.banco, 'funcao', { unidade_id: ids.sb, nome: 'Auxiliar' });
  ids.abt = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: ids.sb, nome: 'ABT' });
  ids.apoio = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: ids.sb, nome: 'Apoio' });
  ids.servico = await inserir(api.banco, 'servico', { unidade_id: ids.sb, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  ids.turno = await inserir(api.banco, 'turno', { servico_id: ids.servico, letra: 'A', inicio: '08:00', fim: '08:00' });
  ids.escala = await inserir(api.banco, 'escala', { unidade_id: ids.sb, nome: 'Ordinário', titulo: 'Ordinário', militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(api.banco, 'escala_servico', { escala_id: ids.escala, servico_id: ids.servico, ordem: 1 }, 'escala_id');
  const gente: [string, string, string?, string?][] = [['desp', '100960-1'], ['chefe', '100961-2'], ['aux', '100962-3'], ['folga', '100963-4'], ['habil', '100964-5'], ['nada', '100965-6'], ['divisao', '100966-7']];
  for (const [nome, matricula] of gente) p[nome] = await entrarComo(api, { matricula, nome: nome.toUpperCase(), ...(nome === 'divisao' ? { nivel: { papel: 'escalante', unidadeId: ids.divop! } } : {}) });
  const alocar = (quem: string, funcao: string, guarnicao: string) =>
    inserir(api.banco, 'alocacao', { militar_id: p[quem]!.militarId, escala_id: ids.escala, servico_id: ids.servico, turno_id: ids.turno, data: '2027-03-10', funcao_id: funcao, modelo_id: guarnicao, origem: 'manual' });
  await alocar('desp', ids.funcaoDesp!, ids.apoio!);
  await alocar('chefe', ids.funcaoChefe!, ids.abt!);
  await alocar('aux', ids.funcaoAux!, ids.abt!);
  await inserir(api.banco, 'despachante_habilitado', { unidade_id: api.ids.gb, militar_id: p.habil!.militarId });
});
afterAll(async () => {
  await api.fechar();
});

describe('quem despacha (decisão 3): os três caminhos se somam', () => {
  it('escalado numa função que despacha, só enquanto está de serviço', async () => {
    expect(await despacha('desp')).toMatchObject({ despacha: true, por: 'escala' });
    expect(await despacha('desp', FIM_DO_SERVICO)).toMatchObject({ despacha: false, por: null });
    expect(await despacha('chefe')).toMatchObject({ despacha: false });
  });

  it('o habilitado despacha a qualquer hora, até ser tirado', async () => {
    expect(await despacha('habil', FIM_DO_SERVICO)).toMatchObject({ despacha: true, por: 'habilitado' });
    await api.banco.query('update despachante_habilitado set tirado_em = now() where militar_id = $1', [p.habil!.militarId]);
    expect(await despacha('habil')).toMatchObject({ despacha: false });
    await inserir(api.banco, 'despachante_habilitado', { unidade_id: api.ids.gb, militar_id: p.habil!.militarId });
  });

  it('quem assumiu despacha até as 08h', async () => {
    await inserir(api.banco, 'despacho_assumido', { militar_id: p.aux!.militarId, unidade_id: api.ids.gb, dia_de_servico: '2027-03-10' });
    expect(await despacha('aux')).toMatchObject({ despacha: true, por: 'assumido' });
    expect(await despacha('aux', em('2027-03-11T10:59:00Z'))).toMatchObject({ despacha: true });
    expect(await despacha('aux', FIM_DO_SERVICO)).toMatchObject({ despacha: false });
    await api.banco.query('delete from despacho_assumido');
  });
});

describe('quem vê (decisão 4)', () => {
  it('sem nível, competência, despacho nem guarnição empenhada, ninguém vê (Review Focus 1)', async () => {
    const o = await ocorrencia();
    for (const quem of ['nada', 'folga', 'aux', 'chefe']) expect(await ver(quem, o), quem).toBe(false);
  });

  it('o nível de acesso vale na SB e acima; a competência Ocorrências, no alcance dela', async () => {
    const daSb = await ocorrencia();
    const daOutra = await ocorrencia({ unidade_id: ids.outraSb });
    const u = (quem: 'gestorGb' | 'escalante' | 'admin', o: OcorrenciaNoAcesso) => podeVerOcorrencia(api.banco, api.usuarios[quem], o, NO_SERVICO);
    expect(await u('admin', daOutra)).toBe(true);
    expect(await u('gestorGb', daOutra)).toBe(true);
    expect(await u('escalante', daSb)).toBe(true);
    expect(await u('escalante', daOutra)).toBe(false);
    expect(await ver('divisao', daOutra)).toBe(false);
    await inserir(api.banco, 'competencia', { unidade_id: ids.divop, assunto: 'ocorrencias', alcance_unidade_id: api.ids.gb, inclui_abaixo: true, desde: '2026-01-01' });
    expect(await ver('divisao', daOutra)).toBe(true);
  });

  it('quem despacha vê as do grupamento', async () => {
    const daOutra = await ocorrencia({ unidade_id: ids.outraSb });
    expect(await ver('desp', daOutra)).toBe(true);
    expect(await ver('desp', daOutra, FIM_DO_SERVICO)).toBe(false);
  });

  it('a guarnição empenhada vê aquela ocorrência, enquanto está de serviço nela', async () => {
    const o = await ocorrencia();
    const outra = await ocorrencia();
    await empenhar(o);
    expect(await ver('chefe', o)).toBe(true);
    expect(await ver('aux', o)).toBe(true);
    expect(await ver('aux', outra)).toBe(false);
    expect(await ver('aux', o, FIM_DO_SERVICO)).toBe(false);
  });
});

describe('a guarnição empenhada é a que atendeu (revisão do acesso, 6.210.1)', () => {
  const NO_DIA_SEGUINTE = em('2027-03-11T15:00:00Z');

  it('quem estava na lista não volta a ver em outro dia, de serviço noutra função', async () => {
    const o = await ocorrencia();
    await naLista(await empenhar(o), 'aux');
    // o AUX está no dia seguinte numa outra guarnição, e o "chegou no zero" nunca foi marcado
    await inserir(api.banco, 'alocacao', { militar_id: p.aux!.militarId, escala_id: ids.escala, servico_id: ids.servico, turno_id: ids.turno, data: '2027-03-11', funcao_id: ids.funcaoAux, modelo_id: ids.apoio, origem: 'manual' });
    try {
      expect(await ver('aux', o, NO_DIA_SEGUINTE)).toBe(false);
    } finally {
      await api.banco.query("delete from alocacao where militar_id = $1 and data = '2027-03-11'", [p.aux!.militarId]);
    }
  });

  it('o empenho fechado só abre a quem está na lista dele, e não a quem rende a guarnição', async () => {
    const o = await ocorrencia();
    await naLista(await empenhar(o, { chegou_no_zero: '2027-03-10T15:00:00Z' }), 'chefe');
    expect(await ver('chefe', o)).toBe(true);
    expect(await ver('aux', o)).toBe(false);
    expect(await edita('aux', o, 'encerramento')).toBe(false);
  });

  it('o empenho esquecido aberto numa ocorrência finalizada não a abre às guarnições seguintes', async () => {
    const motivo = (await api.banco.query<{ id: string }>("select id from ocorrencia_motivo where nome = 'Atendida'")).rows[0]!.id;
    const o = await ocorrencia({ estado: 'finalizada', motivo_id: motivo, encerrada_em: '2027-03-10T14:00:00Z' });
    await naLista(await empenhar(o), 'chefe');
    expect(await ver('chefe', o)).toBe(true);
    expect(await ver('aux', o)).toBe(false);
  });

  it('sem grupamento acima, ninguém despacha (não vira o alcance da corporação)', async () => {
    await inserir(api.banco, 'despachante_habilitado', { unidade_id: api.ids.raiz, militar_id: p.nada!.militarId });
    try {
      expect(await despacha('nada')).toMatchObject({ despacha: false, por: null, gbs: [] });
    } finally {
      await api.banco.query('delete from despachante_habilitado where militar_id = $1', [p.nada!.militarId]);
    }
  });
});

describe('quem edita (decisões 1 e 6)', () => {
  it('aberta: o acionamento é de quem despacha; o andamento e o encerramento, também da guarnição empenhada (Review Focus 2)', async () => {
    const o = await ocorrencia();
    await empenhar(o);
    for (const parte of ['acionamento', 'andamento', 'encerramento'] as const) expect(await edita('desp', o, parte), parte).toBe(true);
    expect(await edita('aux', o, 'acionamento')).toBe(false);
    expect(await edita('aux', o, 'andamento')).toBe(true);
    expect(await edita('aux', o, 'encerramento')).toBe(true);
    expect(await edita('aux', o, 'anular')).toBe(true);
    expect(await edita('aux', o, 'andamento', FIM_DO_SERVICO)).toBe(false);
    expect(await edita('nada', o, 'andamento')).toBe(false);
    // o nível de acesso vê, mas não mexe na aberta (o acionamento é do despachante)
    expect(await podeEditar(api.banco, api.usuarios.gestorGb, o, 'acionamento', NO_SERVICO)).toBe(false);
  });

  it('finalizada: até as 08h do dia em que foi finalizada, quem despacha e a guarnição; depois, só nível ou competência', async () => {
    const motivo = (await api.banco.query<{ id: string }>("select id from ocorrencia_motivo where nome = 'Atendida'")).rows[0]!.id;
    const o = await ocorrencia({ estado: 'finalizada', motivo_id: motivo, encerrada_em: '2027-03-10T14:00:00Z' });
    await naLista(await empenhar(o, { chegou_no_zero: '2027-03-10T15:00:00Z' }), 'aux');
    for (const quem of ['desp', 'aux']) expect(await edita(quem, o, 'reabrir'), quem).toBe(true);
    expect(await edita('aux', o, 'andamento')).toBe(false);
    for (const quem of ['desp', 'aux']) expect(await edita(quem, o, 'reabrir', FIM_DO_SERVICO), quem).toBe(false);
    expect(await edita('habil', o, 'reabrir', FIM_DO_SERVICO)).toBe(false);
    expect(await podeEditar(api.banco, api.usuarios.gestorGb, o, 'reabrir', FIM_DO_SERVICO)).toBe(true);
    expect(await edita('divisao', o, 'anular', FIM_DO_SERVICO)).toBe(true);
  });
});
