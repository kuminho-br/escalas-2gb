import type { GradeDoMes, GrupoDaGrade, LinhaDaGrade } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.95, Tarefa 2: a Grade mostra o efetivo do alcance da competência Escalas, "Externos" fica só para quem vem de fora dele, e PJES e Diárias somam todas as unidades.
// Cenário fictício (D7), dezembro de 2026: a Divisão (DivOp) com a 1ª SB (a unidade da Grade) e a DA embaixo; a competência Escalas é da 1ª SB e alcança a DA (6.104: o poder sobe, não desce). Matrículas 100xxx-x.
let api: ApiDeTeste;
let divisao: string;
let da: string;
let sb2: string;
let sb3: string;
let competencia: string;
let alfa: string;
const militar: Record<string, string> = {};
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const dias = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => dia(de + i));
let seq = 0;

const grade = async (unidade = api.ids.secao): Promise<GradeDoMes> => {
  const r = await api.pedir('admin', 'GET', `/api/unidades/${unidade}/grade/${MES}`);
  expect(r.status).toBe(200);
  return r.json();
};
const grupo = (g: GradeDoMes, chave: string): GrupoDaGrade | undefined => g.grupos.find((x) => x.chave === chave);
const doAlcance = (g: GradeDoMes) => grupo(g, `alcance:${da}`);
const linhaDe = (g: GradeDoMes, nome: string): LinhaDaGrade | undefined => g.grupos.flatMap((x) => x.linhas).find((l) => l.nomeGuerra === nome);
const gruposDe = (g: GradeDoMes, nome: string) => g.grupos.filter((x) => x.linhas.some((l) => l.nomeGuerra === nome)).map((x) => x.chave);

