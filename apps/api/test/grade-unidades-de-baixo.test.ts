// 6.111 (item 119): a Grade com as unidades de baixo. Cenário fictício, dezembro de 2026 (dia 1 = terça): o 2º GB com a 1ª SB, a 2ª SB, a DA e a DivOp, que vem sem lotados e tem a 3ª SB e a
// 4ª SB debaixo dela. A 1ª SB tem a competência Escalas sobre a 2ª SB.
import { readFileSync } from 'node:fs';
import type { GradeDoMes, LinhaDaGrade } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { rotuloDaLotacao } from '../src/cadastros/rotulo-da-lotacao.ts';
import { hojeRecife } from '../src/datas.ts';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
let api: ApiDeTeste;
const unidade: Record<string, string> = {};
const militar: Record<string, string> = {};
const escala: Record<string, string> = {};
const servico: Record<string, { id: string; a: string; b?: string }> = {};

const grade = async (u: string, consulta = '') => {
  const r = await api.pedir('admin', 'GET', `/api/unidades/${unidade[u]}/grade/${MES}${consulta}`);
  expect(r.status).toBe(200);
  return (await r.json()) as GradeDoMes;
};
const linhaDe = (g: GradeDoMes, nome: string): LinhaDaGrade => g.grupos.flatMap((x) => x.linhas).find((l) => l.nomeGuerra === nome)!;
const nomes = (g: GradeDoMes) => g.grupos.map((x) => [x.nome, x.linhas.map((l) => l.nomeGuerra)]);
const blocos = (l: LinhaDaGrade, n: number) => (l.dias[dia(n)] ?? []).map((b) => `${b.servico.nome} ${b.letra}${b.deOutraUnidade ? ` (outra: ${b.deOutraUnidade.unidadeSigla})` : ''}`);

/** A Grade sem os ids (que mudam a cada execução) e sem os campos que a 6.111 e a 6.121 acrescentaram: o que sobra é o que a tela mostrava antes. */
async function comoAntes(u: string) {
  const g = await grade(u);
  const nomeDe = new Map<string, string>();
  const ler = async (sql: string) => {
    for (const r of (await api.banco.query<{ id: string; nome: string }>(sql)).rows) nomeDe.set(r.id, r.nome);
  };
  await ler('select id, nome_guerra as nome from militar');
  await ler("select u.id, 'unidade ' || u.sigla || ' em ' || coalesce(m.sigla, '') as nome from unidade u left join unidade m on m.id = u.mae_id");
  await ler("select s.id, 'serviço ' || s.nome || ' de ' || u.sigla as nome from servico s join unidade u on u.id = s.unidade_id");
  await ler("select id, 'equipe ' || nome as nome from equipe");
  await ler("select a.id, 'alocação ' || m.nome_guerra || ' ' || to_char(a.data, 'DD') || ' ' || s.nome || ' em ' || u.sigla as nome from alocacao a join militar m on m.id = a.militar_id join servico s on s.id = a.servico_id join unidade u on u.id = a.unidade_id");
  // 6.121 (item 105): a origem passa a vir com o rótulo da lotação; na comparação, volta à sigla
  const unidades = (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from unidade')).rows;
  const rotulos = await rotuloDaLotacao(api.banco, unidades.map((x) => x.id), hojeRecife());
  const siglaDoRotulo = new Map(unidades.map((x) => [rotulos.get(x.id)!, x.sigla]));
  for (const l of g.grupos.flatMap((x) => x.linhas)) {
    const linha = l as Partial<LinhaDaGrade>;
    if (l.origem) {
      const [rotulo, ...resto] = l.origem.split(' · ');
      l.origem = [siglaDoRotulo.get(rotulo!) ?? rotulo, ...resto].join(' · ');
    }
    delete linha.unidadeId;
    delete linha.unidadeSigla;
    delete linha.externo; // 6.121: a marca de externo
    delete linha.voluntarioPjes; // 6.277: o atributo Voluntário PJES de hoje
    l.dias = Object.fromEntries(Object.entries(l.dias).sort(([x], [y]) => x.localeCompare(y)));
    for (const lista of Object.values(l.dias)) {
      lista.sort((x, y) => x.inicio.localeCompare(y.inicio) || x.servico.nome.localeCompare(y.servico.nome));
      for (const b of lista) {
        if (b.deOutraUnidade) delete (b.deOutraUnidade as { emRascunho?: boolean }).emRascunho;
        delete b.escalaNome; // 6.146: o nome da escala no bloco
      }
    }
  }
  return JSON.parse(JSON.stringify(g).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (id) => nomeDe.get(id) ?? id)) as unknown;
}

