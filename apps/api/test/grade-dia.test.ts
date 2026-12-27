import type { PainelDoDia } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { montarPainelDoDia } from '../src/grade/dia.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// Cenário fictício (D7), dezembro de 2026 (dia 10 = quinta). Escala Ordinário: Pronto (A 08–20, B 20–08), JES (PJES, 08–20) e Saldo (08–20),
// e a diária Bioma (08–16, sem guarnição), com a guarnição ABT (Motorista CNH D, 1 vaga; Combatente, 1 a 2 vagas) vinculada às faixas 08–20 e 20–08.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let outraSecao: string;
let escala: string;
let abt: string;
let motorista: string;
let combatente: string;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const militar: Record<string, string> = {};
const MES = '2026-12';
const DIA = `${MES}-10`;
const secao = () => `/api/unidades/${api.ids.secao}`;

const painel = async (nome: string, data = DIA, quem: 'escalante' | 'semPapel' = 'escalante', unidade = api.ids.secao, id = militar[nome]) =>
  api.pedir(quem, 'GET', `/api/unidades/${unidade}/grade/${data.slice(0, 7)}/militares/${id}/dias/${data}`);
const ler = async (nome: string, data = DIA): Promise<PainelDoDia> => {
  const r = await painel(nome, data);
  expect(r.status).toBe(200);
  return r.json();
};
const opcoes = (p: PainelDoDia, faixa: string) =>
  p.opcoes.filter((o) => `${o.inicio}-${o.fim}` === faixa).map((o) => [o.guarnicao ? `${o.funcao} ${o.guarnicao}` : 'Sem guarnição', o.servicos.map((s) => s.nome)]);
const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  // 6.174: o voluntariado é a opção do serviço; neste cenário os PJES e as diárias a têm ligada (a regra fixa de antes) e os ordinários, desligada
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B', considera_voluntariado: tipo !== 'ordinario' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
const alocar = (nome: string, servicoNome: string, letra: 'a' | 'b', data: string, vaga?: { guarnicao: string; funcao: string }) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escala, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![letra]!, data,
    guarnicao_id: vaga?.guarnicao ?? null, funcao_id: vaga?.funcao ?? null, origem: 'manual',
  });
