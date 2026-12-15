import type { GestaoAVista } from 'contratos';
import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.102.6, Tarefa 1: os quatro números da tela inicial. Cenário fictício (D7): duas escalas na 1ª SB, cada uma com uma vaga obrigatória por dia num turno de 12 h; hoje é 10/03/2027. Todo militar
// criado aqui leva a marca `de_teste`.
fixarHoje('2027-03-10');
const ATUAL = '2027-03';
const dia = (d: number, mes = ATUAL) => `${mes}-${String(d).padStart(2, '0')}`;
let api: ApiDeTeste;
let sb: string;
let servico: string;
let turno: string;
let extra: { servico: string; turno: string };
let expediente: { servico: string; turno: string };
let combatente: string;
let posto: string;
const escalas: { id: string; guarnicao: string; militar: string }[] = [];
const militar: Record<string, string> = {};

let seq = 0;
async function criarMilitar(nome: string) {
  seq++;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(7600 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, telefone: '81999990000', de_teste: true });
  return militar[nome]!;
}
/** A escala sai do rascunho no mês (sem linha em `escala_estado`, é rascunho). */
const publicar = (i: number, estado = 'publicada') => api.banco.query('insert into escala_estado (escala_id, unidade_id, mes, estado) values ($1, $2, $3::date, $4)', [escalas[i]!.id, sb, `${ATUAL}-01`, estado]);
const meioDia = { dia: '2027-03-10', minutos: 12 * 60 };
/** Preenche todas as vagas do mês da escala, menos as dos dias dados. */
async function preencher(i: number, mes: string, menos: number[] = []) {
  const e = escalas[i]!;
  for (const data of diasDoMes(mes)) {
    if (menos.includes(Number(data.slice(8)))) continue;
    await inserir(api.banco, 'alocacao', { militar_id: e.militar, escala_id: e.id, servico_id: servico, turno_id: turno, data, guarnicao_id: e.guarnicao, funcao_id: combatente, origem: 'manual' });
  }
}
const alocarSemEscala = (militarId: string, s: { servico: string; turno: string }, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militarId, escala_id: null, servico_id: s.servico, turno_id: s.turno, data, origem: 'manual' });
const militarDe = async (quem: Quem) => (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios[quem]])).rows[0]!.militar_id;
const gestao = async (quem: Quem, unidade: string | null = sb): Promise<GestaoAVista | null> => {
  const r = await api.pedir(quem, 'GET', `/api/inicio/gestao-a-vista${unidade ? `?unidade=${unidade}` : ''}`);
  expect(r.status).toBe(200);
  return (await r.json()) as GestaoAVista | null;
};
const numeros = (g: GestaoAVista | null) => g?.numeros.map((n) => [n.valor, n.legenda, n.atencao]);
/** As instruções vigentes da unidade e quem leu. */
const instrucao = (titulo: string, inicio: string, fim: string) => inserir(api.banco, 'instrucao', { unidade_id: sb, titulo, inicio, fim, quem_ministra: 'Fulano' });
const leu = (instrucaoId: string, militarId: string) => inserir(api.banco, 'instrucao_leitura', { instrucao_id: instrucaoId, militar_id: militarId }, 'instrucao_id');
/** Uma permuta na unidade, entre `de` e o VAGA0 (a permuta tem sempre as duas pontas); cada uma troca serviços de um dia próprio (11 a 19). */
async function permuta(numero: number, situacao: string, de: string = militar.VAGA1!) {
  const data = dia(10 + numero);
  // as alocações antes da transação: dentro dela o banco só atende a própria transação
  const a = await alocarSemEscala(de, extra, data);
  const b = await alocarSemEscala(militar.VAGA0!, extra, data);
  return api.banco.transacao(async (tx) => {
    const p = await inserir(tx, 'permuta', { unidade_id: sb, mes: `${ATUAL}-01`, numero, ano: 2027, motivo: 'teste', situacao, registrada_como: 'gestor' });
    await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: a, militar_original_id: de, militar_novo_id: militar.VAGA0!, data, servico_id: extra.servico, turno_id: extra.turno });
    await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: b, militar_original_id: militar.VAGA0!, militar_novo_id: de, data, servico_id: extra.servico, turno_id: extra.turno });
    return p;
  });
}

