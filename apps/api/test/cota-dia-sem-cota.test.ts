import { mesPorExtenso, somarMeses, type Cota, type EscaladosNoDia } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { escaladosNosDiasDaCota } from '../src/cadastros/escalados-da-cota.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.296 (itens 260 e 263): o dia sem cota e a cota de quantidade 0, só a API. Cenário fictício: uma seção com JES (PJES) e Pronto (ordinário) numa escala só, e militares 100xxxx
// (voluntários PJES, de teste) de postos diferentes, para a ordem de antiguidade da frase. Tudo no mês seguinte, para não cair no passado.
let api: ApiDeTeste;
let escalaId: string;
const servico: Record<string, { id: string; turno: string }> = {};
const militar: Record<string, string> = {};
const secao = () => `/api/unidades/${api.ids.secao}`;
const mes = somarMeses(hojeRecife().slice(0, 7), 1);
const anterior = somarMeses(mes, -1);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
let seq = 0;

async function criarMilitar(nome: string, posto: string, antiguidade: number | null = null): Promise<void> {
  seq++;
  const postoId = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [posto])).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${String(700 + seq).padStart(3, '0')}-${seq % 10}`, posto_grad_id: postoId, nome_guerra: nome, antiguidade, voluntario_pjes: true, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
const alocar = (nome: string, servicoNome: string, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]!.turno, data, guarnicao_id: null, funcao_id: null, origem: 'manual' });
const criarCota = async (quantidade: number, mesDaCota = mes): Promise<Cota & { id: string }> => {
  const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes: mesDaCota, servicoId: servico.JES!.id, quantidade, prioridade: 1 });
  expect(r.status).toBe(201);
  return r.json();
};
const trocarDias = (cotaId: string, dias: { data: string; minimo: number; maximo: number | null }[]) => api.pedir('escalante', 'PUT', `/api/cotas/${cotaId}/dias`, { dias });
const semCota = (data: string) => ({ data, minimo: 0, maximo: 0 });
const lista = async (): Promise<Cota[]> => (await api.pedir('escalante', 'GET', `${secao()}/cotas?mes=${mes}`)).json();
const escalados = (cotaId: string, data: string, quem: Quem = 'escalante') => api.pedir(quem, 'GET', `/api/cotas/${cotaId}/escalados?data=${data}`);

beforeAll(async () => {
  api = await montarApi();
  for (const [nome, tipo] of [['Pronto', 'ordinario'], ['JES', 'pjes']] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' }) };
  }
  escalaId = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id] })).status).toBe(200);
  // a ordem de antiguidade: a patente mais alta primeiro; na mesma patente, o número (quem não tem vai por último); por fim, o nome de guerra
  await criarMilitar('NOVAES', '2º SGT');
  await criarMilitar('MACEDO', 'SD', 4);
  await criarMilitar('PEIXOTO', '3º SGT');
  await criarMilitar('SOARES', 'CB', 2);
  await criarMilitar('TAVARES', 'CB', 1);
  await criarMilitar('LIMA', 'CB');
  await criarMilitar('AMARAL', 'CB');
});
beforeEach(async () => {
  await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
  await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
});
afterAll(async () => {
  await api.fechar();
});

describe('marcar "sem cota neste dia" com gente escalada (PUT /api/cotas/:id/dias)', () => {
  it('com um escalado, a frase no singular com o nome (posto e nome de guerra); nada muda e o corpo diz o dia', async () => {
    const cota = await criarCota(10);
    await alocar('NOVAES', 'JES', dia(10));
    const r = await trocarDias(cota.id, [semCota(dia(10))]);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ erro: 'Está escalado neste dia em JES: 2º SGT NOVAES. Tire-o antes de marcar sem cota.', data: dia(10) });
    expect((await lista()).find((c) => c.id === cota.id)!.dias).toEqual([]);
  });

  it('com dois escalados, "A e B" na ordem de antiguidade (a patente mais alta primeiro), e o de outro serviço no mesmo dia não conta', async () => {
    const cota = await criarCota(10);
    await alocar('PEIXOTO', 'JES', dia(10));
    await alocar('NOVAES', 'JES', dia(10));
    await alocar('MACEDO', 'Pronto', dia(10));
    const r = await trocarDias(cota.id, [semCota(dia(10))]);
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('Estão escalados neste dia em JES: 2º SGT NOVAES e 3º SGT PEIXOTO. Tire-os antes de marcar sem cota.');
  });

  it('com três, "A, B e C"; com cinco, os três primeiros e "e mais 2" (na mesma patente, o número de antiguidade; sem número, por último e pelo nome)', async () => {
    const cota = await criarCota(10);
    for (const nome of ['SOARES', 'LIMA', 'TAVARES']) await alocar(nome, 'JES', dia(10));
    expect((await (await trocarDias(cota.id, [semCota(dia(10))])).json()).erro).toBe('Estão escalados neste dia em JES: CB TAVARES, CB SOARES e CB LIMA. Tire-os antes de marcar sem cota.');
    await alocar('AMARAL', 'JES', dia(10));
    await alocar('MACEDO', 'JES', dia(10));
    const cinco = await trocarDias(cota.id, [semCota(dia(10))]);
    expect(cinco.status).toBe(400);
    expect((await cinco.json()).erro).toBe('Estão escalados neste dia em JES: CB TAVARES, CB SOARES, CB AMARAL e mais 2. Tire-os antes de marcar sem cota.');
  });

  it('a lista traz os dias na ordem de data: o recusado é o primeiro dia sem cota que tem gente, e nada é gravado (nem os outros dias da lista)', async () => {
    const cota = await criarCota(10);
    await alocar('NOVAES', 'JES', dia(12));
    await alocar('PEIXOTO', 'JES', dia(15));
    const r = await trocarDias(cota.id, [semCota(dia(15)), { data: dia(8), minimo: 2, maximo: null }, semCota(dia(12)), semCota(dia(20))]);
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ data: dia(12), erro: expect.stringContaining('2º SGT NOVAES') });
    expect((await lista()).find((c) => c.id === cota.id)!.dias).toEqual([]);
  });

  it('o dia sem ninguém é gravado como meta 0 e máximo 0, misturado com os dias de meta', async () => {
    const cota = await criarCota(10);
    const r = await trocarDias(cota.id, [{ data: dia(8), minimo: 2, maximo: null }, semCota(dia(10))]);
    expect(r.status).toBe(200);
    expect((await r.json()).dias).toEqual([{ data: dia(8), minimo: 2, maximo: null }, { data: dia(10), minimo: 0, maximo: 0 }]);
    expect((await lista()).find((c) => c.id === cota.id)!.dias).toEqual([{ data: dia(8), minimo: 2, maximo: null }, { data: dia(10), minimo: 0, maximo: 0 }]);
  });

  it('o dia que já estava sem cota e continua assim não é conferido de novo (a alocação veio antes da regra); o dia novo é', async () => {
    const cota = await criarCota(10);
    await api.banco.query('insert into cota_dia (cota_id, data, minimo, maximo) values ($1, $2::date, 0, 0)', [cota.id, dia(10)]);
    await alocar('NOVAES', 'JES', dia(10));
    await alocar('PEIXOTO', 'JES', dia(11));
    // salvar com os dois: o dia 10 já estava sem cota (passa), o dia 11 é novo e tem gente (recusa)
    const recusado = await trocarDias(cota.id, [semCota(dia(10)), semCota(dia(11))]);
    expect(recusado.status).toBe(400);
    expect(await recusado.json()).toMatchObject({ data: dia(11) });
    // sem o dia 11, o salvamento passa, e o dia 10 segue como estava
    const ok = await trocarDias(cota.id, [semCota(dia(10)), { data: dia(12), minimo: 1, maximo: null }]);
    expect(ok.status).toBe(200);
    expect((await ok.json()).dias).toEqual([semCota(dia(10)), { data: dia(12), minimo: 1, maximo: null }]);
  });

  it('o dia com meta que vira sem cota é conferido como dia novo', async () => {
    const cota = await criarCota(10);
    expect((await trocarDias(cota.id, [{ data: dia(10), minimo: 2, maximo: null }])).status).toBe(200);
    await alocar('NOVAES', 'JES', dia(10));
    expect((await trocarDias(cota.id, [semCota(dia(10))])).status).toBe(400);
  });

  it('a meta 0 sem o máximo 0 é 400 pelo contrato, com a frase no campo da reserva', async () => {
    const cota = await criarCota(10);
    const r = await trocarDias(cota.id, [{ data: dia(10), minimo: 0, maximo: null }]);
    expect(r.status).toBe(400);
    expect(JSON.stringify(await r.json())).toContain('A reserva só pode ser 0 no dia sem cota.');
  });
});

describe('quem está escalado no dia (GET /api/cotas/:id/escalados)', () => {
  it('devolve o serviço da cota e os nomes em ordem de antiguidade; o outro serviço e os outros dias ficam de fora', async () => {
    const cota = await criarCota(10);
    await alocar('PEIXOTO', 'JES', dia(10));
    await alocar('NOVAES', 'JES', dia(10));
    await alocar('MACEDO', 'Pronto', dia(10));
    await alocar('SOARES', 'JES', dia(11));
    const r = await escalados(cota.id, dia(10));
    expect(r.status).toBe(200);
    expect((await r.json()) as EscaladosNoDia).toEqual({ servico: 'JES', nomes: ['2º SGT NOVAES', '3º SGT PEIXOTO'] });
    expect(((await (await escalados(cota.id, dia(12))).json()) as EscaladosNoDia).nomes).toEqual([]);
  });

  it('o militar escalado duas vezes no dia (dois turnos) aparece uma vez só', async () => {
    const cota = await criarCota(10);
    const turnoB = await inserir(api.banco, 'turno', { servico_id: servico.JES!.id, letra: 'B', inicio: '20:00', fim: '23:00' });
    await alocar('NOVAES', 'JES', dia(10));
    await inserir(api.banco, 'alocacao', { militar_id: militar.NOVAES, escala_id: escalaId, servico_id: servico.JES!.id, turno_id: turnoB, data: dia(10), guarnicao_id: null, funcao_id: null, origem: 'manual' });
    expect(((await (await escalados(cota.id, dia(10))).json()) as EscaladosNoDia).nomes).toEqual(['2º SGT NOVAES']);
  });

  it('o dia de outro mês é 400, a data mal escrita é 400, a cota que não existe é 404 e quem não pode ver as cotas é 403', async () => {
    const cota = await criarCota(10);
    const fora = await escalados(cota.id, `${anterior}-10`);
    expect(fora.status).toBe(400);
    expect((await fora.json()).erro).toBe('O dia precisa ser do mês da cota.');
    expect((await escalados(cota.id, '10/01/2027')).status).toBe(400);
    expect((await api.pedir('escalante', 'GET', `/api/cotas/${cota.id}/escalados`)).status).toBe(400);
    expect((await escalados('00000000-0000-4000-8000-000000000999', dia(10))).status).toBe(404);
    expect((await escalados(cota.id, dia(10), 'semPapel')).status).toBe(403);
  });
});

describe('o tráfego da leitura de quem está escalado', () => {
  it('lê duas consultas, qualquer que seja o número de dias e de escalados (uma por assunto, nunca uma por militar nem por dia)', async () => {
    await criarCota(10);
    const consultas = async (datas: string[]) => (await noPedido(() => escaladosNosDiasDaCota(api.banco, api.ids.secao, servico.JES!.id, datas))).medida.consultas;
    await alocar('NOVAES', 'JES', dia(10));
    const com1 = await consultas([dia(10)]);
    for (const nome of ['PEIXOTO', 'SOARES', 'TAVARES', 'LIMA']) await alocar(nome, 'JES', dia(10));
    for (const [i, nome] of ['PEIXOTO', 'SOARES', 'TAVARES'].entries()) await alocar(nome, 'JES', dia(11 + i));
    const comMuitos = await consultas([dia(10), dia(11), dia(12), dia(13), dia(14)]);
    expect(comMuitos).toBe(com1);
    expect(comMuitos).toBeLessThanOrEqual(2);
  });

  it('o PUT com vários dias novos sem cota confere todos de uma vez e recusa o primeiro, em ordem de data, que tem gente', async () => {
    const cota = await criarCota(10);
    await alocar('PEIXOTO', 'JES', dia(14));
    await alocar('NOVAES', 'JES', dia(18));
    const r = await trocarDias(cota.id, [dia(20), dia(18), dia(14), dia(9)].map(semCota));
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ data: dia(14), erro: expect.stringContaining('3º SGT PEIXOTO') });
    expect((await lista()).find((c) => c.id === cota.id)!.dias).toEqual([]);
  });
});

describe('a cota de quantidade 0 e as metas', () => {
  it('sem sobra, a cota não aceita meta: 400 com a frase da quantidade 0; o dia sem cota passa', async () => {
    const cota = await criarCota(0);
    const r = await trocarDias(cota.id, [{ data: dia(10), minimo: 1, maximo: null }]);
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('A cota não aceita reservas: a quantidade é 0 e não veio sobra do mês anterior.');
    expect((await trocarDias(cota.id, [semCota(dia(10))])).status).toBe(200);
  });

  it('com sobra de 6, as metas vão até 6 (o disponível), e a cota continua com a quantidade 0 e a sobra à vista', async () => {
    // o mês anterior com cota de 6 e ninguém escalado deixa 6 para este
    await criarCota(6, anterior);
    const cota = await criarCota(0);
    expect(cota).toMatchObject({ quantidade: 0, disponivel: 6, sobra: { quantidade: 6, mes: anterior } });
    const seis = await trocarDias(cota.id, [{ data: dia(10), minimo: 3, maximo: null }, { data: dia(11), minimo: 3, maximo: null }]);
    expect(seis.status).toBe(200);
    const sete = await trocarDias(cota.id, [{ data: dia(10), minimo: 4, maximo: null }, { data: dia(11), minimo: 3, maximo: null }]);
    expect(sete.status).toBe(400);
    expect((await sete.json()).erro).toBe('A soma das reservas dos dias passa da cota do mês (com a sobra).');
  });

  it('a cota de 0 sem sobra recusa escalar ("esgotada"), e o dia sem cota dela recusa pela frase do dia', async () => {
    await criarCota(0);
    const escalar = (nome: string, data: string) => api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[nome], data, turnoId: servico.JES!.turno, guarnicaoId: null, funcaoId: null });
    const r = await escalar('NOVAES', dia(10));
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(`A cota de JES em ${mesPorExtenso(mes)} acabou. Para escalar mais, aumente a cota na tela Cotas.`);
  });

  it('baixar a quantidade para 0 com metas e sem sobra é 400 com a frase da soma das metas', async () => {
    const cota = await criarCota(5);
    expect((await trocarDias(cota.id, [{ data: dia(10), minimo: 3, maximo: null }])).status).toBe(200);
    const r = await api.pedir('escalante', 'PATCH', `/api/cotas/${cota.id}`, { quantidade: 0 });
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toBe('A soma das reservas dos dias passa da cota do mês (com a sobra).');
    // sem metas, baixar para 0 passa
    expect((await trocarDias(cota.id, [])).status).toBe(200);
    expect(((await (await api.pedir('escalante', 'PATCH', `/api/cotas/${cota.id}`, { quantidade: 0 })).json()) as Cota).quantidade).toBe(0);
  });
});
