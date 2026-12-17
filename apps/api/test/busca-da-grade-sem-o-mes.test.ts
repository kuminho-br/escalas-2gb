import type { LinhaDaGrade } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import type { Consulta } from '../src/banco/banco.ts';
import { noAlcanceNoDia } from '../src/escala/alcance-de-escalas.ts';
import { SO_QBMG_OU_SEM_QUADRO } from '../src/escala/quadros-da-escala.ts';
import { buscarNaGrade } from '../src/grade/busca.ts';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { COM_ACENTO, palavrasDaBusca, SEM_ACENTO } from '../src/visao/consulta.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.250: a busca da Grade monta só as linhas dos achados de fora, sem montar o mês de todos. O resultado tem de ser idêntico ao da busca de antes: aqui está a de antes (`buscarComoHoje`, a cópia
// da `buscarNaGrade` da 6.103, que monta a Grade inteira) e cada cenário compara as duas. Cenário fictício, dezembro de 2026, na 1ª SB. Matrículas 103xxx-x a 108xxx-x.
const MES = '2026-12';
const HOJE = '2026-12-17';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;

const MINIMO_DE_LETRAS = 3;
const MINIMO_DE_DIGITOS = 4;
const LIMITE = 20;
const CONFERIDOS = 200;

/** A `buscarNaGrade` de antes da 6.250, copiada: a Grade do mês inteiro (com os achados como extras) e o corte em 20 por cima. */
async function buscarComoHoje(c: Consulta, unidadeId: string, mes: string, texto: string, hoje: string): Promise<LinhaDaGrade[]> {
  const limpo = texto.trim().slice(0, 60);
  const nome = (limpo.match(/\p{L}/gu) ?? []).length >= MINIMO_DE_LETRAS ? palavrasDaBusca(limpo).join(' ') : '';
  const digitos = limpo.replace(/\D/g, '');
  const matricula = digitos.length >= MINIMO_DE_DIGITOS ? digitos : '';
  if (!nome && !matricula) return [];
  const { rows } = await c.query<{ id: string }>(
    `select m.id from militar m
       left join lateral (select r.quadro_id from rastreio r where r.militar_id = m.id
                           order by (r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) desc, r.desde desc limit 1) l on true
      where (($3::text <> '' and upper(translate(m.nome_guerra, $5, $6)) like '%' || $3::text || '%' escape '\\')
             or ($4::text <> '' and regexp_replace(m.matricula, '[^0-9]', '', 'g') like '%' || $4::text || '%'))
        and ${SO_QBMG_OU_SEM_QUADRO}
        and (exists (select 1 from rastreio r where r.militar_id = m.id and (r.unidade_id = $1 or ${noAlcanceNoDia('r.unidade_id', 1, 2)}))
             or exists (select 1 from vinculo_externo ve where ve.militar_id = m.id and ve.unidade_id = $1))
      order by m.nome_guerra, m.matricula`,
    [unidadeId, hoje, nome, matricula, COM_ACENTO, SEM_ACENTO],
  );
  if (!rows.length) return [];
  const grade = await montarGradeDoMes(c, unidadeId, mes, { extras: rows.map((r) => r.id), maximoDeExtras: CONFERIDOS });
  return (grade.grupos.find((g) => g.chave === 'busca')?.linhas ?? []).slice(0, LIMITE);
}

let api: ApiDeTeste;
let sb2: string;
let da: string;
let sdId: string;
let cbId: string;
let servicoDaSecao: { id: string; turno: string };
const militar: Record<string, string> = {};

let seq = 0;
const matriculaDe = (base: number, i: number) => `${String(base + i).padStart(6, '0')}-${i % 10}`;
async function criar(nome: string, periodos: { unidade: string; desde: string; ate?: string | null; situacao?: string; jornada?: 'pronto' | 'adm' }[], extra: { antiguidade?: number | null; posto?: string } = {}) {
  seq++;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: matriculaDe(103000, seq), posto_grad_id: extra.posto ?? sdId, nome_guerra: nome, antiguidade: extra.antiguidade ?? null });
  for (const p of periodos) await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: p.unidade, jornada: p.jornada ?? 'pronto', desde: p.desde, ate: p.ate ?? null, ...(p.situacao ? { situacao_id: await situacaoDoMilitar(api.banco, p.situacao) } : {}) });
}

