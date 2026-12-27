import type { ConferenciaDoEse, ExportacaoDoEse, ItemDoEse, LinhaDoEse } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.268.2: a exportação para o ESE com o acúmulo de funções (a combinação "principal + acumuladas") e de guarnições (a guarnição que absorve outra vai na exportação acumulada).
// Cenário fictício (D7): CBMPE › 2º GB › 1ª SB; guarnições novas por teste (nomes fictícios), militares de teste (`de_teste`), matrículas 1073xx.
let api: ApiDeTeste;
let sd: string;
let motorista: string;
let chefe: string;
let socorrista: string;
let servico: string;
let turno: string;
let itensDoEse: ItemDoEse[];
const mes = somarDias(hojeRecife(), 40).slice(0, 7);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const curto = (n: number) => `${String(n).padStart(2, '0')}/${mes.slice(5)}`;
let matricula = 107500;
let seq = 0;

const item = (tipo: string, nome: string, pai?: string): ItemDoEse => {
  const achado = itensDoEse.find((i) => i.tipo === tipo && i.nome === nome && (pai === undefined || i.paiId === pai));
  if (!achado) throw new Error(`Item do ESE não encontrado: ${tipo} ${nome}`);
  return achado;
};
const lanc = (grupo: string, nome: string) => item('lancamento', nome, item('grupo', grupo).id);
const funcaoDe = (grupo: string, lancamento: string, nome: string) => item('funcao', nome, lanc(grupo, lancamento).id);
const INC = () => lanc('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO');
const APH = () => lanc('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR');
const doInc = (nome: string) => funcaoDe('INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', nome).id;
const doAph = (nome: string) => funcaoDe('ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', nome).id;
const secao = () => api.ids.secao;

type Marca = { funcaoId: string; acumuladas?: string[]; eseFuncaoId: string };
/** Uma guarnição nova da 1ª SB (motorista, chefe e socorrista) com o bloco normal em Incêndio e, se pedido, o acumulado em Atendimento pré-hospitalar. */
async function novaGuarnicao(nome: string, opcoes: { normal?: Marca[]; acumulada?: Marca[] | null; lancamentoNormal?: string } = {}): Promise<{ id: string; nome: string }> {
  const nomeCompleto = `${nome} ${++seq}`;
  const composicao = [motorista, chefe, socorrista].map((funcaoId) => ({ funcaoId, minimo: 1, maximo: 3, cnhExigida: null }));
  const r = await api.pedir('escalante', 'POST', `/api/unidades/${secao()}/guarnicoes`, { nome: nomeCompleto, vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao } });
  expect(r.status).toBe(201);
  const id = ((await r.json()) as { id: string }).id;
  const marcar = async (modo: 'normal' | 'acumulada', lancamentoId: string, marcas: Marca[]) => {
    expect((await api.pedir('admin', 'PUT', `/api/guarnicoes/${id}/ese/${modo}?unidade=${secao()}`, { lancamentoId })).status).toBe(200);
    const itens = marcas.map((m) => ({ acumuladas: [], ...m }));
    expect((await api.pedir('admin', 'PUT', `/api/guarnicoes/${id}/ese/${modo}/funcoes?unidade=${secao()}`, { itens })).status).toBe(200);
  };
  await marcar('normal', opcoes.lancamentoNormal ?? INC().id, opcoes.normal ?? [{ funcaoId: motorista, eseFuncaoId: doInc('MOTORISTA') }, { funcaoId: chefe, eseFuncaoId: doInc('CHEFE DE GRUPO') }]);
  if (opcoes.acumulada !== null) await marcar('acumulada', APH().id, opcoes.acumulada ?? [{ funcaoId: motorista, eseFuncaoId: doAph('MOTORISTA') }, { funcaoId: chefe, eseFuncaoId: doAph('CHEFE DE GRUPO') }]);
  return { id, nome: nomeCompleto };
}