beforeAll(async () => {
  api = await montarApi();
  sb = api.ids.secao;
  posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const u = `/api/unidades/${sb}`;
  combatente = await inserir(api.banco, 'funcao', { unidade_id: sb, nome: 'Combatente' });
  const s = (await (await api.pedir('escalante', 'POST', `${u}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string };
  servico = s.id;
  turno = (await (await api.pedir('escalante', 'POST', `/api/servicos/${servico}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json()).turnos[0].id;
  // um serviço de 12 h lançado sem escala (visível na Minha escala) e o Expediente sem escala (que a Minha escala não mostra)
  const ex = await inserir(api.banco, 'servico', { unidade_id: sb, nome: 'Plantão extra', tipo: 'ordinario', cor: '#C97A00', sem_escala: true });
  extra = { servico: ex, turno: await inserir(api.banco, 'turno', { servico_id: ex, letra: 'A', inicio: '08:00', fim: '20:00' }) };
  const ep = await inserir(api.banco, 'servico', { unidade_id: sb, nome: 'Expediente', tipo: 'ordinario', cor: '#8A94A1', sem_escala: true, fixo: true });
  expediente = { servico: ep, turno: await inserir(api.banco, 'turno', { servico_id: ep, letra: 'A', inicio: '08:00', fim: '16:00' }) };
  for (const [i, nome] of ['Primeira', 'Segunda'].entries()) {
    const g = await (await api.pedir('escalante', 'POST', `${u}/guarnicoes`, { nome: `G ${nome}`, vigencia: ATUAL, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 1, cnhExigida: null }] } })).json();
    const e = (await (await api.pedir('escalante', 'POST', `${u}/escalas`, { nome })).json()) as { id: string };
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${e.id}/servicos`, { servicoIds: [servico] })).status).toBe(200);
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${e.id}/vinculos/${ATUAL}`, { itens: [{ guarnicaoId: g.id, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
    escalas.push({ id: e.id, guarnicao: g.id, militar: await criarMilitar(`VAGA${i}`) });
  }
  await criarMilitar('EXTRA');
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.exec('delete from permuta_item; delete from permuta; delete from alocacao; delete from escala_estado; delete from instrucao_leitura; delete from instrucao');
  await api.banco.query('update escala set ativa = true');
  // a 1ª SB tem 4 militares lotados: as três contas do apoio e o EXTRA (as vagas ficam fora, sem lotação)
  await api.banco.query('delete from rastreio where unidade_id = $1', [sb]);
  for (const id of [await militarDe('escalante'), await militarDe('gestorGb'), await militarDe('semPapel'), militar.EXTRA!]) {
    await api.banco.query('delete from rastreio where militar_id = $1', [id]);
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: sb, jornada: 'adm', desde: '2020-01-01' });
  }
});