/** A busca nova e a de antes têm de dar o mesmo, linha por linha e na mesma ordem. */
async function igualDeAntes(texto: string): Promise<LinhaDaGrade[]> {
  const nova = await buscarNaGrade(api.banco, api.ids.secao, MES, texto, HOJE);
  const antiga = await buscarComoHoje(api.banco, api.ids.secao, MES, texto, HOJE);
  expect(nova).toEqual(antiga);
  return nova;
}

beforeAll(async () => {
  api = await montarApi();
  ({ da } = await divisoesDoGb(api));
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  sdId = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  cbId = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'CB'")).rows[0]!.id;
  const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Expediente', tipo: 'ordinario', cor: '#2F8F5B' });
  servicoDaSecao = { id: servico, turno: await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' }) };

  // dois períodos no mês, um deles fora da unidade: DUPLOA e DUPLOB passam por aqui no mês (estão na Grade); DUPLOC esteve aqui só em 2025 (é achado)
  await criar('DUPLOA', [{ unidade: sb2, desde: '2026-01-01', ate: dia(9) }, { unidade: api.ids.secao, desde: dia(10) }]);
  await criar('DUPLOB', [{ unidade: api.ids.secao, desde: '2026-01-01', ate: dia(5) }, { unidade: sb2, desde: dia(6) }]);
  await criar('DUPLOC', [{ unidade: api.ids.secao, desde: '2025-01-01', ate: '2025-12-31' }, { unidade: sb2, desde: '2026-01-01' }]);
  // externo trazido no mês (está na Grade), trazido só em janeiro (é achado) e o que só tem serviço aqui no mês, sem lotação nem vínculo (está na Grade)
  await criar('EXTERNOA', [{ unidade: sb2, desde: '2026-01-01' }]);
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.EXTERNOA, unidade_id: api.ids.secao, desde: dia(1), ate: dia(15) });
  await criar('EXTERNOB', [{ unidade: sb2, desde: '2026-01-01' }]);
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.EXTERNOB, unidade_id: api.ids.secao, desde: '2027-01-01', ate: '2027-01-31' });
  await criar('SERVICOA', [{ unidade: api.ids.secao, desde: '2025-01-01', ate: '2025-06-30' }]);
  await inserir(api.banco, 'alocacao', { militar_id: militar.SERVICOA, escala_id: null, unidade_id: api.ids.secao, servico_id: servicoDaSecao.id, turno_id: servicoDaSecao.turno, data: dia(8), origem: 'pre_escala' });
  await criar('SERVICOB', [{ unidade: api.ids.secao, desde: '2025-01-01', ate: '2025-06-30' }]);
  // o alcance da competência Escalas: o lotado na DA aparece na Grade (ALCANCEA); quem esteve na 2ª SB e só teve a 1ª SB em 2025 é achado
  await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01' });
  await criar('ALCANCEA', [{ unidade: da, desde: '2026-01-01' }]);
  await criar('ALCANCEB', [{ unidade: da, desde: '2026-01-01', situacao: 'Desativado' }]);
  // com afastamento e serviço de outra unidade: a linha do achado leva tudo isso
  await criar('LONGEA', [{ unidade: api.ids.secao, desde: '2025-01-01', ate: '2025-12-31' }], { antiguidade: 7 });
  const lts = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'LTS'")).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.LONGEA, tipo_afastamento_id: lts, inicio: dia(7), fim: dia(9) });
  await inserir(api.banco, 'disponibilidade', { militar_id: militar.LONGEA, data: dia(7), inicio_min: 480, fim_min: 1200, origem: 'manual' });
  const servicoSb2 = await inserir(api.banco, 'servico', { unidade_id: sb2, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  const turnoSb2 = await inserir(api.banco, 'turno', { servico_id: servicoSb2, letra: 'A', inicio: '08:00', fim: '20:00' });
  const escalaSb2 = (await (await api.pedir('admin', 'POST', `/api/unidades/${sb2}/escalas`, { nome: 'Ordinário 2ª SB' })).json()).id as string;
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escalaSb2, servicoSb2]);
  await inserir(api.banco, 'alocacao', { militar_id: militar.LONGEA, escala_id: escalaSb2, unidade_id: sb2, servico_id: servicoSb2, turno_id: turnoSb2, data: dia(12), origem: 'manual' });
  await inserir(api.banco, 'alocacao', { militar_id: militar.LONGEA, escala_id: escalaSb2, unidade_id: sb2, servico_id: servicoSb2, turno_id: turnoSb2, data: dia(13), origem: 'manual' });
  // o achado do Adm com um Saldo no mês (a barra de saldos da linha) e o achado com choque: dois serviços de outra unidade que se sobrepõem no mesmo dia
  const saldo = await inserir(api.banco, 'servico', { unidade_id: sb2, nome: 'Saldo', tipo: 'ordinario', cor: '#2F8F5B' });
  const turnoSaldo = await inserir(api.banco, 'turno', { servico_id: saldo, letra: 'A', inicio: '08:00', fim: '20:00' });
  const reforco = await inserir(api.banco, 'servico', { unidade_id: sb2, nome: 'Reforço', tipo: 'ordinario', cor: '#2F8F5B' });
  const turnoReforco = await inserir(api.banco, 'turno', { servico_id: reforco, letra: 'A', inicio: '10:00', fim: '22:00' });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 2), ($1, $3, 3)', [escalaSb2, saldo, reforco]);
  await criar('ADMACHA', [{ unidade: api.ids.secao, desde: '2025-01-01', ate: '2025-12-31', jornada: 'adm' }]);
  await inserir(api.banco, 'alocacao', { militar_id: militar.ADMACHA, escala_id: escalaSb2, unidade_id: sb2, servico_id: saldo, turno_id: turnoSaldo, data: dia(14), origem: 'manual' });
  await criar('CHOQUEA', [{ unidade: api.ids.secao, desde: '2025-01-01', ate: '2025-12-31' }]);
  await inserir(api.banco, 'alocacao', { militar_id: militar.CHOQUEA, escala_id: escalaSb2, unidade_id: sb2, servico_id: servicoSb2, turno_id: turnoSb2, data: dia(20), origem: 'manual' });
  await inserir(api.banco, 'alocacao', { militar_id: militar.CHOQUEA, escala_id: escalaSb2, unidade_id: sb2, servico_id: reforco, turno_id: turnoReforco, data: dia(20), origem: 'manual' });

  // o nome comum: 300 achados pelo nome, 290 deles na Grade (lotados aqui) e 10 de fora (lotados na 2ª SB, trazidos só em janeiro), esses espalhados pela ordem do nome e com antiguidade bagunçada
  await api.banco.query(
    `insert into militar (matricula, posto_grad_id, nome_guerra, antiguidade)
     select lpad((104000 + i)::text, 6, '0') || '-' || (i % 10), case when i % 7 = 0 then $2::uuid else $1::uuid end, 'COMUM' || lpad(i::text, 3, '0'), (i * 37) % 300 + 1 from generate_series(1, 300) i`,
    [sdId, cbId],
  );
  await api.banco.query(
    `insert into rastreio (militar_id, unidade_id, jornada, desde)
     select m.id, case when right(m.nome_guerra, 3)::int % 30 = 0 then $2::uuid else $1::uuid end, 'pronto', '2026-01-01' from militar m where m.nome_guerra ~ '^COMUM[0-9]{3}$'`,
    [api.ids.secao, sb2],
  );
  await api.banco.query(
    `insert into vinculo_externo (militar_id, unidade_id, desde, ate)
     select m.id, $1::uuid, '2027-01-01', '2027-01-31' from militar m join rastreio r on r.militar_id = m.id where m.nome_guerra ~ '^COMUM[0-9]{3}$' and r.unidade_id = $2::uuid`,
    [api.ids.secao, sb2],
  );
  // muitos de fora: 250 achados, todos fora do mês, com antiguidade em outra ordem que a do nome (o corte é pela antiguidade, entre os 200 primeiros do nome)
  await api.banco.query(
    `insert into militar (matricula, posto_grad_id, nome_guerra, antiguidade)
     select lpad((105000 + i)::text, 6, '0') || '-' || (i % 10), $1::uuid, 'MUITOS' || lpad(i::text, 3, '0'), (i * 53) % 251 + 1 from generate_series(1, 250) i`,
    [sdId],
  );
  await api.banco.query(
    `insert into rastreio (militar_id, unidade_id, jornada, desde, ate)
     select m.id, $1::uuid, 'pronto', '2025-01-01', '2025-12-31' from militar m where m.nome_guerra like 'MUITOS%'`,
    [api.ids.secao],
  );
  // quem tem o mesmo nome fora da unidade (sem ligação): nunca vem
  await criar('MUITOSALHEIO', [{ unidade: sb2, desde: '2026-01-01' }]);
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('a busca da Grade sem montar o mês: o mesmo resultado de antes', () => {
  it('militar com dois períodos no mês, um deles fora da unidade: está na Grade e não vem; quem só esteve aqui em 2025 vem', async () => {
    const achados = await igualDeAntes('duplo');
    expect(achados.map((l) => l.nomeGuerra)).toEqual(['DUPLOC']);
  });

  it('o externo trazido no mês e quem só tem serviço aqui no mês contam como "na Grade"; o trazido só em janeiro e o sem serviço, não', async () => {
    expect((await igualDeAntes('externo')).map((l) => l.nomeGuerra)).toEqual(['EXTERNOB']);
    expect((await igualDeAntes('servico')).map((l) => l.nomeGuerra)).toEqual(['SERVICOB']);
  });

  it('o efetivo do alcance da competência conta como "na Grade"; o que não pode ser escalado e não tem serviço vem', async () => {
    expect((await igualDeAntes('alcance')).map((l) => l.nomeGuerra)).toEqual(['ALCANCEB']);
  });

  it('a linha do achado leva o afastamento, as horas pedidas e o serviço de outra unidade, como na Grade', async () => {
    const [linha, ...resto] = await igualDeAntes('longea');
    expect(resto).toEqual([]);
    expect(linha).toMatchObject({ militarId: militar.LONGEA, afastamentos: [{ tipo: 'LTS', inicio: dia(7), fim: dia(9) }], horasPedidas: 720 });
    expect(linha!.dias[dia(12)]![0]!.deOutraUnidade).toEqual({ unidadeSigla: '2ª SB', emRascunho: true });
    expect(linha!.foraDoVinculo).toHaveLength(31);
  });

  it('o achado do Adm leva os saldos do mês, e o achado com serviços que se chocam leva o choque, como na Grade', async () => {
    const [adm] = await igualDeAntes('admacha');
    expect(adm).toMatchObject({ militarId: militar.ADMACHA, jornada: 'adm', saldos: { feitos: 1 } });
    const [choque] = await igualDeAntes('choquea');
    expect(choque!.choques).toEqual([dia(20)]);
  });

  it('por matrícula, também; e um texto curto não busca', async () => {
    const matricula = (await api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [militar.DUPLOC])).rows[0]!.matricula;
    expect((await igualDeAntes(matricula)).map((l) => l.nomeGuerra)).toEqual(['DUPLOC']);
    expect(await igualDeAntes('du')).toEqual([]);
    expect((await igualDeAntes('1030')).length).toBeGreaterThan(0);
  });

  it('nome muito comum (300 achados, 290 na Grade): vêm os 10 de fora', async () => {
    const achados = await igualDeAntes('comum');
    expect(achados.map((l) => l.nomeGuerra).sort()).toEqual(['COMUM030', 'COMUM060', 'COMUM090', 'COMUM120', 'COMUM150', 'COMUM180', 'COMUM210', 'COMUM240', 'COMUM270', 'COMUM300']);
  });

  it('muitos de fora (250): vêm 20, os de menor antiguidade entre os 200 primeiros do nome, na ordem da antiguidade', async () => {
    const achados = await igualDeAntes('muitos');
    expect(achados).toHaveLength(LIMITE);
    const todos = (await api.banco.query<{ id: string; nome_guerra: string; antiguidade: number }>("select id, nome_guerra, antiguidade from militar where nome_guerra like 'MUITOS%' and nome_guerra <> 'MUITOSALHEIO'")).rows;
    const primeiros = todos.sort((x, y) => x.nome_guerra.localeCompare(y.nome_guerra)).slice(0, CONFERIDOS);
    const esperados = primeiros.sort((x, y) => x.antiguidade - y.antiguidade).slice(0, LIMITE).map((m) => m.id);
    expect(achados.map((l) => l.militarId)).toEqual(esperados);
  });

  it('o nome que nada acha dá lista vazia', async () => {
    expect(await igualDeAntes('inexistente')).toEqual([]);
  });
});

