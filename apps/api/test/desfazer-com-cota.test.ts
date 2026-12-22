import { mesPorExtenso, type Cota } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.81, Tarefa 1: o "Desfazer" que põe um serviço de volta confere a cota (antes passava dela: 11 de 10). Cenário fictício (D7): uma seção com JES (PJES) e Pronto
// (ordinário) numa escala só, o modelo ABT vinculado à faixa 08h–20h, e três militares voluntários PJES. Tudo no mês seguinte, para não cair no passado.
let api: ApiDeTeste;
let escalaId: string;
let abt: string;
let funcao: string;
const servico: Record<string, { id: string; turno: string }> = {};
const militar: Record<string, string> = {};
const secao = () => `/api/unidades/${api.ids.secao}`;
const proximoMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
};
const mes = proximoMes(hojeRecife().slice(0, 7));
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
// 6.147 (item 84): uma frase para cada motivo da cota, dizendo o que fazer
const MES_POR_EXTENSO = mesPorExtenso(mes);
const ddmm = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
const FRASES = {
  sem_cota: `Não dá para desfazer: não há cota de JES em ${MES_POR_EXTENSO}. Cadastre a cota na tela Cotas.`,
  esgotada: `Não dá para desfazer: a cota de JES em ${MES_POR_EXTENSO} acabou. Aumente a cota na tela Cotas.`,
  maximo_do_dia: (data: string) => `Não dá para desfazer: JES já tem o máximo da cota em ${ddmm(data)}. Aumente o máximo desse dia na tela Cotas.`,
  reservada: 'Não dá para desfazer: o que resta da cota de JES está guardado para as reservas dos dias. Aumente a cota na tela Cotas.',
  // 6.296: o dia marcado "sem cota" depois da remoção
  sem_cota_no_dia: (data: string) => `Não dá para desfazer: JES está sem cota em ${ddmm(data)}.`,
};

const alocar = (nome: string, servicoNome: string, data: string, guarnicaoId: string | null = null) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]!.turno, data,
    guarnicao_id: guarnicaoId, funcao_id: guarnicaoId ? funcao : null, origem: 'manual',
  });
const criarCota = async (quantidade: number): Promise<Cota & { id: string }> => {
  const r = await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId: servico.JES!.id, quantidade, prioridade: 1 });
  expect(r.status).toBe(201);
  return r.json();
};
const remover = async (alocacaoId: string): Promise<string> => {
  const r = await api.pedir('escalante', 'DELETE', `/api/alocacoes/${alocacaoId}`);
  expect(r.status).toBe(200);
  return ((await r.json()) as { remocaoId: string }).remocaoId;
};
const desfazerRemocao = (remocaoId: string) => api.pedir('escalante', 'POST', `/api/remocoes/${remocaoId}/desfazer`);
const alocacoesDe = async (nome: string, data: string) => (await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [militar[nome], data])).rows.length;
const remocoesDe = async (nome: string, data: string) => (await api.banco.query('select 1 from remocao where militar_id = $1 and data = $2::date', [militar[nome], data])).rows.length;

beforeAll(async () => {
  api = await montarApi();
  funcao = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  for (const [nome, tipo] of [['Pronto', 'ordinario'], ['JES', 'pjes']] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
    // o Pronto começa uma hora antes do JES: bate com ele sem ser o mesmo horário (o mesmo horário é "já escalado", e não choque)
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: nome === 'Pronto' ? '07:00' : '08:00', fim: nome === 'Pronto' ? '19:00' : '20:00' }) };
  }
  escalaId = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id] })).status).toBe(200);
  const modelo = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: mes, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: funcao, minimo: 1, maximo: 5, cnhExigida: null }] },
  });
  abt = ((await modelo.json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  for (const [i, nome] of ['ALFA', 'BRAVO', 'CHARLIE'].entries()) {
    militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${850 + i}-${i}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
    await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  }
});
beforeEach(async () => {
  // cada teste parte de um mês sem nada escalado, removido nem cadastrado de cota
  await api.banco.query('delete from alocacao where escala_id = $1', [escalaId]);
  await api.banco.query('delete from remocao where escala_id = $1', [escalaId]);
  await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
  await api.banco.query('delete from meta_dia where unidade_id = $1', [api.ids.secao]);
});
afterAll(async () => {
  await api.fechar();
});

