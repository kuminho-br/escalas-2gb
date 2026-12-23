import { mesParaData, type Candidatos, type MapaDoLote, type PainelDoDia } from 'contratos';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { cicloDoDia, novosCiclosLidos } from '../src/escala/ciclo-do-mes.ts';
import { avaliarFaixa, FORA_DO_DIA_DA_EQUIPE } from '../src/escala/elegibilidade.ts';
import { mapaDoLote } from '../src/escala/lote.ts';
import { planejarPreEscala } from '../src/escala/pre-escala.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste, quemTiraDoFixo } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.234 (RN-167): nas listas de candidatos, o militar do Pronto só aparece no turno do Pronto no dia da equipe dele. Cenário fictício, dezembro de 2026: ciclo de 4 e a âncora "a Alfa trabalha em 01/12"
// (Alfa nos dias 1, 5, 9…; Bravo 2, 6…; Charlie 3, 7…; Delta 4, 8…). A seção tem o Pronto A (08h–20h) e B (20h–08h) e o JES (09h–17h e 20h–08h).
fixarHoje('2026-11-20');

const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
let api: ApiDeTeste;
let escalaId: string;
let abt: string;
let combatente: string;
let apoio: string;
const turno: Record<string, string> = {};
const militar: Record<string, string> = {};
const equipe: Record<string, string> = {};
let seq = 0;
const secao = () => `/api/unidades/${api.ids.secao}`;

const FAIXA = { PRONTO_A: '08:00-20:00', PRONTO_B_E_JES_B: '20:00-08:00', SO_JES: '09:00-17:00' } as const;
async function candidatosDe(data: string, faixa: string, funcaoId = combatente): Promise<Candidatos> {
  const [inicio, fim] = faixa.split('-');
  const r = await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${MES}/candidatos?data=${data}&inicio=${inicio}&fim=${fim}&guarnicaoId=${abt}&funcaoId=${funcaoId}`);
  expect(r.status).toBe(200);
  return r.json();
}
const nomes = (c: Candidatos) => c.aptos.map((a) => a.nomeGuerra).sort();
const noApto = (c: Candidatos, nome: string) => c.aptos.find((a) => a.nomeGuerra === nome);
const servicosDe = (c: Candidatos, nome: string) => noApto(c, nome)?.servicos.map((s) => s.nome);
const emFora = (c: Candidatos) => c.fora.reduce((soma, f) => soma + f.quantidade, 0);

async function criarMilitar(nome: string, equipeNome: string, extra: { jes?: boolean; unidade?: string } = {}) {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `1007${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, antiguidade: seq, voluntario_pjes: extra.jes ?? false });
  await inserir(api.banco, 'rastreio', {
    militar_id: militar[nome], unidade_id: extra.unidade ?? api.ids.secao, equipe_id: equipe[equipeNome], jornada: 'pronto', desde: '2026-10-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa'),
  });
}
const alocar = (nome: string, servico: string, letra: string, data: string, guarnicao: string | null = null, funcao: string | null = null) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escalaId, servico_id: servico, turno_id: turno[`${letra}`], data, origem: 'manual', guarnicao_id: guarnicao, funcao_id: funcao });
const faixaMarcada = (nome: string, data: string, inicio: number, fim: number) => inserir(api.banco, 'disponibilidade', { militar_id: militar[nome], data, inicio_min: inicio, fim_min: fim, origem: 'manual' });
const servico: Record<string, string> = {};
const limparAlocacoes = (...nomesDosMilitares: string[]) => api.banco.query('delete from alocacao where militar_id = any($1)', [nomesDosMilitares.map((n) => militar[n])]);