beforeAll(async () => {
  api = await montarApi();
  const { da, divOp } = await divisoesDoGb(api);
  Object.assign(unidade, { gb: api.ids.gb, '1ª SB': api.ids.secao, DA: da, DivOp: divOp });
  unidade['2ª SB'] = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  for (const sigla of ['3ª SB', '4ª SB']) unidade[sigla] = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla, nome: `${sigla} de teste`, mae_id: divOp, desde: '2026-11-01' });
  await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: unidade['2ª SB'], inclui_abaixo: false, desde: '2026-11-01' });

  const posto = async (sigla: string) => (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [sigla])).rows[0]!.id;
  const sd = await posto('SD');
  const cb = await posto('CB');
  const alfa = await equipePadrao(api.banco, 'Alfa');
  const bravo = await equipePadrao(api.banco, 'Bravo');
  let seq = 0;
  const criar = async (nome: string, u: string, o: { posto?: string; equipe?: string | null; jornada?: 'pronto' | 'adm'; desde?: string; ate?: string | null; motorista?: boolean } = {}) => {
    seq++;
    const id = await inserir(api.banco, 'militar', { matricula: `1013${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: o.posto ?? sd, nome_guerra: nome, antiguidade: seq, motorista: !!o.motorista, cnh: o.motorista ? '{D}' : '{}' });
    militar[nome] = id;
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: unidade[u], equipe_id: o.equipe ?? null, jornada: o.jornada ?? 'pronto', desde: o.desde ?? '2026-11-01', ate: o.ate ?? null });
  };
  await criar('JONAS', 'gb', { jornada: 'adm' });
  await criar('ABEL', '1ª SB', { equipe: alfa });
  await criar('BRUNO', '1ª SB', { posto: cb, equipe: bravo });
  await criar('CAIO', '1ª SB', { jornada: 'adm' });
  await criar('TRANSF', '1ª SB', { equipe: alfa, ate: dia(14) });
  await inserir(api.banco, 'rastreio', { militar_id: militar.TRANSF, unidade_id: unidade['2ª SB'], equipe_id: alfa, jornada: 'pronto', desde: dia(15) });
  await criar('DAVI', '2ª SB', { equipe: alfa });
  await criar('IVO', 'DA', { jornada: 'adm' });
  await criar('ERICK', '3ª SB', { equipe: alfa, motorista: true });
  await criar('FABIO', '3ª SB', { equipe: bravo });
  await criar('GIL', '3ª SB', { jornada: 'adm' });
  await criar('HUGO', '4ª SB', { posto: cb, equipe: alfa });

  const novoServico = async (chave: string, u: string, nome: string, tipo: string, turnos: [string, string, string][]) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: unidade[u], nome, tipo, cor: '#2F8F5B' });
    const ids: Record<string, string> = {};
    for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
    servico[chave] = { id, a: ids.a!, b: ids.b };
  };
  const DIURNO: [string, string, string][] = [['A', '08:00', '20:00']];
  await novoServico('pronto1', '1ª SB', 'Pronto', 'ordinario', [...DIURNO, ['B', '20:00', '08:00']]);
  await novoServico('jes1', '1ª SB', 'JES', 'pjes', DIURNO);
  await novoServico('pronto2', '2ª SB', 'Pronto', 'ordinario', DIURNO);
  await novoServico('pronto3', '3ª SB', 'Pronto', 'ordinario', DIURNO);
  await novoServico('bioma3', '3ª SB', 'Bioma', 'diaria', [['A', '08:00', '16:00']]);
  await novoServico('pronto4', '4ª SB', 'Pronto', 'ordinario', DIURNO);
  await novoServico('operacao', 'DivOp', 'Operação', 'diaria', DIURNO);
  const novaEscala = async (u: string, servicos: string[]) => {
    const r = await api.pedir('admin', 'POST', `/api/unidades/${unidade[u]}/escalas`, { nome: `Escala ${u}` });
    expect(r.status).toBe(201);
    escala[u] = (await r.json()).id as string;
    expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala[u]}/servicos`, { servicoIds: servicos.map((s) => servico[s]!.id) })).status).toBe(200);
  };
  await novaEscala('1ª SB', ['pronto1', 'jes1']);
  await novaEscala('2ª SB', ['pronto2']);
  await novaEscala('3ª SB', ['pronto3', 'bioma3']);
  await novaEscala('4ª SB', ['pronto4']);
  await novaEscala('DivOp', ['operacao']);
  const alocar = (nome: string, u: string, s: string, n: number, letra: 'a' | 'b' = 'a') =>
    inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala[u], servico_id: servico[s]!.id, turno_id: servico[s]![letra]!, data: dia(n), origem: 'manual' });
  await alocar('ABEL', '1ª SB', 'pronto1', 3);
  await alocar('BRUNO', '1ª SB', 'pronto1', 3, 'b');
  await alocar('CAIO', '1ª SB', 'jes1', 10);
  await alocar('IVO', '1ª SB', 'pronto1', 4);
  await alocar('DAVI', '1ª SB', 'pronto1', 5);
  await alocar('TRANSF', '1ª SB', 'pronto1', 2);
  await alocar('ABEL', '2ª SB', 'pronto2', 12);
  await alocar('TRANSF', '2ª SB', 'pronto2', 20);
  await alocar('DAVI', '2ª SB', 'pronto2', 7);
  await alocar('ERICK', '3ª SB', 'pronto3', 3);
  await alocar('FABIO', '3ª SB', 'pronto3', 4);
  await alocar('GIL', '3ª SB', 'bioma3', 9);
  await alocar('HUGO', '4ª SB', 'pronto4', 3);
  // o ERICK, da 3ª SB, foi trazido para a DivOp e escalado nela; e fez um Pronto na 4ª SB
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.ERICK, unidade_id: unidade.DivOp, desde: '2026-12-01' });
  await alocar('ERICK', 'DivOp', 'operacao', 15);
  await alocar('ERICK', '4ª SB', 'pronto4', 20);
  const ferias = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.BRUNO, tipo_afastamento_id: ferias, inicio: dia(14), fim: dia(16) });
  await inserir(api.banco, 'afastamento', { militar_id: militar.FABIO, tipo_afastamento_id: ferias, inicio: dia(5), fim: dia(5) });
  await inserir(api.banco, 'disponibilidade', { militar_id: militar.ABEL, data: dia(10), inicio_min: 480, fim_min: 1200, origem: 'manual' });
});
afterAll(async () => {
  await api.fechar();
});