describe('o "Desfazer" da remoção confere a cota', () => {
  it('remover e desfazer com a cota livre volta o serviço', async () => {
    await criarCota(2);
    const remocaoId = await remover(await alocar('ALFA', 'JES', dia(5)));
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    const r = await desfazerRemocao(remocaoId);
    expect(r.status).toBe(200);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(1);
    expect(await remocoesDe('ALFA', dia(5))).toBe(0);
  });

  it('remover, outro militar ocupa a cota, desfazer é recusado com "Não dá para desfazer: a cota de JES em dezembro de 2026 acabou. Aumente a cota na tela Cotas." (mês por extenso)', async () => {
    await criarCota(1);
    const remocaoId = await remover(await alocar('ALFA', 'JES', dia(5)));
    await alocar('BRAVO', 'JES', dia(6));
    const r = await desfazerRemocao(remocaoId);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(FRASES.esgotada);
    // nada mudou: o militar continua fora, e a remoção continua lá para quem aumentar a cota e tentar de novo
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    expect(await remocoesDe('ALFA', dia(5))).toBe(1);
  });

  it('o dia com máximo também recusa o Desfazer', async () => {
    const cota = await criarCota(5);
    expect((await api.pedir('escalante', 'PUT', `/api/cotas/${cota.id}/dias`, { dias: [{ data: dia(5), minimo: 1, maximo: 1 }] })).status).toBe(200);
    const remocaoId = await remover(await alocar('ALFA', 'JES', dia(5)));
    await alocar('BRAVO', 'JES', dia(5));
    const r = await desfazerRemocao(remocaoId);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(FRASES.maximo_do_dia(dia(5)));
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
  });

  it('o dia marcado sem cota depois da remoção também recusa o Desfazer, com a frase do dia sem cota', async () => {
    const cota = await criarCota(5);
    const remocaoId = await remover(await alocar('ALFA', 'JES', dia(5)));
    expect((await api.pedir('escalante', 'PUT', `/api/cotas/${cota.id}/dias`, { dias: [{ data: dia(5), minimo: 0, maximo: 0 }] })).status).toBe(200);
    const r = await desfazerRemocao(remocaoId);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(FRASES.sem_cota_no_dia(dia(5)));
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    expect(await remocoesDe('ALFA', dia(5))).toBe(1);
  });

  it('ordinário: desfazer não confere cota', async () => {
    // o Pronto não tem cota cadastrada, e o Desfazer funciona como antes
    const remocaoId = await remover(await alocar('ALFA', 'Pronto', dia(5)));
    const r = await desfazerRemocao(remocaoId);
    expect(r.status).toBe(200);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(1);
  });
});

describe('o "Desfazer" da resolução de choque confere a cota', () => {
  it('tirar o JES de lá para escalar o Pronto e desfazer, com a cota do JES ocupada por outro, é recusado e nada muda', async () => {
    await criarCota(1);
    const jes = await alocar('ALFA', 'JES', dia(5));
    // o Pronto bate com o JES: o escalante pede "tirar de lá e escalar aqui"
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar.ALFA, data: dia(5), turnoId: servico.Pronto!.turno, guarnicaoId: null, funcaoId: null, resolverChoque: { alocacaoId: jes } });
    expect(r.status).toBe(201);
    const feito = (await r.json()) as { desfazer: unknown };
    await alocar('BRAVO', 'JES', dia(6));
    const d = await api.pedir('escalante', 'POST', '/api/resolucoes/desfazer', feito.desfazer);
    expect(d.status).toBe(409);
    expect((await d.json()).erro).toBe(FRASES.esgotada);
    // nada mudou: o Pronto continua, e o JES continua fora
    const servicosDe = (await api.banco.query<{ servico_id: string }>('select servico_id from alocacao where militar_id = $1 and data = $2::date', [militar.ALFA, dia(5)])).rows.map((x) => x.servico_id);
    expect(servicosDe).toEqual([servico.Pronto!.id]);
  });
});