async function novoMilitar(nome: string): Promise<{ id: string; matricula: string }> {
  const n = ++matricula;
  const mat = `${n}-${n % 10}`;
  const id = await inserir(api.banco, 'militar', { matricula: mat, posto_grad_id: sd, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: secao(), jornada: 'pronto', desde: `${mes}-01` });
  return { id, matricula: mat };
}
async function novaEscala(nome: string): Promise<string> {
  const r = await api.pedir('escalante', 'POST', `/api/unidades/${secao()}/escalas`, { nome: `${nome} ${++seq}` });
  expect(r.status).toBe(201);
  const id = ((await r.json()) as { id: string }).id;
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [id, servico]);
  expect((await api.pedir('escalante', 'POST', `/api/escalas/${id}/mes/${mes}/previa`)).status).toBe(200);
  return id;
}
/** Um militar alocado na guarnição e na função no dia; `acumula` são as vagas que ele acumula (guarnição e função). */
async function alocar(escala: string, m: { id: string }, d: number, g: { id: string }, funcaoId: string, acumula: { g: { id: string }; funcaoId: string }[] = []): Promise<string> {
  const id = await inserir(api.banco, 'alocacao', { militar_id: m.id, escala_id: escala, unidade_id: secao(), servico_id: servico, turno_id: turno, data: dia(d), guarnicao_id: g.id, funcao_id: funcaoId, origem: 'manual' });
  for (const a of acumula) await api.banco.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [id, a.g.id, a.funcaoId]);
  return id;
}
const conferencia = async (escala: string, tipo = 'completa', recorte: { de: string; ate: string } | null = null): Promise<ConferenciaDoEse> => {
  const r = await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/${mes}/ese/conferencia?tipo=${tipo}${recorte ? `&de=${recorte.de}&ate=${recorte.ate}` : ''}`);
  expect(r.status).toBe(200);
  return r.json();
};
const exportar = async (escala: string, tipo = 'completa', recorte: { de: string; ate: string } | null = null): Promise<ExportacaoDoEse> => {
  const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/ese/exportacoes`, { tipo, de: recorte?.de ?? null, ate: recorte?.ate ?? null });
  expect(r.status).toBe(201);
  return r.json();
};
const doMilitar = (linhas: LinhaDoEse[], m: { matricula: string }) => linhas.filter((l) => l.matricula === m.matricula.replace(/-/g, ''));

beforeAll(async () => {
  api = await montarApi();
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Motorista' });
  chefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Chefe' });
  socorrista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Socorrista' });
  servico = await inserir(api.banco, 'servico', { unidade_id: secao(), nome: 'Pronto de teste', tipo: 'ordinario', cor: '#2F8F5B' });
  turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  itensDoEse = await (await api.pedir('admin', 'GET', '/api/ese/itens')).json();
  const marcar = (caminho: string, corpo: unknown) => api.pedir('admin', 'PUT', caminho, corpo);
  expect((await marcar(`/api/unidades/${api.ids.gb}/ese`, { omeId: item('ome', '2º GB - 2º GRUPAMENTO DE BOMBEIROS').id })).status).toBe(200);
  expect((await marcar(`/api/unidades/${secao()}/ese`, { pontoBaseId: item('ponto_base', '1ªSB / CARUARU').id })).status).toBe(200);
  expect((await marcar(`/api/servicos/${servico}/ese`, { itemId: item('categoria', 'PRONTO').id })).status).toBe(200);
  expect((await marcar(`/api/turnos/${turno}/ese`, { itemId: item('turno', '1º TURNO - 08:00 às 20:00').id })).status).toBe(200);
});
afterAll(async () => {
  await api.fechar();
});

