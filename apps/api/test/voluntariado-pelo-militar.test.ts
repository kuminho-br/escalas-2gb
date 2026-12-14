import { mesPorExtenso, nomeDoMes, somarMeses, type MeuVoluntariado, type RegistroDeAlteracao, type VoluntariadoDoMes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { alterarDias } from '../src/voluntariado/lancamento.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// Cenário fictício (D7): o mês que se marca é o seguinte ao atual; a seção (1ª SB) tem os blocos de sempre (PE Seguro em três turnos de 8 h).
// O MARCADOR é um militar comum com conta (sem nível de acesso); o GESTORMIL é gestor da seção e também militar lotado nela.
let api: ApiDeTeste;
let ativa: string;
let outra: string;
let marcador: Pessoa;
let gestorMil: Pessoa;
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const passado = somarMeses(atual, -1);
const secao = () => `/api/unidades/${api.ids.secao}`;
const dia = (m: string, n: number) => `${m}-${String(n).padStart(2, '0')}`;

const jaPassou = (m: string) => `${nomeDoMes(m).replace(/^./, (l) => l.toUpperCase())} já passou: fica só para ver.`;

const meu = async (quem: Pessoa, m = mes): Promise<MeuVoluntariado> => (await quem.pedir('GET', `/api/eu/voluntariado/${m}`)).json();
// grava os dias dados (cada um com as faixas do dia inteiro; lista vazia apaga o dia)
const marcar = (quem: Pessoa, m: string, dias: { data: string; faixas: { inicio: string; fim: string }[] }[]) => quem.pedir('PATCH', `/api/eu/voluntariado/${m}`, { dias });
const um = (data: string, ...faixas: [string, string][]) => ({ data, faixas: faixas.map(([inicio, fim]) => ({ inicio, fim })) });
const doMes = async (m = mes): Promise<VoluntariadoDoMes> => (await api.pedir('escalante', 'GET', `${secao()}/voluntariado/${m}`)).json();
const registros = async (militarId: string) => Number((await api.banco.query<{ n: number }>('select count(*)::int as n from registro_de_alteracao where militar_id = $1', [militarId])).rows[0]!.n);

async function lotar(militarId: string, unidadeId: string, o: { desde?: string; ate?: string | null } = {}) {
  await inserir(api.banco, 'rastreio', { militar_id: militarId, unidade_id: unidadeId, jornada: 'pronto', desde: o.desde ?? `${atual}-01`, ate: o.ate ?? null, situacao_id: ativa });
}

beforeAll(async () => {
  api = await montarApi();
  ativa = await situacaoDoMilitar(api.banco, 'Ativa');
  outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SEC-OUTRA', nome: 'Seção para onde se muda', mae_id: api.ids.gb, desde: '2026-11-01' });
  const pe = (await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome: 'PE Seguro', tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#3C5F9C', consideraVoluntariado: true })).json()) as { id: string };
  for (const [letra, inicio, fim] of [['A', '00:00', '08:00'], ['B', '08:00', '16:00'], ['C', '16:00', '00:00']] as const) await api.pedir('escalante', 'POST', `/api/servicos/${pe.id}/turnos`, { letra, inicio, fim });
  const escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pe.id] });
  marcador = await entrarComo(api, { matricula: '100951-1', nome: 'MARCADOR' });
  await lotar(marcador.militarId, api.ids.secao);
  gestorMil = await entrarComo(api, { matricula: '100952-2', nome: 'GESTORMIL', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
  await lotar(gestorMil.militarId, api.ids.secao);
});
afterAll(async () => {
  await api.fechar();
});

describe('o militar marca o próprio voluntariado', () => {
  it('ele marca sem abrir nada; os blocos vêm da seção dele; o escalante vê a marcação como "pelo militar"', async () => {
    const antes = await meu(marcador);
    expect(antes).toMatchObject({ militarId: marcador.militarId, mes, podeMarcar: true, motivo: null, lotacao: '1ª SB / 2º GB', voluntarioPjes: false });
    expect(antes.blocos).toEqual([{ inicio: '00:00', fim: '08:00' }, { inicio: '08:00', fim: '16:00' }, { inicio: '16:00', fim: '24:00' }]);
    const r = await marcar(marcador, mes, [um(dia(mes, 5), ['08:00', '16:00'], ['16:00', '24:00']), um(dia(mes, 6), ['00:00', '08:00'])]);
    expect(r.status).toBe(200);
    const depois = (await r.json()) as MeuVoluntariado;
    // as faixas que se tocam no mesmo dia viram uma só
    expect(depois.faixas).toEqual([{ data: dia(mes, 5), inicio: '08:00', fim: '24:00' }, { data: dia(mes, 6), inicio: '00:00', fim: '08:00' }]);
    const lista = (await doMes()).militares.find((m) => m.militarId === marcador.militarId)!;
    expect(lista).toMatchObject({ lancado: true, horas: 24, dias: 2, peloMilitar: true, correcoes: 0 });
    const origens = (await api.banco.query<{ origem: string }>('select distinct origem from disponibilidade where militar_id = $1', [marcador.militarId])).rows.map((x) => x.origem);
    expect(origens).toEqual(['militar']);
    // a página do militar na tela do escalante lê as mesmas faixas
    const dele = (await (await api.pedir('escalante', 'GET', `/api/militares/${marcador.militarId}/voluntariado/${mes}`)).json()) as { faixas: unknown[] };
    expect(dele.faixas).toHaveLength(2);
  });

  it('gravar um dia sem faixa apaga o dia; o mês vazio vale ("não tenho horário")', async () => {
    expect((await marcar(marcador, mes, [um(dia(mes, 5)), um(dia(mes, 6))])).status).toBe(200);
    expect((await meu(marcador)).faixas).toEqual([]);
    expect((await doMes()).militares.find((m) => m.militarId === marcador.militarId)).toMatchObject({ lancado: true, horas: 0, peloMilitar: true });
  });

  it('faixa fora dos blocos do dia é aceita e devolvida; dia de outro mês é recusado (400)', async () => {
    const r = await marcar(marcador, mes, [um(dia(mes, 12), ['09:30', '11:00'])]);
    expect(r.status).toBe(200);
    expect(((await r.json()) as MeuVoluntariado).faixas).toEqual([{ data: dia(mes, 12), inicio: '09:30', fim: '11:00' }]);
    const fora = await marcar(marcador, mes, [um(dia(somarMeses(mes, 1), 3), ['08:00', '16:00'])]);
    expect(fora.status).toBe(400);
    expect(((await fora.json()) as { campos: Record<string, string> }).campos['dias.0']).toBe(`Use um dia de ${mesPorExtenso(mes)}.`);
    expect((await marcar(marcador, mes, [um(dia(mes, 12), ['16:00', '08:00'])])).status).toBe(400);
  });

  it('mês passado só se lê: não aceita marcação (409)', async () => {
    const v = await meu(marcador, passado);
    expect(v).toMatchObject({ podeMarcar: false, motivo: jaPassou(passado) });
    const r = await marcar(marcador, passado, [um(dia(passado, 5), ['08:00', '16:00'])]);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe('Dia que passou não muda.');
  });

  it('o voluntário PJES continua sendo um atributo do cadastro: marcar não exige, e a tela diz se ele tem', async () => {
    expect((await meu(marcador)).voluntarioPjes).toBe(false);
    await api.banco.query('update militar set voluntario_pjes = true where id = $1', [marcador.militarId]);
    expect((await meu(marcador)).voluntarioPjes).toBe(true);
    await api.banco.query('update militar set voluntario_pjes = false where id = $1', [marcador.militarId]);
  });

  it('sem lotação no mês ele não marca (409), nem vê o mês como marcável', async () => {
    const sem = await entrarComo(api, { matricula: '100953-3', nome: 'SEMLOTACAO' });
    const v = await sem.pedir('GET', `/api/eu/voluntariado/${mes}`);
    expect(v.status).toBe(409);
    expect(((await v.json()) as { erro: string }).erro).toBe(`Você não está lotado em nenhuma seção em ${mesPorExtenso(mes)}.`);
    const r = await marcar(sem, mes, [um(dia(mes, 5), ['08:00', '16:00'])]);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe(`Você não está lotado em nenhuma seção em ${mesPorExtenso(mes)}.`);
  });

  it('lotado mas com situação que não permite escala: o texto fala da situação, não de falta de lotação (409)', async () => {
    const licenciado = await entrarComo(api, { matricula: '100956-6', nome: 'SITUACAO' });
    await inserir(api.banco, 'rastreio', { militar_id: licenciado.militarId, unidade_id: api.ids.secao, jornada: 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Desativado') });
    const texto = `A sua situação em ${mesPorExtenso(mes)} não permite escala. Fale com quem cuida do seu cadastro.`;
    const v = await licenciado.pedir('GET', `/api/eu/voluntariado/${mes}`);
    expect(v.status).toBe(409);
    expect(((await v.json()) as { erro: string }).erro).toBe(texto);
    const r = await marcar(licenciado, mes, [um(dia(mes, 5), ['08:00', '16:00'])]);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe(texto);
  });

  it('o mês fora do formato é 400, e sem sessão é 401', async () => {
    expect((await marcador.pedir('GET', '/api/eu/voluntariado/2026-13')).status).toBe(400);
    expect((await marcar(marcador, 'dezembro', [um(dia(mes, 5))])).status).toBe(400);
    const r = await api.app.request('http://localhost:8787/api/eu/voluntariado/' + mes, { headers: { Origin: 'http://localhost:8787' } });
    expect(r.status).toBe(401);
  });

  it('Review Focus 1: o militar que muda de seção no mês marca na seção em que fica o maior trecho', async () => {
    const mudou = await entrarComo(api, { matricula: '100954-4', nome: 'MUDOU' });
    await lotar(mudou.militarId, api.ids.secao, { desde: `${atual}-01`, ate: `${mes}-09` });
    await lotar(mudou.militarId, outra, { desde: `${mes}-10` });
    expect(await meu(mudou)).toMatchObject({ lotacao: 'SEC-OUTRA / 2º GB', podeMarcar: true });
    const r = await marcar(mudou, mes, [um(dia(mes, 20), ['08:00', '16:00'])]);
    expect(r.status).toBe(200);
    expect(((await r.json()) as MeuVoluntariado).lotacao).toBe('SEC-OUTRA / 2º GB');
    // o que ele marcou aparece na lista da seção em que ele está no mês, e não na da outra
    const lista = (await (await api.pedir('admin', 'GET', `/api/unidades/${outra}/voluntariado/${mes}`)).json()) as VoluntariadoDoMes;
    expect(lista.militares.find((m) => m.militarId === mudou.militarId)).toMatchObject({ lancado: true, peloMilitar: true });
  });

  it('Review Focus 5: o gestor que também é militar marca o próprio pela rota pessoal; conta como militar e não deixa registro', async () => {
    const r = await marcar(gestorMil, mes, [um(dia(mes, 7), ['08:00', '16:00'])]);
    expect(r.status).toBe(200);
    const lista = (await doMes()).militares.find((m) => m.militarId === gestorMil.militarId)!;
    expect(lista).toMatchObject({ peloMilitar: true, correcoes: 0 });
    expect(await registros(gestorMil.militarId)).toBe(0);
    expect((await marcar(gestorMil, mes, [um(dia(mes, 7))])).status).toBe(200);
    expect(await registros(gestorMil.militarId)).toBe(0);
  });
});

describe('as linhas antigas do registro (o mês inteiro, antes da 6.186)', () => {
  let alvo: Pessoa;
  const f = (n: number, inicio: string, fim: string) => ({ data: dia(mes, n), inicio, fim });
  const registro = async (militarId: string): Promise<RegistroDeAlteracao[]> => (await api.pedir('escalante', 'GET', `/api/militares/${militarId}/voluntariado/${mes}/registro`)).json();
  // a gravação do mês inteiro saiu; as linhas que ela deixou continuam no banco, e a frase delas é montada na leitura
  const antiga = (antes: unknown[], depois: unknown[], minutosAtras: number) =>
    inserir(api.banco, 'registro_de_alteracao', {
      usuario_id: api.usuarios.escalante, unidade_id: api.ids.secao, militar_id: alvo.militarId, mes: `${mes}-01`, tipo: 'voluntariado_corrigido',
      antes: JSON.stringify(antes), depois: JSON.stringify(depois), em: new Date(Date.now() - minutosAtras * 60_000).toISOString(),
    });

  beforeAll(async () => {
    alvo = await entrarComo(api, { matricula: '100961-1', nome: 'ALVO' });
    await lotar(alvo.militarId, api.ids.secao);
    await antiga([f(5, '08:00', '24:00'), f(6, '00:00', '08:00')], [f(5, '08:00', '16:00'), f(7, '08:00', '16:00')], 30);
    await antiga([f(10, '08:00', '16:00')], [f(10, '08:00', '16:00'), f(11, '16:00', '24:00')], 20);
    await antiga([f(10, '08:00', '16:00'), f(11, '16:00', '24:00')], [f(10, '08:00', '16:00')], 10);
  });

  it('a frase pronta de cada uma, da mais nova para a mais velha, sem o dia', async () => {
    const linhas = await registro(alvo.militarId);
    expect(linhas.map((l) => l.texto)).toEqual(['Tirou 1 faixa em 1 dia', 'Pôs 1 faixa em 1 dia', 'Tirou 2 faixas e pôs 2 em 3 dias']);
    expect(linhas[2]).toMatchObject({ tipo: 'voluntariado_corrigido', por: { patente: 'SD', nomeGuerra: 'ESCALANTE' }, data: null, justificativa: null });
  });

  it('toda conta lê o registro, como o voluntariado (6.186); mês ou militar inválido dão 400 e 404', async () => {
    expect((await marcador.pedir('GET', `/api/militares/${alvo.militarId}/voluntariado/${mes}/registro`)).status).toBe(200);
    expect((await api.pedir('escalante', 'GET', `/api/militares/${alvo.militarId}/voluntariado/2026-13/registro`)).status).toBe(400);
    expect((await api.pedir('escalante', 'GET', `/api/militares/00000000-0000-4000-8000-000000000000/voluntariado/${mes}/registro`)).status).toBe(404);
  });

  it('a gravação trava o par militar e mês até o fim da transação: o escalante e o militar não gravam o mesmo mês ao mesmo tempo', async () => {
    const travas = await api.banco.transacao(async (tx) => {
      await alterarDias(tx, alvo.militarId, mes, [um(dia(mes, 3))], api.usuarios.escalante, false);
      return Number((await tx.query<{ n: number }>("select count(*)::int as n from pg_locks where locktype = 'advisory'")).rows[0]!.n);
    });
    expect(travas).toBeGreaterThan(0);
    const depois = Number((await api.banco.query<{ n: number }>("select count(*)::int as n from pg_locks where locktype = 'advisory'")).rows[0]!.n);
    expect(depois).toBe(0);
  });
});