beforeAll(async () => {
  api = await montarApi();
  for (const nome of ['Alfa', 'Bravo', 'Charlie', 'Delta']) equipe[nome] = await equipePadrao(api.banco, nome);
  const novoServico = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
    const s = (await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2F8F5B', consideraVoluntariado: tipo !== 'ordinario', ...quemTiraDoFixo(nome) })).json()) as { id: string };
    servico[nome] = s.id;
    for (const [letra, inicio, fim] of turnos) {
      const r = await (await api.pedir('escalante', 'POST', `/api/servicos/${s.id}/turnos`, { letra, inicio, fim })).json();
      turno[`${nome} ${letra}`] = r.turnos.find((t: { letra: string }) => t.letra === letra).id;
    }
  };
  await novoServico('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await novoServico('JES', 'pjes', [['A', '09:00', '17:00'], ['B', '20:00', '08:00']]);
  // o Saldo tem o horário do Pronto A (a faixa mais comum): quem é do Pronto nunca o tira, e isso não pode trazer a Bravo de volta nem para "Ficaram de fora"
  await novoServico('Saldo', 'ordinario', [['A', '08:00', '20:00']]);
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  apoio = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Apoio' });
  abt = (
    await (
      await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
        nome: 'ABT', vigencia: MES, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 9, cnhExigida: null }, { funcaoId: apoio, minimo: 0, maximo: 2, cnhExigida: null }] },
      })
    ).json()
  ).id;
  escalaId = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [servico.Pronto, servico.JES, servico.Saldo] })).status).toBe(200);
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${MES}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }] })).status).toBe(200);

  await criarMilitar('ALFA1', 'Alfa', { jes: true });
  await criarMilitar('ALFA2', 'Alfa');
  await criarMilitar('BRAVO1', 'Bravo', { jes: true });
  await criarMilitar('BRAVO2', 'Bravo', { jes: true });
  await criarMilitar('CHARLIE1', 'Charlie');
  // BRAVO1 marcou o JES do dia 1 (a faixa de 20h às 08h cruza a meia-noite); BRAVO2 e ALFA1 não marcaram
  await faixaMarcada('BRAVO1', dia(1), 1200, 1440);
  await faixaMarcada('BRAVO1', dia(2), 0, 480);
  await faixaMarcada('BRAVO1', dia(1), 540, 1020);
  // o primeiro da fila: ninguém tem Pronto gravado, nenhum mês anterior e nenhuma âncora
});
afterAll(async () => {
  await api.fechar();
});

const marcarAncora = () => inserir(api.banco, 'ancora_do_ciclo', { unidade_id: api.ids.secao, posicao: 1, data: dia(1) });

describe('sem saber a equipe do dia, a lista fica como antes', () => {
  it('sem âncora nem Pronto gravado nem mês anterior: BRAVO1 é candidato no Pronto do dia 1, como hoje', async () => {
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
    expect(nomes(c)).toEqual(['ALFA1', 'ALFA2', 'BRAVO1', 'BRAVO2', 'CHARLIE1']);
  });
});