describe('a Gestão à vista de quem tem nível de acesso (6.102.6)', () => {
  it('os quatro números da 1ª SB, na ordem: vagas vazias de hoje em diante, de serviço agora, permutas aguardando e quantos leram', async () => {
    // 2 vagas vazias de hoje em diante (a do dia 3 já passou e não conta) e 3 militares de serviço agora (meio-dia)
    await publicar(0);
    await publicar(1);
    await preencher(0, ATUAL, [3, 20]);
    await preencher(1, ATUAL, [22]);
    await alocarSemEscala(militar.EXTRA!, extra, dia(10));
    await permuta(1, 'aguardando_aprovacao');
    await permuta(2, 'recusada');
    const i = await instrucao('Salvamento aquático', dia(8), dia(14));
    await leu(i, await militarDe('gestorGb'));
    const g = await gestao('gestorGb');
    expect(g).toMatchObject({ perfil: 'gestao', titulo: 'Gestão à vista', aoLado: '1ª SB, agora' });
    expect(numeros(g)).toEqual([
      ['2', 'vagas vazias em março', true],
      ['3', 'de serviço agora', false],
      ['1', 'permuta aguardando', true],
      ['1/4', 'leram a instrução', false],
    ]);
    // o número da instrução vai marcado: a tela só o mostra onde as Instruções existem (6.188, item 182)
    expect(g!.numeros.map((n) => n.instrucao)).toEqual([undefined, undefined, undefined, true]);
  });

  // 6.203 (item 183)
  it('"de serviço agora": conta a escala em prévia, publicada, retificada ou remessada, e o serviço sem escala; o rascunho não', async () => {
    await preencher(0, ATUAL);
    await preencher(1, ATUAL);
    await alocarSemEscala(militar.EXTRA!, extra, dia(10));
    const agora = async () => numeros(await gestao('gestorGb'))?.[1];
    // as duas em rascunho: só o serviço sem escala
    expect(await agora()).toEqual(['1', 'de serviço agora', false]);
    await publicar(0, 'previa');
    expect(await agora()).toEqual(['2', 'de serviço agora', false]);
    await publicar(1, 'remessada');
    expect(await agora()).toEqual(['3', 'de serviço agora', false]);
    await api.banco.query("update escala_estado set estado = 'retificada' where escala_id = $1", [escalas[0]!.id]);
    expect(await agora()).toEqual(['3', 'de serviço agora', false]);
  });

  it('"de serviço agora" segue a hora: o turno do começo ao fim, o Expediente só no horário dele e o noturno de ontem até acabar', async () => {
    const { gestaoAVista } = await import('../src/inicio/gestao-a-vista.ts');
    const ronda = await inserir(api.banco, 'servico', { unidade_id: sb, nome: 'Ronda', tipo: 'ordinario', cor: '#2B7BB9', sem_escala: true });
    const noturno = await inserir(api.banco, 'turno', { servico_id: ronda, letra: 'A', inicio: '19:00', fim: '07:00' });
    // o EXTRA no Expediente (8h às 16h) de hoje; VAGA0 no noturno de ontem e VAGA1 no de hoje
    await alocarSemEscala(militar.EXTRA!, expediente, dia(10));
    await alocarSemEscala(militar.VAGA0!, { servico: ronda, turno: noturno }, dia(9));
    await alocarSemEscala(militar.VAGA1!, { servico: ronda, turno: noturno }, dia(10));
    const as = async (hora: number, minuto = 0) => (await gestaoAVista(api.banco, api.usuarios.gestorGb, sb, { dia: dia(10), minutos: hora * 60 + minuto }))!.numeros[1]!.valor;
    expect(await as(3)).toBe('1'); // o noturno de ontem
    expect(await as(7)).toBe('0'); // acabou, e o Expediente não começou
    expect(await as(8)).toBe('1');
    expect(await as(15, 59)).toBe('1');
    expect(await as(16)).toBe('0');
    expect(await as(19)).toBe('1'); // o noturno de hoje
  });

  it('quem manteve o serviço num afastamento hoje não conta como de serviço agora (6.181)', async () => {
    // o EXTRA está de serviço hoje (dia 10); com um afastamento que cobre hoje, ele saiu da função e deixa de contar
    await alocarSemEscala(militar.EXTRA!, extra, dia(10));
    const tipo = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Curso'")).rows[0]!.id;
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.EXTRA!, tipo_afastamento_id: tipo, inicio: dia(9), fim: dia(11) });
    try {
      expect(numeros(await gestao('gestorGb'))?.[1]).toEqual(['0', 'de serviço agora', false]);
    } finally {
      await api.banco.query('delete from afastamento where id = $1', [af]);
    }
  });

  it('a legenda segue o número: singular com 1, plural com o resto, inclusive o 0', async () => {
    await preencher(0, ATUAL, [20]);
    await preencher(1, ATUAL);
    const um = await gestao('escalante');
    expect(numeros(um)?.[0]).toEqual(['1', 'vaga vazia em março', true]);
    expect(numeros(um)?.[2]).toEqual(['0', 'permutas aguardando', false]);
    await permuta(3, 'aguardando_aprovacao');
    await permuta(4, 'aguardando_aprovacao');
    // quem aprova vê o âmbar; o escalante vê o número, sem ele (6.176)
    expect(numeros(await gestao('escalante'))?.[2]).toEqual(['2', 'permutas aguardando', false]);
    expect(numeros(await gestao('gestorGb'))?.[2]).toEqual(['2', 'permutas aguardando', true]);
  });

  it('as permutas aguardando só ficam em âmbar para quem pode aprovar: o gestor sim, o escalante não (6.176)', async () => {
    await permuta(1, 'aguardando_aprovacao');
    expect(numeros(await gestao('escalante'))?.[2]).toEqual(['1', 'permuta aguardando', false]);
    expect(numeros(await gestao('gestorGb'))?.[2]).toEqual(['1', 'permuta aguardando', true]);
  });

  it('o âmbar segue o nível na unidade de trabalho: o escalante que é gestor só noutra unidade continua sem ele (6.176, Review Focus 1)', async () => {
    const outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
    const papel = await inserir(api.banco, 'papel_usuario', { usuario_id: api.usuarios.escalante, unidade_id: outra, papel: 'gestor', desde: '2020-01-01' });
    try {
      await permuta(1, 'aguardando_aprovacao');
      expect(numeros(await gestao('escalante'))?.[2]).toEqual(['1', 'permuta aguardando', false]);
    } finally {
      await api.banco.query('delete from papel_usuario where id = $1', [papel]);
    }
  });

  it('sem instrução vigente: "—" e "sem instrução nesta semana"', async () => {
    await instrucao('Já passou', dia(1), dia(3));
    expect(numeros(await gestao('gestorGb'))?.[3]).toEqual(['—', 'sem instrução nesta semana', false]);
  });

  it('com mais de uma instrução vigente, vale a de início mais recente', async () => {
    const velha = await instrucao('Nós e amarrações', dia(1), dia(31));
    const nova = await instrucao('Salvamento aquático', dia(8), dia(14));
    for (const m of [await militarDe('gestorGb'), await militarDe('semPapel'), militar.EXTRA!]) await leu(nova, m);
    await leu(velha, await militarDe('escalante'));
    expect(numeros(await gestao('gestorGb'))?.[3]).toEqual(['3/4', 'leram a instrução', false]);
  });

  // Review Focus 2
  it('a unidade sem escala ativa no mês tem 0 vagas vazias, sem âmbar e sem erro', async () => {
    await api.banco.query('update escala set ativa = false');
    expect(numeros(await gestao('gestorGb'))?.[0]).toEqual(['0', 'vagas vazias em março', false]);
  });

  // Review Focus 3
  it('no último dia do mês, "de hoje em diante" conta só o dia de hoje', async () => {
    await preencher(0, ATUAL, [3, 20, 31]);
    await preencher(1, ATUAL, [29, 31]);
    // hoje é 10/03: as vagas dos dias 20, 29 e 31 (duas no 31) contam
    expect(numeros(await gestao('gestorGb'))?.[0]).toEqual(['4', 'vagas vazias em março', true]);
    // no dia 31 só as duas vagas do dia 31 contam (a função recebe o dia: mexer no relógio da API derrubaria a sessão da conta de teste)
    const { gestaoAVista } = await import('../src/inicio/gestao-a-vista.ts');
    expect(numeros(await gestaoAVista(api.banco, api.usuarios.gestorGb, sb, { dia: '2027-03-31', minutos: meioDia.minutos }))?.[0]).toEqual(['2', 'vagas vazias em março', true]);
  });

  // Review Focus 1: no esquema toda conta tem militar (`usuario.militar_id` é obrigatório); só a conta desativada fica sem ele, e a função cuida desse caso sem depender da rota
  it('a conta com nível de acesso e sem militar vê a Gestão à vista; sem nível e sem militar, nada', async () => {
    const { gestaoAVista } = await import('../src/inicio/gestao-a-vista.ts');
    await api.banco.query('update usuario set ativo = false where id = any($1)', [[api.usuarios.gestorGb, api.usuarios.semPapel]]);
    try {
      const g = await gestaoAVista(api.banco, api.usuarios.gestorGb, sb, meioDia);
      expect(g).toMatchObject({ perfil: 'gestao', titulo: 'Gestão à vista' });
      expect(g?.numeros).toHaveLength(4);
      expect(await gestaoAVista(api.banco, api.usuarios.semPapel, sb, meioDia)).toBeNull();
    } finally {
      await api.banco.query('update usuario set ativo = true where id = any($1)', [[api.usuarios.gestorGb, api.usuarios.semPapel]]);
    }
  });

  it('sem a unidade de trabalho, ou com uma que não existe, a conta vê só o que é dela', async () => {
    for (const unidade of [null, 'nao-e-id', '00000000-0000-4000-8000-000000000000']) {
      const g = await gestao('gestorGb', unidade);
      expect(g?.perfil, String(unidade)).toBe('militar');
    }
  });

  it('sem sessão, 401', async () => {
    const r = await api.app.request(`/api/inicio/gestao-a-vista?unidade=${sb}`);
    expect(r.status).toBe(401);
  });
});