describe('o "Desfazer" da desativação confere a cota', () => {
  const gravarDia = (data: string) => api.pedir('escalante', 'PUT', `${secao()}/meta-do-dia/${data}`, { guarnicoes: [abt] });
  const desativar = (data: string) => api.pedir('escalante', 'POST', `${secao()}/meta-do-dia/${data}/desativar`, { guarnicaoId: abt });
  const desfazer = (data: string, corpo: unknown) => api.pedir('escalante', 'POST', `${secao()}/meta-do-dia/${data}/desfazer-desativacao`, corpo);

  it('desfazer a desativação com a cota livre devolve o militar à guarnição', async () => {
    await criarCota(2);
    expect((await gravarDia(dia(5))).status).toBe(200);
    await alocar('ALFA', 'JES', dia(5), abt);
    const c = (await (await desativar(dia(5))).json()) as { desfazer: { alocacoes: unknown[] } };
    expect(c.desfazer.alocacoes).toHaveLength(1);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    const r = await desfazer(dia(5), c.desfazer);
    expect(r.status).toBe(200);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(1);
  });

  it('desativação com dois militares e cota para um só: o Desfazer recusa e não volta nenhum dos dois', async () => {
    await criarCota(2);
    expect((await gravarDia(dia(5))).status).toBe(200);
    await alocar('ALFA', 'JES', dia(5), abt);
    await alocar('BRAVO', 'JES', dia(5), abt);
    const c = (await (await desativar(dia(5))).json()) as { desfazer: { alocacoes: unknown[] } };
    expect(c.desfazer.alocacoes).toHaveLength(2);
    // enquanto isso, outro militar ocupou uma das duas vagas da cota
    await alocar('CHARLIE', 'JES', dia(6));
    const r = await desfazer(dia(5), c.desfazer);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(FRASES.esgotada);
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    expect(await alocacoesDe('BRAVO', dia(5))).toBe(0);
    expect((await (await api.pedir('escalante', 'GET', `${secao()}/meta-do-dia/${dia(5)}`)).json()).guarnicoes).toEqual([]);
  });

  it('desfazer a desativação de uma guarnição que passaria da cota é recusado', async () => {
    await criarCota(1);
    expect((await gravarDia(dia(5))).status).toBe(200);
    await alocar('ALFA', 'JES', dia(5), abt);
    const c = (await (await desativar(dia(5))).json()) as { desfazer: { alocacoes: unknown[] } };
    expect(c.desfazer.alocacoes).toHaveLength(1);
    // enquanto isso, outro militar ocupou a cota inteira
    await alocar('BRAVO', 'JES', dia(6));
    const r = await desfazer(dia(5), c.desfazer);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(FRASES.esgotada);
    // nada voltou: nem o militar, nem a guarnição na meta do dia
    expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    expect((await (await api.pedir('escalante', 'GET', `${secao()}/meta-do-dia/${dia(5)}`)).json()).guarnicoes).toEqual([]);
  });
});

// 6.147 (item 84): uma frase para cada motivo da cota, pela Grade (a remoção) e pelo Efetivo por dia (a desativação da guarnição)
describe('o "Desfazer" diz o motivo da cota e o que fazer (item 84)', () => {
  const dias = (cotaId: string, lista: { data: string; minimo: number; maximo: number | null }[]) => api.pedir('escalante', 'PUT', `/api/cotas/${cotaId}/dias`, { dias: lista });
  type Motivo = 'sem_cota' | 'esgotada' | 'maximo_do_dia' | 'reservada';
  const frase = (m: Motivo) => (m === 'maximo_do_dia' ? FRASES.maximo_do_dia(dia(5)) : FRASES[m]);

  /** A cota e o que mais está lançado para que, depois de o serviço de ALFA em dia 5 sair, o Desfazer dele passe da cota pelo motivo pedido; `aposSair` roda depois de o serviço sair. */
  async function prepararCota(motivo: Motivo): Promise<() => Promise<void>> {
    if (motivo === 'sem_cota') {
      await criarCota(2);
      return async () => void (await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]));
    }
    if (motivo === 'esgotada') {
      await criarCota(1);
      return async () => void (await alocar('BRAVO', 'JES', dia(6)));
    }
    if (motivo === 'maximo_do_dia') {
      const cota = await criarCota(5);
      expect((await dias(cota.id, [{ data: dia(5), minimo: 1, maximo: 1 }])).status).toBe(200);
      return async () => void (await alocar('BRAVO', 'JES', dia(5)));
    }
    // reservada: cota de 3, o dia 10 reserva 2, e outro militar ocupa uma: sobra só o reservado
    const cota = await criarCota(3);
    expect((await dias(cota.id, [{ data: dia(10), minimo: 2, maximo: null }])).status).toBe(200);
    return async () => void (await alocar('BRAVO', 'JES', dia(6)));
  }

  for (const motivo of ['sem_cota', 'esgotada', 'maximo_do_dia', 'reservada'] as const) {
    it(`pela Grade (a remoção): ${motivo}`, async () => {
      const aposSair = await prepararCota(motivo);
      const remocaoId = await remover(await alocar('ALFA', 'JES', dia(5)));
      await aposSair();
      const r = await desfazerRemocao(remocaoId);
      expect(r.status).toBe(409);
      expect((await r.json()).erro).toBe(frase(motivo));
      expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    });

    it(`pelo Efetivo por dia (a desativação da guarnição): ${motivo}`, async () => {
      const aposSair = await prepararCota(motivo);
      expect((await api.pedir('escalante', 'PUT', `${secao()}/meta-do-dia/${dia(5)}`, { guarnicoes: [abt] })).status).toBe(200);
      await alocar('ALFA', 'JES', dia(5), abt);
      const c = (await (await api.pedir('escalante', 'POST', `${secao()}/meta-do-dia/${dia(5)}/desativar`, { guarnicaoId: abt })).json()) as { desfazer: unknown };
      await aposSair();
      const r = await api.pedir('escalante', 'POST', `${secao()}/meta-do-dia/${dia(5)}/desfazer-desativacao`, c.desfazer);
      expect(r.status).toBe(409);
      expect((await r.json()).erro).toBe(frase(motivo));
      expect(await alocacoesDe('ALFA', dia(5))).toBe(0);
    });
  }
});