describe('a busca da Grade sem montar o mês: o tráfego cai de verdade', () => {
  let outra: ApiDeTeste;
  beforeAll(async () => {
    outra = await montarApi();
    const secao = outra.ids.secao;
    const sd = (await outra.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const servico = await inserir(outra.banco, 'servico', { unidade_id: secao, nome: 'Expediente', tipo: 'ordinario', cor: '#2F8F5B' });
    const turno = await inserir(outra.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
    const equipe = await inserir(outra.banco, 'equipe', { unidade_id: secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
    // 200 militares lotados com serviço o mês inteiro (30 dias) e 3 achados de fora
    await outra.banco.query(
      `insert into militar (matricula, posto_grad_id, nome_guerra, antiguidade)
       select lpad((106000 + i)::text, 6, '0') || '-' || (i % 10), $1::uuid, 'TRAFEGO' || lpad(i::text, 3, '0'), i from generate_series(1, 200) i`,
      [sd],
    );
    await outra.banco.query(
      `insert into rastreio (militar_id, unidade_id, equipe_id, jornada, desde) select m.id, $1::uuid, $2::uuid, 'pronto', '2026-01-01' from militar m where m.nome_guerra like 'TRAFEGO%'`,
      [secao, equipe],
    );
    await outra.banco.query(
      `insert into alocacao (militar_id, escala_id, unidade_id, servico_id, turno_id, data, origem)
       select m.id, null, $1::uuid, $2::uuid, $3::uuid, d::date, 'pre_escala' from militar m, generate_series('2026-12-01'::date, '2026-12-30'::date, '1 day') d where m.nome_guerra like 'TRAFEGO%'`,
      [secao, servico, turno],
    );
    await outra.banco.query(
      `insert into militar (matricula, posto_grad_id, nome_guerra, antiguidade) select lpad((107000 + i)::text, 6, '0') || '-' || (i % 10), $1::uuid, 'DISTANTE' || i, 300 + i from generate_series(1, 3) i`,
      [sd],
    );
    await outra.banco.query(`insert into rastreio (militar_id, unidade_id, jornada, desde, ate) select m.id, $1::uuid, 'pronto', '2025-01-01', '2025-12-31' from militar m where m.nome_guerra like 'DISTANTE%'`, [secao]);
  }, 120_000);
  afterAll(async () => {
    await outra.fechar();
  });

  it('com 200 militares e o mês cheio de alocações, a busca lê menos de 10% das linhas que a Grade lê e dá o mesmo resultado', async () => {
    const grade = await noPedido(() => montarGradeDoMes(outra.banco, outra.ids.secao, MES));
    expect(grade.resultado.grupos.flatMap((g) => g.linhas)).toHaveLength(200);
    const busca = await noPedido(() => buscarNaGrade(outra.banco, outra.ids.secao, MES, 'distante', HOJE));
    const antes = await noPedido(() => buscarComoHoje(outra.banco, outra.ids.secao, MES, 'distante', HOJE));
    expect(busca.resultado).toHaveLength(3);
    expect(busca.resultado).toEqual(antes.resultado);
    // 6.250, a medida neste cenário: a Grade lê 14 consultas, 6.602 linhas e 1.288.129 bytes; a busca de antes, 16 consultas, 6.611 linhas e 1.288.819 bytes; a de agora, 13 consultas, 411 linhas e 44.419 bytes
    expect(busca.medida.linhas).toBeLessThan(grade.medida.linhas * 0.1);
    expect(busca.medida.consultas).toBeLessThanOrEqual(14);
    expect(busca.medida.linhas).toBeLessThanOrEqual(450);
    expect(busca.medida.bytesLidos).toBeLessThanOrEqual(60_000);
    expect(antes.medida.linhas).toBeGreaterThan(busca.medida.linhas * 10);
  });
});