describe('o acúmulo de funções: a combinação', () => {
  it('combinacaoMarcada: o chefe que acumula motorista sai numa linha só, com a função da combinação', async () => {
    const abt = await novaGuarnicao('ABT', { normal: [{ funcaoId: motorista, eseFuncaoId: doInc('MOTORISTA') }, { funcaoId: chefe, eseFuncaoId: doInc('CHEFE DE GRUPO') }, { funcaoId: chefe, acumuladas: [motorista], eseFuncaoId: doInc('MOTORISTA / CHEFE') }] });
    const e = await novaEscala('Combinação marcada');
    const fulano = await novoMilitar('FULANO');
    await alocar(e, fulano, 6, abt, chefe, [{ g: abt, funcaoId: motorista }]);
    const c = await conferencia(e);
    expect(c.incluir).toBe(1);
    expect(c.combinadas).toBe(1);
    expect(c.faltando.filter((f) => f.cadastro === 'combinacao')).toEqual([]);
    const { incluir } = await exportar(e);
    expect(doMilitar(incluir, fulano)).toHaveLength(1);
    expect(doMilitar(incluir, fulano)[0]).toMatchObject({ lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', funcao: 'MOTORISTA / CHEFE' });
  });

  it('combinacaoSemMarca: sem a combinação marcada sai com a função principal, e "Falta marcar" diz qual combinação marcar', async () => {
    const abt = await novaGuarnicao('ABT');
    const e = await novaEscala('Combinação sem marca');
    const fulano = await novoMilitar('FULANO');
    await alocar(e, fulano, 6, abt, chefe, [{ g: abt, funcaoId: motorista }]);
    const c = await conferencia(e);
    expect(c.incluir).toBe(1);
    expect(c.combinadas).toBe(0);
    const falta = c.faltando.find((f) => f.cadastro === 'combinacao')!;
    expect(falta.texto).toBe(`${abt.nome}: a combinação Chefe + Motorista no bloco Normal (vai como Chefe enquanto não marcar).`);
    expect(falta.onde).toBe(`/guarnicoes/${abt.id}`);
    expect(doMilitar((await exportar(e)).incluir, fulano)[0]).toMatchObject({ funcao: 'CHEFE DE GRUPO' });
  });

  it('semNenhumaMarca: sem a combinação nem a marca simples, o militar fica de fora pelo motivo da função, e as duas faltas aparecem', async () => {
    const abt = await novaGuarnicao('ABT', { normal: [{ funcaoId: motorista, eseFuncaoId: doInc('MOTORISTA') }] });
    const e = await novaEscala('Sem nenhuma marca');
    await alocar(e, await novoMilitar('FULANO'), 6, abt, chefe, [{ g: abt, funcaoId: motorista }]);
    const c = await conferencia(e);
    expect(c.incluir).toBe(0);
    expect(c.deFora).toEqual([{ motivo: 'funcao', quantidade: 1 }]);
    expect(c.faltando.map((f) => f.cadastro).sort()).toEqual(['combinacao', 'funcao']);
  });

  it('combinacaoSemASimplesDizQueFicaDeFora: sem a combinação nem a marca simples, a falta diz que o militar fica de fora; com a simples, diz que vai como a principal', async () => {
    const abt = await novaGuarnicao('ABT', { normal: [{ funcaoId: motorista, eseFuncaoId: doInc('MOTORISTA') }] });
    const e = await novaEscala('Combinação sem a simples');
    await alocar(e, await novoMilitar('FULANO'), 6, abt, chefe, [{ g: abt, funcaoId: motorista }]);
    const sem = (await conferencia(e)).faltando.find((f) => f.cadastro === 'combinacao')!;
    expect(sem.texto).toBe(`${abt.nome}: a combinação Chefe + Motorista no bloco Normal (fica de fora enquanto não marcar).`);
    expect(sem.texto).not.toContain('vai como');
    // com a marca simples do chefe o texto é o de antes
    const com = await novaGuarnicao('ABT', { normal: [{ funcaoId: motorista, eseFuncaoId: doInc('MOTORISTA') }, { funcaoId: chefe, eseFuncaoId: doInc('CHEFE DE GRUPO') }] });
    const e2 = await novaEscala('Combinação com a simples');
    await alocar(e2, await novoMilitar('SICRANO'), 6, com, chefe, [{ g: com, funcaoId: motorista }]);
    expect((await conferencia(e2)).faltando.find((f) => f.cadastro === 'combinacao')!.texto).toBe(`${com.nome}: a combinação Chefe + Motorista no bloco Normal (vai como Chefe enquanto não marcar).`);
  });

  it('acumuloDeOutraGuarnicaoNaCombinacao: o chefe do ABT que acumula o motorista do APH sai com a combinação, e o APH, que tem militar próprio, vai na normal dele', async () => {
    const abt = await novaGuarnicao('ABT', { normal: [{ funcaoId: motorista, eseFuncaoId: doInc('MOTORISTA') }, { funcaoId: chefe, eseFuncaoId: doInc('CHEFE DE GRUPO') }, { funcaoId: chefe, acumuladas: [motorista], eseFuncaoId: doInc('MOTORISTA / CHEFE') }] });
    const aph = await novaGuarnicao('APH', { lancamentoNormal: APH().id, normal: [{ funcaoId: socorrista, eseFuncaoId: doAph('SOCORRISTA') }] });
    const e = await novaEscala('Acúmulo de outra guarnição');
    const [a, b] = [await novoMilitar('CHEFEABT'), await novoMilitar('SOCORRISTAAPH')];
    await alocar(e, a, 6, abt, chefe, [{ g: aph, funcaoId: motorista }]);
    await alocar(e, b, 6, aph, socorrista);
    const { incluir } = await exportar(e);
    expect(doMilitar(incluir, a)[0]).toMatchObject({ lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', funcao: 'MOTORISTA / CHEFE' });
    expect(doMilitar(incluir, b)[0]).toMatchObject({ lancamento: 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', funcao: 'SOCORRISTA' });
    expect((await conferencia(e)).acumuladas).toEqual([]);
  });

  it('duasVezesAMesmaFuncao: o acúmulo da mesma função em duas guarnições não repete a função na combinação', async () => {
    const abt = await novaGuarnicao('ABT', { normal: [{ funcaoId: chefe, eseFuncaoId: doInc('CHEFE DE GRUPO') }, { funcaoId: chefe, acumuladas: [motorista], eseFuncaoId: doInc('MOTORISTA / CHEFE') }] });
    const aph = await novaGuarnicao('APH');
    const e = await novaEscala('Mesma função duas vezes');
    const fulano = await novoMilitar('FULANO');
    await alocar(e, fulano, 6, abt, chefe, [{ g: abt, funcaoId: motorista }, { g: aph, funcaoId: motorista }]);
    await alocar(e, await novoMilitar('SICRANO'), 6, aph, socorrista);
    expect(doMilitar((await exportar(e)).incluir, fulano)[0]).toMatchObject({ funcao: 'MOTORISTA / CHEFE' });
  });

  it('acumularAMesmaFuncaoDaPrincipal: acumular a própria função não faz combinação (a marca simples vale)', async () => {
    const abt = await novaGuarnicao('ABT');
    const e = await novaEscala('Acúmulo da mesma função');
    const fulano = await novoMilitar('FULANO');
    await alocar(e, fulano, 6, abt, chefe, [{ g: abt, funcaoId: chefe }]);
    const c = await conferencia(e);
    expect(c.faltando.filter((f) => f.cadastro === 'combinacao')).toEqual([]);
    expect(doMilitar((await exportar(e)).incluir, fulano)[0]).toMatchObject({ funcao: 'CHEFE DE GRUPO' });
  });

  it('semAcumuloComoAntes: sem acúmulos as linhas são as de sempre, e a conferência não tem nada de acúmulo', async () => {
    const abt = await novaGuarnicao('ABT');
    const e = await novaEscala('Sem acúmulo');
    const fulano = await novoMilitar('FULANO');
    await alocar(e, fulano, 6, abt, motorista);
    const c = await conferencia(e);
    expect(c).toMatchObject({ incluir: 1, combinadas: 0, acumuladas: [], avisos: [], faltando: [] });
    expect(c.deFora).toEqual([]);
    expect(doMilitar((await exportar(e)).incluir, fulano)[0]).toMatchObject({ lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', funcao: 'MOTORISTA' });
  });
});

describe('o acúmulo de guarnições: a exportação acumulada', () => {
  /** O ABT com o chefe do dia 8 acumulando o socorrista do APH (que não tem ninguém próprio), e um motorista do ABT no dia 9 sem acúmulo. */
  async function cenarioAbsorvida(acumulada: Marca[] | null) {
    const abt = await novaGuarnicao('ABT', { acumulada });
    const aph = await novaGuarnicao('APH');
    const e = await novaEscala('Guarnição absorvida');
    const chefeAbt = await novoMilitar('CHEFEABT');
    const motoristaAbt = await novoMilitar('MOTORISTAABT');
    await alocar(e, chefeAbt, 8, abt, chefe, [{ g: aph, funcaoId: socorrista }]);
    await alocar(e, motoristaAbt, 9, abt, motorista);
    return { abt, aph, e, chefeAbt, motoristaAbt };
  }
  const acumuladaComSocorrista = (): Marca[] => [{ funcaoId: chefe, eseFuncaoId: doAph('CHEFE DE GRUPO') }, { funcaoId: chefe, acumuladas: [socorrista], eseFuncaoId: doAph('SOCORRISTA') }, { funcaoId: motorista, eseFuncaoId: doAph('MOTORISTA') }];

  it('guarnicaoAbsorvida: no turno em que o APH só tem acúmulos do ABT, o ABT vai na acumulada e o APH não vai; no outro dia o ABT vai na normal', async () => {
    const { abt, e, chefeAbt, motoristaAbt } = await cenarioAbsorvida(acumuladaComSocorrista());
    const c = await conferencia(e);
    expect(c.incluir).toBe(2);
    expect(c.acumuladas).toEqual([{ guarnicao: abt.nome, dias: 1 }]);
    expect(c.combinadas).toBe(1);
    expect(c.faltando).toEqual([]);
    const { incluir } = await exportar(e);
    expect(incluir).toHaveLength(2);
    expect(doMilitar(incluir, chefeAbt)[0]).toMatchObject({ dia: dia(8), lancamento: 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', funcao: 'SOCORRISTA' });
    expect(doMilitar(incluir, motoristaAbt)[0]).toMatchObject({ dia: dia(9), lancamento: 'UNIDADE TÁTICA DE INCÊNDIO', funcao: 'MOTORISTA' });
  });

  it('absorvidaSemBlocoAcumulado: sem o bloco acumulado o ABT vai na normal e "Falta marcar" traz a exportação acumulada', async () => {
    const { abt, e, chefeAbt } = await cenarioAbsorvida(null);
    const c = await conferencia(e);
    expect(c.acumuladas).toEqual([]);
    const falta = c.faltando.find((f) => f.cadastro === 'acumulada')!;
    expect(falta.texto).toBe(`${abt.nome}: a exportação acumulada (foi na normal em 1 dia).`);
    expect(falta.onde).toBe(`/guarnicoes/${abt.id}`);
    expect(doMilitar((await exportar(e)).incluir, chefeAbt)[0]).toMatchObject({ lancamento: 'UNIDADE TÁTICA DE INCÊNDIO' });
  });

  it('faltaNoBlocoAcumulado: a marca que falta no bloco acumulado diz que é do bloco acumulado (a do normal está marcada)', async () => {
    const { abt, e } = await cenarioAbsorvida([{ funcaoId: motorista, eseFuncaoId: doAph('MOTORISTA') }]);
    const c = await conferencia(e);
    const falta = c.faltando.find((f) => f.cadastro === 'funcao')!;
    expect(falta).toMatchObject({ nome: `${abt.nome}, Chefe`, campo: 'Função (No ESE, bloco acumulado)' });
    expect(c.faltando.filter((f) => f.cadastro === 'funcao')).toHaveLength(1);
  });

  it('misturadaAvisa: as vagas do APH acumuladas por militares de duas guarnições não absorvem, e o aviso diz quem são', async () => {
    const abt = await novaGuarnicao('ABT');
    const aco = await novaGuarnicao('ACO');
    const aph = await novaGuarnicao('APH');
    const e = await novaEscala('Origens misturadas');
    const [a, b] = [await novoMilitar('CHEFEABT'), await novoMilitar('CHEFEACO')];
    await alocar(e, a, 8, abt, chefe, [{ g: aph, funcaoId: socorrista }]);
    await alocar(e, b, 8, aco, chefe, [{ g: aph, funcaoId: motorista }]);
    const c = await conferencia(e);
    const [g1, g2] = [abt.nome, aco.nome].sort();
    expect(c.avisos).toEqual([`${aph.nome} em ${curto(8)}, 1º TURNO - 08:00 às 20:00: as vagas foram acumuladas por militares de ${g1} e ${g2}, e a ${aph.nome} vai na exportação normal.`]);
    expect(c.acumuladas).toEqual([]);
    const { incluir } = await exportar(e);
    expect(incluir.every((l) => l.lancamento === 'UNIDADE TÁTICA DE INCÊNDIO')).toBe(true);
  });

  it('misturadaJuntaOsDias: três dias com a mesma guarnição, as mesmas origens e o mesmo turno dão um aviso só, com os dias em ordem', async () => {
    const abt = await novaGuarnicao('ABT');
    const aco = await novaGuarnicao('ACO');
    const aph = await novaGuarnicao('APH');
    const e = await novaEscala('Misturada vários dias');
    const [a, b] = [await novoMilitar('CHEFEABT'), await novoMilitar('CHEFEACO')];
    for (const d of [10, 8, 9]) {
      await alocar(e, a, d, abt, chefe, [{ g: aph, funcaoId: socorrista }]);
      await alocar(e, b, d, aco, chefe, [{ g: aph, funcaoId: motorista }]);
    }
    const [g1, g2] = [abt.nome, aco.nome].sort();
    expect((await conferencia(e)).avisos).toEqual([`${aph.nome} em ${curto(8)}, ${curto(9)} e ${curto(10)}, 1º TURNO - 08:00 às 20:00: as vagas foram acumuladas por militares de ${g1} e ${g2}, e a ${aph.nome} vai na exportação normal.`]);
  });

  it('misturadaComOutraOrigemSeparaOAviso: origens diferentes em dias diferentes dão um aviso para cada conjunto', async () => {
    const abt = await novaGuarnicao('ABT');
    const aco = await novaGuarnicao('ACO');
    const asr = await novaGuarnicao('ASR');
    const aph = await novaGuarnicao('APH');
    const e = await novaEscala('Misturada com outra origem');
    const [a, b, c2] = [await novoMilitar('CHEFEABT'), await novoMilitar('CHEFEACO'), await novoMilitar('CHEFEASR')];
    await alocar(e, a, 8, abt, chefe, [{ g: aph, funcaoId: socorrista }]);
    await alocar(e, b, 8, aco, chefe, [{ g: aph, funcaoId: motorista }]);
    await alocar(e, a, 9, abt, chefe, [{ g: aph, funcaoId: socorrista }]);
    await alocar(e, c2, 9, asr, chefe, [{ g: aph, funcaoId: motorista }]);
    const turnoNome = '1º TURNO - 08:00 às 20:00';
    const [x1, x2] = [abt.nome, aco.nome].sort();
    const [y1, y2] = [abt.nome, asr.nome].sort();
    expect((await conferencia(e)).avisos).toEqual([
      `${aph.nome} em ${curto(8)}, ${turnoNome}: as vagas foram acumuladas por militares de ${x1} e ${x2}, e a ${aph.nome} vai na exportação normal.`,
      `${aph.nome} em ${curto(9)}, ${turnoNome}: as vagas foram acumuladas por militares de ${y1} e ${y2}, e a ${aph.nome} vai na exportação normal.`,
    ]);
  });

  it('misturadaNaoDizQueNenhumaVaiNaAcumulada: a guarnição que absorve outra na mesma faixa vai na acumulada, e o aviso da misturada não contradiz isso', async () => {
    const abt = await novaGuarnicao('ABT');
    const aco = await novaGuarnicao('ACO');
    const aph = await novaGuarnicao('APH');
    const asr = await novaGuarnicao('ASR');
    const e = await novaEscala('Misturada e absorvida');
    const [a, b] = [await novoMilitar('CHEFEABT'), await novoMilitar('CHEFEACO')];
    // o chefe do ABT acumula o socorrista do APH e o do ASR; o chefe do ACO acumula o motorista do APH: o APH é misturado, e o ASR só tem acúmulo do ABT
    await alocar(e, a, 8, abt, chefe, [{ g: aph, funcaoId: socorrista }, { g: asr, funcaoId: socorrista }]);
    await alocar(e, b, 8, aco, chefe, [{ g: aph, funcaoId: motorista }]);
    const c = await conferencia(e);
    const [g1, g2] = [abt.nome, aco.nome].sort();
    expect(c.avisos).toEqual([`${aph.nome} em ${curto(8)}, 1º TURNO - 08:00 às 20:00: as vagas foram acumuladas por militares de ${g1} e ${g2}, e a ${aph.nome} vai na exportação normal.`]);
    expect(c.avisos[0]).not.toContain('nenhuma vai');
    expect(c.acumuladas).toEqual([{ guarnicao: abt.nome, dias: 1 }]);
  });

  it('acumuloDaPropriaGuarnicaoNaFaixaAbsorvida: o chefe do ABT que acumula o motorista do próprio ABT e o socorrista do APH, que o ABT absorve, sai com a combinação das duas funções acumuladas', async () => {
    const dupla = [motorista, socorrista].sort();
    const abt = await novaGuarnicao('ABT', {
      acumulada: [
        { funcaoId: chefe, eseFuncaoId: doAph('CHEFE DE GRUPO') },
        { funcaoId: chefe, acumuladas: [socorrista], eseFuncaoId: doAph('SOCORRISTA') },
        { funcaoId: chefe, acumuladas: dupla, eseFuncaoId: doAph('MOTORISTA') },
      ],
    });
    const aph = await novaGuarnicao('APH');
    const e = await novaEscala('Acúmulo da própria guarnição');
    const fulano = await novoMilitar('CHEFEABT');
    await alocar(e, fulano, 8, abt, chefe, [{ g: abt, funcaoId: motorista }, { g: aph, funcaoId: socorrista }]);
    const c = await conferencia(e);
    expect(c.incluir).toBe(1);
    expect(c.acumuladas).toEqual([{ guarnicao: abt.nome, dias: 1 }]);
    expect(c.combinadas).toBe(1);
    expect(c.faltando).toEqual([]);
    const linhas = doMilitar((await exportar(e)).incluir, fulano);
    expect(linhas).toHaveLength(1);
    // a marca é a da combinação com as duas acumuladas (motorista e socorrista), e não a do chefe só com o socorrista
    expect(linhas[0]).toMatchObject({ dia: dia(8), lancamento: 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', funcao: 'MOTORISTA' });
  });

  it('absorvidaSemOutroAcumulo: se a guarnição absorvida tem militar próprio no turno, nada é absorvido', async () => {
    const abt = await novaGuarnicao('ABT');
    const aph = await novaGuarnicao('APH');
    const e = await novaEscala('Absorvida com próprio');
    await alocar(e, await novoMilitar('CHEFEABT'), 8, abt, chefe, [{ g: aph, funcaoId: socorrista }]);
    await alocar(e, await novoMilitar('MOTORISTAAPH'), 8, aph, motorista);
    const c = await conferencia(e);
    expect(c.acumuladas).toEqual([]);
    expect(c.faltando.filter((f) => f.cadastro === 'acumulada')).toEqual([]);
  });

  it('diferencaDepoisDaAcumulada: marcar a acumulada depois de exportar muda a linha, e a diferença manda tirar a antiga (o script nunca exclui)', async () => {
    const { abt, e, chefeAbt } = await cenarioAbsorvida(null);
    const antes = await exportar(e);
    const velha = doMilitar(antes.incluir, chefeAbt)[0]!;
    expect(velha.lancamento).toBe('UNIDADE TÁTICA DE INCÊNDIO');
    expect((await api.pedir('admin', 'PUT', `/api/guarnicoes/${abt.id}/ese/acumulada?unidade=${secao()}`, { lancamentoId: APH().id })).status).toBe(200);
    expect((await api.pedir('admin', 'PUT', `/api/guarnicoes/${abt.id}/ese/acumulada/funcoes?unidade=${secao()}`, { itens: acumuladaComSocorrista().map((m) => ({ acumuladas: [], ...m })) })).status).toBe(200);
    const c = await conferencia(e, 'diferenca');
    expect(c.incluir).toBe(1);
    expect(c.tirar).toBe(1);
    const depois = await exportar(e, 'diferenca');
    expect(depois.tirar).toEqual([velha]);
    expect(doMilitar(depois.incluir, chefeAbt)[0]).toMatchObject({ lancamento: 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', funcao: 'SOCORRISTA' });
    expect(depois.script).toContain('Este script nunca exclui nada no ESE.');
  });

  it('recorteSoVeOsDiasDele: "Alguns dias" calcula a absorção só nos dias escolhidos', async () => {
    const { abt, e } = await cenarioAbsorvida(acumuladaComSocorrista());
    expect((await conferencia(e, 'completa', { de: dia(9), ate: dia(9) })).acumuladas).toEqual([]);
    expect((await conferencia(e, 'completa', { de: dia(8), ate: dia(8) })).acumuladas).toEqual([{ guarnicao: abt.nome, dias: 1 }]);
  });
});
