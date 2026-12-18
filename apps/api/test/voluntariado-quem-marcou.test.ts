import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { somarMeses, type MeuVoluntariado, type VoluntariadoDoMilitar } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.262 (item 232): cada horário do voluntariado guarda quem o marcou e quando; o do escalante aparece como "escalante" e o do militar, como "militar". Cenário fictício (D7): o MARCADOR é o
// militar comum; o FONSECA, um cabo escalante da seção, que grava no voluntariado do MARCADOR. Cada teste usa um dia só dele (o mês é o seguinte ao atual, dentro da janela).
let api: ApiDeTeste;
let marcador: Pessoa;
let fonseca: Pessoa;
let ativa: string;
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const um = (data: string, ...faixas: [string, string][]) => ({ data, faixas: faixas.map(([inicio, fim]) => ({ inicio, fim })) });
const peloMilitar = (...dias: ReturnType<typeof um>[]) => marcador.pedir('PATCH', `/api/eu/voluntariado/${mes}`, { dias });
const peloEscalante = (...dias: ReturnType<typeof um>[]) => fonseca.pedir('PATCH', `/api/militares/${marcador.militarId}/voluntariado/${mes}`, { dias });
const dele = async (): Promise<VoluntariadoDoMilitar> => (await (await fonseca.pedir('GET', `/api/militares/${marcador.militarId}/voluntariado/${mes}`)).json()) as VoluntariadoDoMilitar;
const meu = async (): Promise<MeuVoluntariado> => (await (await marcador.pedir('GET', `/api/eu/voluntariado/${mes}`)).json()) as MeuVoluntariado;
type Linha = { ini: number; fim: number; origem: string; por: string | null; em: Date | null };
const linhas = async (n: number): Promise<Linha[]> =>
  (await api.banco.query<{ ini: number; fim: number; origem: string; por: string | null; em: Date | null }>(
    'select inicio_min as ini, fim_min as fim, origem, marcado_por as por, marcado_em as em from disponibilidade where militar_id = $1 and data = $2 order by inicio_min',
    [marcador.militarId, dia(n)],
  )).rows;
const contar = async (tabela: string, onde = 'true') => Number((await api.banco.query<{ n: string }>(`select count(*) as n from ${tabela} where ${onde}`)).rows[0]!.n);

beforeAll(async () => {
  api = await montarApi();
  ativa = await situacaoDoMilitar(api.banco, 'Ativa');
  const lotar = (militarId: string) => inserir(api.banco, 'rastreio', { militar_id: militarId, unidade_id: api.ids.secao, jornada: 'pronto', desde: `${atual}-01`, situacao_id: ativa });
  marcador = await entrarComo(api, { matricula: '100961-1', nome: 'MARCADOR' });
  await lotar(marcador.militarId);
  fonseca = await entrarComo(api, { matricula: '100962-2', nome: 'FONSECA', posto: 'CB', nivel: { papel: 'escalante', unidadeId: api.ids.secao } });
  await lotar(fonseca.militarId);
});
afterAll(async () => {
  await api.fechar();
});

