import type { Candidatos } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { avaliarCandidatos, avaliarFaixa, MSG_EXTERNO_SO_EM_OPERACOES } from '../src/escala/elegibilidade.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.3: hoje fixo no mês em que o arquivo foi escrito (o cenário tem meses escritos à mão, e a API recusa mexer em mês passado): nada aqui depende do dia em que a suíte roda
fixarHoje('2026-12-15');

// 6.95, Tarefa 3: o efetivo do alcance da competência Escalas pode ser escalado. Cenário fictício (D7), dezembro de 2026: a Divisão (DivOp) com a 1ª SB e a DA embaixo; a competência Escalas é da 1ª SB
// (6.104: o poder sobe, não desce) e alcança a DA. A escala da 1ª SB tem Pronto e Saldo (08:00 às 20:00) e um JES (20:00 às 08:00). Matrículas 100xxx-x.
let api: ApiDeTeste;
let divisao: string;
let da: string;
let competencia: string;
let escalaId: string;
let abt: string;
let combatente: string;
const turno: Record<string, string> = {};
const militar: Record<string, string> = {};
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
let seq = 0;

type Periodo = { unidade: string; jornada: 'pronto' | 'adm'; equipe?: string | null; desde?: string; ate?: string | null };
async function criar(nome: string, antiguidade: number, ...periodos: Periodo[]) {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `1006${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, antiguidade });
  for (const p of periodos) await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: p.unidade, jornada: p.jornada, equipe_id: p.equipe ?? null, desde: p.desde ?? '2026-01-01', ate: p.ate ?? null });
}
const candidatos = async (data: string): Promise<Candidatos> => {
  const r = await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${MES}/candidatos?data=${data}&inicio=08:00&fim=20:00&guarnicaoId=${abt}&funcaoId=${combatente}`);
  expect(r.status).toBe(200);
  return r.json();
};
const apto = (c: Candidatos, nome: string) => c.aptos.find((a) => a.nomeGuerra === nome);
const emAlgumaLista = (c: Candidatos, nome: string) => [...c.aptos, ...c.emChoque].some((a) => a.nomeGuerra === nome);
const motivoNoSaldo = async (nome: string, data: string) => {
  const unidadeId = api.ids.secao;
  const { avaliados } = await avaliarFaixa(api.banco, { escalaId, unidadeId, data, inicio: '08:00', fim: '20:00', guarnicaoId: abt, funcaoId: combatente }, militar[nome]);
  const a = avaliados[0]!;
  return a.militarMotivo ?? a.porTurno.find((t) => t.turno.turnoId === turno.Saldo)!.motivo;
};

beforeAll(async () => {
  api = await montarApi();
  ({ da, divOp: divisao } = await divisoesDoGb(api));
  const sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  await api.banco.query('update unidade set mae_id = $2 where id in ($1, $3)', [api.ids.secao, divisao, da]);
  competencia = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01' });
  const secao = `/api/unidades/${api.ids.secao}`;
  const servico = async (nome: string, tipo: string, inicio: string, fim: string) => {
    const id = ((await (await api.pedir('admin', 'POST', `${secao}/servicos`, { nome, tipo, operacao: null, rotuloImpressao: null, cor: '#2B7BB9' })).json()) as { id: string }).id;
    turno[nome] = (await (await api.pedir('admin', 'POST', `/api/servicos/${id}/turnos`, { letra: 'A', inicio, fim })).json()).turnos[0].id;
    return id;
  };
  const pronto = await servico('Pronto', 'ordinario', '08:00', '20:00');
  const saldo = await servico('Saldo', 'ordinario', '08:00', '20:00');
  const jes = await servico('JES', 'pjes', '20:00', '08:00');
  escalaId = (await (await api.pedir('admin', 'POST', `${secao}/escalas`, { nome: 'Ordinário' })).json()).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [pronto, saldo, jes] })).status).toBe(200);
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  abt = (await (await api.pedir('admin', 'POST', `${secao}/guarnicoes`, { nome: 'ABT', vigencia: MES, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 9, cnhExigida: null }] } })).json()).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escalaId}/vinculos/${MES}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);

  const alfa = await equipePadrao(api.banco, 'Alfa');
  await criar('ADMSB', 50, { unidade: api.ids.secao, jornada: 'adm' });
  await criar('DAQUI', 51, { unidade: api.ids.secao, jornada: 'pronto', equipe: alfa });
  await criar('ALFA', 1, { unidade: da, jornada: 'adm' });
  await criar('BRAVO', 2, { unidade: da, jornada: 'pronto', equipe: alfa });
  await criar('MUDOU', 3, { unidade: api.ids.secao, jornada: 'adm', ate: dia(15) }, { unidade: da, jornada: 'adm', desde: dia(16) });
  await criar('SAIDA', 4, { unidade: da, jornada: 'adm', ate: dia(10) }, { unidade: sb2, jornada: 'adm', desde: dia(11) });
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.SAIDA, unidade_id: api.ids.secao, desde: dia(21), ate: null });
});
afterAll(async () => {
  await api.fechar();
});

