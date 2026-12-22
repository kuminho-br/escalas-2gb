import { MSG_QUEM_REGISTRA, type Instrucao, type MinhasInstrucoes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.284: quem registra a instrução da unidade U no dia D. O gestor; quem tem lotação em D em U ou numa unidade de baixo; quem tem alocação em U no dia (o externo). Sem adjunto pré-marcado.
// Dados fictícios (D7), dezembro de 2026: a 1ª SB (secao) abaixo do 2º GB (gestorGb), um pelotão abaixo da 1ª SB e a 8ª SB, irmã da 1ª.
fixarHoje('2026-12-03'); // hoje é o dia 3: fora da gestão só se registra no próprio dia (6.117)

let api: ApiDeTeste;
let instrucao: string;
let pelotao: string;
let outra: string;
let servico: { id: string; a: string };
let escala: string;
const pessoa: Record<string, Pessoa> = {};
const DATA = '2026-12-03';
const secao = () => `/api/unidades/${api.ids.secao}`;

const lotar = (quem: string, unidadeId: string, desde = '2026-10-01', ate: string | null = null) =>
  inserir(api.banco, 'rastreio', { militar_id: pessoa[quem]!.militarId, unidade_id: unidadeId, jornada: 'adm', desde, ate });
const ler = (quem: string, data = DATA) => pessoa[quem]!.pedir('GET', `${secao()}/aplicacao?data=${data}`);
const foto = async (quem: string, data = DATA): Promise<string[]> => {
  const bytes = new Uint8Array(1000);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  const f = new FormData();
  f.append('data', data);
  f.append('arquivo', new File([bytes], 'foto.jpg', { type: 'image/jpeg' }));
  const r = await pessoa[quem]!.pedir('POST', `${secao()}/aplicacao/fotos`, f);
  return r.status === 201 ? [((await r.json()) as { id: string }).id] : [];
};
const enviar = async (quem: string, data = DATA) =>
  pessoa[quem]!.pedir('PUT', `${secao()}/aplicacao`, { instrucaoId: instrucao, data, horario: '10:00', quemMinistrou: 'O adjunto de dia', adjuntoId: null, participacao: [], fotos: await foto(quem, data) });
const minhas = async (quem: string) => (await (await pessoa[quem]!.pedir('GET', '/api/minhas-instrucoes')).json()) as MinhasInstrucoes;
const recusa = async (r: Response) => ((await r.clone().json()) as { erro?: string }).erro;

beforeAll(async () => {
  api = await montarApi();
  pelotao = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'Pel A', nome: 'Pelotão A', mae_id: api.ids.secao, desde: '2026-11-01' });
  outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção de Bombeiros', mae_id: api.ids.gb, desde: '2026-11-01' });
  for (const [k, n] of ['DALVA', 'BAIXO', 'ALTO', 'FORA', 'EXTERNO', 'SAIU', 'CHEGOU', 'DESERVICO', 'FOLGA', 'FERIAS'].entries()) pessoa[n] = await entrarComo(api, { matricula: `10096${k}-${(k + 1) % 10}`, nome: n });
  await lotar('DALVA', api.ids.secao);
  await lotar('BAIXO', pelotao);
  await lotar('ALTO', api.ids.gb);
  await lotar('FORA', outra);
  await lotar('EXTERNO', outra);
  // saiu da 1ª SB no dia 2 (era dela no dia 1); chegou nela no dia 2 (não era no dia 1)
  await lotar('SAIU', api.ids.secao, '2026-10-01', '2026-12-02');
  await lotar('CHEGOU', api.ids.secao, '2026-12-02');
  await lotar('DESERVICO', api.ids.secao);
  await lotar('FOLGA', api.ids.secao);
  await lotar('FERIAS', api.ids.secao);
  const tipoDeAfastamento = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: pessoa.FERIAS!.militarId, tipo_afastamento_id: tipoDeAfastamento, inicio: '2026-12-01', fim: '2026-12-10' });
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  servico = { id, a: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '07:00', fim: '19:00' }) };
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.id] })).status).toBe(200);
  const alocar = (quem: string) => inserir(api.banco, 'alocacao', { militar_id: pessoa[quem]!.militarId, escala_id: escala, servico_id: servico.id, turno_id: servico.a, data: DATA, funcao_id: null, origem: 'manual' });
  await alocar('EXTERNO');
  await alocar('DESERVICO');
  instrucao = ((await (await api.pedir('gestorGb', 'POST', `${secao()}/instrucoes`, { titulo: 'Salvamento aquático', objetivo: '', inicio: '2026-12-01', fim: '2026-12-06', quemMinistra: 'O adjunto de dia' })).json()) as Instrucao).id;
});
afterAll(async () => {
  await api.fechar();
});

