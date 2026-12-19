import { somarMeses, type EfetivoDaCorporacao, type GuarnicaoNaCorporacao, type TurnoNaCorporacao } from 'contratos';
import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { hojeRecife } from '../src/datas.ts';
import { montarEfetivoComPrevias, montarEfetivoDaCorporacao } from '../src/escala/efetivo-da-corporacao.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { entrarComo, montarApi, URL_BASE, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.158: o Efetivo do dia da Visualização. Cenário fictício (D7): a 1ª SB tem a ABT (Chefe 1 e Motorista 1) e a APH (Socorrista 1); a escala Ordinário (publicada), a JES (prévia) e a Rascunho
// (sem linha de estado). Três contas sem nível de acesso: uma lotada na 1ª SB, uma lotada em outra seção e uma lotada em outra seção que está escalada na prévia da JES.
let api: ApiDeTeste;
let outraSecao: string;
let abt: string;
let aph: string;
let chefe: string;
let motorista: string;
let socorrista: string;
let ordinario: string;
let jes: string;
let rascunho: string;
let virada: string;
let daUnidade: Pessoa;
let foraDaUnidade: Pessoa;
let escalada: Pessoa;
const servico: Record<string, { id: string; turno: Record<string, string> }> = {};
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const mes2 = somarMeses(mes, 1);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const ultimoDoMes = diasDoMes(mes).at(-1)!;
const primeiroDoMes2 = `${mes2}-01`;
const secao = () => api.ids.secao;
const poNoEstado = (escalaId: string, m: string, estado: string, emRetificacao = false) =>
  api.banco.query('insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, $2::date, $3, $4)', [escalaId, `${m}-01`, estado, emRetificacao]);

