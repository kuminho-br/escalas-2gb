import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comUsuario } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.186, Task 2: o serviço que não considera o voluntariado apaga a marca do horário ao escalar (gatilho em `alocacao`, migração 0102). Dados fictícios (D7).
let api: ApiDeTeste;
let seq = 0;
type Turno = { servico: string; turno: string; nome: string };
let dia8as16: Turno;
let noite: Turno; // 20h às 08h
let tarde: Turno; // 16h às 00h
let considera: Turno;

const hoje = hojeRecife();
const somaDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const D = somaDias(hoje, 10);

async function servicoCom(nome: string, inicio: string, fim: string, consideraVoluntariado = false): Promise<Turno> {
  const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo: 'ordinario', cor: '#2F8F5B', sem_escala: true, considera_voluntariado: consideraVoluntariado });
  const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio, fim });
  return { servico, turno, nome };
}
const militarNovo = () => {
  seq++;
  return criarMilitar(api, { matricula: `10${7000 + seq}-${seq % 10}`, email: null, unidadeId: api.ids.secao });
};
const marcar = (militarId: string, data: string, inicio: number, fim: number, origem = 'militar') =>
  api.banco.query('insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem) values ($1, $2, $3, $4, $5)', [militarId, data, inicio * 60, fim * 60, origem]);
/** As marcas do militar: "aaaa-mm-dd h-h origem". */
const marcas = async (militarId: string) =>
  (
    await api.banco.query<{ v: string }>(
      "select to_char(data, 'YYYY-MM-DD') || ' ' || inicio_min / 60 || '-' || fim_min / 60 || ' ' || origem as v from disponibilidade where militar_id = $1 order by data, inicio_min",
      [militarId],
    )
  ).rows.map((r) => r.v);
type Linha = { usuario_id: string | null; unidade_id: string; tipo: string; mes: string; data: string; antes: unknown; depois: unknown };
const registro = async (militarId: string) =>
  (
    await api.banco.query<Linha>(
      "select usuario_id, unidade_id, tipo, to_char(mes, 'YYYY-MM-DD') as mes, to_char(data, 'YYYY-MM-DD') as data, antes, depois from registro_de_alteracao where militar_id = $1 order by data",
      [militarId],
    )
  ).rows;
const escalar = (militarId: string, t: Turno, data: string) =>
  comUsuario(api.banco, api.usuarios.escalante, (tx) => inserir(tx, 'alocacao', { militar_id: militarId, servico_id: t.servico, turno_id: t.turno, data, unidade_id: api.ids.secao, origem: 'manual' }));
const linha = (data: string, antes: [string, string][], t: Turno, inicio: string, fim: string, usuario: string | null = api.usuarios.escalante): Linha => ({
  usuario_id: usuario,
  unidade_id: api.ids.secao,
  tipo: 'voluntariado_apagado',
  mes: `${data.slice(0, 7)}-01`,
  data,
  antes: antes.map(([i, f]) => ({ data, inicio: i, fim: f })),
  depois: { servico: t.nome, inicio, fim },
});

beforeAll(async () => {
  api = await montarApi();
  dia8as16 = await servicoCom('Expediente Teste', '08:00', '16:00');
  noite = await servicoCom('Noite Teste', '20:00', '08:00');
  tarde = await servicoCom('Tarde Teste', '16:00', '00:00');
  considera = await servicoCom('Extra Teste', '08:00', '16:00', true);
});
afterAll(async () => {
  await api.fechar();
});