describe('quem registra a instrução da unidade (6.284)', () => {
  it('o cartão "Registrar a instrução de hoje" vai a quem está de serviço hoje na unidade da lotação, e não ao lotado que está de folga', async () => {
    expect((await minhas('DESERVICO')).registrarHoje).toEqual({ unidadeId: api.ids.secao, data: DATA, enviado: false });
    expect((await minhas('FOLGA')).registrarHoje).toBeNull();
    // quem está de serviço numa unidade que não é a da lotação dele não recebe o cartão (EXTERNO é lotado na 8ª SB)
    expect((await minhas('EXTERNO')).registrarHoje).toBeNull();
  });

  it('o item do menu ("Registrar a instrução de hoje") vai a quem é da unidade, esteja de serviço ou não; quem está afastado ou sem lotação não o recebe', async () => {
    expect((await minhas('DESERVICO')).registraNaLotacao).toEqual({ unidadeId: api.ids.secao });
    expect((await minhas('FOLGA')).registraNaLotacao).toEqual({ unidadeId: api.ids.secao });
    // o externo é lotado noutra unidade: o item aponta para a unidade da lotação dele, não para a em que tirou serviço
    expect((await minhas('EXTERNO')).registraNaLotacao).toEqual({ unidadeId: outra });
    expect((await minhas('ALTO')).registraNaLotacao).toEqual({ unidadeId: api.ids.gb });
    // afastado hoje (6.181) e quem já saiu da unidade: nada
    expect((await minhas('FERIAS')).registraNaLotacao).toBeNull();
    expect((await minhas('SAIU')).registraNaLotacao).toBeNull();
    expect((await ler('FERIAS')).status).toBe(403);
  });

  it('quem é lotado na unidade e não está de serviço abre e grava o registro, com foto e no prazo', async () => {
    const r = await ler('DALVA');
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
    const e = await enviar('DALVA');
    expect(e.status, JSON.stringify(await e.clone().json())).toBe(200);
  });

  it('quem é lotado numa unidade abaixo da do registro também grava', async () => {
    expect((await ler('BAIXO')).status).toBe(200);
    const e = await enviar('BAIXO');
    expect(e.status, JSON.stringify(await e.clone().json())).toBe(200);
  });

  it('quem é lotado numa unidade acima, sem ser gestor nem estar de serviço, recebe 403 com a frase', async () => {
    const r = await ler('ALTO');
    expect(r.status).toBe(403);
    expect(await recusa(r)).toBe(MSG_QUEM_REGISTRA);
    expect(MSG_QUEM_REGISTRA).toBe('Só quem é desta unidade, ou estava de serviço nela no dia, registra a instrução.');
    const e = await pessoa.ALTO!.pedir('PUT', `${secao()}/aplicacao`, { instrucaoId: instrucao, data: DATA, horario: '10:00', quemMinistrou: 'x', adjuntoId: null, participacao: [], fotos: [] });
    expect([e.status, await recusa(e)]).toEqual([403, MSG_QUEM_REGISTRA]);
    const f = new FormData();
    f.append('data', DATA);
    f.append('arquivo', new File([new Uint8Array(10)], 'foto.jpg', { type: 'image/jpeg' }));
    const p = await pessoa.ALTO!.pedir('POST', `${secao()}/aplicacao/fotos`, f);
    expect([p.status, await recusa(p)]).toEqual([403, MSG_QUEM_REGISTRA]);
  });

  it('quem é de outra unidade (irmã) recebe 403', async () => {
    const r = await ler('FORA');
    expect([r.status, await recusa(r)]).toEqual([403, MSG_QUEM_REGISTRA]);
  });

  it('o externo com alocação na unidade no dia continua gravando', async () => {
    expect((await ler('EXTERNO')).status).toBe(200);
    const e = await enviar('EXTERNO');
    expect(e.status, JSON.stringify(await e.clone().json())).toBe(200);
  });

  it('vale a lotação no dia do registro, não a de hoje: quem saiu depois do dia 1 abre o do dia 1; quem só chegou depois do dia 1 recebe 403', async () => {
    expect((await ler('SAIU', '2026-12-01')).status).toBe(200);
    expect((await ler('CHEGOU', '2026-12-01')).status).toBe(403);
    // e no dia de hoje é o contrário
    expect((await ler('SAIU')).status).toBe(403);
    expect((await ler('CHEGOU')).status).toBe(200);
  });

  it('o gestor segue registrando, em qualquer dia', async () => {
    expect((await api.pedir('gestorGb', 'GET', `${secao()}/aplicacao?data=2026-12-01`)).status).toBe(200);
    expect((await api.pedir('gestorGb', 'GET', `${secao()}/aplicacao?data=${DATA}`)).status).toBe(200);
  });

  it('o prazo continua: fora da gestão só se registra no próprio dia', async () => {
    const r = await enviar('DALVA', '2026-12-01');
    expect(r.status).toBe(400);
    expect(await recusa(r)).toBe('Fora da gestão, a instrução só é registrada no próprio dia.');
  });

  it('a resposta de GET /aplicacao não traz mais o adjunto pré-marcado', async () => {
    const corpo = (await (await ler('DALVA')).json()) as Record<string, unknown>;
    expect(corpo).not.toHaveProperty('adjuntoEscalado');
    expect(corpo).toHaveProperty('deServicoNoDia');
  });

  it('registrar é de toda a unidade, mas conduzir o Quiz segue de quem está de serviço (ou cuida da Instrução)', async () => {
    const baralhos = (quem: string) => pessoa[quem]!.pedir('GET', `/api/quiz/baralhos?unidade=${api.ids.secao}`);
    expect((await baralhos('DESERVICO')).status).toBe(200);
    expect((await baralhos('DALVA')).status).toBe(403);
  });

  it('depois do envio, o cartão de quem está de serviço volta ao normal (enviado)', async () => {
    expect((await minhas('DESERVICO')).registrarHoje).toEqual({ unidadeId: api.ids.secao, data: DATA, enviado: true });
  });
});