describe('escalar o efetivo do alcance', () => {
  it('o Adm do alcance é candidato ao Saldo, com a sigla, depois dos Adm da própria unidade', async () => {
    const c = await candidatos(dia(10));
    expect(apto(c, 'ALFA')).toMatchObject({ unidade: 'DA', jornada: 'adm' });
    expect(apto(c, 'ALFA')!.servicos.map((s) => s.nome)).toContain('Saldo');
    expect('unidade' in apto(c, 'ADMSB')!).toBe(false);
    const nomes = c.aptos.map((a) => a.nomeGuerra);
    // a própria unidade vem antes, mesmo com menos antiguidade
    expect(nomes.indexOf('ADMSB')).toBeLessThan(nomes.indexOf('ALFA'));
    expect(nomes.indexOf('DAQUI')).toBeLessThan(nomes.indexOf('ALFA'));
  });

  it('o alcance entra no ordinário', async () => {
    const bravo = apto(await candidatos(dia(10)), 'BRAVO')!;
    expect(bravo.servicos.map((s) => s.nome)).toContain('Pronto');
    expect(bravo.unidade).toBe('DA');
  });

  it('lançar o efetivo do alcance pela vaga grava', async () => {
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.ALFA, data: dia(10), turnoId: turno.Saldo, guarnicaoId: abt, funcaoId: combatente });
    expect(r.status).toBe(201);
    await api.banco.query('delete from alocacao where militar_id = $1', [militar.ALFA]);
  });

  it('competência vencida não deixa escalar', async () => {
    await api.banco.query('update competencia set ate = $2 where id = $1', [competencia, dia(20)]);
    try {
      const c = await candidatos(dia(22));
      expect(emAlgumaLista(c, 'ALFA')).toBe(false);
      expect(emAlgumaLista(c, 'BRAVO')).toBe(false);
    } finally {
      await api.banco.query('update competencia set ate = null where id = $1', [competencia]);
    }
  });

  it('trazido que está no alcance entra no ordinário', async () => {
    const id = await inserir(api.banco, 'vinculo_externo', { militar_id: militar.ALFA, unidade_id: api.ids.secao, desde: '2026-11-01', ate: null });
    try {
      expect(await motivoNoSaldo('ALFA', dia(10))).toBeNull();
      expect(apto(await candidatos(dia(10)), 'ALFA')!.unidade).toBe('DA');
    } finally {
      await api.banco.query('delete from vinculo_externo where id = $1', [id]);
    }
  });

  it('quem mudou da unidade para o alcance no meio do mês continua escalável nos dias de lá, com a sigla', async () => {
    expect('unidade' in apto(await candidatos(dia(10)), 'MUDOU')!).toBe(false);
    expect(apto(await candidatos(dia(22)), 'MUDOU')!.unidade).toBe('DA');
  });

  // o expediente do Adm do alcance é lançado por quem tem a competência: quem escala aqui o tira para pôr o Saldo por cima (já podia tirá-lo pelo painel, por ser da unidade dele)
  it('quem escala aqui tira do expediente o Adm do alcance cujo expediente esta unidade lançou', async () => {
    await api.banco.query('update servico set tira_do_expediente = true where id = (select servico_id from turno where id = $1)', [turno.Saldo]);
    const secao = `/api/unidades/${api.ids.secao}`;
    const expediente = ((await (await api.pedir('admin', 'POST', `${secao}/servicos`, { nome: 'Expediente', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#8A94A1' })).json()) as { id: string }).id;
    const doExpediente = (await (await api.pedir('admin', 'POST', `/api/servicos/${expediente}/turnos`, { letra: 'A', inicio: '08:00', fim: '16:00' })).json()).turnos[0].id as string;
    await inserir(api.banco, 'alocacao', { militar_id: militar.ALFA, escala_id: null, unidade_id: api.ids.secao, servico_id: expediente, turno_id: doExpediente, data: dia(11), origem: 'pre_escala' });
    const alfa = (await candidatos(dia(11))).emChoque.find((a) => a.nomeGuerra === 'ALFA')!;
    expect(alfa.servicos.find((x) => x.nome === 'Saldo')!.choque).toMatchObject({ tipo: 'expediente', podeResolver: true });
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.ALFA, data: dia(11), turnoId: turno.Saldo, guarnicaoId: abt, funcaoId: combatente, resolverChoque: { expediente: true } });
    expect(r.status).toBe(201);
  });

  it('o expediente lançado por outra unidade continua só de quem tem nível na lotação dele', async () => {
    const expediente = await inserir(api.banco, 'servico', { unidade_id: da, nome: 'Expediente', tipo: 'ordinario', cor: '#8A94A1' });
    const doExpediente = await inserir(api.banco, 'turno', { servico_id: expediente, letra: 'A', inicio: '08:00', fim: '16:00' });
    await inserir(api.banco, 'alocacao', { militar_id: militar.ALFA, escala_id: null, unidade_id: da, servico_id: expediente, turno_id: doExpediente, data: dia(14), origem: 'pre_escala' });
    const alfa = (await candidatos(dia(14))).emChoque.find((a) => a.nomeGuerra === 'ALFA')!;
    expect(alfa.servicos.find((x) => x.nome === 'Saldo')!.choque).toMatchObject({ tipo: 'expediente', podeResolver: false });
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.ALFA, data: dia(14), turnoId: turno.Saldo, guarnicaoId: abt, funcaoId: combatente, resolverChoque: { expediente: true } });
    expect(r.status).toBe(403);
  });

  // o alcance traz dezenas de Adm da mesma unidade, todos de expediente num dia útil: a pergunta de quem pode tirar vai ao banco uma vez, não uma por militar
  it('o custo dos em choque não cresce a cada militar da mesma unidade', async () => {
    // o Expediente da unidade (o banco só aceita sem escala o serviço com esse nome)
    const ja = (await api.banco.query<{ id: string }>("select id from servico where unidade_id = $1 and nome = 'Expediente'", [api.ids.secao])).rows[0]?.id;
    const expediente = ja ?? (await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Expediente', tipo: 'ordinario', cor: '#8A94A1' }));
    const doExpediente =
      (await api.banco.query<{ id: string }>('select id from turno where servico_id = $1', [expediente])).rows[0]?.id ??
      (await inserir(api.banco, 'turno', { servico_id: expediente, letra: 'A', inicio: '08:00', fim: '16:00' }));
    await api.banco.query('update servico set tira_do_expediente = true where id = (select servico_id from turno where id = $1)', [turno.Saldo]);
    const lancar = (nome: string) => inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: null, unidade_id: api.ids.secao, servico_id: expediente, turno_id: doExpediente, data: dia(16), origem: 'pre_escala' });
    const medir = async () => {
      let n = 0;
      const contador = { query: (sql: string, params?: unknown[]) => { n++; return api.banco.query(sql, params); }, exec: (sql: string) => api.banco.exec(sql) } as Consulta;
      const c = await avaliarCandidatos(contador, { escalaId, unidadeId: api.ids.secao, data: dia(16), inicio: '08:00', fim: '20:00', guarnicaoId: null, funcaoId: null }, { usuarioId: api.usuarios.escalante, hoje: '2026-12-03' });
      return { n, emChoque: c.emChoque };
    };
    await criar('CHOQUE1', 70, { unidade: da, jornada: 'adm' });
    await lancar('CHOQUE1');
    const com1 = await medir();
    for (const [i, nome] of ['CHOQUE2', 'CHOQUE3', 'CHOQUE4'].entries()) {
      await criar(nome, 71 + i, { unidade: da, jornada: 'adm' });
      await lancar(nome);
    }
    const com4 = await medir();
    expect(com4.emChoque.filter((x) => x.nomeGuerra.startsWith('CHOQUE'))).toHaveLength(4);
    expect(com4.n).toBe(com1.n);
    // nem a cada unidade: quem lançou o expediente é quem escala aqui, e a pergunta é uma só
    const secaoDaDa = await inserir(api.banco, 'unidade', { mae_id: da, sigla: 'SPT', nome: 'Seção de Teste', tipo: 'secao', desde: '2026-01-01' });
    await criar('CHOQUE5', 75, { unidade: secaoDaDa, jornada: 'adm' });
    await lancar('CHOQUE5');
    const comOutraUnidade = await medir();
    expect(comOutraUnidade.emChoque.find((x) => x.nomeGuerra === 'CHOQUE5')!.servicos.find((x) => x.nome === 'Saldo')!.choque.podeResolver).toBe(true);
    expect(comOutraUnidade.n).toBe(com1.n);
  });

  it('quem saiu do alcance e foi trazido é do alcance antes e externo depois (só em operações)', async () => {
    expect(apto(await candidatos(dia(8)), 'SAIDA')!.unidade).toBe('DA');
    expect(await motivoNoSaldo('SAIDA', dia(22))).toBe(MSG_EXTERNO_SO_EM_OPERACOES);
  });

  it('6.114: a lotação de quem é do alcance sai pelo rótulo da 6.92 (uma seção debaixo da DA: "SPR / 2º GB"), nunca pela sigla só nem com a DivOp', async () => {
    const secaoDaDa = await inserir(api.banco, 'unidade', { mae_id: da, sigla: 'SPR', nome: 'Seção do rótulo', tipo: 'secao', desde: '2026-01-01' });
    await criar('NASECAO', 90, { unidade: secaoDaDa, jornada: 'adm' });
    const c = await candidatos(dia(10));
    const quem = [...c.aptos, ...c.emChoque].find((a) => a.nomeGuerra === 'NASECAO');
    expect(quem?.unidade).toBe('SPR / 2º GB');
    // quem é da DA mesmo (a divisão, que não aparece na lotação) continua só com a sigla dela
    expect(apto(c, 'ALFA')!.unidade).toBe('DA');
  });
});
