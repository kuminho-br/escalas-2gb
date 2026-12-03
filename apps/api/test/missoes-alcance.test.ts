import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { alcanceDeCadastro, militaresForaDoAlcance } from '../src/acesso.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.102.4, Tarefa 1: o alcance de quem cadastra missão, a soma da hierarquia e das competências (decisão 11). Dados fictícios (D7).
let api: ApiDeTeste;
const hoje = hojeRecife();
let sb2: string;
let militarSb1: string;
let militarSb2: string;
let militarGb: string;
let semLotacao: string;
let saiuOntem: string;
let seq = 0;
const novo = (unidadeId: string) => {
  seq++;
  return criarMilitar(api, { matricula: `10074${seq}-${seq}`, email: null, unidadeId });
};
const fora = (usuarioId: string, ids: string[]) => militaresForaDoAlcance(api.banco, usuarioId, ids, hoje);
const competencia = (unidade: string, assunto: string, alcance: string, incluiAbaixo = true) =>
  inserir(api.banco, 'competencia', { unidade_id: unidade, assunto, alcance_unidade_id: alcance, inclui_abaixo: incluiAbaixo, desde: '2026-01-01' });
const sem = (id: string) => api.banco.query('delete from competencia where id = $1', [id]);

beforeAll(async () => {
  api = await montarApi();
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  militarSb1 = await novo(api.ids.secao);
  militarSb2 = await novo(sb2);
  militarGb = await novo(api.ids.gb);
  semLotacao = await novo(api.ids.secao);
  await api.banco.query('delete from rastreio where militar_id = $1', [semLotacao]);
  saiuOntem = await novo(api.ids.secao);
  await api.banco.query('update rastreio set desde = $2::date, ate = $3::date where militar_id = $1', [saiuOntem, somarDias(hoje, -30), somarDias(hoje, -1)]);
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('o alcance de quem cadastra', () => {
  it('sem competência vale a hierarquia, pela lotação de hoje', async () => {
    expect(await alcanceDeCadastro(api.banco, api.usuarios.escalante, hoje)).toEqual([{ unidadeId: api.ids.secao, incluiAbaixo: true, origem: 'hierarquia' }]);
    expect(await fora(api.usuarios.escalante, [militarSb1, militarSb2, militarGb, semLotacao, saiuOntem])).toEqual([militarSb2, militarGb, semLotacao, saiuOntem]);
    expect(await fora(api.usuarios.gestorGb, [militarSb1, militarSb2, militarGb])).toEqual([]);
    expect(await fora(api.usuarios.escalante, [])).toEqual([]);
  });

  it('o alcance soma a hierarquia e a competência', async () => {
    const k = await competencia(api.ids.secao, 'peculio', api.ids.gb);
    try {
      expect(await fora(api.usuarios.escalante, [militarSb2])).toEqual([]);
      const alcance = await alcanceDeCadastro(api.banco, api.usuarios.escalante, hoje);
      expect(alcance.map((a) => [a.unidadeId, a.incluiAbaixo, a.origem]).sort()).toEqual([[api.ids.gb, true, 'competencia'], [api.ids.secao, true, 'hierarquia']].sort());
    } finally {
      await sem(k);
    }
    expect(await fora(api.usuarios.escalante, [militarSb2])).toEqual([militarSb2]);
  });

  it('as competências de assuntos diferentes se somam sem repetir a unidade', async () => {
    const a = await competencia(api.ids.secao, 'escalas', sb2, false);
    const b = await competencia(api.ids.secao, 'instrucao', sb2, true);
    try {
      const alcance = await alcanceDeCadastro(api.banco, api.usuarios.escalante, hoje);
      expect(alcance.filter((x) => x.unidadeId === sb2)).toEqual([{ unidadeId: sb2, incluiAbaixo: true, origem: 'competencia' }]);
    } finally {
      await sem(a);
      await sem(b);
    }
  });

  it('competência sem as de baixo só alcança a própria unidade', async () => {
    const k = await competencia(api.ids.secao, 'instrucao', api.ids.gb, false);
    try {
      expect(await fora(api.usuarios.escalante, [militarGb, militarSb2])).toEqual([militarSb2]);
    } finally {
      await sem(k);
    }
  });

  it('militar comum não tem alcance', async () => {
    expect(await alcanceDeCadastro(api.banco, api.usuarios.semPapel, hoje)).toEqual([]);
    expect(await fora(api.usuarios.semPapel, [militarSb1])).toEqual([militarSb1]);
  });

  it('o administrador alcança todos, até quem está sem lotação', async () => {
    expect(await alcanceDeCadastro(api.banco, api.usuarios.admin, hoje)).toEqual([{ unidadeId: api.ids.raiz, incluiAbaixo: true, origem: 'hierarquia' }]);
    expect(await fora(api.usuarios.admin, [militarSb1, semLotacao, saiuOntem])).toEqual([]);
  });
});
