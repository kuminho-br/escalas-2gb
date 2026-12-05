import type { LinhaDaGrade, PainelDoDia } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { buscarNaGrade } from '../src/grade/busca.ts';
import { inserir } from './banco-teste.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.95, Tarefa 4: a busca da Grade acha quem não está no mês (item 123.2). Cenário fictício (D7), Grade de dezembro de 2026 da 1ª SB. Matrículas 100xxx-x.
let api: ApiDeTeste;
let sb2: string;
let da: string;
const militar: Record<string, string> = {};
const MES = '2026-12';
const dezembro = Array.from({ length: 31 }, (_, i) => `${MES}-${String(i + 1).padStart(2, '0')}`);

const buscar = async (texto: string, quem: 'admin' | 'escalante' | 'semPapel' = 'escalante') =>
  api.pedir(quem, 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}/busca?texto=${encodeURIComponent(texto)}`);
const linhas = async (texto: string): Promise<LinhaDaGrade[]> => {
  const r = await buscar(texto);
  expect(r.status).toBe(200);
  return r.json();
};
const nomes = async (texto: string) => (await linhas(texto)).map((l) => l.nomeGuerra).sort();

let seq = 0;
async function criar(nome: string, unidade: string, extra: { matricula?: string; desde?: string; ate?: string | null; quadro?: string } = {}) {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: extra.matricula ?? `1007${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, jornada: 'pronto', desde: extra.desde ?? '2026-01-01', ate: extra.ate ?? null, ...(extra.quadro ? { quadro_id: extra.quadro } : {}) });
}

beforeAll(async () => {
  api = await montarApi();
  ({ da } = await divisoesDoGb(api));
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  const oficial = (await api.banco.query<{ id: string }>('select id from quadro where oficial limit 1')).rows[0]!.id;
  // ZÚLU: de outra unidade, trazido só em janeiro de 2027, com um serviço em dezembro na unidade dele
  await criar('ZÚLU', sb2, { matricula: '100791-1' });
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.ZÚLU, unidade_id: api.ids.secao, desde: '2027-01-01', ate: '2027-01-31' });
  const pronto = await inserir(api.banco, 'servico', { unidade_id: sb2, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const turno = await inserir(api.banco, 'turno', { servico_id: pronto, letra: 'A', inicio: '08:00', fim: '20:00' });
  const escala = (await (await api.pedir('admin', 'POST', `/api/unidades/${sb2}/escalas`, { nome: 'Ordinário 2ª SB' })).json()).id as string;
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, pronto]);
  await inserir(api.banco, 'alocacao', { militar_id: militar.ZÚLU, escala_id: escala, servico_id: pronto, turno_id: turno, data: `${MES}-07`, origem: 'manual' });
  await criar('ZULMIRA', api.ids.secao);
  await criar('ANTIGO', api.ids.secao, { desde: '2025-01-01', ate: '2025-06-30' });
  await criar('ZULEIDE', sb2, {});
  // o afastamento (LTS é saúde) e o voluntariado do ZÚLU em dezembro: não são da Grade de quem não tem ligação com ele no mês
  const lts = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'LTS'")).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.ZÚLU, tipo_afastamento_id: lts, inicio: `${MES}-07`, fim: `${MES}-09` });
  await inserir(api.banco, 'disponibilidade', { militar_id: militar.ZÚLU, data: `${MES}-07`, inicio_min: 480, fim_min: 1200, origem: 'manual' });
  // ZEZÉ: trazido para a unidade até o dia 15 de dezembro (tem ligação no mês) e afastado no dia 20
  await criar('ZEZÉ', sb2);
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.ZEZÉ, unidade_id: api.ids.secao, desde: `${MES}-01`, ate: `${MES}-15` });
  await inserir(api.banco, 'afastamento', { militar_id: militar.ZEZÉ, tipo_afastamento_id: lts, inicio: `${MES}-20`, fim: `${MES}-21` });
  await criar('ZULOFICIAL', api.ids.secao, { desde: '2025-01-01', ate: '2025-06-30', quadro: oficial });
});
afterAll(async () => {
  await api.fechar();
});