describe('o "Você, em março" de quem não tem nível de acesso (6.102.6)', () => {
  it('os quatro números do militar: serviços do mês, horas, instruções para ler e permutas pendentes', async () => {
    const eu = await militarDe('semPapel');
    // 2 serviços de 12 h que a Minha escala mostra (lançados sem escala); fora: o Expediente sem escala, o serviço de uma escala em rascunho e o de outro mês
    await alocarSemEscala(eu, extra, dia(12));
    await alocarSemEscala(eu, extra, dia(15));
    await alocarSemEscala(eu, expediente, dia(16));
    await inserir(api.banco, 'alocacao', { militar_id: eu, escala_id: escalas[0]!.id, servico_id: servico, turno_id: turno, data: dia(18), guarnicao_id: escalas[0]!.guarnicao, funcao_id: combatente, origem: 'manual' });
    await alocarSemEscala(eu, extra, dia(2, '2027-04'));
    await instrucao('Salvamento aquático', dia(8), dia(14));
    const nome = (await api.banco.query<{ nome: string }>("select po.sigla || ' ' || m.nome_guerra as nome from militar m join posto_grad po on po.id = m.posto_grad_id where m.id = $1", [eu])).rows[0]!.nome;
    const g = await gestao('semPapel');
    expect(g).toMatchObject({ perfil: 'militar', titulo: 'Você, em março', aoLado: nome });
    expect(numeros(g)).toEqual([
      ['2', 'serviços seus em março', false],
      ['24 h', 'escaladas para você', false],
      ['1', 'instrução para ler', true],
      ['0', 'permutas pendentes', false],
    ]);
    expect(g!.numeros.map((n) => n.instrucao)).toEqual([undefined, undefined, true, undefined]);
  });

  it('um serviço só se lê "serviço seu"; a instrução lida deixa de contar; o 0 fica no plural, sem âmbar', async () => {
    const eu = await militarDe('semPapel');
    await alocarSemEscala(eu, extra, dia(12));
    const i = await instrucao('Salvamento aquático', dia(8), dia(14));
    await leu(i, eu);
    expect(numeros(await gestao('semPapel'))).toEqual([
      ['1', 'serviço seu em março', false],
      ['12 h', 'escaladas para você', false],
      ['0', 'instruções para ler', false],
      ['0', 'permutas pendentes', false],
    ]);
  });

  it('as horas somam em horas inteiras, e o turno que vira o dia conta pelo tempo todo', async () => {
    const eu = await militarDe('semPapel');
    const noturno = await inserir(api.banco, 'turno', { servico_id: extra.servico, letra: 'B', inicio: '19:00', fim: '07:00' });
    const curto = await inserir(api.banco, 'turno', { servico_id: extra.servico, letra: 'C', inicio: '08:00', fim: '12:30' });
    await alocarSemEscala(eu, { servico: extra.servico, turno: noturno }, dia(12));
    await alocarSemEscala(eu, { servico: extra.servico, turno: curto }, dia(13));
    // 12 h + 4 h 30 min = 16 h 30 min, arredondado para 17 h
    expect(numeros(await gestao('semPapel'))?.[1]).toEqual(['17 h', 'escaladas para você', false]);
  });

  it('as permutas pendentes são as do militar que esperam o aceite ou a aprovação; as decididas não contam, e nunca ficam em âmbar', async () => {
    const eu = await militarDe('semPapel');
    await permuta(5, 'aguardando_aceite', eu);
    await permuta(6, 'aguardando_aprovacao', eu);
    await permuta(7, 'autorizada', eu);
    await permuta(8, 'recusada', eu);
    await permuta(9, 'cancelada', eu);
    // uma permuta de outras duas pessoas não é dele
    await permuta(4, 'aguardando_aceite');
    expect(numeros(await gestao('semPapel'))?.[3]).toEqual(['2', 'permutas pendentes', false]);
  });

  it('o militar que não tem nível na unidade pedida vê a versão dele, mesmo tendo nível noutra', async () => {
    const outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SEC-OUTRA-GV', nome: 'Seção de outra gestão à vista', mae_id: api.ids.gb, desde: '2026-11-01' });
    expect((await gestao('escalante', outra))?.perfil).toBe('militar');
  });
});
