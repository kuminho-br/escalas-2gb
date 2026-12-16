// 6.234: a posição do ciclo que trabalha em cada dia do mês, lida por unidade e por mês. Cenário fictício, dezembro de 2026: três seções da DivOp (ciclo padrão de 4).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { cicloDoDia, foraDoDiaDaEquipe, lerCiclo, novosCiclosLidos, posicaoNoDia } from '../src/escala/ciclo-do-mes.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje();

const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
let api: ApiDeTeste;
const unidade: Record<string, string> = {};
const equipe: Record<string, string> = {};

async function comPronto(sigla: string) {
  const u = unidade[sigla]!;
  const pronto = await inserir(api.banco, 'servico', { unidade_id: u, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const a = await inserir(api.banco, 'turno', { servico_id: pronto, letra: 'A', inicio: '08:00', fim: '20:00' });
  const escala = (await (await api.pedir('admin', 'POST', `/api/unidades/${u}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pronto] })).status).toBe(200);
  return { u, pronto, a, escala };
}
async function militarDa(sigla: string, nome: string, equipeNome: string, n: number) {
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const m = await inserir(api.banco, 'militar', { matricula: `10${sigla.charAt(0)}${n}00-${n}`, posto_grad_id: sd, nome_guerra: nome, antiguidade: n });
  await inserir(api.banco, 'rastreio', { militar_id: m, unidade_id: unidade[sigla], equipe_id: equipe[equipeNome], jornada: 'pronto', desde: '2026-10-01' });
  return m;
}
const ancora = (sigla: string, posicao: number, data = dia(1)) => inserir(api.banco, 'ancora_do_ciclo', { unidade_id: unidade[sigla], posicao, data });

beforeAll(async () => {
  api = await montarApi();
  const { divOp } = await divisoesDoGb(api);
  for (const sigla of ['6ª SB', '7ª SB', '8ª SB']) unidade[sigla] = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla, nome: `${sigla} de teste`, mae_id: divOp, desde: '2026-11-01' });
  for (const nome of ['Alfa', 'Bravo', 'Charlie', 'Delta']) equipe[nome] = await equipePadrao(api.banco, nome);
});
afterAll(async () => {
  await api.fechar();
});

describe('a posição do ciclo em cada dia do mês', () => {
  it('com âncora "posição 1 no dia 1" e ciclo de 4: posicaoNoDia dá 1 no dia 1, 2 no dia 2, 4 no dia 4, 1 no dia 5 e 3 no dia 31', async () => {
    await ancora('6ª SB', 1);
    const ciclo = await cicloDoDia(api.banco, unidade['6ª SB']!, MES);
    expect(ciclo).not.toBeNull();
    expect(ciclo!.tamanho).toBe(4);
    expect([1, 2, 4, 5, 31].map((n) => posicaoNoDia(ciclo!, dia(n)))).toEqual([1, 2, 4, 1, 3]); // dia 31: 30 dias depois, 30 % 4 = 2
    expect(ciclo!.posicoes.get(equipe.Alfa!)).toBe(1);
    expect(ciclo!.posicoes.get(equipe.Delta!)).toBe(4);
  });

  it('o Pronto A já gravado no mês manda sobre a âncora', async () => {
    const { u, pronto, a, escala } = await comPronto('7ª SB');
    await ancora('7ª SB', 1);
    // a Bravo trabalha nos dias 1 e 5: quem estaria no dia 1 é a posição 2
    const bravo = await militarDa('7ª SB', 'BRAVOSETE', 'Bravo', 1);
    for (const d of [1, 5]) await inserir(api.banco, 'alocacao', { militar_id: bravo, escala_id: escala, servico_id: pronto, turno_id: a, data: dia(d), origem: 'pre_escala' });
    expect(u).toBe(unidade['7ª SB']);
    const ciclo = await cicloDoDia(api.banco, u, MES);
    expect(ciclo!.posicaoDoDia1).toBe(2);
    expect(posicaoNoDia(ciclo!, dia(1))).toBe(2);
    expect(posicaoNoDia(ciclo!, dia(5))).toBe(2);
  });

  it('sem âncora, sem Pronto no mês e sem Pronto no mês anterior: null', async () => {
    expect(await cicloDoDia(api.banco, unidade['8ª SB']!, MES)).toBeNull();
  });
});

describe('foraDoDiaDaEquipe', () => {
  it('só é verdade com ciclo, com a equipe dentro dele e com a posição dela diferente da do dia', async () => {
    const ciclo = (await cicloDoDia(api.banco, unidade['6ª SB']!, MES))!;
    expect(foraDoDiaDaEquipe(null, equipe.Bravo!, dia(1))).toBe(false);
    expect(foraDoDiaDaEquipe(ciclo, null, dia(1))).toBe(false);
    expect(foraDoDiaDaEquipe(ciclo, '00000000-0000-0000-0000-000000000000', dia(1))).toBe(false);
    expect(foraDoDiaDaEquipe(ciclo, equipe.Bravo!, dia(1))).toBe(true);
    expect(foraDoDiaDaEquipe(ciclo, equipe.Alfa!, dia(1))).toBe(false);
    expect(foraDoDiaDaEquipe(ciclo, equipe.Bravo!, dia(2))).toBe(false);
  });
});

describe('lerCiclo', () => {
  it('lê uma vez: duas chamadas com a mesma unidade e o mesmo mês fazem as consultas uma vez só', async () => {
    let lidas = 0;
    const contando = {
      query: (sql: string, params?: unknown[]) => {
        if (sql.includes('from equipe e join unidade un')) lidas++;
        return api.banco.query(sql, params);
      },
      exec: (sql: string) => api.banco.exec(sql),
    } as Consulta;
    const lidos = novosCiclosLidos();
    const [um, dois] = await Promise.all([lerCiclo(contando, lidos, unidade['6ª SB']!, MES), lerCiclo(contando, lidos, unidade['6ª SB']!, MES)]);
    await lerCiclo(contando, lidos, unidade['6ª SB']!, MES);
    expect(um).toBe(dois);
    const depoisDeUma = lidas;
    expect(depoisDeUma).toBeGreaterThan(0);
    await lerCiclo(contando, lidos, unidade['6ª SB']!, MES);
    expect(lidas).toBe(depoisDeUma);
    // outro mês é outra leitura
    await lerCiclo(contando, lidos, unidade['6ª SB']!, '2027-01');
    expect(lidas).toBeGreaterThan(depoisDeUma);
  });
});