describe('o Pronto só no dia da equipe', () => {
  beforeAll(async () => {
    await marcarAncora();
  });

  it('vaga de Pronto no dia 1: só a Alfa; a Bravo e a Charlie não estão nos aptos, nem em choque, nem em "Ficaram de fora"', async () => {
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
    expect(nomes(c)).toEqual(['ALFA1', 'ALFA2']);
    expect(c.emChoque).toEqual([]);
    expect(emFora(c)).toBe(0);
  });

  it('6.300: o serviço do rodízio é o do papel, e não o nome: com o Pronto renomeado, a lista do dia da equipe é a mesma', async () => {
    const lista = async () => [nomes(await candidatosDe(dia(1), FAIXA.PRONTO_A)), nomes(await candidatosDe(dia(2), FAIXA.PRONTO_A))];
    const renomear = async (nome: string) => {
      // o gatilho dos fixos proíbe renomear o Pronto pela API (some na etapa 5)
      await api.banco.query('alter table servico disable trigger servico_fixo');
      await api.banco.query('update servico set nome = $2 where id = $1', [servico.Pronto, nome]);
      await api.banco.query('alter table servico enable trigger servico_fixo');
    };
    const antes = await lista();
    expect(antes).toEqual([['ALFA1', 'ALFA2'], ['BRAVO1', 'BRAVO2']]);
    await renomear('Pronto Operacional');
    try {
      expect(await lista()).toEqual(antes);
    } finally {
      await renomear('Pronto');
    }
  });

  it('6.265 (RN-174): o Pronto marcado "As duas" não muda a equipe do dia: o rodízio é do serviço do papel (6.300), e não da marca', async () => {
    await api.banco.query("update servico set quem_tira = 'ambas' where id = $1", [servico.Pronto]);
    try {
      const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
      expect(nomes(c)).toEqual(['ALFA1', 'ALFA2']);
      expect(emFora(c)).toBe(0);
      expect(nomes(await candidatosDe(dia(2), FAIXA.PRONTO_A))).toEqual(['BRAVO1', 'BRAVO2']);
    } finally {
      await api.banco.query("update servico set quem_tira = 'pronto' where id = $1", [servico.Pronto]);
    }
  });

  it('vaga de Pronto no dia 2: aptos = a Bravo', async () => {
    expect(nomes(await candidatosDe(dia(2), FAIXA.PRONTO_A))).toEqual(['BRAVO1', 'BRAVO2']);
    expect(nomes(await candidatosDe(dia(5), FAIXA.PRONTO_A))).toEqual(['ALFA1', 'ALFA2']);
  });

  it('o Pronto B do dia 1 é da Alfa (o dia do início do turno)', async () => {
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_B_E_JES_B);
    expect(servicosDe(c, 'ALFA2')).toEqual(['Pronto']);
    // a Bravo não tem o Pronto B do dia 1, mesmo ele acabando no dia 2 (o dia da Bravo)
    expect(servicosDe(c, 'BRAVO1')).not.toContain('Pronto');
    expect(servicosDe(c, 'CHARLIE1')).toBeUndefined();
  });

  it('faixa só de JES no dia 1: a Bravo é candidata', async () => {
    const c = await candidatosDe(dia(1), FAIXA.SO_JES);
    expect(nomes(c)).toEqual(['ALFA1', 'BRAVO1', 'BRAVO2']);
    expect(servicosDe(c, 'BRAVO1')).toEqual(['JES']);
  });

  it('faixa mista Pronto B + JES B no dia 1: quem é da Bravo vem só com o JES (sem marcar, com a chave desmarcada); a Alfa continua com o Pronto', async () => {
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_B_E_JES_B);
    // marcou o horário: livre no JES, sem Pronto
    expect(noApto(c, 'BRAVO1')).toMatchObject({ servicos: [{ nome: 'JES' }] });
    expect(noApto(c, 'BRAVO1')!.voluntario).toBeUndefined();
    // não marcou: só falta marcar (6.174) e o Pronto não aparece
    expect(noApto(c, 'BRAVO2')).toMatchObject({ voluntario: false, servicos: [{ nome: 'JES' }] });
    // a Alfa mantém o Pronto, e o JES que ela não marcou vem à parte (6.221)
    expect(noApto(c, 'ALFA1')).toMatchObject({ servicos: [{ nome: 'Pronto' }], servicosSemVoluntariado: [{ nome: 'JES' }] });
    expect(c.emChoque).toEqual([]);
  });

  it('quem está afastado de outra equipe não conta em "Ficaram de fora" numa vaga só de Pronto; o da equipe do dia conta', async () => {
    const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
    for (const nome of ['BRAVO1', 'ALFA2']) expect((await api.pedir('gestorGb', 'POST', `/api/militares/${militar[nome]}/afastamentos`, { tipoAfastamentoId: tipo, inicio: dia(1), fim: dia(1) })).status).toBe(201);
    try {
      const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
      expect(nomes(c)).toEqual(['ALFA1']);
      expect(c.fora).toEqual([{ motivo: 'Afastado', quantidade: 1 }]);
    } finally {
      await api.banco.query('delete from afastamento where militar_id = any($1)', [[militar.BRAVO1, militar.ALFA2]]);
    }
  });

  it('quem é de outra equipe e já está escalado no JES no horário não vai para "Em choque" nem para "Ficaram de fora" numa vaga só de Pronto', async () => {
    await alocar('BRAVO2', servico.JES!, 'JES A', dia(1));
    try {
      const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
      expect(nomes(c)).toEqual(['ALFA1', 'ALFA2']);
      expect(c.emChoque).toEqual([]);
      expect(emFora(c)).toBe(0);
    } finally {
      await limparAlocacoes('BRAVO2');
    }
  });

  describe('quem já está no turno', () => {
    // a Alfa trabalha nos dias 5, 9 e 13: com mais votos que o Pronto à mão da Bravo no dia 1, a equipe do dia 1 segue sendo a Alfa
    beforeAll(async () => {
      for (const d of [5, 9, 13]) await alocar('ALFA2', servico.Pronto!, 'Pronto A', dia(d));
    });
    afterAll(async () => {
      await limparAlocacoes('ALFA2', 'BRAVO1');
    });

    it('BRAVO1 no Pronto A do dia 1 sem guarnição (gravado à mão): na vaga de guarnição do Pronto A do dia 1 ele aparece com noTurno', async () => {
      await alocar('BRAVO1', servico.Pronto!, 'Pronto A', dia(1));
      try {
        const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
        expect(noApto(c, 'BRAVO1')).toMatchObject({ noTurno: { alocacaoId: expect.any(String) }, servicos: [{ nome: 'Pronto' }] });
        // quem é da Bravo e não está no turno continua fora
        expect(noApto(c, 'BRAVO2')).toBeUndefined();
      } finally {
        await limparAlocacoes('BRAVO1');
      }
    });

    it('BRAVO1 no Pronto A do dia 1 com guarnição: aparece em acumular quando a vaga é de outra função da mesma guarnição, como hoje', async () => {
      await alocar('BRAVO1', servico.Pronto!, 'Pronto A', dia(1), abt, combatente);
      try {
        const c = await candidatosDe(dia(1), FAIXA.PRONTO_A, apoio);
        expect(c.acumular.map((a) => a.nomeGuerra)).toContain('BRAVO1');
        expect(nomes(c)).not.toContain('BRAVO1');
      } finally {
        await limparAlocacoes('BRAVO1');
      }
    });
  });

  it('o motivo no avaliarFaixa: a opção equipeDoDia liga a regra, e sem ela nada muda', async () => {
    const v = { escalaId, unidadeId: api.ids.secao, data: dia(1), inicio: '08:00', fim: '20:00', guarnicaoId: abt, funcaoId: combatente };
    const semRegra = (await avaliarFaixa(api.banco, v, militar.BRAVO1)).avaliados[0]!;
    expect(semRegra.porTurno[0]!.motivo).toBeNull();
    expect(semRegra.foraDoDiaDaEquipe).toBe(false);
    const comRegra = (await avaliarFaixa(api.banco, v, militar.BRAVO1, { equipeDoDia: novosCiclosLidos() })).avaliados[0]!;
    expect(comRegra.porTurno[0]!.motivo).toBe(FORA_DO_DIA_DA_EQUIPE);
    expect(comRegra.foraDoDiaDaEquipe).toBe(true);
    expect(FORA_DO_DIA_DA_EQUIPE).toBe('Não é o dia da equipe');
  });
});