let seq = 0;
async function criarMilitar(nome: string, posto = 'SD'): Promise<string> {
  seq++;
  const postoId = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [posto])).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${600 + seq}-${seq % 10}`, posto_grad_id: postoId, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: secao(), jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  return militar[nome];
}
async function conta(matricula: string, nome: string, lotacao: string): Promise<Pessoa> {
  const p = await entrarComo(api, { matricula, nome });
  await api.banco.query('update militar set de_teste = true where id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: lotacao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  militar[nome] = p.militarId;
  return p;
}
type Onde = { escala?: string | null; servico: string; turno: string; guarnicao?: string | null; funcao?: string | null };
/** A alocação gravada direto no banco (a tela só lê o que está gravado). */
const alocar = (nome: string, data: string, o: Onde) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: o.escala === undefined ? ordinario : o.escala, ...(o.escala === null ? { unidade_id: secao() } : {}), servico_id: servico[o.servico]!.id, turno_id: servico[o.servico]!.turno[o.turno]!, data, origem: 'manual',
    guarnicao_id: o.guarnicao === undefined ? abt : o.guarnicao, funcao_id: o.funcao === undefined ? chefe : o.funcao,
  });
const verDe = (quem: Pessoa, d: string, unidade = secao()) => quem.pedir('GET', `/api/visualizacao/unidades/${unidade}/efetivo/${d}`);
const efetivoDe = async (quem: Pessoa, d: string): Promise<EfetivoDaCorporacao> => (await verDe(quem, d)).json();
const turnoDe = (e: EfetivoDaCorporacao, letra: string, inicio?: string): TurnoNaCorporacao | undefined => e.turnos.find((t) => t.letra === letra && (!inicio || t.inicio === inicio));
const cartaoDe = (t: TurnoNaCorporacao | undefined, nome: string): GuarnicaoNaCorporacao | undefined => t?.guarnicoes.find((g) => g.nome === nome);
const nomesDe = (e: EfetivoDaCorporacao) => e.turnos.flatMap((t) => t.guarnicoes.flatMap((g) => g.linhas.flatMap((l) => (l.vaga ? [] : [l.nomeGuerra]))));

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  for (const nome of ['Chefe', 'Motorista', 'Socorrista']) {
    const id = await inserir(api.banco, 'funcao', { unidade_id: secao(), nome });
    if (nome === 'Chefe') chefe = id;
    else if (nome === 'Motorista') motorista = id;
    else socorrista = id;
  }
  const criarServico = async (nome: string, tipo: string, cor: string, turnos: [string, string, string][]) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: secao(), nome, tipo, cor });
    const t: Record<string, string> = {};
    for (const [letra, inicio, fim] of turnos) t[letra] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
    servico[nome] = { id, turno: t };
  };
  await criarServico('Pronto', 'ordinario', '#2F8F5B', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await criarServico('JES', 'pjes', '#6E56A8', [['A', '08:00', '20:00']]);
  await criarServico('Madrugada', 'ordinario', '#3C5F9C', [['C', '06:00', '08:00']]);
  await criarServico('Alvorada', 'ordinario', '#3C5F9C', [['A', '02:00', '08:00'], ['B', '02:00', '14:00']]);
  await criarServico('Cedo', 'ordinario', '#8C4A7A', [['A', '07:00', '19:00']]);
  await criarServico('Expediente', 'ordinario', '#8A94A1', [['A', '08:00', '16:00']]);
  // o serviço lançado sem escala: o banco só o aceita num serviço marcado para isso
  const plantao = await inserir(api.banco, 'servico', { unidade_id: secao(), nome: 'Plantão', tipo: 'ordinario', cor: '#1F6F8B', sem_escala: true });
  servico['Plantão'] = { id: plantao, turno: { A: await inserir(api.banco, 'turno', { servico_id: plantao, letra: 'A', inicio: '08:00', fim: '20:00' }) } };
  const guarnicao = async (nome: string, tipo: string | null, prioridade: number, composicao: { funcaoId: string; minimo: number; maximo: number }[]) =>
    ((await (await api.pedir('escalante', 'POST', `/api/unidades/${secao()}/guarnicoes`, { nome, vigencia: mes, versao: { viatura: `${nome} 01`, tipoViatura: tipo, prioridade, ativa: true, composicao: composicao.map((c) => ({ ...c, cnhExigida: null })) } })).json()) as { id: string }).id;
  abt = await guarnicao('ABT', 'Auto bomba tanque', 1, [{ funcaoId: chefe, minimo: 1, maximo: 1 }, { funcaoId: motorista, minimo: 1, maximo: 1 }]);
  aph = await guarnicao('APH', null, 2, [{ funcaoId: socorrista, minimo: 1, maximo: 1 }]);
  const escala = async (nome: string, servicos: string[]) => {
    const id = await inserir(api.banco, 'escala', { unidade_id: secao(), nome, titulo: nome, militares_doc: 'todos', dias_doc: 'todos' });
    for (const [i, s] of servicos.entries()) await inserir(api.banco, 'escala_servico', { escala_id: id, servico_id: servico[s]!.id, ordem: i + 1 }, 'escala_id');
    return id;
  };
  ordinario = await escala('Ordinário', ['Pronto', 'Cedo', 'Madrugada', 'Alvorada', 'Expediente']);
  jes = await escala('Escala JES', ['JES']);
  rascunho = await escala('Rascunho', ['Pronto']);
  virada = await escala('Virada', ['Pronto', 'Madrugada']);
  await poNoEstado(ordinario, mes, 'publicada');
  await poNoEstado(ordinario, mes2, 'publicada');
  await poNoEstado(jes, mes, 'previa');
  await poNoEstado(virada, mes, 'publicada');
  await poNoEstado(virada, mes2, 'previa');
  daUnidade = await conta('100961-1', 'DAUNIDADE', secao());
  foraDaUnidade = await conta('100962-2', 'FORADAUNIDADE', outraSecao);
  escalada = await conta('100963-3', 'ESCALADA', outraSecao);
  for (const n of ['BARRETO', 'ALMEIDA', 'FARIAS', 'MORAES', 'VIEIRA', 'PINTO', 'LIMA', 'COSTA', 'DUARTE', 'MACEDO', 'QUEIROZ']) await criarMilitar(n);
});
afterAll(async () => {
  await api.fechar();
});

describe('o dia de serviço da unidade: turnos, guarnições e funções', () => {
  it('um bloco por turno, na ordem de início a partir das 08h; a guarnição está ativada quando toda função tem o mínimo, e a que falta vira vaga', async () => {
    await alocar('BARRETO', dia(10), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('ALMEIDA', dia(10), { servico: 'Pronto', turno: 'A', funcao: motorista });
    await alocar('FARIAS', dia(10), { servico: 'Pronto', turno: 'B', funcao: chefe });
    const e = await efetivoDe(daUnidade, dia(10));
    expect(e).toMatchObject({ dia: dia(10), unidadeId: secao(), unidadeSigla: '1ª SB' });
    expect(e.turnos.map((t) => [t.letra, t.inicio, t.fim, t.fimNoDiaSeguinte])).toEqual([['A', '08:00', '20:00', false], ['B', '20:00', '08:00', true]]);
    const a = cartaoDe(turnoDe(e, 'A'), 'ABT')!;
    expect(a).toMatchObject({ guarnicaoId: abt, nome: 'ABT', descricao: 'Auto bomba tanque', viatura: 'ABT 01', ativada: true, escala: { nome: 'Ordinário', estado: 'publicada' } });
    expect(a.linhas).toEqual([
      { funcao: 'Chefe', vaga: false, posto: 'SD', nomeGuerra: 'BARRETO', matricula: expect.stringMatching(/^100\d{3}-\d$/), servico: { nome: 'Pronto', cor: '#2F8F5B' } },
      { funcao: 'Motorista', vaga: false, posto: 'SD', nomeGuerra: 'ALMEIDA', matricula: expect.stringMatching(/^100\d{3}-\d$/), servico: { nome: 'Pronto', cor: '#2F8F5B' } },
    ]);
    const b = cartaoDe(turnoDe(e, 'B'), 'ABT')!;
    expect(b.ativada).toBe(false);
    expect(b.linhas.map((l) => (l.vaga ? [l.funcao, 'vaga'] : [l.funcao, l.nomeGuerra]))).toEqual([['Chefe', 'FARIAS'], ['Motorista', 'vaga']]);
    // a lista do pé: a escala, com a cor do primeiro serviço dela no dia e o estado
    expect(e.escalas).toEqual([{ escalaId: ordinario, nome: 'Ordinário', cor: '#2F8F5B', estado: 'publicada', emRetificacao: false }]);
  });

  it('o rascunho nunca entra: nem o militar dele, nem a escala na lista do pé', async () => {
    await alocar('PINTO', dia(11), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('VIEIRA', dia(11), { escala: rascunho, servico: 'Pronto', turno: 'A', funcao: motorista });
    const e = await efetivoDe(daUnidade, dia(11));
    expect(nomesDe(e)).toEqual(['PINTO']);
    expect(e.escalas.map((x) => x.nome)).toEqual(['Ordinário']);
    expect(cartaoDe(turnoDe(e, 'A'), 'ABT')!.ativada).toBe(false);
  });

  it('quem ocupa por acúmulo aparece também na função acumulada', async () => {
    await alocar('MORAES', dia(18), { servico: 'Pronto', turno: 'A', funcao: chefe });
    const motora = await alocar('QUEIROZ', dia(18), { servico: 'Pronto', turno: 'A', funcao: motorista });
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: motora, guarnicao_id: abt, funcao_id: chefe });
    const a = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(18)), 'A'), 'ABT')!;
    expect(a.ativada).toBe(true);
    expect(a.linhas.map((l) => (l.vaga ? [l.funcao, 'vaga'] : [l.funcao, l.nomeGuerra]))).toEqual([['Chefe', 'MORAES'], ['Chefe', 'QUEIROZ'], ['Motorista', 'QUEIROZ']]);
  });

  it('ficam fora dos cartões: a alocação sem guarnição ou sem função, o serviço sem escala e o expediente', async () => {
    await alocar('MACEDO', dia(19), { servico: 'Pronto', turno: 'A', guarnicao: null, funcao: null });
    await alocar('COSTA', dia(19), { escala: null, servico: 'Plantão', turno: 'A' });
    await alocar('DUARTE', dia(19), { servico: 'Expediente', turno: 'A' });
    const e = await efetivoDe(daUnidade, dia(19));
    expect(e.turnos).toEqual([]);
    expect(e.escalas).toEqual([]);
  });

  it('a mesma guarnição no mesmo turno por duas escalas é um cartão só; a prévia, quando entra, é a escala dita no cartão', async () => {
    await alocar('BARRETO', dia(20), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('ALMEIDA', dia(20), { escala: jes, servico: 'JES', turno: 'A', funcao: motorista });
    const e = await efetivoDe(daUnidade, dia(20));
    expect(e.turnos).toHaveLength(1);
    const a = cartaoDe(turnoDe(e, 'A'), 'ABT')!;
    expect(a.ativada).toBe(true);
    expect(a.escala).toEqual({ escalaId: jes, nome: 'Escala JES', estado: 'previa' });
    expect(a.linhas.map((l) => (l.vaga ? [l.funcao, 'vaga'] : [l.funcao, l.servico.nome]))).toEqual([['Chefe', 'Pronto'], ['Motorista', 'JES']]);
    expect(e.escalas.map((x) => [x.nome, x.estado, x.cor])).toEqual([['Escala JES', 'previa', '#6E56A8'], ['Ordinário', 'publicada', '#2F8F5B']]);
  });
});

// 6.175.1 trouxe o serviço mantido para o cartão, com o tipo; 6.181 (item 190) o tira da função: a função fica vaga, com quem saiu (`saiuPorAfastamento`), e a vaga conta como falta.
describe('quem manteve o serviço num afastamento abre a vaga da função, com quem saiu (6.181)', () => {
  const tipoId = async (nome: string) => (await api.banco.query<{ id: string }>('select id from tipo_afastamento where nome = $1', [nome])).rows[0]!.id;
  const linhaDe = (cartao: GuarnicaoNaCorporacao, nome: string) => cartao.linhas.find((l) => !l.vaga && l.nomeGuerra === nome);
  /** A vaga aberta por quem saiu por afastamento. */
  const saiuDe = (cartao: GuarnicaoNaCorporacao, nome: string) => cartao.linhas.find((l) => l.vaga && l.saiuPorAfastamento?.nomeGuerra === nome);
  const resumoDe = (cartao: GuarnicaoNaCorporacao) => cartao.linhas.map((l) => (l.vaga ? [l.funcao, l.saiuPorAfastamento ? `(vago) ${l.saiuPorAfastamento.nomeGuerra}` : 'vaga'] : [l.funcao, l.nomeGuerra]));

  it('o afastamento lançado depois da alocação abre a vaga da função, com quem saiu, e a guarnição deixa de estar ativada', async () => {
    await alocar('BARRETO', dia(14), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('ALMEIDA', dia(14), { servico: 'Pronto', turno: 'A', funcao: motorista });
    expect(cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(14)), 'A'), 'ABT')!.ativada).toBe(true);
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.ALMEIDA, tipo_afastamento_id: await tipoId('Férias'), inicio: dia(14), fim: dia(16) });
    try {
      const a = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(14)), 'A'), 'ABT')!;
      // a função fica vaga e a guarnição não está mais ativada; quem saiu vai na vaga, com o tipo
      expect(a.ativada).toBe(false);
      expect(resumoDe(a)).toEqual([['Chefe', 'BARRETO'], ['Motorista', '(vago) ALMEIDA']]);
      expect(saiuDe(a, 'ALMEIDA')).toEqual({ funcao: 'Motorista', vaga: true, saiuPorAfastamento: { posto: 'SD', nomeGuerra: 'ALMEIDA', matricula: expect.any(String), afastamento: 'Férias' } });
      expect(linhaDe(a, 'ALMEIDA')).toBeUndefined();
      expect(linhaDe(a, 'BARRETO')).not.toHaveProperty('afastamento');
    } finally {
      // o afastamento é do teste: não fica no banco para os outros (6.176)
      await api.banco.query('delete from afastamento where id = $1', [af]);
    }
  });

  it('a função com mínimo 1 e duas pessoas: uma sai, a guarnição continua ativada e o "(vago)" vem depois de quem ficou (Review Focus 2)', async () => {
    await alocar('BARRETO', dia(3), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('FARIAS', dia(3), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('ALMEIDA', dia(3), { servico: 'Pronto', turno: 'A', funcao: motorista });
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.FARIAS, tipo_afastamento_id: await tipoId('Curso'), inicio: dia(3), fim: dia(3) });
    try {
      const a = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(3)), 'A'), 'ABT')!;
      expect(a.ativada).toBe(true);
      expect(resumoDe(a)).toEqual([['Chefe', 'BARRETO'], ['Chefe', '(vago) FARIAS'], ['Motorista', 'ALMEIDA']]);
    } finally {
      await api.banco.query('delete from afastamento where id = $1', [af]);
    }
  });

  it('o "(vago)" ocupa o lugar da vaga comum: mínimo 2, uma pessoa de serviço e uma que saiu dão duas linhas, sem vaga comum a mais', async () => {
    const dupla = ((await (await api.pedir('escalante', 'POST', `/api/unidades/${secao()}/guarnicoes`, { nome: 'Dupla', vigencia: mes, versao: { viatura: 'Dupla 01', tipoViatura: null, prioridade: 3, ativa: true, composicao: [{ funcaoId: socorrista, minimo: 2, maximo: 2, cnhExigida: null }] } })).json()) as { id: string }).id;
    await alocar('MORAES', dia(4), { servico: 'Pronto', turno: 'A', guarnicao: dupla, funcao: socorrista });
    await alocar('VIEIRA', dia(4), { servico: 'Pronto', turno: 'A', guarnicao: dupla, funcao: socorrista });
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.VIEIRA, tipo_afastamento_id: await tipoId('Curso'), inicio: dia(4), fim: dia(4) });
    try {
      const d = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(4)), 'A'), 'Dupla')!;
      expect(d.ativada).toBe(false);
      expect(resumoDe(d)).toEqual([['Socorrista', 'MORAES'], ['Socorrista', '(vago) VIEIRA']]);
    } finally {
      await api.banco.query('delete from afastamento where id = $1', [af]);
    }
  });

  it('quem saiu por afastamento e entrou por permuta mostra só o afastamento: a linha da permuta não vem (decisão D)', async () => {
    const entrou = await alocar('BARRETO', dia(6), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('ALMEIDA', dia(6), { servico: 'Pronto', turno: 'A', funcao: motorista });
    const devolvida = await alocar('VIEIRA', dia(7), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await api.banco.transacao(async (tx) => {
      const p = await inserir(tx, 'permuta', { mes: `${mes}-01`, unidade_id: secao(), numero: 63, ano: Number(mes.slice(0, 4)), motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: entrou, militar_original_id: militar.VIEIRA, militar_novo_id: militar.BARRETO, data: dia(6), servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno.A });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: devolvida, militar_original_id: militar.BARRETO, militar_novo_id: militar.VIEIRA, data: dia(7), servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno.A });
    });
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.BARRETO, tipo_afastamento_id: await tipoId('Curso'), inicio: dia(6), fim: dia(6) });
    try {
      const a = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(6)), 'A'), 'ABT')!;
      expect(a.linhas[0]).toEqual({ funcao: 'Chefe', vaga: true, saiuPorAfastamento: { posto: 'SD', nomeGuerra: 'BARRETO', matricula: expect.any(String), afastamento: 'Curso' } });
      expect(JSON.stringify(a.linhas)).not.toContain('VIEIRA');
    } finally {
      await api.banco.query('delete from afastamento where id = $1', [af]);
    }
  });

  it('o serviço do mesmo militar num dia que o afastamento não cobre sai sem o tipo (Review Focus 1)', async () => {
    // o afastamento é deste teste (de dia(14) a dia(16)), e o teste o tira no fim (6.176): o dia(20) está fora dele
    const af = await inserir(api.banco, 'afastamento', { militar_id: militar.ALMEIDA, tipo_afastamento_id: await tipoId('Férias'), inicio: dia(14), fim: dia(16) });
    try {
      await alocar('ALMEIDA', dia(20), { servico: 'Pronto', turno: 'A', funcao: chefe });
      const a = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(20)), 'A'), 'ABT')!;
      expect(linhaDe(a, 'ALMEIDA')).toMatchObject({ vaga: false, nomeGuerra: 'ALMEIDA' });
      expect(linhaDe(a, 'ALMEIDA')).not.toHaveProperty('afastamento');
      expect(a.linhas.some((l) => l.vaga && l.saiuPorAfastamento)).toBe(false);
    } finally {
      await api.banco.query('delete from afastamento where id = $1', [af]);
    }
  });

  it('com dois afastamentos que cobrem o dia, vale o de início mais antigo; no empate, o de menor id (decisão A)', async () => {
    // o banco não deixa o mesmo militar ter dois afastamentos que se sobrepõem (restrição de exclusão); a regra de desempate é a defesa da leitura, e o teste levanta a restrição só aqui
    const RESTRICAO = 'afastamento_militar_id_daterange_excl';
    const definicao = (await api.banco.query<{ d: string }>('select pg_get_constraintdef(oid) as d from pg_constraint where conname = $1', [RESTRICAO])).rows[0]!.d;
    await api.banco.query(`alter table afastamento drop constraint ${RESTRICAO}`);
    const criados: string[] = [];
    try {
      await criarMilitar('DUPLO');
      await alocar('DUPLO', dia(22), { servico: 'Pronto', turno: 'A', funcao: chefe });
      criados.push(await inserir(api.banco, 'afastamento', { militar_id: militar.DUPLO, tipo_afastamento_id: await tipoId('LTS'), inicio: dia(21), fim: dia(23) }));
      criados.push(await inserir(api.banco, 'afastamento', { militar_id: militar.DUPLO, tipo_afastamento_id: await tipoId('Curso'), inicio: dia(20), fim: dia(25) }));
      const a = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(22)), 'A'), 'ABT')!;
      expect(saiuDe(a, 'DUPLO')).toMatchObject({ saiuPorAfastamento: { afastamento: 'Curso' } });

      // no empate de início, o de menor id
      await criarMilitar('EMPATE');
      await alocar('EMPATE', dia(26), { servico: 'Pronto', turno: 'A', funcao: chefe });
      const a1 = await inserir(api.banco, 'afastamento', { militar_id: militar.EMPATE, tipo_afastamento_id: await tipoId('Curso'), inicio: dia(25), fim: dia(27) });
      const a2 = await inserir(api.banco, 'afastamento', { militar_id: militar.EMPATE, tipo_afastamento_id: await tipoId('Outro'), inicio: dia(25), fim: dia(28) });
      criados.push(a1, a2);
      const doMenorId = (a1 < a2 ? 'Curso' : 'Outro');
      const b = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(26)), 'A'), 'ABT')!;
      expect(saiuDe(b, 'EMPATE')).toMatchObject({ saiuPorAfastamento: { afastamento: doMenorId } });
    } finally {
      await api.banco.query('delete from afastamento where id = any($1::uuid[])', [criados]);
      await api.banco.query(`alter table afastamento add constraint ${RESTRICAO} ${definicao}`);
    }
  });
});

describe('a que dia de serviço pertence cada serviço', () => {
  // 6.202 (item 166): no dia em que passa a maior parte das horas; no empate, no dia em que começa
  it('o que começa às 06h do dia seguinte é do dia D; o das 07h às 19h é do próprio dia', async () => {
    await alocar('FARIAS', dia(16), { servico: 'Madrugada', turno: 'C', funcao: chefe });
    await alocar('PINTO', dia(17), { servico: 'Cedo', turno: 'A', funcao: chefe });
    const d15 = await efetivoDe(daUnidade, dia(15));
    expect(turnoDe(d15, 'C', '06:00')).toMatchObject({ letra: 'C', inicio: '06:00', fim: '08:00', fimNoDiaSeguinte: true, desde: 1320 });
    expect(nomesDe(d15)).toEqual(['FARIAS']);
    expect(nomesDe(await efetivoDe(daUnidade, dia(16)))).toEqual([]);
    const d17 = await efetivoDe(daUnidade, dia(17));
    expect(nomesDe(d17)).toEqual(['PINTO']);
    expect(turnoDe(d17, 'A', '07:00')).toMatchObject({ inicio: '07:00', fim: '19:00', fimNoDiaSeguinte: false, desde: -60 });
  });

  it('o das 02h às 08h e o das 02h às 14h (empate) ficam no dia anterior', async () => {
    await alocar('BARRETO', dia(25), { servico: 'Alvorada', turno: 'A', funcao: chefe });
    await alocar('ALMEIDA', dia(25), { servico: 'Alvorada', turno: 'B', funcao: motorista });
    expect(nomesDe(await efetivoDe(daUnidade, dia(24))).sort()).toEqual(['ALMEIDA', 'BARRETO']);
    expect(nomesDe(await efetivoDe(daUnidade, dia(25)))).toEqual([]);
  });

  it('a virada de mês: o turno da noite do último dia tem a visibilidade do mês dele; o das 06h do dia 1 tem a do mês seguinte', async () => {
    await alocar('BARRETO', ultimoDoMes, { escala: virada, servico: 'Pronto', turno: 'B', funcao: chefe });
    await alocar('ALMEIDA', primeiroDoMes2, { escala: virada, servico: 'Madrugada', turno: 'C', guarnicao: aph, funcao: socorrista });
    const de = await efetivoDe(daUnidade, ultimoDoMes);
    expect(de.turnos.map((t) => [t.letra, t.inicio])).toEqual([['B', '20:00'], ['C', '06:00']]);
    expect(cartaoDe(turnoDe(de, 'C'), 'APH')!.escala).toEqual({ escalaId: virada, nome: 'Virada', estado: 'previa' });
    // de fora, a publicada de dezembro (aqui, a do mês dele) aparece e a prévia do mês seguinte não
    const fora = await efetivoDe(foraDaUnidade, ultimoDoMes);
    expect(fora.turnos.map((t) => [t.letra, t.inicio])).toEqual([['B', '20:00']]);
    expect(fora.escalas.map((x) => [x.nome, x.estado])).toEqual([['Virada', 'publicada']]);
  });

  it('a visibilidade é calculada uma vez por escala e mês, e não uma vez por alocação (Review Focus 4)', async () => {
    // três alocações da mesma prévia: a conta de fora decide a visibilidade delas com uma leitura só do militar da conta
    await alocar('MACEDO', dia(21), { escala: jes, servico: 'JES', turno: 'A', funcao: chefe });
    await alocar('COSTA', dia(21), { escala: jes, servico: 'JES', turno: 'A', funcao: motorista });
    await alocar('DUARTE', dia(21), { escala: jes, servico: 'JES', turno: 'A', guarnicao: aph, funcao: socorrista });
    const consultas: string[] = [];
    const contando: Consulta = { query: ((sql: string, params?: unknown[]) => (consultas.push(sql), api.banco.query(sql, params))) as typeof api.banco.query, exec: (sql) => api.banco.exec(sql) };
    const e = await montarEfetivoDaCorporacao(contando, foraDaUnidade.usuarioId, secao(), dia(21));
    expect(e.turnos).toEqual([]);
    expect(consultas.filter((s) => s.includes('from usuario where id = $1 and ativo')).length).toBe(1);
  });
});

describe('quem vê a prévia (Review Focus 2)', () => {
  it('a conta lotada na unidade vê a prévia; a lotada em outra seção não vê, a menos que esteja escalada nela', async () => {
    await alocar('BARRETO', dia(12), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('ALMEIDA', dia(12), { servico: 'Pronto', turno: 'A', funcao: motorista });
    await alocar('ESCALADA', dia(12), { escala: jes, servico: 'JES', turno: 'A', guarnicao: aph, funcao: socorrista });
    const daUni = await efetivoDe(daUnidade, dia(12));
    expect(cartaoDe(turnoDe(daUni, 'A'), 'APH')!.escala).toEqual({ escalaId: jes, nome: 'Escala JES', estado: 'previa' });
    expect(daUni.escalas.map((x) => x.nome)).toEqual(['Escala JES', 'Ordinário']);
    const fora = await efetivoDe(foraDaUnidade, dia(12));
    expect(cartaoDe(turnoDe(fora, 'A'), 'APH')).toBeUndefined();
    expect(fora.escalas.map((x) => x.nome)).toEqual(['Ordinário']);
    const escalado = await efetivoDe(escalada, dia(12));
    expect(cartaoDe(turnoDe(escalado, 'A'), 'APH')).toBeDefined();
    expect(escalado.escalas.map((x) => x.nome)).toEqual(['Escala JES', 'Ordinário']);
  });

  it('quando só sobrava a prévia, o dia vem sem turnos nem escalas', async () => {
    await alocar('LIMA', dia(13), { escala: jes, servico: 'JES', turno: 'A', guarnicao: aph, funcao: socorrista });
    const fora = await efetivoDe(foraDaUnidade, dia(13));
    expect(fora).toMatchObject({ dia: dia(13), unidadeSigla: '1ª SB', turnos: [], escalas: [] });
    expect((await efetivoDe(daUnidade, dia(13))).turnos).toHaveLength(1);
  });
});

describe('a rota', () => {
  it('a conta sem nível de acesso nenhum recebe 200; a conta de administração, também', async () => {
    expect((await verDe(daUnidade, dia(10))).status).toBe(200);
    const admin = await api.pedir('admin', 'GET', `/api/visualizacao/unidades/${secao()}/efetivo/${dia(10)}`);
    expect(admin.status).toBe(200);
  });

  it('o dia fora do formato ou que não existe no calendário é 400; a unidade que não existe é 404; sem sessão, 401', async () => {
    expect((await verDe(daUnidade, '2026-13-01')).status).toBe(400);
    expect((await verDe(daUnidade, '2026-12-32')).status).toBe(400);
    expect((await verDe(daUnidade, 'ontem')).status).toBe(400);
    expect((await verDe(daUnidade, dia(10), '00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await verDe(daUnidade, dia(10), 'nao-e-id')).status).toBe(404);
    expect((await api.app.request(`${URL_BASE}/api/visualizacao/unidades/${secao()}/efetivo/${dia(10)}`, { headers: { Origin: URL_BASE } })).status).toBe(401);
  });
});

describe('o efetivo do dia para o documento (6.161.3)', () => {
  it('a alocação numa permuta autorizada leva quem saiu, com a matrícula (6.161.3)', async () => {
    const entrou = await alocar('BARRETO', dia(24), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('ALMEIDA', dia(24), { servico: 'Pronto', turno: 'A', funcao: motorista });
    // a permuta tem sempre dois itens: o outro é o serviço que o VIEIRA ganhou em troca, noutro dia
    const devolvida = await alocar('VIEIRA', dia(26), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await api.banco.transacao(async (tx) => {
      const p = await inserir(tx, 'permuta', { mes: `${mes}-01`, unidade_id: secao(), numero: 61, ano: Number(mes.slice(0, 4)), motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: entrou, militar_original_id: militar.VIEIRA, militar_novo_id: militar.BARRETO, data: dia(24), servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno.A });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: devolvida, militar_original_id: militar.BARRETO, militar_novo_id: militar.VIEIRA, data: dia(26), servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno.A });
    });
    const vieira = (await api.banco.query<{ matricula: string }>('select matricula from militar where id = $1', [militar.VIEIRA])).rows[0]!.matricula;
    const [chefeDoDia, motoristaDoDia] = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(24)), 'A'), 'ABT')!.linhas;
    expect(chefeDoDia).toMatchObject({ nomeGuerra: 'BARRETO', saiu: { posto: 'SD', nomeGuerra: 'VIEIRA', matricula: vieira } });
    expect(motoristaDoDia).not.toHaveProperty('saiu');
  });

  // 6.161.4 (Review Focus 4 da 6.161.3): quem entrou por permuta e acumula outra função leva o `saiu` nas duas linhas
  it('quem entrou por permuta e acumula outra função leva quem saiu também na função acumulada', async () => {
    const entrou = await alocar('BARRETO', dia(27), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: entrou, guarnicao_id: abt, funcao_id: motorista });
    const devolvida = await alocar('VIEIRA', dia(28), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await api.banco.transacao(async (tx) => {
      const p = await inserir(tx, 'permuta', { mes: `${mes}-01`, unidade_id: secao(), numero: 62, ano: Number(mes.slice(0, 4)), motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: entrou, militar_original_id: militar.VIEIRA, militar_novo_id: militar.BARRETO, data: dia(27), servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno.A });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: devolvida, militar_original_id: militar.BARRETO, militar_novo_id: militar.VIEIRA, data: dia(28), servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.turno.A });
    });
    const [daFuncao, acumulada] = cartaoDe(turnoDe(await efetivoDe(daUnidade, dia(27)), 'A'), 'ABT')!.linhas;
    expect(daFuncao).toMatchObject({ funcao: 'Chefe', nomeGuerra: 'BARRETO', saiu: { nomeGuerra: 'VIEIRA' } });
    expect(acumulada).toMatchObject({ funcao: 'Motorista', nomeGuerra: 'BARRETO', saiu: { nomeGuerra: 'VIEIRA' } });
  });

  it('com agrupar: horario, a mesma guarnição no mesmo horário com letras diferentes é um cartão só, com as vagas sobre todos (6.161.3)', async () => {
    // o PE Seguro chama de B o horário que o Pronto chama de A
    const pe = await inserir(api.banco, 'servico', { unidade_id: secao(), nome: 'PE Seguro', tipo: 'ordinario', cor: '#B5462E' });
    servico['PE Seguro'] = { id: pe, turno: { B: await inserir(api.banco, 'turno', { servico_id: pe, letra: 'B', inicio: '08:00', fim: '20:00' }) } };
    await inserir(api.banco, 'escala_servico', { escala_id: ordinario, servico_id: pe, ordem: 9 }, 'escala_id');
    await alocar('PINTO', dia(25), { servico: 'Pronto', turno: 'A', funcao: chefe });
    await alocar('LIMA', dia(25), { servico: 'PE Seguro', turno: 'B', funcao: motorista });
    const porLetra = (await montarEfetivoComPrevias(api.banco, daUnidade.usuarioId, secao(), dia(25))).efetivo;
    expect(porLetra.turnos.map((t) => t.letra)).toEqual(['A', 'B']);
    const porHorario = (await montarEfetivoComPrevias(api.banco, daUnidade.usuarioId, secao(), dia(25), { agrupar: 'horario' })).efetivo;
    expect(porHorario.turnos).toHaveLength(1);
    const [abtDoDia] = porHorario.turnos[0]!.guarnicoes;
    expect(abtDoDia!.linhas.map((l) => (l.vaga ? [l.funcao, 'vaga'] : [l.funcao, l.nomeGuerra]))).toEqual([['Chefe', 'PINTO'], ['Motorista', 'LIMA']]);
  });
});

// 6.266: a linha de quem é do quadro de motoristas leva a marca (as categorias que a carteira habilita e a ordem do cartão), para a lista "Motoristas do dia"; a alocação de acúmulo não marca.
describe('a marca do motorista nas linhas (6.266)', () => {
  it('só o militar do quadro de motoristas leva a marca, com a CNH pela hierarquia; o acúmulo não marca de novo', async () => {
    await api.banco.query("update militar set motorista = true, cnh = array['D'] where id = $1", [militar.BARRETO]);
    await api.banco.query("update militar set motorista = false, cnh = array['E'] where id = $1", [militar.ALMEIDA]);
    const principal = await alocar('BARRETO', dia(5), { servico: 'Pronto', turno: 'A', funcao: motorista });
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: principal, guarnicao_id: abt, funcao_id: chefe });
    await alocar('ALMEIDA', dia(5), { servico: 'Pronto', turno: 'A', funcao: socorrista, guarnicao: aph });
    const e = await efetivoDe(daUnidade, dia(5));
    const abtDoDia = cartaoDe(turnoDe(e, 'A'), 'ABT')!;
    const comoChefe = abtDoDia.linhas.find((l) => !l.vaga && l.funcao === 'Chefe')!;
    const comoMotorista = abtDoDia.linhas.find((l) => !l.vaga && l.funcao === 'Motorista')!;
    expect(comoMotorista).toMatchObject({ nomeGuerra: 'BARRETO', motorista: { cnh: expect.arrayContaining(['B', 'C', 'D']), ordemDoPosto: expect.any(Number), antiguidade: null } });
    expect(comoChefe).toMatchObject({ nomeGuerra: 'BARRETO' });
    expect(comoChefe).not.toHaveProperty('motorista');
    // fora do quadro de motoristas a carteira não conta
    const aphDoDia = cartaoDe(turnoDe(e, 'A'), 'APH')!;
    expect(aphDoDia.linhas[0]).not.toHaveProperty('motorista');
  });
});
