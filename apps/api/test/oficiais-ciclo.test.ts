// 6.141: a escala dos oficiais no ciclo das escalas — prévia, publicação, retificação e a trava do passado. Cenário fictício (D7), dezembro de 2026 (o relógio fica em 8/12).
import type { EscalaDosOficiais, EscalaVisivel, MeuServico } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { escalaDaRodada, type RodadaDeTeste } from './apoio-oficiais.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-08');

const MES = '2026-12';
const MOTIVO = 'Troca combinada na véspera do turno';
let api: ApiDeTeste;
let rodada: RodadaDeTeste;
let comum: string;
let alves: Pessoa;
let deCima: Pessoa;
let outro: string;
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const rota = (resto = '') => `${secao()}/oficiais/${MES}${resto}`;
const doGestor = (metodo: string, caminho: string, corpo?: unknown) => api.pedir('gestorGb', metodo, caminho, corpo);
const ler = async (): Promise<EscalaDosOficiais> => (await doGestor('GET', rota())).json();
const lancar = (n: number, militarId: string, extra: Record<string, unknown> = {}) => doGestor('POST', rota('/lancamentos'), { dia: dia(n), letra: 'A', servico: 'saldo', militarId, ...extra });
const idDoLancamento = async (n: number) => (await ler()).turnos.find((t) => t.dia === dia(n) && t.letra === 'A')!.alocacaoId!;
const estado = (qual: string, quem: 'gestorGb' | 'escalante' = 'gestorGb', escalaId = rodada.escalaId) => api.pedir(quem, 'POST', `/api/escalas/${escalaId}/mes/${MES}/${qual}`);
const linhaDoEstado = async () => (await api.banco.query<{ estado: string; em_retificacao: boolean }>('select estado, em_retificacao from escala_estado where escala_id = $1', [rodada.escalaId])).rows[0];
const meus = async (quem: Pessoa) => ((await (await quem.pedir('GET', `/api/eu/escala/${MES}`)).json()) as { servicos: MeuServico[] }).servicos;
const proximos = async (quem: Pessoa) => ((await (await quem.pedir('GET', '/api/eu/proximos-servicos')).json()) as { servicos: MeuServico[] }).servicos;
const registros = async () => (await api.banco.query<{ justificativa: string }>("select justificativa from registro_de_alteracao where tipo = 'escala_no_passado'")).rows;

beforeAll(async () => {
  api = await montarApi();
  rodada = await escalaDaRodada(api.banco, api.ids.secao);
  comum = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  const qoc = (await api.banco.query<{ id: string }>("select id from quadro where sigla = 'QOC'")).rows[0]!.id;
  const cap = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'CAP'")).rows[0]!.id;
  const lotar = (militarId: string, unidadeId: string) => inserir(api.banco, 'rastreio', { militar_id: militarId, unidade_id: unidadeId, jornada: 'pronto', desde: '2026-10-01', quadro_id: qoc });
  alves = await entrarComo(api, { matricula: '101900-1', nome: 'ALVES', posto: 'CAP' });
  await lotar(alves.militarId, api.ids.secao);
  outro = await inserir(api.banco, 'militar', { matricula: '101901-2', posto_grad_id: cap, nome_guerra: 'BRITO', antiguidade: 2 });
  await lotar(outro, api.ids.secao);
  deCima = await entrarComo(api, { matricula: '101902-3', nome: 'CASTRO', posto: 'CAP' });
  await lotar(deCima.militarId, api.ids.gb);
});
beforeEach(async () => {
  await api.banco.exec(
    'delete from registro_de_alteracao; delete from escala_estado; delete from oficiais_cobertura; delete from oficiais_saldo; delete from oficiais_memorial; delete from oficiais_cota; delete from oficiais_participante; delete from alocacao; delete from oficiais_mes',
  );
  expect((await doGestor('PUT', rota('/participantes'), { militarIds: [alves.militarId, outro] })).status).toBe(200);
  expect((await doGestor('POST', rota('/abrir'))).status).toBe(200);
});
afterAll(async () => {
  await api.fechar();
});