describe('quem marcou cada horário', () => {
  it('o militar marca 08–12; o escalante salva o dia com 08–12 e 14–18: o das 08h segue do militar e o das 14h é do escalante', async () => {
    expect((await peloMilitar(um(dia(5), ['08:00', '12:00']))).status).toBe(200);
    expect((await peloEscalante(um(dia(5), ['08:00', '12:00'], ['14:00', '18:00']))).status).toBe(200);
    const l = await linhas(5);
    expect(l.map((x) => [x.ini, x.fim, x.origem, x.por])).toEqual([[480, 720, 'militar', marcador.usuarioId], [840, 1080, 'manual', fonseca.usuarioId]]);
    expect(l[0]!.em).toBeInstanceOf(Date);
    expect(l[1]!.em).toBeInstanceOf(Date);
  });

  it('o escalante tira 10–12 de uma marcação do militar: fica 08–10 do militar, e o registro da correção é gravado', async () => {
    await peloMilitar(um(dia(6), ['08:00', '12:00']));
    const antes = await contar('registro_de_alteracao', "tipo = 'voluntariado_corrigido'");
    expect((await peloEscalante(um(dia(6), ['08:00', '10:00']))).status).toBe(200);
    expect((await linhas(6)).map((x) => [x.ini, x.fim, x.origem, x.por])).toEqual([[480, 600, 'militar', marcador.usuarioId]]);
    expect(await contar('registro_de_alteracao', "tipo = 'voluntariado_corrigido'")).toBe(antes + 1);
  });

  it('horários vizinhos de origens diferentes não se unem: `marcacoes` traz dois e `faixas` traz um só', async () => {
    await peloMilitar(um(dia(7), ['08:00', '12:00']));
    await peloEscalante(um(dia(7), ['08:00', '16:00']));
    expect((await linhas(7)).map((x) => [x.ini, x.fim, x.origem])).toEqual([[480, 720, 'militar'], [720, 960, 'manual']]);
    const v = await dele();
    expect(v.faixas.filter((f) => f.data === dia(7))).toEqual([{ data: dia(7), inicio: '08:00', fim: '16:00' }]);
    expect(v.marcacoes.filter((m) => m.data === dia(7))).toEqual([
      { data: dia(7), inicio: '08:00', fim: '12:00', por: 'militar', quem: null, em: null },
      { data: dia(7), inicio: '12:00', fim: '16:00', por: 'escalante', quem: 'CB FONSECA', em: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
    ]);
  });

  it('o militar salva o dia com o horário que o escalante pôs: o horário continua do escalante', async () => {
    await peloEscalante(um(dia(8), ['14:00', '18:00']));
    expect((await peloMilitar(um(dia(8), ['14:00', '18:00'], ['19:00', '20:00']))).status).toBe(200);
    expect((await linhas(8)).map((x) => [x.ini, x.fim, x.origem])).toEqual([[840, 1080, 'manual'], [1140, 1200, 'militar']]);
    const eu = await meu();
    expect(eu.marcacoes.filter((m) => m.data === dia(8)).map((m) => [m.inicio, m.fim, m.por])).toEqual([['14:00', '18:00', 'escalante'], ['19:00', '20:00', 'militar']]);
  });

  it('várias gravações alternadas: o dia não vira só de um nem perde minutos', async () => {
    await peloMilitar(um(dia(9), ['08:00', '10:00']));
    await peloEscalante(um(dia(9), ['08:00', '10:00'], ['10:00', '12:00']));
    await peloMilitar(um(dia(9), ['08:00', '10:00'], ['10:00', '12:00'], ['12:00', '14:00']));
    await peloEscalante(um(dia(9), ['08:00', '14:00'], ['16:00', '18:00']));
    expect((await linhas(9)).map((x) => [x.ini, x.fim, x.origem])).toEqual([[480, 600, 'militar'], [600, 720, 'manual'], [720, 840, 'militar'], [960, 1080, 'manual']]);
  });

  it('a linha importada, ou sem autor, aparece como do escalante, sem nome', async () => {
    await api.banco.query("insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values ($1, $2, 480, 720, 'importacao'), ($1, $2, 840, 960, 'manual')", [marcador.militarId, dia(10)]);
    const v = await dele();
    expect(v.marcacoes.filter((m) => m.data === dia(10))).toEqual([
      { data: dia(10), inicio: '08:00', fim: '12:00', por: 'escalante', quem: null, em: null },
      { data: dia(10), inicio: '14:00', fim: '16:00', por: 'escalante', quem: null, em: null },
    ]);
  });

  it('o gatilho do serviço corta a faixa do escalante, e as sobras guardam quem marcou e quando', async () => {
    await peloEscalante(um(dia(11), ['08:00', '16:00']));
    const marca = (await linhas(11))[0]!;
    const escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Ordinário da 6.262' })).json()) as { id: string };
    await inserir(api.banco, 'escala_estado', { escala_id: escala.id, unidade_id: api.ids.secao, mes: `${mes}-01`, estado: 'previa' });
    const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Guarda 6.262', tipo: 'ordinario', cor: '#2F8F5B', considera_voluntariado: false, sem_escala: false });
    const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '10:00', fim: '12:00' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala.id, servico]);
    await inserir(api.banco, 'alocacao', { militar_id: marcador.militarId, escala_id: escala.id, servico_id: servico, turno_id: turno, data: dia(11), origem: 'manual' });
    const l = await linhas(11);
    expect(l.map((x) => [x.ini, x.fim, x.origem, x.por])).toEqual([[480, 600, 'manual', fonseca.usuarioId], [720, 960, 'manual', fonseca.usuarioId]]);
    expect(l.map((x) => x.em?.getTime())).toEqual([marca.em!.getTime(), marca.em!.getTime()]);
  });

  it('salvar sem mudar o dia não toca a tabela: a auditoria não ganha linha', async () => {
    await peloEscalante(um(dia(12), ['08:00', '12:00']));
    const [auditoria, registros] = [await contar('auditoria', "tabela = 'disponibilidade'"), await contar('registro_de_alteracao')];
    const antes = await linhas(12);
    expect((await peloEscalante(um(dia(12), ['08:00', '12:00']))).status).toBe(200);
    expect(await contar('auditoria', "tabela = 'disponibilidade'")).toBe(auditoria);
    expect(await contar('registro_de_alteracao')).toBe(registros);
    expect(await linhas(12)).toEqual(antes);
  });

  it('a migração 0116 pode rodar de novo, sem mexer nas linhas', async () => {
    const antes = await contar('disponibilidade');
    await api.banco.exec(readFileSync(join(PASTA_MIGRACOES, '0116_quem_marcou_o_voluntariado.sql'), 'utf8'));
    expect(await contar('disponibilidade')).toBe(antes);
  });
});