describe('o serviço que não considera o voluntariado apaga a marca (migração 0102)', () => {
  it('a 0102 roda duas vezes no mesmo banco', async () => {
    const sql = readFileSync(join(PASTA_MIGRACOES, '0102_voluntariado_sem_coleta.sql'), 'utf8');
    await api.banco.exec(sql);
    await api.banco.exec(sql);
    const gatilhos = (await api.banco.query("select 1 from pg_trigger where tgrelid = 'alocacao'::regclass and tgname = 'alocacao_apaga_voluntariado'")).rows;
    expect(gatilhos).toHaveLength(1);
  });

  it('(a) marca 08h–24h, turno 08h–16h: sobra 16h–24h e há uma linha voluntariado_apagado com o que saiu', async () => {
    const m = await militarNovo();
    await marcar(m, D, 8, 24);
    await escalar(m, dia8as16, D);
    expect(await marcas(m)).toEqual([`${D} 16-24 militar`]);
    expect(await registro(m)).toEqual([linha(D, [['08:00', '16:00']], dia8as16, '08:00', '16:00')]);
  });

  it('o turno no meio da marca deixa as duas sobras, com a origem da marca, e não mexe nos outros dias nem nos outros militares', async () => {
    const [m, outro] = [await militarNovo(), await militarNovo()];
    await marcar(m, D, 0, 24, 'manual');
    await marcar(m, somaDias(D, 1), 0, 24);
    await marcar(outro, D, 0, 24);
    await escalar(m, dia8as16, D);
    expect(await marcas(m)).toEqual([`${D} 0-8 manual`, `${D} 16-24 manual`, `${somaDias(D, 1)} 0-24 militar`]);
    expect(await marcas(outro)).toEqual([`${D} 0-24 militar`]);
  });

  it('duas faixas no dia: corta cada uma e registra as duas partes numa linha só; o turno que termina à meia-noite não passa para o dia seguinte', async () => {
    const m = await militarNovo();
    await marcar(m, D, 12, 17);
    await marcar(m, D, 20, 24);
    await marcar(m, somaDias(D, 1), 0, 24);
    await escalar(m, tarde, D);
    expect(await marcas(m)).toEqual([`${D} 12-16 militar`, `${somaDias(D, 1)} 0-24 militar`]);
    expect(await registro(m)).toEqual([linha(D, [['16:00', '17:00'], ['20:00', '24:00']], tarde, '16:00', '00:00')]);
  });

  it('(b) turno 20h–08h: no dia sobra 08h–20h e no dia seguinte a marca 00h–08h some, cada dia com a sua linha', async () => {
    const m = await militarNovo();
    await marcar(m, D, 8, 24);
    await marcar(m, somaDias(D, 1), 0, 8);
    await escalar(m, noite, D);
    expect(await marcas(m)).toEqual([`${D} 8-20 militar`]);
    expect(await registro(m)).toEqual([
      linha(D, [['20:00', '24:00']], noite, '20:00', '08:00'),
      linha(somaDias(D, 1), [['00:00', '08:00']], noite, '20:00', '08:00'),
    ]);
  });

  it('(c) o serviço que considera o voluntariado não muda nada nem registra', async () => {
    const m = await militarNovo();
    await marcar(m, D, 8, 24);
    await escalar(m, considera, D);
    expect(await marcas(m)).toEqual([`${D} 8-24 militar`]);
    expect(await registro(m)).toEqual([]);
  });

  it('(d) dia passado nunca muda; no turno que atravessa de ontem para hoje, só a parte de hoje é cortada; hoje muda', async () => {
    const [passado, atravessa, deHoje] = [await militarNovo(), await militarNovo(), await militarNovo()];
    const ontem = somaDias(hoje, -1);
    await marcar(passado, ontem, 0, 24);
    await escalar(passado, dia8as16, ontem);
    expect(await marcas(passado)).toEqual([`${ontem} 0-24 militar`]);
    expect(await registro(passado)).toEqual([]);

    await marcar(atravessa, ontem, 0, 24);
    await marcar(atravessa, hoje, 0, 24);
    await escalar(atravessa, noite, ontem);
    expect(await marcas(atravessa)).toEqual([`${ontem} 0-24 militar`, `${hoje} 8-24 militar`]);
    expect((await registro(atravessa)).map((r) => r.data)).toEqual([hoje]);

    await marcar(deHoje, hoje, 0, 24);
    await escalar(deHoje, dia8as16, hoje);
    expect(await marcas(deHoje)).toEqual([`${hoje} 0-8 militar`, `${hoje} 16-24 militar`]);
  });

  it('(e) tirar a alocação não devolve a marca', async () => {
    const m = await militarNovo();
    await marcar(m, D, 8, 24);
    const id = await escalar(m, dia8as16, D);
    await api.banco.query('delete from alocacao where id = $1', [id]);
    expect(await marcas(m)).toEqual([`${D} 16-24 militar`]);
    expect(await registro(m)).toHaveLength(1);
  });

  it('(f) sem sessão (carga, importação): apaga igual e registra sem usuario_id', async () => {
    const m = await militarNovo();
    await marcar(m, D, 8, 24);
    await inserir(api.banco, 'alocacao', { militar_id: m, servico_id: dia8as16.servico, turno_id: dia8as16.turno, data: D, unidade_id: api.ids.secao, origem: 'manual' });
    expect(await marcas(m)).toEqual([`${D} 16-24 militar`]);
    expect(await registro(m)).toEqual([linha(D, [['08:00', '16:00']], dia8as16, '08:00', '16:00', null)]);
  });

  it('trocar o militar ou o dia da alocação (permuta, mudança) apaga a marca de quem entra, no dia novo', async () => {
    const [sai, entra] = [await militarNovo(), await militarNovo()];
    const id = await escalar(sai, dia8as16, D);
    await marcar(entra, D, 8, 24);
    await marcar(entra, somaDias(D, 2), 8, 24);
    await comUsuario(api.banco, api.usuarios.escalante, (tx) => tx.query('update alocacao set militar_id = $2 where id = $1', [id, entra]));
    expect(await marcas(entra)).toEqual([`${D} 16-24 militar`, `${somaDias(D, 2)} 8-24 militar`]);
    await comUsuario(api.banco, api.usuarios.escalante, (tx) => tx.query('update alocacao set data = $2 where id = $1', [id, somaDias(D, 2)]));
    expect(await marcas(entra)).toEqual([`${D} 16-24 militar`, `${somaDias(D, 2)} 16-24 militar`]);
  });

  it('o registro sem usuário só vale para a marca apagada, e ela sempre tem militar', async () => {
    const novo = (dados: Record<string, unknown>) => inserir(api.banco, 'registro_de_alteracao', { unidade_id: api.ids.secao, mes: `${D.slice(0, 7)}-01`, ...dados });
    const m = await militarNovo();
    await expect(novo({ tipo: 'voluntariado_corrigido', militar_id: m })).rejects.toThrow(/check constraint/);
    await expect(novo({ tipo: 'voluntariado_apagado' })).rejects.toThrow(/check constraint/);
    await expect(novo({ tipo: 'outro', militar_id: m, usuario_id: api.usuarios.escalante })).rejects.toThrow(/check constraint/);
  });
});