type Periodo = { unidade: string; jornada: 'pronto' | 'adm'; equipe?: string | null; desde?: string; ate?: string | null; quadro?: string | null; situacao?: string };
async function criar(nome: string, ...periodos: Periodo[]) {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `1005${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, antiguidade: seq });
  for (const p of periodos) {
    await inserir(api.banco, 'rastreio', {
      militar_id: militar[nome], unidade_id: p.unidade, jornada: p.jornada, equipe_id: p.equipe ?? null, desde: p.desde ?? '2026-01-01', ate: p.ate ?? null,
      ...(p.quadro ? { quadro_id: p.quadro } : {}), ...(p.situacao ? { situacao_id: await situacaoDoMilitar(api.banco, p.situacao) } : {}),
    });
  }
}
async function servicoEm(unidade: string, nome: string, inicio: string, fim: string, tipo = 'ordinario') {
  const escala = (await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome: `Escala de ${nome} ${++seq}` })).json()).id as string;
  const servico = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B' });
  const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio, fim });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, servico]);
  return { escala, servico, turno };
}
const alocar = (nome: string, s: { escala: string; servico: string; turno: string }, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: s.escala, servico_id: s.servico, turno_id: s.turno, data, origem: 'manual' });
const trazer = (nome: string, desde: string, ate: string | null = null) => inserir(api.banco, 'vinculo_externo', { militar_id: militar[nome], unidade_id: api.ids.secao, desde, ate });

beforeAll(async () => {
  api = await montarApi();
  ({ da, divOp: divisao } = await divisoesDoGb(api));
  const de = async (sigla: string) => (await api.banco.query<{ id: string }>('select id from unidade where sigla = $1 and mae_id = $2', [sigla, api.ids.gb])).rows[0]!.id;
  [sb2, sb3] = [await de('2ª SB'), await de('3ª SB')];
  await api.banco.query('update unidade set mae_id = $2 where id in ($1, $3)', [api.ids.secao, divisao, da]);
  competencia = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01' });
  for (const [unidade, valor] of [[da, 6], [api.ids.secao, 4]] as const) {
    await inserir(api.banco, 'parametro', { chave: 'SALDOS_ADM_POR_MILITAR', unidade_id: unidade, vigencia_desde: `${MES}-01`, valor: JSON.stringify(valor) });
  }
  alfa = await equipePadrao(api.banco, 'Alfa');
  const oficial = (await api.banco.query<{ id: string }>('select id from quadro where oficial limit 1')).rows[0]!.id;

  await criar('ALFA', { unidade: da, jornada: 'adm' });
  await criar('BRAVO', { unidade: da, jornada: 'pronto', equipe: alfa });
  await criar('DAQUI', { unidade: api.ids.secao, jornada: 'pronto', equipe: alfa });
  await criar('MUDOU', { unidade: api.ids.secao, jornada: 'pronto', equipe: alfa, ate: dia(15) }, { unidade: da, jornada: 'pronto', equipe: alfa, desde: dia(16) });
  await criar('DIARISTA', { unidade: api.ids.secao, jornada: 'pronto', equipe: alfa });
  await criar('DEFORA', { unidade: sb2, jornada: 'adm' });
  await criar('LONGE', { unidade: sb2, jornada: 'pronto' });
  // SAIDA: no alcance (DA) até o dia 10, na 2ª SB desde o dia 11 e trazido para a 1ª SB a partir do dia 21
  await criar('SAIDA', { unidade: da, jornada: 'adm', ate: dia(10) }, { unidade: sb2, jornada: 'adm', desde: dia(11) });
  await criar('OFICIAL', { unidade: da, jornada: 'adm', quadro: oficial });
  await criar('PARADO', { unidade: da, jornada: 'adm', situacao: 'Desativado' });

  await trazer('DEFORA', '2026-11-01');
  await trazer('SAIDA', dia(21));

  await alocar('BRAVO', await servicoEm(da, 'JES', '08:00', '20:00', 'pjes'), dia(8));
  await alocar('BRAVO', await servicoEm(api.ids.secao, 'PJES', '08:00', '14:00', 'pjes'), dia(9));
  await alocar('DIARISTA', await servicoEm(sb3, 'Diária', '08:00', '20:00', 'diaria'), dia(15));
  await alocar('LONGE', await servicoEm(sb2, 'PJES', '08:00', '20:00', 'pjes'), dia(12));
});
afterAll(async () => {
  await api.fechar();
});

describe('o grupo do alcance na Grade', () => {
  it('o efetivo do alcance aparece sem serviço, entre o ADM e os Externos', async () => {
    const g = await grade();
    expect(doAlcance(g)).toMatchObject({ chave: `alcance:${da}`, nome: 'Efetivo da DA' });
    expect(doAlcance(g)!.linhas.map((l) => l.nomeGuerra)).toEqual(['ALFA', 'BRAVO', 'SAIDA']);
    expect(linhaDe(g, 'ALFA')).toMatchObject({ jornada: 'adm', origem: 'DA · ADM', dias: {} });
    expect(linhaDe(g, 'BRAVO')).toMatchObject({ jornada: 'pronto', origem: 'DA · Alfa' });
    expect(linhaDe(g, 'ALFA')!.foraDoVinculo ?? []).toEqual([]);
    expect(linhaDe(g, 'DAQUI')!.origem).toBeUndefined();
    const chaves = g.grupos.map((x) => x.chave);
    expect(chaves.indexOf(`alcance:${da}`)).toBeGreaterThan(chaves.indexOf(alfa));
    expect(chaves.indexOf(`alcance:${da}`)).toBeLessThan(chaves.indexOf('outras'));
  });

  // 6.277: a linha do alcance também traz o Voluntário PJES de hoje
  it('a linha do alcance traz voluntarioPjes', async () => {
    await api.banco.query('update militar set voluntario_pjes = true where id = $1', [militar.BRAVO]);
    const g = await grade();
    // devolve o cadastro antes de conferir: uma falha não deixa o BRAVO voluntário para os outros testes
    await api.banco.query('update militar set voluntario_pjes = false where id = $1', [militar.BRAVO]);
    expect(linhaDe(g, 'BRAVO')!.voluntarioPjes).toBe(true);
    expect(linhaDe(g, 'ALFA')!.voluntarioPjes).toBe(false);
  });

  it('o oficial do alcance não aparece, nem quem não pode ser escalado e não tem serviço', async () => {
    const g = await grade();
    expect(linhaDe(g, 'OFICIAL')).toBeUndefined();
    expect(linhaDe(g, 'PARADO')).toBeUndefined();
  });

  it('o Adm do alcance tem a barra com o total da DA', async () => {
    expect(linhaDe(await grade(), 'ALFA')!.saldos).toEqual({ feitos: 0, total: 6 });
  });

  it('PJES de outra unidade conta', async () => {
    const g = await grade();
    expect(linhaDe(g, 'BRAVO')).toMatchObject({ pjes: 2, diarias: 0, horasTiradas: 18 * 60 });
    expect(linhaDe(g, 'DIARISTA')).toMatchObject({ pjes: 0, diarias: 1, horasTiradas: 12 * 60 });
  });

  it('quem esteve lotado aqui no mês não repete no alcance', async () => {
    const g = await grade();
    expect(gruposDe(g, 'MUDOU')).toEqual([alfa]);
  });

  it('trazido que está no alcance não é externo', async () => {
    const id = await trazer('ALFA', '2026-11-01');
    try {
      expect(gruposDe(await grade(), 'ALFA')).toEqual([`alcance:${da}`]);
    } finally {
      await api.banco.query('delete from vinculo_externo where id = $1', [id]);
    }
  });

  it('quem saiu do alcance no meio do mês e foi trazido depois fica só no alcance, com os dias sem lotação nem vínculo fora', async () => {
    const g = await grade();
    expect(gruposDe(g, 'SAIDA')).toEqual([`alcance:${da}`]);
    expect(linhaDe(g, 'SAIDA')!.foraDoVinculo).toEqual(dias(11, 20));
  });

  it('o externo de verdade fica em Externos com a jornada real', async () => {
    const g = await grade();
    expect(grupo(g, 'outras')!.nome).toBe('Externos');
    expect(gruposDe(g, 'DEFORA')).toEqual(['outras']);
    // 6.121 (item 105): a origem pelo rótulo da lotação
    expect(linhaDe(g, 'DEFORA')).toMatchObject({ jornada: 'adm', origem: '2ª SB / 2º GB · ADM' });
    expect(linhaDe(g, 'DEFORA')!.saldos).toMatchObject({ feitos: 0 });
  });

  it('competência que acaba no meio do mês', async () => {
    await api.banco.query('update competencia set ate = $2 where id = $1', [competencia, dia(20)]);
    try {
      expect(linhaDe(await grade(), 'ALFA')!.foraDoVinculo).toEqual(dias(21, 31));
    } finally {
      await api.banco.query('update competencia set ate = null where id = $1', [competencia]);
    }
  });

  it('o intervalo entre duas competências do mesmo alcance fica fora', async () => {
    await api.banco.query('update competencia set ate = $2 where id = $1', [competencia, dia(10)]);
    const outra = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: dia(20) });
    try {
      expect(linhaDe(await grade(), 'ALFA')!.foraDoVinculo).toEqual(dias(11, 19));
    } finally {
      await api.banco.query('delete from competencia where id = $1', [outra]);
      await api.banco.query('update competencia set ate = null where id = $1', [competencia]);
    }
  });

  it('os extras da busca entram no grupo "Achados pela busca", com o mês inteiro fora do vínculo; quem já está na Grade não repete', async () => {
    const g = await montarGradeDoMes(api.banco, api.ids.secao, MES, { extras: [militar.LONGE!, militar.DAQUI!, militar.ALFA!] });
    expect(g.grupos.at(-1)).toMatchObject({ chave: 'busca', nome: 'Achados pela busca' });
    expect(g.grupos.at(-1)!.linhas.map((l) => l.nomeGuerra)).toEqual(['LONGE']);
    expect(linhaDe(g, 'LONGE')!.foraDoVinculo).toEqual(dias(1, 31));
    expect(linhaDe(g, 'LONGE')!.dias[dia(12)]![0]!.deOutraUnidade).toEqual({ unidadeSigla: '2ª SB', emRascunho: true });
    expect(gruposDe(g, 'DAQUI')).toEqual([alfa]);
    expect(gruposDe(g, 'ALFA')).toEqual([`alcance:${da}`]);
    expect(linhaDe(await grade(), 'LONGE')).toBeUndefined();
  });

  it('sem competência, a Grade fica como antes: o efetivo da DA não aparece', async () => {
    const g = await grade(sb2);
    expect(g.grupos.some((x) => x.chave.startsWith('alcance:'))).toBe(false);
  });
});