// quantas consultas a Grade de cada unidade deste cenário faz sem o botão: 17, 15 e 16 medidas antes da 6.111. A 6.121 acrescenta a dos rótulos das origens (item 105), uma por Grade com linha de fora; na DivOp,
// mais a dos caminhos da planilha, porque o cenário tem duas "3ª SB"
// a 6.147 (item 90) tirou a leitura do parâmetro da emenda do começo da Grade (ela só o lê quando há emenda a decidir): uma consulta a menos em cada
const CONSULTAS = { '1ª SB': 17, gb: 15, DivOp: 17 };
const contar = async (u: string, opcoes?: Parameters<typeof montarGradeDoMes>[3]) => {
  let n = 0;
  const contador = { query: (sql: string, params?: unknown[]) => { n++; return api.banco.query(sql, params); }, exec: (sql: string) => api.banco.exec(sql) } as Consulta;
  await montarGradeDoMes(contador, unidade[u]!, MES, opcoes);
  return n;
};

describe('sem "Unidades de baixo", tudo como antes', () => {
  // o arquivo .antes.json foi gravado com o código de antes da 6.111 (commit dce2c83), neste mesmo cenário
  it('a Grade da seção, do grupamento e da divisão saem iguais às de antes', async () => {
    const antes = JSON.parse(readFileSync(new URL('./grade-unidades-de-baixo.antes.json', import.meta.url), 'utf8')) as Record<string, unknown>;
    for (const u of ['1ª SB', 'gb', 'DivOp']) expect(await comoAntes(u), u).toEqual(antes[u]);
  });

  it('com as mesmas consultas', async () => {
    expect({ '1ª SB': await contar('1ª SB'), gb: await contar('gb'), DivOp: await contar('DivOp') }).toEqual(CONSULTAS);
  });

  it('toda linha diz a unidade dela: a própria, e também para quem vem de fora (as ações são na unidade da Grade)', async () => {
    const g = await grade('1ª SB');
    for (const nome of ['ABEL', 'DAVI', 'IVO']) expect(linhaDe(g, nome), nome).toMatchObject({ unidadeId: unidade['1ª SB'], unidadeSigla: '1ª SB' });
  });
});