describe('o mapa do lote da Grade e o "Adicionar serviço"', () => {
  /** O banco que conta as consultas do ciclo (as das equipes do ciclo da unidade). */
  const comContagem = () => {
    const contagem = { ciclo: 0 };
    const c = {
      query: (sql: string, params?: unknown[]) => {
        if (sql.includes('from equipe e join unidade un')) contagem.ciclo++;
        return api.banco.query(sql, params);
      },
      exec: (sql: string) => api.banco.exec(sql),
    } as Consulta;
    return { c, contagem };
  };
  const celulaDe = (m: MapaDoLote, nome: string, data: string) => m.celulas.find((x) => x.militarId === militar[nome] && x.data === data);

  it('no mapa do Pronto A, a Bravo no dia 1 está travada com "Não é o dia da equipe" e no dia 2 está livre; o ciclo é lido uma vez no pedido todo', async () => {
    const { c: umaLeitura, contagem: lida } = comContagem();
    await cicloDoDia(umaLeitura, api.ids.secao, MES);
    const { c, contagem } = comContagem();
    const m = (await mapaDoLote(c, escalaId, MES, turno['Pronto A']!, api.ids.secao))!;
    expect(celulaDe(m, 'BRAVO1', dia(1))!.motivo).toBe('Não é o dia da equipe');
    expect(celulaDe(m, 'CHARLIE1', dia(1))!.motivo).toBe('Não é o dia da equipe');
    expect(celulaDe(m, 'ALFA1', dia(1))!.motivo).toBeNull();
    expect(celulaDe(m, 'BRAVO1', dia(2))!.motivo).toBeNull();
    expect(celulaDe(m, 'ALFA1', dia(2))!.motivo).toBe('Não é o dia da equipe');
    // a leitura de uma unidade num mês custa o mesmo no mês inteiro (31 dias) que num dia
    expect(lida.ciclo).toBeGreaterThan(0);
    expect(contagem.ciclo).toBe(lida.ciclo);
  });

  it('no mapa do JES, que não é Pronto, o ciclo não é lido e a Bravo no dia 1 não é travada pela equipe', async () => {
    const { c, contagem } = comContagem();
    const m = (await mapaDoLote(c, escalaId, MES, turno['JES A']!, api.ids.secao))!;
    expect(contagem.ciclo).toBe(0);
    expect(m.celulas.some((x) => x.motivo === 'Não é o dia da equipe')).toBe(false);
  });

  it('o "Adicionar serviço" da Bravo no dia 1 não oferece o Pronto e oferece o JES; no dia 2 oferece o Pronto', async () => {
    // o JES (PJES) só é oferecido com cota no mês
    await inserir(api.banco, 'cota', { mes: mesParaData(MES), unidade_id: api.ids.secao, servico_id: servico.JES, quantidade: 100, prioridade: 1 });
    const painelDe = async (nome: string, data: string): Promise<PainelDoDia> => {
      const r = await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}/militares/${militar[nome]}/dias/${data}`);
      expect(r.status).toBe(200);
      return r.json();
    };
    const oferecidos = (p: PainelDoDia) => [...new Set(p.opcoes.flatMap((o) => o.servicos.map((s) => s.nome)))].sort();
    expect(oferecidos(await painelDe('BRAVO1', dia(1)))).toEqual(['JES']);
    expect(oferecidos(await painelDe('BRAVO1', dia(2)))).toContain('Pronto');
    expect(oferecidos(await painelDe('ALFA1', dia(1)))).toContain('Pronto');
  });
});

describe('o que não muda: a regra vale só nas listas', () => {
  afterAll(async () => {
    await api.banco.exec('delete from permuta_item; delete from permuta; delete from alocacao');
  });
  const vagaDoDia = (nome: string, data: string) => ({ militarId: militar[nome], data, turnoId: turno['Pronto A'], guarnicaoId: abt, funcaoId: combatente });

  it('a gravação não confere a equipe do dia: o escalante põe a Bravo no Pronto A do dia 1', async () => {
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, vagaDoDia('BRAVO1', dia(1)));
    expect(r.status).toBe(201);
    await limparAlocacoes('BRAVO1');
  });

  it('o "Desfazer" da remoção devolve o Pronto de quem é de outra equipe', async () => {
    const alocacaoId = await alocar('BRAVO1', servico.Pronto!, 'Pronto A', dia(1), abt, combatente);
    const removida = await api.pedir('escalante', 'DELETE', `/api/alocacoes/${alocacaoId}`);
    expect(removida.status).toBe(200);
    const { remocaoId } = (await removida.json()) as { remocaoId: string };
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [militar.BRAVO1, dia(1)])).rows).toHaveLength(0);
    const devolvida = await api.pedir('escalante', 'POST', `/api/remocoes/${remocaoId}/desfazer`);
    expect(devolvida.status).toBe(200);
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [militar.BRAVO1, dia(1)])).rows).toHaveLength(1);
    await limparAlocacoes('BRAVO1');
  });

  it('a pré-escala não muda: com a escolha "Bravo no dia 1" ela põe a Bravo nos dias 1, 5, 9… mesmo com a âncora da Alfa', async () => {
    const { novas } = await planejarPreEscala(api.banco, escalaId, MES, equipe.Bravo!, api.ids.secao);
    const diasDe = (nome: string, turnoId: string) => new Set(novas.filter((n) => n.militarId === militar[nome] && n.turnoId === turnoId).map((n) => n.data));
    const doBravo = diasDe('BRAVO1', turno['Pronto A']!);
    expect([1, 5, 9].every((d) => doBravo.has(dia(d)))).toBe(true);
    expect(doBravo.has(dia(2))).toBe(false);
    // e a Alfa, que a âncora põe no dia 1, só entra no dia 4
    const daAlfa = diasDe('ALFA1', turno['Pronto A']!);
    expect(daAlfa.has(dia(1))).toBe(false);
    expect(daAlfa.has(dia(4))).toBe(true);
  });

  it('a permuta continua: a Bravo assume o Pronto A do dia 1 da Alfa, e a Alfa o do dia 2 da Bravo', async () => {
    const alfa = await alocar('ALFA1', servico.Pronto!, 'Pronto A', dia(1), abt, combatente);
    const bravo = await alocar('BRAVO1', servico.Pronto!, 'Pronto A', dia(2), abt, combatente);
    const r = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: alfa, alocacaoB: bravo, motivo: 'Troca combinada entre os dois', comoGestor: 'autorizar' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    expect(((await r.json()) as { situacao: string }).situacao).toBe('autorizada');
    const dono = async (id: string) => (await api.banco.query<{ militar_id: string }>('select militar_id from alocacao where id = $1', [id])).rows[0]!.militar_id;
    expect(await dono(alfa)).toBe(militar.BRAVO1);
    expect(await dono(bravo)).toBe(militar.ALFA1);
  });
});

describe('o militar do alcance segue a âncora da lotação dele', () => {
  it('a DA marca "a Bravo trabalha em 01/12": o militar da DA é candidato no Pronto do dia 1 da seção, e o da Alfa da DA não', async () => {
    const { da, divOp } = await divisoesDoGb(api);
    await api.banco.query('update unidade set mae_id = $2 where id in ($1, $3)', [api.ids.secao, divOp, da]);
    await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01' });
    await inserir(api.banco, 'ancora_do_ciclo', { unidade_id: da, posicao: 2, data: dia(1) });
    await criarMilitar('DABRAVO', 'Bravo', { unidade: da });
    await criarMilitar('DAALFA', 'Alfa', { unidade: da });
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
    expect(noApto(c, 'DABRAVO')).toMatchObject({ unidade: 'DA', servicos: [{ nome: 'Pronto' }] });
    expect(noApto(c, 'DAALFA')).toBeUndefined();
    expect(nomes(c)).toEqual(['ALFA1', 'ALFA2', 'DABRAVO']);
  });
});

// 6.293 (RN-167, item 253): a regra passa a ser a opção "Pronto só no dia da equipe" das Regras do processo (ligada por padrão, com vigência por mês e herdada de cima). Este bloco vem por último: usa o
// cenário que os anteriores deixaram (âncora "a Alfa trabalha em 01/12" na seção, "a Bravo trabalha em 01/12" na DA, que está sob a mesma divisão da seção).
describe('a opção "Pronto só no dia da equipe" (6.293)', () => {
  const CHAVE = 'PRONTO_SO_NO_DIA_DA_EQUIPE';
  const gravar = (unidadeId: string, valor: boolean, desde = `${MES}-01`) => inserir(api.banco, 'parametro', { chave: CHAVE, unidade_id: unidadeId, vigencia_desde: desde, valor: JSON.stringify(valor) });
  const limpar = () => api.banco.query('delete from parametro where chave = $1', [CHAVE]);
  const celulaDe = (m: MapaDoLote, nome: string, data: string) => m.celulas.find((x) => x.militarId === militar[nome] && x.data === data);
  afterEach(limpar);

  it('ligada (o padrão, sem valor gravado), segue fora do dia como na 6.234', async () => {
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
    expect(noApto(c, 'BRAVO1')).toBeUndefined();
    expect(noApto(c, 'ALFA1')).toBeDefined();
  });

  it('desligada na unidade, o militar do Pronto de outra equipe é candidato no turno do Pronto, sem aviso e sem o que o tirava da lista', async () => {
    await gravar(api.ids.secao, false);
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
    for (const nome of ['ALFA1', 'BRAVO1', 'BRAVO2', 'CHARLIE1']) expect(servicosDe(c, nome), nome).toContain('Pronto');
    expect(emFora(c)).toBe(0);
    expect(c.emChoque).toEqual([]);
  });

  it('religada a partir de um mês, a regra volta a valer nele', async () => {
    await gravar(api.ids.secao, false);
    await gravar(api.ids.secao, true, '2027-01-01');
    // o mês da vaga é o que vale: dezembro segue desligada
    expect(noApto(await candidatosDe(dia(1), FAIXA.PRONTO_A), 'BRAVO1')).toBeDefined();
    // e em janeiro, religada, o ciclo volta a ser lido
    expect(await cicloDoDia(api.banco, api.ids.secao, '2027-01')).not.toBeNull();
  });

  it('herda da unidade de cima: gravada só no 2º GB, também libera quem é lotado na seção', async () => {
    await gravar(api.ids.gb, false);
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
    expect(noApto(c, 'BRAVO1')).toBeDefined();
    expect(noApto(c, 'CHARLIE1')).toBeDefined();
  });

  it('vale o mês da vaga: desligada a partir de janeiro, a vaga de 31/12 ainda esconde e o ciclo de janeiro não é lido', async () => {
    await gravar(api.ids.secao, false, '2027-01-01');
    // com o ciclo de 4 e a Alfa no dia 1, quem trabalha em 31/12 é a Charlie
    const c = await candidatosDe(dia(31), FAIXA.PRONTO_A);
    expect(noApto(c, 'CHARLIE1')).toBeDefined();
    expect(noApto(c, 'ALFA1')).toBeUndefined();
    expect(await cicloDoDia(api.banco, api.ids.secao, MES)).not.toBeNull();
    expect(await cicloDoDia(api.banco, api.ids.secao, '2027-01')).toBeNull();
  });

  it('duas unidades no mesmo pedido: a seção desligada libera os dela, e o militar da DA, fora do dia, continua fora', async () => {
    await gravar(api.ids.secao, false);
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
    expect(noApto(c, 'BRAVO1')).toBeDefined();
    expect(noApto(c, 'DABRAVO')).toBeDefined();
    expect(noApto(c, 'DAALFA')).toBeUndefined();
  });

  it('e o contrário: desligada só na DA, o militar da DA entra e o da seção, fora do dia, não', async () => {
    // a DA já está sob a divisão da seção (o bloco anterior a moveu): acha-se pela sigla
    const da = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DA'")).rows[0]!.id;
    await gravar(da, false);
    const c = await candidatosDe(dia(1), FAIXA.PRONTO_A);
    expect(noApto(c, 'DAALFA')).toBeDefined();
    expect(noApto(c, 'BRAVO1')).toBeUndefined();
  });

  it('o avaliarFaixa com a opção equipeDoDia não aponta o motivo quando a regra está desligada', async () => {
    await gravar(api.ids.secao, false);
    const v = { escalaId, unidadeId: api.ids.secao, data: dia(1), inicio: '08:00', fim: '20:00', guarnicaoId: abt, funcaoId: combatente };
    const r = (await avaliarFaixa(api.banco, v, militar.BRAVO1, { equipeDoDia: novosCiclosLidos() })).avaliados[0]!;
    expect(r.porTurno[0]!.motivo).toBeNull();
    expect(r.foraDoDiaDaEquipe).toBe(false);
  });

  it('o mapa do lote: ligada, a Bravo no dia 1 está travada; desligada, a célula não trava', async () => {
    const ligada = (await mapaDoLote(api.banco, escalaId, MES, turno['Pronto A']!, api.ids.secao))!;
    expect(celulaDe(ligada, 'BRAVO1', dia(1))!.motivo).toBe(FORA_DO_DIA_DA_EQUIPE);
    await gravar(api.ids.secao, false);
    const desligada = (await mapaDoLote(api.banco, escalaId, MES, turno['Pronto A']!, api.ids.secao))!;
    expect(celulaDe(desligada, 'BRAVO1', dia(1))!.motivo).toBeNull();
    expect(celulaDe(desligada, 'ALFA1', dia(2))!.motivo).toBeNull();
  });

  it('a gravação não muda: com a regra desligada, o escalante põe a Bravo no Pronto A do dia 1 como com ela ligada', async () => {
    await gravar(api.ids.secao, false);
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.BRAVO2, data: dia(1), turnoId: turno['Pronto A'], guarnicaoId: abt, funcaoId: combatente });
    expect(r.status).toBe(201);
    await limparAlocacoes('BRAVO2');
  });
});