// 6.71: o expediente do Adm é só o serviço Expediente lançado pela pré-escala (sem escala)
const lancarExpediente = (nome: string, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: null, servico_id: servico.Expediente!.id, turno_id: servico.Expediente!.a, data, origem: 'pre_escala' });
const faixa = (nome: string, data: string, inicio: number, fim: number) =>
  inserir(api.banco, 'disponibilidade', { militar_id: militar[nome], data, inicio_min: inicio, fim_min: fim, origem: 'manual' });

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id; // a 2ª SB da carga base (a sigla não se repete entre irmãs)
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await servicoComTurnos('JES', 'pjes', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Saldo', 'ordinario', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Bioma', 'diaria', [['A', '08:00', '16:00']]);
  await servicoComTurnos('Expediente', 'ordinario', [['A', '08:00', '16:00']]);
  // 6.72: "Adicionar serviço" só mostra o serviço PJES ou diária que tem cota no mês
  for (const nome of ['JES', 'Bioma']) await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: api.ids.secao, servico_id: servico[nome]!.id, quantidade: 50, prioridade: 1 });
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: MES,
    versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }, { funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id, servico.Saldo!.id, servico.Bioma!.id] })).status).toBe(200);
  const v = await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${MES}`, {
    itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }],
  });
  expect(v.status).toBe(200);
  const alfa = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  let seq = 0;
  const criar = async (nome: string, extra: { cnh?: string[]; jes?: boolean; jornada?: 'pronto' | 'adm'; unidade?: string; foraDoQuadro?: boolean } = {}) => {
    seq++;
    const id = await inserir(api.banco, 'militar', {
      matricula: `10130${seq}-${seq}`, posto_grad_id: sd, nome_guerra: nome, motorista: !extra.foraDoQuadro && (extra.cnh ?? []).length > 0, cnh: extra.cnh ?? [], voluntario_pjes: extra.jes ?? false,
    });
    militar[nome] = id;
    await inserir(api.banco, 'rastreio', {
      militar_id: id, unidade_id: extra.unidade ?? api.ids.secao, equipe_id: extra.jornada === 'adm' || extra.unidade ? null : alfa, jornada: extra.jornada ?? 'pronto', desde: '2026-11-01',
    });
  };
  await criar('ALFA', { cnh: ['E'] });
  await criar('CNHB', { cnh: ['B'], jes: true });
  await criar('DRV', { cnh: ['D'] });
  await criar('DRV2', { cnh: ['D'] });
  await criar('FORAQUADRO', { cnh: ['D'], foraDoQuadro: true });
  await criar('AFAST');
  await criar('ADM', { jornada: 'adm' });
  await criar('CHOQ', { jes: true });
  await criar('FORA', { unidade: outraSecao });

  // ALFA: Combatente do ABT no Pronto A do dia 10, com o acúmulo de Motorista do ABT; marcou 08h às 20h no voluntariado
  const alocacaoAlfa = await alocar('ALFA', 'Pronto', 'a', DIA, { guarnicao: abt, funcao: combatente });
  await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: alocacaoAlfa, guarnicao_id: abt, funcao_id: motorista });
  await faixa('ALFA', DIA, 480, 1200);
  // DRV ocupa o Motorista do ABT às 08h–20h (a função está completa)
  await alocar('DRV', 'Pronto', 'a', DIA, { guarnicao: abt, funcao: motorista });
  const tipo = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.AFAST, tipo_afastamento_id: tipo, inicio: '2026-12-08', fim: '2026-12-12' });
  // CHOQ: o Pronto A e o JES A, ao mesmo tempo
  await alocar('CHOQ', 'Pronto', 'a', DIA);
  await alocar('CHOQ', 'JES', 'a', DIA);
});
afterAll(async () => {
  await api.fechar();
});

describe('o dia do militar', () => {
  it('traz o militar, os serviços do dia com escala, horário, guarnição, função e acumulaCom, e os horários marcados', async () => {
    const p = await ler('ALFA');
    expect(p.data).toBe(DIA);
    expect(p.militar).toMatchObject({ militarId: militar.ALFA, posto: 'SD', nomeGuerra: 'ALFA', equipe: 'Alfa', jornada: 'pronto', cnh: ['E'], voluntarioPjes: false });
    expect(p.afastamento).toBeNull();
    expect(p.disponibilidade).toEqual([{ inicio: '08:00', fim: '20:00' }]);
    expect(p.servicos).toEqual([
      {
        alocacaoId: expect.any(String), escalaId: escala, escala: 'Ordinário', servico: { id: servico.Pronto!.id, nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' },
        letra: 'A', inicio: '08:00', fim: '20:00', guarnicao: 'ABT', funcao: 'Combatente', acumulaCom: ['Motorista ABT'],
      },
    ]);
    expect(p.choques).toEqual([]);
  });

  it('um choque do dia vem como frase, sem código de regra', async () => {
    const p = await ler('CHOQ');
    expect(p.choques).toHaveLength(1);
    expect(p.choques[0]).toMatch(/^Choque de horário: /);
    expect(p.choques[0]).toContain('Pronto');
    expect(p.choques[0]).toContain('JES');
  });

  it('o id do militar em maiúsculas na URL mostra os mesmos choques que em minúsculas (6.215)', async () => {
    const minusculas = await (await painel('CHOQ', DIA, 'escalante', api.ids.secao, militar.CHOQ!.toLowerCase())).json();
    const maiusculas = await (await painel('CHOQ', DIA, 'escalante', api.ids.secao, militar.CHOQ!.toUpperCase())).json();
    expect(minusculas.choques).toHaveLength(1);
    expect(maiusculas.choques).toEqual(minusculas.choques);
  });
});

describe('o expediente do Adm no painel do dia (6.37 e 6.71)', () => {
  const util = `${MES}-15`; // terça
  it('sem expediente lançado, o JES num dia útil não é choque; com ele lançado, é um choque de horário comum, em frase (Review Focus 1)', async () => {
    await alocar('ADM', 'JES', 'a', util);
    expect((await ler('ADM', util)).choques).toEqual([]);
    await lancarExpediente('ADM', util);
    const comJes = await ler('ADM', util);
    expect(comJes.choques).toEqual([expect.stringMatching(/^Choque de horário: Expediente A \(.*\) com JES A \(/)]);
    expect(comJes.servicos.map((s) => s.servico.nome).sort()).toEqual(['Expediente', 'JES']);
    await api.banco.query('delete from alocacao where militar_id = $1 and data = $2::date', [militar.ADM, util]);
    await alocar('ADM', 'Saldo', 'a', util);
    expect((await ler('ADM', util)).choques).toEqual([]);
  });
});

describe('uma diária na mesma faixa do Pronto (achado da revisão final da 4.4)', () => {
  it('o Pronto e o JES continuam do Ordinário e a diária vira opção própria, nas Operações', async () => {
    await servicoComTurnos('Diária 12h', 'diaria', [['A', '08:00', '20:00']]);
    await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: api.ids.secao, servico_id: servico['Diária 12h']!.id, quantidade: 50, prioridade: 2 });
    const todos = [servico.Pronto!.id, servico.JES!.id, servico.Saldo!.id, servico.Bioma!.id, servico['Diária 12h']!.id];
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: todos })).status).toBe(200);
    try {
      const p = await ler('DRV2');
      const naFaixa = p.opcoes.filter((o) => o.inicio === '08:00' && o.fim === '20:00');
      const nomes = (ordinario: boolean) => naFaixa.filter((o) => o.ordinario === ordinario).flatMap((o) => o.servicos.map((s) => s.nome));
      // o Ordinário não perde o Pronto por causa da diária da mesma faixa
      expect(nomes(true).length).toBeGreaterThan(0);
      expect(nomes(true).every((n) => ['Pronto', 'JES', 'Saldo'].includes(n))).toBe(true);
      expect(nomes(true)).toContain('Pronto');
      expect([...new Set(nomes(false))]).toEqual(['Diária 12h']);
      // as vagas do Ordinário (com guarnição) continuam, e a diária também pode ser "Sem guarnição"
      expect(naFaixa.filter((o) => o.ordinario && o.guarnicao).length).toBeGreaterThan(0);
      expect(naFaixa.some((o) => !o.ordinario && o.guarnicaoId === null)).toBe(true);
    } finally {
      expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: todos.slice(0, 4) })).status).toBe(200);
    }
  });
});

describe('Adicionar serviço neste dia', () => {
  it('as opções dizem se são do Ordinário: Pronto, JES e Saldo sim, uma diária não', async () => {
    const p = await ler('DRV2');
    const faixas = (ordinario: boolean) => [...new Set(p.opcoes.filter((o) => o.ordinario === ordinario).map((o) => `${o.inicio}-${o.fim}`))].sort();
    // 6.265: o Expediente (08:00-16:00, serviço sem escala, 6.106) é "do Adm": o militar do Pronto não o tem como opção
    expect(faixas(true)).toEqual(['08:00-20:00', '20:00-08:00']);
    expect(faixas(false)).toEqual(['08:00-16:00']);
    // a opção da diária só tem o Bioma; as do Ordinário, só serviços fixos
    expect(p.opcoes.filter((o) => !o.ordinario).flatMap((o) => o.servicos.map((s) => s.nome))).toEqual(['Bioma']);
    expect(p.opcoes.filter((o) => o.ordinario).flatMap((o) => o.servicos.map((s) => s.nome)).every((n) => ['Pronto', 'JES', 'Saldo', 'Expediente'].includes(n))).toBe(true);
  });

  it('afastado no dia mostra o afastamento com o período inteiro (6.70) e continua com as opções: dá para escalar mesmo assim', async () => {
    const p = await ler('AFAST');
    expect(p.afastamento).toEqual({ tipo: 'Férias', inicio: '2026-12-08', fim: '2026-12-12' });
    expect(p.opcoes.length).toBeGreaterThan(0);
    // as mesmas opções de quem não está afastado e tem a mesma situação de horário
    expect(p.opcoes.some((o) => o.servicos.some((s) => s.nome === 'Pronto'))).toBe(true);
  });

  it('sem afastamento, o painel traz afastamento null', async () => {
    expect((await ler('CNHB')).afastamento).toBeNull();
  });

  it('as opções são só as que ele pode: sem a função de CNH D para quem só tem B, e com "Sem guarnição"', async () => {
    const p = await ler('CNHB');
    expect(opcoes(p, '08:00-20:00')).toEqual([
      ['Combatente ABT', ['Pronto', 'JES']],
      ['Sem guarnição', ['Pronto', 'JES']],
    ]);
    expect(opcoes(p, '20:00-08:00')).toEqual([
      ['Combatente ABT', ['Pronto']],
      ['Sem guarnição', ['Pronto']],
    ]);
    expect(p.opcoes.filter((o) => !o.semEscala).every((o) => o.escalaId === escala && o.escala === 'Ordinário')).toBe(true);
    // 6.106: depois das escalas, o serviço sem escala (o Expediente), sem vaga; 6.265: ele é "do Adm", então o militar do Pronto não o tem
    expect(p.opcoes.filter((o) => o.semEscala)).toEqual([]);
  });

  it('fora do quadro de motoristas, a CNH D não vale: o painel não oferece a vaga de motorista (Review Focus 2)', async () => {
    const p = await ler('FORAQUADRO');
    // a etiqueta "CNH D" do painel é de quem está no quadro: fora dele, a carteira não conta para a escala e não aparece (6.17, item 14)
    expect(p.militar.cnh).toEqual([]);
    expect(opcoes(p, '20:00-08:00').map((o) => o[0])).toEqual(['Combatente ABT', 'Sem guarnição']);
    const noQuadro = await ler('DRV2');
    expect(opcoes(noQuadro, '20:00-08:00').map((o) => o[0])).toContain('Motorista ABT');
  });

  it('a função completa não aparece (o Motorista do ABT às 08h–20h já tem DRV), e à noite ela está livre', async () => {
    const p = await ler('DRV2');
    expect(opcoes(p, '08:00-20:00').map((o) => o[0])).toEqual(['Combatente ABT', 'Sem guarnição']);
    expect(opcoes(p, '20:00-08:00').map((o) => o[0])).toEqual(['Motorista ABT', 'Combatente ABT', 'Sem guarnição']);
  });

  it('quem não marcou o horário aparece com semVoluntariado no serviço que pede voluntariado', async () => {
    const p = await ler('CNHB');
    const o = p.opcoes.find((x) => x.inicio === '08:00' && x.guarnicao === 'ABT')!;
    expect(o.servicos.map((s) => [s.nome, s.semVoluntariado])).toEqual([['Pronto', false], ['JES', true]]);
    expect(o.semVoluntariado).toBe(false);
    expect(o.servicos[0]).toMatchObject({ servicoId: servico.Pronto!.id, turnoId: servico.Pronto!.a });
  });

  it('o Saldo só aparece para o Adm, e o Adm não recebe o Pronto (6.129)', async () => {
    const sabado = `${MES}-12`;
    const adm = await ler('ADM', sabado);
    expect(opcoes(adm, '08:00-20:00')[0]![1]).toEqual(['Saldo']);
    const outro = await ler('CNHB');
    expect(outro.opcoes.flatMap((o) => o.servicos.map((s) => s.nome))).not.toContain('Saldo');
  });

  it('6.71 e 6.129: num dia útil sem expediente lançado o Adm recebe só o Saldo; com o expediente lançado, não recebe o das 08h às 20h (o Saldo se resolve na 6.38); o turno da noite é só do Pronto, e o Adm não o recebe', async () => {
    const sem = await ler('ADM', `${MES}-16`);
    expect(opcoes(sem, '08:00-20:00').map((o) => o[1])).toEqual([['Saldo'], ['Saldo']]);
    await lancarExpediente('ADM', `${MES}-17`);
    const com = await ler('ADM', `${MES}-17`);
    expect(opcoes(com, '08:00-20:00')).toEqual([]);
    expect(com.opcoes.some((o) => `${o.inicio}-${o.fim}` === '20:00-08:00')).toBe(false);
  });
});

describe('acesso', () => {
  it('a data precisa ser do mês da rota, o militar precisa ser da seção, e sem papel é 403', async () => {
    const r = await api.pedir('escalante', 'GET', `${secao()}/grade/2026-11/militares/${militar.ALFA}/dias/${DIA}`);
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('A data precisa ser do mês da grade.');
    expect((await painel('FORA')).status).toBe(404);
    expect((await painel('ALFA', DIA, 'semPapel')).status).toBe(403);
    expect((await painel('ALFA', DIA, 'escalante', outraSecao)).status).toBe(403);
    expect((await painel('ALFA', '2026-02-30')).status).toBe(400);
  });
});

describe('quanto custa abrir o painel', () => {
  // O painel faz as consultas em série, uma escala e uma faixa por vez. Este teste fixa quantas são no cenário mais cheio do arquivo, para que
  // uma mudança que as aumente apareça aqui. Acima de 40 (ou, na sandbox, mais de 1 s para abrir) entra um item "otimizar o painel do dia" na fase 8.
  async function contar(nome: string, data: string): Promise<number> {
    let n = 0;
    const contador = { query: (sql: string, params?: unknown[]) => { n++; return api.banco.query(sql, params); }, exec: (sql: string) => api.banco.exec(sql) } as Consulta;
    const p = await montarPainelDoDia(contador, api.ids.secao, militar[nome]!, data);
    expect(p).not.toBeNull();
    return n;
  }

  it('o painel do dia faz no máximo 44 consultas no cenário mais cheio (42 para o Pronto, 44 para o Adm)', async () => {
    const natal = `${MES}-25`;
    await inserir(api.banco, 'feriado', { unidade_id: api.ids.secao, data: natal, descricao: 'Natal' });
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const alfa = (await api.banco.query<{ id: string }>("select id from equipe where unidade_id = $1 and nome = 'Alfa'", [api.ids.secao])).rows[0]!.id;
    const criarCheio = async (nome: string, matricula: string, jornada: 'pronto' | 'adm') => {
      militar[nome] = await inserir(api.banco, 'militar', { matricula, posto_grad_id: sd, nome_guerra: nome, motorista: true, cnh: ['E'], voluntario_pjes: true });
      await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: jornada === 'adm' ? null : alfa, jornada, desde: '2026-11-01' });
    };
    // dois serviços no dia, um na véspera e um no dia seguinte, em dia de feriado: o pronto (com guarnição) e o do Adm (que também lê feriados e afastamentos)
    await criarCheio('CHEIO', '101390-0', 'pronto');
    await criarCheio('CHEIOADM', '101391-1', 'adm');
    for (const nome of ['CHEIO', 'CHEIOADM']) {
      await alocar(nome, 'Pronto', 'b', natal, nome === 'CHEIO' ? { guarnicao: abt, funcao: combatente } : undefined);
      await alocar(nome, 'JES', 'a', natal);
      await alocar(nome, 'Pronto', 'a', `${MES}-24`);
      await alocar(nome, 'Pronto', 'a', `${MES}-26`);
    }
    const nPronto = await contar('CHEIO', natal);
    const nAdm = await contar('CHEIOADM', natal);
    // medido com uma escala, três faixas (08–20, 20–08 e a do Bioma, 08–16) e uma guarnição: cada faixa custa cerca de 9 consultas, então o
    // número cresce com escalas, faixas e funções. Acima de 42 (o Adm já passa) entra "otimizar o painel do dia" na fase 8; nada muda no código agora.
    // 6.83 pôs uma consulta a mais em cada leitura dos horários da unidade, a do parâmetro da emenda (40 e 42 antes); 6.108: o parâmetro saiu, e essa consulta também.
    expect(nPronto).toBeLessThanOrEqual(42);
    expect(nAdm).toBeLessThanOrEqual(44);
  });
});

// 6.95, Tarefa 4: o painel abre para o efetivo do alcance e diz por que não lança fora do vínculo
describe('o painel do dia com o alcance e fora do vínculo (6.95)', () => {
  const MOTIVO = 'Fora do período em que este militar está nesta unidade.';
  let da: string;
  let competencia: string;
  beforeAll(async () => {
    da = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DA' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    competencia = await inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, desde: '2026-01-01' });
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const criar = async (nome: string, matricula: string, unidade: string, jornada: 'pronto' | 'adm') => {
      militar[nome] = await inserir(api.banco, 'militar', { matricula, posto_grad_id: sd, nome_guerra: nome });
      await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, jornada, desde: '2026-01-01' });
    };
    await criar('ADMDADA', '101351-1', da, 'adm');
    await criar('TRAZIDO', '101352-2', outraSecao, 'adm');
    await inserir(api.banco, 'vinculo_externo', { militar_id: militar.TRAZIDO, unidade_id: api.ids.secao, desde: '2026-12-01', ate: '2026-12-15' });
    const pronto = await inserir(api.banco, 'servico', { unidade_id: outraSecao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
    const turno = await inserir(api.banco, 'turno', { servico_id: pronto, letra: 'A', inicio: '08:00', fim: '20:00' });
    const dela = (await (await api.pedir('admin', 'POST', `/api/unidades/${outraSecao}/escalas`, { nome: 'Ordinário 2ª SB' })).json()).id as string;
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [dela, pronto]);
    await inserir(api.banco, 'alocacao', { militar_id: militar.TRAZIDO, escala_id: dela, servico_id: pronto, turno_id: turno, data: '2026-12-20', origem: 'manual' });
  });
  afterAll(async () => {
    await api.banco.query('delete from competencia where id = $1', [competencia]);
  });

  it('o painel abre para o efetivo do alcance', async () => {
    const p = await ler('ADMDADA');
    expect(p.semLancar).toBeNull();
    expect(p.militar).toMatchObject({ jornada: 'adm' });
    expect(p.opcoes.flatMap((o) => o.servicos.map((s) => s.nome))).toContain('Saldo');
    expect(p.unidadeDeOrigem).toContain('DA');
  });

  it('quem é daqui lança como antes', async () => {
    expect((await ler('ALFA')).semLancar).toBeNull();
  });

  it('dia fora do vínculo mostra o motivo', async () => {
    const p = await ler('TRAZIDO', '2026-12-20');
    expect(p.servicos.map((s) => s.servico.nome)).toEqual(['Pronto']);
    expect(p.opcoes).toEqual([]);
    expect(p.semLancar).toBe(MOTIVO);
    expect((await ler('TRAZIDO', '2026-12-10')).semLancar).toBeNull();
  });

  it('competência vencida mostra o motivo', async () => {
    await api.banco.query("update competencia set ate = '2026-12-20' where id = $1", [competencia]);
    try {
      const p = await ler('ADMDADA', '2026-12-22');
      expect(p.semLancar).toBe(MOTIVO);
      expect(p.opcoes).toEqual([]);
    } finally {
      await api.banco.query('update competencia set ate = null where id = $1', [competencia]);
    }
  });
});

// 6.103 (decisão do usuário de 3/12): o painel de quem a busca acha mostra tudo; o oficial que a busca não acharia continua sem painel
describe('o painel de quem a busca acha (6.103)', () => {
  let achado: string;
  let oficial: string;
  beforeAll(async () => {
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const doOficial = (await api.banco.query<{ id: string }>('select id from quadro where oficial limit 1')).rows[0]!.id;
    // os dois só tiveram lotação aqui no ano passado: nada no mês da Grade
    const criar = async (nome: string, matricula: string, quadro?: string) => {
      const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: sd, nome_guerra: nome });
      await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2025-01-01', ate: '2025-06-30', ...(quadro ? { quadro_id: quadro } : {}) });
      return id;
    };
    achado = await criar('ACHADOLTS', '101361-1');
    oficial = await criar('ACHADOOF', '101362-2', doOficial);
    const lts = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'LTS'")).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: achado, tipo_afastamento_id: lts, inicio: `${MES}-09`, fim: `${MES}-11` });
    await inserir(api.banco, 'disponibilidade', { militar_id: achado, data: DIA, inicio_min: 480, fim_min: 1200, origem: 'manual' });
  });

  it('o painel de quem a busca acha mostra o afastamento, a disponibilidade e o voluntariado', async () => {
    const p = await montarPainelDoDia(api.banco, api.ids.secao, achado, DIA);
    expect(p!.afastamento).toEqual(expect.objectContaining({ tipo: 'LTS' }));
    expect(p!.disponibilidade.length).toBeGreaterThan(0);
    expect(p!.semLancar).toBe('Fora do período em que este militar está nesta unidade.');
  });

  it('o painel não abre para o oficial que só a busca acharia', async () => {
    expect(await montarPainelDoDia(api.banco, api.ids.secao, oficial, DIA)).toBeNull();
  });
});

// 6.106 (item 109): o serviço marcado "Não usa escala nem guarnição" é opção do painel do dia; o expediente tirado volta por aqui, com as conferências de sempre
describe('o serviço sem escala no painel do dia (6.106)', () => {
  const D = `${MES}-04`;
  const MSG_USA_ESCALA = 'Este serviço usa escala: escolha a escala.';
  const semEscala = (p: PainelDoDia) => p.opcoes.filter((o) => o.escalaId === null);
  const nomesSemEscala = (p: PainelDoDia) => semEscala(p).map((o) => o.servicos[0]!.nome);
  const lancar = (corpo: Record<string, unknown>, quem: 'escalante' | 'semPapel' = 'escalante') => api.pedir(quem, 'POST', `${secao()}/alocacoes-sem-escala`, corpo);
  const erro = async (r: Response) => [r.status, ((await r.json()) as { erro?: string }).erro];
  let sobreaviso: { servico: string; turno: string };

  beforeAll(async () => {
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const adm = async (nome: string, matricula: string, voluntario = false) => {
      militar[nome] = await inserir(api.banco, 'militar', { matricula, posto_grad_id: sd, nome_guerra: nome, voluntario_pjes: voluntario });
      await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: 'adm', desde: '2026-11-01' });
    };
    await adm('VOLTA', '101381-1');
    await adm('SOBRE1', '101382-2', true);
    await adm('SOBRE2', '101383-3', true);
    await adm('SEMVOL', '101384-4');
    await adm('FERIAS', '101385-5');
    const s = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Sobreaviso', tipo: 'pjes', cor: '#555555', sem_escala: true, considera_voluntariado: true });
    sobreaviso = { servico: s, turno: await inserir(api.banco, 'turno', { servico_id: s, letra: 'A', inicio: '18:00', fim: '23:00' }) };
    await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: api.ids.secao, servico_id: s, quantidade: 1, prioridade: 2 });
    const ferias = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militar.FERIAS, tipo_afastamento_id: ferias, inicio: D, fim: D });
  });

  it('oferece o expediente que foi tirado, e lançar o põe de volta', async () => {
    const antes = await lancarExpediente('VOLTA', D);
    expect(nomesSemEscala(await ler('VOLTA', D))).not.toContain('Expediente');
    expect((await api.pedir('escalante', 'DELETE', `/api/alocacoes/${antes}`)).status).toBe(200);
    const opcao = semEscala(await ler('VOLTA', D)).find((o) => o.servicos[0]!.nome === 'Expediente')!;
    expect(opcao).toMatchObject({ semEscala: true, escala: 'Sem escala', guarnicaoId: null, funcaoId: null, inicio: '08:00', fim: '16:00', ordinario: true });
    expect(opcao.servicos).toEqual([{ servicoId: servico.Expediente!.id, turnoId: servico.Expediente!.a, nome: 'Expediente', letra: 'A', semVoluntariado: false, tipo: 'ordinario' }]);
    const r = await lancar({ militarId: militar.VOLTA, data: D, turnoId: servico.Expediente!.a });
    expect(r.status).toBe(201);
    const { alocacaoId } = (await r.json()) as { alocacaoId: string };
    expect((await api.banco.query('select escala_id, unidade_id, origem from alocacao where id = $1', [alocacaoId])).rows).toEqual([{ escala_id: null, unidade_id: api.ids.secao, origem: 'manual' }]);
    const depois = await ler('VOLTA', D);
    expect(depois.servicos.map((s) => [s.servico.nome, s.escalaId])).toEqual([['Expediente', null]]);
    expect(nomesSemEscala(depois)).not.toContain('Expediente');
  });

  it('lançar sem escala um serviço sem a marca é 400, e nada é gravado', async () => {
    expect(await erro(await lancar({ militarId: militar.VOLTA, data: `${MES}-02`, turnoId: servico.Bioma!.a }))).toEqual([400, MSG_USA_ESCALA]);
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [militar.VOLTA, `${MES}-02`])).rows).toHaveLength(0);
  });

  it('o choque vale como em toda parte: com um Saldo no mesmo horário, a recusa é a de choque', async () => {
    await alocar('VOLTA', 'Saldo', 'a', `${MES}-03`);
    expect(nomesSemEscala(await ler('VOLTA', `${MES}-03`))).not.toContain('Expediente');
    expect(await erro(await lancar({ militarId: militar.VOLTA, data: `${MES}-03`, turnoId: servico.Expediente!.a }))).toEqual([409, 'Choque de horário']);
  });

  it('o serviço do tipo PJES pede o atributo e a cota, e a alocação sem escala conta nela', async () => {
    expect(nomesSemEscala(await ler('SEMVOL', D))).not.toContain('Sobreaviso');
    expect(await erro(await lancar({ militarId: militar.SEMVOL, data: D, turnoId: sobreaviso.turno }))).toEqual([409, 'Não é voluntário PJES']);
    const um = semEscala(await ler('SOBRE1', D)).find((o) => o.servicos[0]!.nome === 'Sobreaviso')!;
    expect(um).toMatchObject({ semVoluntariado: true, ordinario: false });
    expect((await lancar({ militarId: militar.SOBRE1, data: D, turnoId: sobreaviso.turno })).status).toBe(201);
    expect(nomesSemEscala(await ler('SOBRE2', D))).not.toContain('Sobreaviso');
    expect(await erro(await lancar({ militarId: militar.SOBRE2, data: D, turnoId: sobreaviso.turno }))).toEqual([409, 'A cota de Sobreaviso em dezembro de 2026 acabou. Para escalar mais, aumente a cota na tela Cotas.']);
  });

  it('o afastado só entra com o aviso aceito', async () => {
    expect(await erro(await lancar({ militarId: militar.FERIAS, data: D, turnoId: servico.Expediente!.a }))).toEqual([409, 'Afastado']);
    expect((await lancar({ militarId: militar.FERIAS, data: D, turnoId: servico.Expediente!.a, mesmoAfastado: true })).status).toBe(201);
  });

  it('quem não escala é 403', async () => {
    expect((await lancar({ militarId: militar.VOLTA, data: `${MES}-02`, turnoId: servico.Expediente!.a }, 'semPapel')).status).toBe(403);
  });

  it('"Desfazer" a remoção de um serviço sem escala que não é o expediente confere de novo o choque e a cota, e ele volta lançado à mão', async () => {
    const s = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Plantão Extra', tipo: 'pjes', cor: '#444444', sem_escala: true, considera_voluntariado: true });
    const turno = await inserir(api.banco, 'turno', { servico_id: s, letra: 'A', inicio: '08:00', fim: '14:00' });
    await inserir(api.banco, 'cota', { mes: `${MES}-01`, unidade_id: api.ids.secao, servico_id: s, quantidade: 1, prioridade: 3 });
    const dia = `${MES}-08`;
    const lancado = async (militarId: string, data: string) => {
      const r = await lancar({ militarId, data, turnoId: turno });
      expect(r.status).toBe(201);
      return ((await r.json()) as { alocacaoId: string }).alocacaoId;
    };
    const tirar = async (alocacaoId: string) => expect((await api.pedir('escalante', 'DELETE', `/api/alocacoes/${alocacaoId}`)).status).toBe(200);
    await tirar(await lancado(militar.SOBRE1!, dia));
    const remocao = (await api.banco.query<{ id: string }>('select id from remocao where militar_id = $1 and data = $2::date and servico_id = $3', [militar.SOBRE1, dia, s])).rows[0]!.id;
    const desfazer = () => api.pedir('escalante', 'POST', `/api/remocoes/${remocao}/desfazer`);
    // com um Saldo no mesmo horário, não volta
    await alocar('SOBRE1', 'Saldo', 'a', dia);
    expect(await erro(await desfazer())).toEqual([409, 'A escala mudou desde então. Não dá mais para desfazer.']);
    await api.banco.query('delete from alocacao where militar_id = $1 and data = $2::date', [militar.SOBRE1, dia]);
    // outro ocupou a única vaga da cota
    const outro = await lancado(militar.SOBRE2!, `${MES}-09`);
    expect(await erro(await desfazer())).toEqual([409, 'Não dá para desfazer: a cota de Plantão Extra em dezembro de 2026 acabou. Aumente a cota na tela Cotas.']);
    await tirar(outro);
    expect((await desfazer()).status).toBe(200);
    expect((await api.banco.query('select escala_id, unidade_id, origem from alocacao where militar_id = $1 and data = $2::date and servico_id = $3', [militar.SOBRE1, dia, s])).rows).toEqual([{ escala_id: null, unidade_id: api.ids.secao, origem: 'manual' }]);
  });
});

// 6.307.2: a aba Ordinário do "Adicionar serviço" vem do papel dos serviços da escala, e não do nome dos fixos. Fica por último: renomeia os serviços pelo banco (o gatilho dos fixos proíbe pela API; some na 6.307.3).
describe('abaOrdinarioPelaEscala: a escala que reúne um serviço de papel é a ordinária, seja qual for o nome', () => {
  it('o Pronto, o Saldo e o JES renomeados continuam na aba Ordinário, e a diária da mesma escala continua nas Operações', async () => {
    await api.banco.query('alter table servico disable trigger servico_fixo');
    await api.banco.query("update servico set nome = 'Prontidão' where id = $1", [servico.Pronto!.id]);
    await api.banco.query("update servico set nome = 'Reforço' where id = $1", [servico.Saldo!.id]);
    await api.banco.query("update servico set nome = 'PJES do Ordinário' where id = $1", [servico.JES!.id]);
    await api.banco.query('alter table servico enable trigger servico_fixo');
    const p = await ler('DRV2');
    const nomes = (ordinario: boolean) => [...new Set(p.opcoes.filter((o) => o.ordinario === ordinario).flatMap((o) => o.servicos.map((s) => s.nome)))].sort();
    expect(nomes(true)).toEqual(expect.arrayContaining(['Prontidão']));
    expect(nomes(true).every((n) => ['Prontidão', 'Reforço', 'PJES do Ordinário', 'Expediente'].includes(n))).toBe(true);
    expect(nomes(false)).toEqual(['Bioma']);
  });
});
