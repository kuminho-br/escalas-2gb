import type { GradeDoMes } from 'contratos';
import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { estadoDoMes } from '../src/escala/estado.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.98.3, Tarefa 2: a alocação, o estado e o resto do mês guardam a unidade, e as leituras usam a coluna da linha. Cenário fictício (D7): a 1ª SB é dona de uma escala com o Pronto A; a FILHA é uma seção
// abaixo da 1ª SB. Nesta entrega nenhuma rota grava por uma unidade que não seja a dona: o caso da filha é montado direto no banco.
let api: ApiDeTeste;
let filha: string;
let escala: string;
let turno: string;
let servico: string;
const militar: Record<string, string> = {};
const mes = somarMeses(hojeRecife().slice(0, 7), 1);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const grade = async (unidade: string): Promise<GradeDoMes> => (await api.pedir('admin', 'GET', `/api/unidades/${unidade}/grade/${mes}`)).json();
const nomesDa = (g: GradeDoMes) => g.grupos.flatMap((x) => x.linhas).filter((l) => Object.keys(l.dias).length > 0).map((l) => l.nomeGuerra).sort();

beforeAll(async () => {
  api = await montarApi();
  filha = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'FILHA68', nome: 'Filha da 1ª SB (teste)', mae_id: api.ids.secao, desde: '2020-01-01' });
  const posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-U68', nome: 'Soldado U68', ordem: 942 });
  for (const [i, nome] of ['NASECAO', 'NAFILHA'].entries()) {
    militar[nome] = await inserir(api.banco, 'militar', { matricula: `10068${i}-${i}`, posto_grad_id: posto, nome_guerra: nome, antiguidade: 400 + i });
    await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: nome === 'NASECAO' ? api.ids.secao : filha, equipe_id: null, jornada: 'pronto', desde: `${hojeRecife().slice(0, 7)}-01` });
  }
  servico = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()).id as string;
  turno = (await (await api.pedir('escalante', 'POST', `/api/servicos/${servico}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json()).turnos[0].id;
  escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico] })).status).toBe(200);
});
afterAll(async () => {
  await api.fechar();
});

describe('a unidade nas tabelas do mês (6.98.3)', () => {
  it('a alocação gravada pela rota leva a unidade da rota, e a remoção também', async () => {
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes`, { militarId: militar.NASECAO, data: dia(5), turnoId: turno, guarnicaoId: null, funcaoId: null });
    expect(r.status).toBe(201);
    const { alocacaoId } = (await r.json()) as { alocacaoId: string };
    expect((await api.banco.query<{ unidade_id: string }>('select unidade_id from alocacao where id = $1', [alocacaoId])).rows[0]!.unidade_id).toBe(api.ids.secao);
    expect((await api.pedir('escalante', 'DELETE', `/api/alocacoes/${alocacaoId}`)).status).toBeLessThan(300);
    expect((await api.banco.query<{ unidade_id: string }>("select unidade_id from remocao where militar_id = $1 and data = $2::date", [militar.NASECAO, dia(5)])).rows[0]!.unidade_id).toBe(api.ids.secao);
  });

  it('a Grade lê as alocações pela unidade da linha: a alocação da filha aparece na Grade da filha e não na da dona', async () => {
    // montado direto no banco: nenhuma rota grava por uma unidade que não é a dona da escala (a 6.98.4 abre isso)
    await inserir(api.banco, 'alocacao', { militar_id: militar.NAFILHA, escala_id: escala, unidade_id: filha, servico_id: servico, turno_id: turno, data: dia(6), origem: 'manual' });
    expect(nomesDa(await grade(filha))).toEqual(['NAFILHA']);
    expect(nomesDa(await grade(api.ids.secao))).not.toContain('NAFILHA');
  });

  it('o estado da escala é por unidade: publicar na dona não publica na filha', async () => {
    expect((await api.pedir('gestorGb', 'POST', `/api/escalas/${escala}/mes/${mes}/publicar`)).status).toBeLessThan(300);
    expect((await estadoDoMes(api.banco, escala, mes, api.ids.secao)).estado).toBe('publicada');
    expect((await estadoDoMes(api.banco, escala, mes, api.ids.secao)).estado).toBe('publicada');
    expect((await estadoDoMes(api.banco, escala, mes, filha)).estado).toBe('rascunho');
    const { rows } = await api.banco.query<{ unidade_id: string }>("select unidade_id from escala_estado where escala_id = $1 and mes = $2::date", [escala, `${mes}-01`]);
    expect(rows).toEqual([{ unidade_id: api.ids.secao }]);
  });
});