describe('com "Unidades de baixo"', () => {
  it('a DivOp sem lotados mostra um grupo por seção, na ordem da árvore, com os serviços de cada um (agrupar por unidade é o padrão)', async () => {
    const g = await grade('DivOp', '?abaixo=1');
    expect(nomes(g)).toEqual([['DivOp / 3ª SB', ['ERICK', 'FABIO', 'GIL']], ['DivOp / 4ª SB', ['HUGO']]]);
    expect(g.grupos.map((x) => x.chave)).toEqual([`unidade:${unidade['3ª SB']}`, `unidade:${unidade['4ª SB']}`]);
    expect(await grade('DivOp', '?abaixo=1&agrupar=unidade')).toEqual(g);
    const erick = linhaDe(g, 'ERICK');
    expect(erick).toMatchObject({ unidadeId: unidade['3ª SB'], unidadeSigla: '3ª SB', motorista: true, cnh: ['D'] });
    expect(erick.foraDoVinculo).toBeUndefined();
    // o da unidade dele e o da própria DivOp saem como serviço daqui; o de outra seção, com a marca
    expect(blocos(erick, 3)).toEqual(['Pronto A']);
    expect(blocos(erick, 15)).toEqual(['Operação A']);
    expect(blocos(erick, 20)).toEqual(['Pronto A (outra: 4ª SB)']);
    expect(blocos(linhaDe(g, 'GIL'), 9)).toEqual(['Bioma A']);
    expect(linhaDe(g, 'FABIO').afastamentos.map((a) => a.inicio)).toEqual([dia(5)]);
  });

  it('o militar de baixo trazido como externo aparece uma vez só', async () => {
    const g = await grade('DivOp', '?abaixo=1');
    expect(g.grupos.flatMap((x) => x.linhas).filter((l) => l.nomeGuerra === 'ERICK')).toHaveLength(1);
    expect(g.grupos.some((x) => x.chave === 'outras')).toBe(false);
  });

  it('no grupamento, a própria unidade vem primeiro, depois a árvore; quem mudou de seção no mês aparece nas duas, cada uma nos seus dias', async () => {
    const g = await grade('gb', '?abaixo=1&agrupar=unidade');
    expect(nomes(g)).toEqual([
      ['2º GB', ['JONAS']],
      ['1ª SB / 2º GB', ['BRUNO', 'ABEL', 'CAIO', 'TRANSF']],
      ['2ª SB / 2º GB', ['TRANSF', 'DAVI']],
      ['DA', ['IVO']],
      ['DivOp / 3ª SB', ['ERICK', 'FABIO', 'GIL']],
      ['DivOp / 4ª SB', ['HUGO']],
    ]);
    const [na1, na2] = g.grupos.flatMap((x) => x.linhas).filter((l) => l.nomeGuerra === 'TRANSF');
    expect([blocos(na1!, 2), blocos(na1!, 20)]).toEqual([['Pronto A'], []]);
    expect([blocos(na2!, 2), blocos(na2!, 20)]).toEqual([[], ['Pronto A']]);
    // o serviço de uma seção na linha de outra seção continua marcado
    expect(blocos(linhaDe(g, 'ABEL'), 12)).toEqual(['Pronto A (outra: 2ª SB)']);
  });

  it('por equipe, as seções se juntam nos grupos de equipe, e cada linha guarda a unidade', async () => {
    const g = await grade('DivOp', '?abaixo=1&agrupar=equipe');
    expect(nomes(g)).toEqual([['Alfa', ['HUGO', 'ERICK']], ['Bravo', ['FABIO']], ['ADM', ['GIL']]]);
    expect(g.grupos[0]!.linhas.map((l) => l.unidadeSigla)).toEqual(['4ª SB', '3ª SB']);
  });

  it('numa seção, sem unidade abaixo, o botão não muda quem aparece', async () => {
    const com = await grade('1ª SB', '?abaixo=1&agrupar=equipe');
    expect(nomes(com)).toEqual(nomes(await grade('1ª SB')));
  });

  it('com no máximo 3 consultas a mais, sem consulta por unidade de baixo', async () => {
    for (const u of ['1ª SB', 'gb', 'DivOp']) {
      for (const agrupar of ['unidade', 'equipe'] as const) expect(await contar(u, { abaixo: true, agrupar }), `${u} por ${agrupar}`).toBeLessThanOrEqual((await contar(u)) + 3);
    }
  });
});
