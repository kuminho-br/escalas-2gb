import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { argumentosDoJesProprio, gravarJesProprio, jesProprioNoBanco } from '../src/heranca/oficiais-jes-proprio.ts';
import { lerEscala } from '../src/oficiais/leitura.ts';
import { bancoDeTeste, inserir } from './banco-teste.ts';

// 6.313.1, Tarefa 3: o script que dá aos oficiais o serviço "JES Oficiais" e liga a escala deles ao Saldo comum. Roda só em banco de teste. Dados fictícios (D7): militares 1032xx-x.
const DESDE = '2026-12';

interface Cenario {
  banco: Banco;
  gb: string;
  sb: string;
  jes: string;
  jesA: string;
  jesB: string;
  saldo: string;
  saldoCopia: string;
  rodada: string;
  pracas: string;
  militar: string;
  praca: string;
}

let seq = 0;
async function cenario(opcoes: { saldoCopia?: boolean; jesOficiaisJaExiste?: boolean; tresLetras?: boolean; novembroAcumula?: boolean } = {}): Promise<Cenario> {
  const banco = await bancoDeTeste();
  const un = async (sigla: string) => (await banco.query<{ id: string }>('select id from unidade where sigla = $1', [sigla])).rows[0]!.id;
  const gb = await un('2º GB');
  const sb = await un('1ª SB');
  const servico = async (unidade: string, nome: string, tipo: 'pjes' | 'ordinario', letras = ['A', 'B']) => {
    const id = await inserir(banco, 'servico', { unidade_id: unidade, nome, tipo, cor: tipo === 'pjes' ? '#6E56A8' : '#2B7BB9' });
    const turnos: Record<string, string> = {};
    for (const l of letras) turnos[l] = await inserir(banco, 'turno', { servico_id: id, letra: l, inicio: l === 'A' ? '07:00' : '19:00', fim: l === 'A' ? '19:00' : '07:00' });
    return { id, turnos };
  };
  const jes = await servico(gb, 'JES', 'pjes');
  const saldo = await servico(gb, 'Saldo', 'ordinario');
  // o Saldo comum é o serviço do papel Operacional da unidade
  await banco.query("insert into servico_do_papel (unidade_id, papel, servico_id) values ($1, 'operacional', $2) on conflict (unidade_id, papel) do update set servico_id = excluded.servico_id", [gb, saldo.id]);
  const copia = opcoes.saldoCopia ? await servico(gb, 'Saldo dos oficiais', 'ordinario', opcoes.tresLetras ? ['A', 'B', 'C'] : ['A', 'B']) : saldo;
  if (opcoes.jesOficiaisJaExiste) await servico(gb, 'JES Oficiais', 'pjes');

  const escala = (unidade: string, nome: string, distribuicao: 'pre_escala' | 'rodada_de_cotas') =>
    inserir(banco, 'escala', { unidade_id: unidade, nome, titulo: nome.toUpperCase(), militares_doc: 'escalados', dias_doc: 'todos', distribuicao });
  const pracas = await escala(sb, 'Ordinário das praças', 'pre_escala');
  await banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [pracas, jes.id]);
  const rodada = await escala(gb, 'Oficiais', 'rodada_de_cotas');
  await banco.query("insert into escala_servico (escala_id, servico_id, ordem, papel) values ($1, $2, 1, 'lancado_antes'), ($1, $3, 2, 'saldo')", [rodada, jes.id, copia.id]);

  const posto = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'CAP'")).rows[0]!.id;
  const militar = async (nome: string, unidade: string, quadro: string | null) => {
    seq++;
    const id = await inserir(banco, 'militar', { matricula: `1032${String(10 + seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, antiguidade: seq });
    const q = quadro ? (await banco.query<{ id: string }>('select id from quadro where sigla = $1', [quadro])).rows[0]!.id : null;
    await inserir(banco, 'rastreio', { militar_id: id, unidade_id: unidade, jornada: 'pronto', desde: '2026-01-01', ...(q ? { quadro_id: q } : {}) });
    return id;
  };
  const oficial = await militar('FICTICIO', gb, 'QOC');
  const praca = await militar('PRACA', sb, 'QBMG');

  const aloca = (militarId: string, escalaId: string, unidade: string, servicoId: string, turnoId: string, data: string) =>
    inserir(banco, 'alocacao', { militar_id: militarId, escala_id: escalaId, unidade_id: unidade, servico_id: servicoId, turno_id: turnoId, data, origem: 'manual' });
  // o JES lançado pelos oficiais: antes de dezembro (fica), em dezembro e em janeiro (passam)
  await aloca(oficial, rodada, gb, jes.id, jes.turnos.A!, '2026-11-10');
  await aloca(oficial, rodada, gb, jes.id, jes.turnos.A!, '2026-12-03');
  await aloca(oficial, rodada, gb, jes.id, jes.turnos.B!, '2026-12-04');
  await aloca(oficial, rodada, gb, jes.id, jes.turnos.A!, '2027-01-05');
  // o Saldo da rodada: novembro publicado, dezembro em prévia, janeiro em rascunho
  await aloca(oficial, rodada, gb, copia.id, copia.turnos.A!, '2026-11-12');
  await aloca(oficial, rodada, gb, copia.id, copia.turnos.A!, '2026-12-10');
  await aloca(oficial, rodada, gb, copia.id, copia.turnos.B!, '2026-12-11');
  await aloca(oficial, rodada, gb, copia.id, copia.turnos.B!, '2027-01-10');
  await inserir(banco, 'escala_estado', { escala_id: rodada, unidade_id: gb, mes: '2026-11-01', estado: 'publicada' });
  await inserir(banco, 'escala_estado', { escala_id: rodada, unidade_id: gb, mes: '2026-12-01', estado: 'previa' });
  // o JES das praças (outra unidade e outra escala): uma alocação em dezembro, que não muda
  await aloca(praca, pracas, sb, jes.id, jes.turnos.A!, '2026-12-05');
  // as cotas: a da unidade dos oficiais no JES (novembro, dezembro e janeiro) e a da unidade das praças
  // como no banco real: a cota de antes de dezembro de 2026 não acumula (a migração a desligou), então não passa sobra para dezembro
  const cota = (unidade: string, mes: string, quantidade: number, acumula = true) => inserir(banco, 'cota', { mes: `${mes}-01`, unidade_id: unidade, servico_id: jes.id, quantidade, prioridade: 1, acumula });
  await cota(gb, '2026-11', 4, Boolean(opcoes.novembroAcumula));
  await cota(gb, '2026-12', 6);
  await cota(gb, '2027-01', 12);
  await cota(sb, '2026-12', 9);
  return { banco, gb, sb, jes: jes.id, jesA: jes.turnos.A!, jesB: jes.turnos.B!, saldo: saldo.id, saldoCopia: copia.id, rodada, pracas, militar: oficial, praca };
}

const cotasDe = async (c: Cenario, unidade: string, servico: string) =>
  (await c.banco.query<{ mes: string; q: number }>("select to_char(mes, 'YYYY-MM') as mes, quantidade as q from cota where unidade_id = $1 and servico_id = $2 order by mes", [unidade, servico])).rows.map((r) => `${r.mes}:${r.q}`);
const alocacoesDe = async (c: Cenario, escala: string, servico: string) =>
  (await c.banco.query<{ data: string; letra: string }>("select to_char(a.data, 'YYYY-MM-DD') as data, t.letra from alocacao a join turno t on t.id = a.turno_id where a.escala_id = $1 and a.servico_id = $2 order by a.data", [escala, servico])).rows.map((r) => `${r.data}${r.letra}`);
const servicosDaEscala = async (c: Cenario, escala: string) =>
  (await c.banco.query<{ nome: string; papel: string | null; ordem: number }>('select s.nome, es.papel, es.ordem from escala_servico es join servico s on s.id = es.servico_id where es.escala_id = $1 order by es.ordem', [escala])).rows;
const idDoJesOficiais = async (c: Cenario) => (await c.banco.query<{ id: string }>("select id from servico where unidade_id = $1 and nome = 'JES Oficiais'", [c.gb])).rows[0]?.id;

describe('a prévia não grava', () => {
  let c: Cenario;
  beforeAll(async () => {
    c = await cenario({ saldoCopia: true });
  });
  afterAll(async () => {
    await c.banco.fechar();
  });

  it('previaNaoGrava: sem --aplicar nada muda, e o relatório diz o que mudaria; os militares fora dos três quadros são listados (listaQuadrosFora)', async () => {
    // um quadro fictício, que não é nenhum dos três
    const quadro = (await c.banco.query<{ id: string; sigla: string }>("insert into quadro (sigla, nome, ordem) values ('QOX', 'Quadro fictício', 99) returning id, sigla")).rows[0];
    const posto = (await c.banco.query<{ id: string }>("select id from posto_grad where sigla = 'CAP'")).rows[0]!.id;
    const fora = await inserir(c.banco, 'militar', { matricula: '103299-9', posto_grad_id: posto, nome_guerra: 'OUTROQUADRO', antiguidade: 90 });
    await inserir(c.banco, 'rastreio', { militar_id: fora, unidade_id: c.gb, jornada: 'pronto', desde: '2026-01-01', quadro_id: quadro!.id });
    const antes = JSON.stringify([await servicosDaEscala(c, c.rodada), await cotasDe(c, c.gb, c.jes), await alocacoesDe(c, c.rodada, c.jes), await alocacoesDe(c, c.rodada, c.saldoCopia)]);
    const r = await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: false, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(await idDoJesOficiais(c)).toBeUndefined();
    expect(JSON.stringify([await servicosDaEscala(c, c.rodada), await cotasDe(c, c.gb, c.jes), await alocacoesDe(c, c.rodada, c.jes), await alocacoesDe(c, c.rodada, c.saldoCopia)])).toBe(antes);
    expect(r.plano.escalas).toHaveLength(1);
    const e = r.plano.escalas[0]!;
    expect(e.jes).toMatchObject([{ nome: 'JES', novoNome: 'JES Oficiais', cotas: [{ mes: '2026-12', quantidade: 6 }, { mes: '2027-01', quantidade: 12 }], alocacoes: [{ mes: '2026-12', n: 2 }, { mes: '2027-01', n: 1 }], alocacoesAntes: 1, recusa: null }]);
    expect(e.saldo).toMatchObject({ nome: 'Saldo dos oficiais', jaComum: false, comumNome: 'Saldo', alocacoes: [{ mes: '2026-12', n: 2 }, { mes: '2027-01', n: 1 }], alocacoesFechadas: 1 });
    // listaQuadrosFora: só quem está num quadro que não é QOC, QOA nem QBMG
    expect(r.plano.quadrosFora.map((m) => [m.militar, m.quadro])).toEqual([['CAP OUTROQUADRO', quadro!.sigla]]);
    expect(r.relatorio).toContain('JES Oficiais');
    expect(r.relatorio).toContain('CAP OUTROQUADRO');
    expect(r.relatorio).toContain('Prévia: nada foi gravado.');
  });
});

describe('--aplicar', () => {
  it('aplicarMoveCotaEAlocacoes: dezembro com 6 e janeiro com 12 passam ao JES Oficiais; o JES das praças e as outras escalas ficam iguais; antesDeDesdeNaoMuda', async () => {
    const c = await cenario();
    const r = await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: true, esquema: 'public' });
    expect(r.motivos).toEqual([]);
    expect(r.gravou).toBe(true);
    const novo = (await idDoJesOficiais(c))!;
    expect(novo).toBeDefined();
    // o serviço novo é uma cópia (não uma adaptação), com o mesmo tipo, a mesma cor e os mesmos turnos
    const copia = (await c.banco.query<{ tipo: string; cor: string; adapta_id: string | null; ativo: boolean }>('select tipo, cor, adapta_id, ativo from servico where id = $1', [novo])).rows[0]!;
    expect(copia).toEqual({ tipo: 'pjes', cor: '#6E56A8', adapta_id: null, ativo: true });
    expect((await c.banco.query('select letra, to_char(inicio, \'HH24:MI\') as inicio, to_char(fim, \'HH24:MI\') as fim from turno where servico_id = $1 order by letra', [novo])).rows).toEqual([
      { letra: 'A', inicio: '07:00', fim: '19:00' },
      { letra: 'B', inicio: '19:00', fim: '07:00' },
    ]);
    // a escala dos oficiais liga o novo, com o mesmo papel e a mesma ordem
    expect(await servicosDaEscala(c, c.rodada)).toEqual([{ nome: 'JES Oficiais', papel: 'lancado_antes', ordem: 1 }, { nome: 'Saldo', papel: 'saldo', ordem: 2 }]);
    // as cotas: dezembro e janeiro passam, com a mesma quantidade; novembro (antes de --desde) e a cota das praças ficam
    expect(await cotasDe(c, c.gb, novo)).toEqual(['2026-12:6', '2027-01:12']);
    expect(await cotasDe(c, c.gb, c.jes)).toEqual(['2026-11:4']);
    expect(await cotasDe(c, c.sb, c.jes)).toEqual(['2026-12:9']);
    // as alocações: as de dezembro e janeiro passam, com o turno da mesma letra; a de novembro e a das praças ficam
    expect(await alocacoesDe(c, c.rodada, novo)).toEqual(['2026-12-03A', '2026-12-04B', '2027-01-05A']);
    expect(await alocacoesDe(c, c.rodada, c.jes)).toEqual(['2026-11-10A']);
    expect(await alocacoesDe(c, c.pracas, c.jes)).toEqual(['2026-12-05A']);
    // o Saldo já é o comum: nada mudou nele
    expect(await alocacoesDe(c, c.rodada, c.saldo)).toEqual(['2026-11-12A', '2026-12-10A', '2026-12-11B', '2027-01-10B']);
    expect(r.plano.escalas[0]!.saldo).toMatchObject({ jaComum: true });
    expect(r.relatorio).toContain('o Saldo já é o comum');
    // rodar de novo não acha mais nada a fazer
    const segunda = await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: false, esquema: 'public' });
    expect(segunda.plano.escalas[0]!.jes).toEqual([]);
    await c.banco.fechar();
  });

  it('saldoCopiaViraComum: a escala com uma cópia do Saldo leva os meses abertos ao Saldo comum, e os publicados ficam', async () => {
    const c = await cenario({ saldoCopia: true });
    const r = await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: true, esquema: 'public' });
    expect(r.motivos).toEqual([]);
    expect(r.gravou).toBe(true);
    expect((await servicosDaEscala(c, c.rodada)).map((s) => [s.nome, s.papel])).toEqual([['JES Oficiais', 'lancado_antes'], ['Saldo', 'saldo']]);
    // dezembro (prévia) e janeiro (rascunho) passam, com a letra de cada um; novembro (publicado) fica na cópia
    expect(await alocacoesDe(c, c.rodada, c.saldo)).toEqual(['2026-12-10A', '2026-12-11B', '2027-01-10B']);
    expect(await alocacoesDe(c, c.rodada, c.saldoCopia)).toEqual(['2026-11-12A']);
    expect(r.execucao.saldosTrocados).toEqual([{ escala: 'Oficiais', de: 'Saldo dos oficiais', para: 'Saldo' }]);
    await c.banco.fechar();
  });
});

describe('o que o script recusa', () => {
  it('nomeJaExisteRecusa: o nome "JES Oficiais" já existente na linha da árvore impede de gravar, e nada muda', async () => {
    const c = await cenario({ jesOficiaisJaExiste: true });
    const antes = JSON.stringify([await servicosDaEscala(c, c.rodada), await cotasDe(c, c.gb, c.jes), await alocacoesDe(c, c.rodada, c.jes)]);
    const r = await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: true, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(r.motivos.join(' ')).toContain('Já existe "JES Oficiais"');
    expect(JSON.stringify([await servicosDaEscala(c, c.rodada), await cotasDe(c, c.gb, c.jes), await alocacoesDe(c, c.rodada, c.jes)])).toBe(antes);
    await c.banco.fechar();
  });

  it('um turno sem a mesma letra no serviço novo impede de gravar: o Saldo comum sem o turno C das alocações que acompanham a troca', async () => {
    const c = await cenario({ saldoCopia: true, tresLetras: true });
    // uma alocação em dezembro (prévia) no turno C da cópia, que o Saldo comum (só A e B) não tem
    const turnoC = (await c.banco.query<{ id: string }>("select id from turno where servico_id = $1 and letra = 'C'", [c.saldoCopia])).rows[0]!.id;
    await inserir(c.banco, 'alocacao', { militar_id: c.militar, escala_id: c.rodada, unidade_id: c.gb, servico_id: c.saldoCopia, turno_id: turnoC, data: '2026-12-20', origem: 'manual' });
    const r = await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: true, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(r.motivos.join(' ')).toContain('não tem o turno C');
    expect(await idDoJesOficiais(c)).toBeUndefined();
    await c.banco.fechar();
  });
});

describe('a conta da rodada e a prévia honesta', () => {
  it('contaDeDezembroIgual: depois do script, a conta de dezembro (lugares, lançados e cota) é a mesma, com o serviço novo no lugar do JES; novembro, que fica no JES, também não muda', async () => {
    const c = await cenario();
    const ler = async (mes: string) => {
      const e = await lerEscala(c.banco, c.gb, mes, c.rodada);
      return { lugares: e.lugaresDeSaldo, jes: e.oficiais.map((o) => o.jes), lancados: e.lancadosAntes.map((x) => [x.cota, x.usados, x.usadaPeloSeguinte]) };
    };
    const antes = { dez: await ler('2026-12'), nov: await ler('2026-11') };
    expect(antes.dez.lancados).toEqual([[6, 2, 0]]);
    expect((await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: true, esquema: 'public' })).gravou).toBe(true);
    expect(await ler('2026-12')).toEqual(antes.dez);
    // novembro: o JES de antes sai da escala, mas o lançamento dele segue fora do saldo (lugares iguais)
    expect((await ler('2026-11')).lugares).toBe(antes.nov.lugares);
    expect((await ler('2026-11')).jes).toEqual(antes.nov.jes);
    await c.banco.fechar();
  });

  it('a prévia também diz o que impediria de gravar (e o relatório avisa que --aplicar não gravaria)', async () => {
    const c = await cenario({ jesOficiaisJaExiste: true });
    const r = await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: false, esquema: 'public' });
    expect(r.gravou).toBe(false);
    expect(r.motivos.join(' ')).toContain('Já existe "JES Oficiais"');
    expect(r.relatorio).toContain('Com --aplicar, NÃO gravaria');
    await c.banco.fechar();
  });

  it('a prévia avisa quando a cota do mês anterior a --desde acumula: a sobra dela fica no serviço antigo e não passa para o JES Oficiais', async () => {
    const c = await cenario({ novembroAcumula: true });
    const r = await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: false, esquema: 'public' });
    expect(r.plano.escalas[0]!.jes[0]!.sobraDoMesAnterior).toBe(true);
    expect(r.relatorio).toContain('acumula para o mês seguinte');
    const semAcumular = await jesProprioNoBanco(c.banco, { desde: '2027-01', aplicar: false, esquema: 'public' });
    // em janeiro o mês anterior (dezembro) acumula: o aviso vale
    expect(semAcumular.plano.escalas[0]!.jes[0]!.sobraDoMesAnterior).toBe(true);
    await c.banco.fechar();
    const d = await cenario();
    expect((await jesProprioNoBanco(d.banco, { desde: DESDE, aplicar: false, esquema: 'public' })).plano.escalas[0]!.jes[0]!.sobraDoMesAnterior).toBe(false);
    await d.banco.fechar();
  });

  it('a prévia avisa que, nos lugares que ficam no serviço antigo, não dá para trocar o nome do oficial', async () => {
    const c = await cenario({ saldoCopia: true });
    const r = await jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: false, esquema: 'public' });
    expect(r.relatorio).toContain('não dá para trocar o nome');
    await c.banco.fechar();
  });
});

describe('a linha de comando', () => {
  it('os argumentos: --desde (padrão 2026-12), --saida, --esquema e --aplicar; recusa o desconhecido e o mês torto', () => {
    expect(argumentosDoJesProprio([])).toEqual({ desde: '2026-12', saida: 'oficiais-jes-proprio.md', esquema: 'public', aplicar: false });
    expect(argumentosDoJesProprio(['--desde', '2027-01', '--saida', 'x.md', '--esquema', 'laboratorio', '--aplicar'])).toEqual({ desde: '2027-01', saida: 'x.md', esquema: 'laboratorio', aplicar: true });
    expect(() => argumentosDoJesProprio(['--rapido'])).toThrow('Argumento desconhecido: --rapido');
    expect(() => argumentosDoJesProprio(['--desde', '2026-13'])).toThrow('--desde precisa ser um mês');
    expect(() => argumentosDoJesProprio(['--desde'])).toThrow('Falta o valor de --desde');
  });

  it('só roda no real ou no espelho; o relatório vai para o arquivo dado', async () => {
    const c = await cenario();
    await expect(jesProprioNoBanco(c.banco, { desde: DESDE, aplicar: false, esquema: 'outro' })).rejects.toThrow('só roda no banco real');
    const pasta = mkdtempSync(join(tmpdir(), 'jes-proprio-'));
    const saida = join(pasta, 'saida.md');
    const r = await gravarJesProprio(c.banco, { desde: DESDE, saida, esquema: 'public', aplicar: false });
    expect(readFileSync(saida, 'utf8')).toBe(r.relatorio);
    await c.banco.fechar();
  });
});