describe('a busca da Grade', () => {
  it('acha quem só está em outro mês, sem acento, com o mês inteiro fora do vínculo e o serviço de outra unidade marcado', async () => {
    const [zulu, ...outros] = await linhas('zulu');
    expect(outros).toEqual([]);
    expect(zulu).toMatchObject({ militarId: militar.ZÚLU, nomeGuerra: 'ZÚLU' });
    expect(zulu!.foraDoVinculo).toEqual(dezembro);
    expect(zulu!.dias[`${MES}-07`]![0]!.deOutraUnidade).toEqual({ unidadeSigla: '2ª SB', emRascunho: true });
  });

  it('não acha quem já está na Grade; acha quem só teve lotação aqui antes; o oficial não entra', async () => {
    expect(await nomes('zulmira')).toEqual([]);
    expect(await nomes('antigo')).toEqual(['ANTIGO']);
    expect(await nomes('zuloficial')).toEqual([]);
  });

  it('texto curto não busca: menos de 3 letras e de 4 dígitos', async () => {
    expect(await linhas('zu')).toEqual([]);
    expect(await linhas('791')).toEqual([]);
    expect(await linhas('%%%')).toEqual([]);
  });

  it('acha pelos dígitos da matrícula, com ou sem o traço', async () => {
    expect(await nomes('0791')).toEqual(['ZÚLU']);
    expect(await nomes('100791-1')).toEqual(['ZÚLU']);
  });

  it('não acha quem nunca teve ligação com a unidade', async () => {
    expect(await nomes('zuleide')).toEqual([]);
  });

  it('com a competência, acha quem está no alcance de hoje e não está no mês', async () => {
    await criar('ZULFUTURO', da, { desde: '2027-03-01' });
    const competencia = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01' });
    try {
      expect(await nomes('zulfuturo')).toEqual(['ZULFUTURO']);
    } finally {
      await api.banco.query('delete from competencia where id = $1', [competencia]);
    }
  });

  it('o painel do dia de quem a busca achou abre, só para ler', async () => {
    const r = await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}/militares/${militar.ZÚLU}/dias/${MES}-07`);
    expect(r.status).toBe(200);
    const p = (await r.json()) as PainelDoDia;
    expect(p.opcoes).toEqual([]);
    expect(p.semLancar).not.toBeNull();
  });

  // 6.103 (decisão do usuário de 3/12): o painel e a linha de quem a busca acha mostram o afastamento e o voluntariado, como para qualquer outro
  it('a linha achada e o painel dela trazem o afastamento, a disponibilidade e as horas pedidas', async () => {
    const [zulu] = await linhas('zulu');
    expect(zulu!.afastamentos).toEqual([expect.objectContaining({ tipo: 'LTS', inicioReal: `${MES}-07`, fimReal: `${MES}-09` })]);
    expect(zulu!.horasPedidas).toBe(12 * 60);
    expect(zulu!.foraDoVinculo).toEqual(dezembro);
    const r = await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}/militares/${militar.ZÚLU}/dias/${MES}-07`);
    const p = (await r.json()) as PainelDoDia;
    expect(p.afastamento).toMatchObject({ tipo: 'LTS' });
    expect(p.disponibilidade).toEqual([{ inicio: '08:00', fim: '20:00' }]);
    expect(p.servicos).toHaveLength(1);
  });

  it('quem tem ligação no mês continua com o afastamento no painel', async () => {
    const r = await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}/militares/${militar.ZEZÉ}/dias/${MES}-20`);
    expect(((await r.json()) as PainelDoDia).afastamento).toMatchObject({ tipo: 'LTS' });
  });

  it('quem não lê a Grade não busca', async () => {
    expect((await buscar('zulu', 'semPapel')).status).toBe(403);
  });
});

// 6.103: com o GB inteiro e um nome comum, quem já está na Grade não pode tomar o lugar de quem está fora dela na conferência
describe('a busca da Grade com um nome comum (6.103)', () => {
  it('acha o único fora da Grade entre mais de 200 de mesmo nome de guerra', async () => {
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    await api.banco.query(
      `with novos as (insert into militar (matricula, posto_grad_id, nome_guerra)
         select '102' || lpad(n::text, 3, '0') || '-1', $1, 'SILVA' from generate_series(1, 201) n returning id)
       insert into rastreio (militar_id, unidade_id, jornada, desde) select id, $2, 'pronto', '2026-01-01' from novos`,
      [sd, api.ids.secao],
    );
    // o de fora vem depois dos 201 na ordem do nome
    await criar('SILVA ZULU', api.ids.secao, { matricula: '102999-9', desde: '2025-01-01', ate: '2025-06-30' });
    const achados = await buscarNaGrade(api.banco, api.ids.secao, MES, 'silva', hojeRecife());
    expect(achados.map((l) => l.militarId)).toEqual([militar['SILVA ZULU']]);
  });
});