describe('o ciclo, como nas outras escalas', () => {
  it('o oficial escalado só vê o serviço depois da prévia, e quem é de cima, sem nível de acesso, não vê a prévia (Review Focus 1)', async () => {
    expect((await lancar(20, alves.militarId)).status).toBe(200);
    expect(await meus(alves)).toEqual([]);
    expect(await proximos(alves)).toEqual([]);
    expect((await estado('previa')).status).toBe(200);
    expect((await meus(alves)).map((s) => [s.data, s.dosOficiais, s.estado])).toEqual([[dia(20), true, 'previa']]);
    expect(await proximos(alves)).toHaveLength(1);
    const lista = (await (await deCima.pedir('GET', `/api/visualizacao/escalas/${MES}`)).json()) as EscalaVisivel[];
    expect(lista.map((e) => e.escalaId)).not.toContain(rodada.escalaId);
    expect((await deCima.pedir('GET', `/api/visualizacao/escalas/${rodada.escalaId}/mes/${MES}`)).status).toBe(404);
  });

  it('o escalante sem gestão não lança a prévia nem publica a escala dos oficiais; a comum, ele continua lançando (Review Focus 2)', async () => {
    const r = await estado('previa', 'escalante');
    expect(r.status).toBe(403);
    expect((await r.json()).erro).toBe('Só o gestor monta a escala dos oficiais.');
    expect((await estado('publicar', 'escalante')).status).toBe(403);
    expect((await estado('republicar', 'escalante')).status).toBe(403);
    expect(await linhaDoEstado()).toBeUndefined();
    expect((await estado('previa', 'escalante', comum)).status).toBe(200);
  });

  it('publicada, um lançamento, uma retirada ou uma troca de participantes põem "em retificação"; republicar apaga a marca (Review Focus 3)', async () => {
    expect((await lancar(20, alves.militarId)).status).toBe(200);
    expect((await estado('publicar')).status).toBe(200);
    expect(await linhaDoEstado()).toEqual({ estado: 'publicada', em_retificacao: false });
    expect((await lancar(21, outro)).status).toBe(200);
    expect(await linhaDoEstado()).toEqual({ estado: 'publicada', em_retificacao: true });
    expect((await estado('republicar')).status).toBe(200);
    expect(await linhaDoEstado()).toEqual({ estado: 'retificada', em_retificacao: false });
    expect((await doGestor('DELETE', rota(`/lancamentos/${await idDoLancamento(21)}`))).status).toBe(200);
    expect((await linhaDoEstado())!.em_retificacao).toBe(true);
    expect((await estado('republicar')).status).toBe(200);
    // o BRITO sai da rodada: o turno de Saldo dele é retirado, e a escala publicada mudou
    expect((await lancar(22, outro)).status).toBe(200);
    expect((await estado('republicar')).status).toBe(200);
    expect((await doGestor('PUT', rota('/participantes'), { militarIds: [alves.militarId] })).status).toBe(200);
    expect((await linhaDoEstado())!.em_retificacao).toBe(true);
  });
});

describe('a trava do passado na rodada (Review Focus 4)', () => {
  it('no rascunho não há trava; fora dele, o turno que já começou pede o motivo ao gestor e fica o registro', async () => {
    expect((await lancar(5, alves.militarId)).status).toBe(200);
    expect((await doGestor('DELETE', rota(`/lancamentos/${await idDoLancamento(5)}`))).status).toBe(200);
    expect(await registros()).toEqual([]);
    expect((await lancar(5, alves.militarId)).status).toBe(200);
    expect((await estado('publicar')).status).toBe(200);
    const alocacao = await idDoLancamento(5);
    expect((await api.pedir('escalante', 'DELETE', rota(`/lancamentos/${alocacao}`))).status).toBe(403);
    const sem = await doGestor('DELETE', rota(`/lancamentos/${alocacao}`));
    expect(sem.status).toBe(400);
    expect((await sem.json()).campos.justificativa).toBe('Diga o motivo da alteração (pelo menos 10 letras).');
    expect((await doGestor('DELETE', rota(`/lancamentos/${alocacao}`), { justificativa: MOTIVO })).status).toBe(200);
    expect(await registros()).toEqual([{ justificativa: MOTIVO }]);
  });

  it('o lugar já tomado por outro serviço é recusado sem pedir motivo antes', async () => {
    expect((await lancar(5, alves.militarId)).status).toBe(200);
    expect((await estado('publicar')).status).toBe(200);
    const r = await doGestor('POST', rota('/lancamentos'), { dia: dia(5), letra: 'A', servico: 'jes', militarId: outro });
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Este lugar já está tomado por Saldo.');
  });

  it('lançar num turno que já começou, e tirar da rodada quem tem um, também pedem o motivo', async () => {
    expect((await lancar(5, outro)).status).toBe(200);
    expect((await estado('publicar')).status).toBe(200);
    expect((await lancar(6, alves.militarId)).status).toBe(400);
    expect((await lancar(6, alves.militarId, { justificativa: MOTIVO })).status).toBe(200);
    expect((await doGestor('PUT', rota('/participantes'), { militarIds: [alves.militarId] })).status).toBe(400);
    expect((await ler()).turnos.find((t) => t.dia === dia(5) && t.letra === 'A')!.militarId).toBe(outro);
    expect((await doGestor('PUT', rota('/participantes'), { militarIds: [alves.militarId], justificativa: MOTIVO })).status).toBe(200);
    expect((await ler()).turnos.find((t) => t.dia === dia(5) && t.letra === 'A')!.militarId).toBeNull();
    expect((await registros()).length).toBe(2);
  });
});

describe('"Fechar" e "Encerrar" como hoje (Review Focus 5)', () => {
  it('funcionam na escala publicada', async () => {
    expect((await lancar(20, alves.militarId)).status).toBe(200);
    expect((await estado('publicar')).status).toBe(200);
    expect((await doGestor('POST', rota('/fechar'))).status).toBe(200);
    expect((await doGestor('POST', rota('/encerrar'))).status).toBe(200);
    expect(await linhaDoEstado()).toEqual({ estado: 'publicada', em_retificacao: false });
  });
});
