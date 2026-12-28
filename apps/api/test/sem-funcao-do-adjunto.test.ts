import type { PadroesDoMes } from 'contratos';
import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { planejarPreEscala } from '../src/escala/pre-escala.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.312 (item 270 da VALIDAÇÃO): sai a "Função do adjunto de dia". A vaga do adjunto é uma vaga como as outras: a pré-escala não a ocupa sozinha, escalar à mão não avisa de quem é mais antigo,
// as Funções padrão aceitam reserva e acúmulo nela e não sugerem o mais antigo. Cenário fictício (D7): a seção com o ciclo de 4 equipes, o Pronto A (08h–20h) e B (20h–08h), a GD (Graduado de dia 1–1,
// função da unidade de cima) e a ABT (Combatente 1–2); o PJES "Operação" com cota. Alfa: CB LIMA (o mais antigo), SD ROCHA e SD DIAS.
let api: ApiDeTeste;
let escala: string;
let pronto: string;
let operacao: { id: string; turno: string };
let gd: string;
let abt: string;
let graduado: string;
let combatente: string;
const equipe: Record<string, string> = {};
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const mes2 = somarMeses(mes, 1);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const A = { inicio: '08:00', fim: '20:00' };
const B = { inicio: '20:00', fim: '08:00' };
const rota = (m = mes) => `/api/escalas/${escala}/mes/${m}/funcoes-padrao`;
type Vaga = { guarnicaoId: string; funcaoId: string };

let seq = 0;
async function criarMilitar(nome: string, o: { posto: string; antiguidade: number }) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [o.posto])).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(8200 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, antiguidade: o.antiguidade, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: equipe.Alfa, jornada: 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
const ler = async (m = mes): Promise<PadroesDoMes> => {
  const r = await api.pedir('escalante', 'GET', rota(m));
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  return r.json();
};
const gravar = (padroes: (Vaga & { militarId: string; acumulos?: Vaga[]; reservaId?: string | null })[]) => api.pedir('escalante', 'PUT', rota(), { padroes });
const militares = (p: PadroesDoMes) => p.equipes.flatMap((e) => e.militares);
async function limpar() {
  await api.banco.query('delete from funcao_padrao where escala_id = $1', [escala]);
  await api.banco.query('delete from funcao_padrao_mes where escala_id = $1', [escala]);
}

beforeAll(async () => {
  api = await montarApi();
  for (const nome of ['Alfa', 'Bravo', 'Charlie', 'Delta']) equipe[nome] = await equipePadrao(api.banco, nome);
  graduado = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Graduado de dia' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  pronto = ((await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string }).id;
  await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'A', ...A });
  await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'B', ...B });
  const pjes = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Operação', tipo: 'pjes', cor: '#2F8F5B', tira_do_expediente: true });
  operacao = { id: pjes, turno: await inserir(api.banco, 'turno', { servico_id: pjes, letra: 'A', inicio: '10:00', fim: '18:00' }) };
  const guarnicao = async (nome: string, prioridade: number, composicao: unknown[]) =>
    (await (await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade, ativa: true, composicao } })).json()).id as string;
  gd = await guarnicao('GD', 1, [{ funcaoId: graduado, minimo: 1, maximo: 1, cnhExigida: null }]);
  abt = await guarnicao('ABT', 2, [{ funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }]);
  escala = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pronto, operacao.id] })).status).toBe(200);
  const vinculos = [{ guarnicaoId: gd, ...A }, { guarnicaoId: gd, ...B }, { guarnicaoId: abt, ...A }, { guarnicaoId: abt, ...B }];
  for (const m of [atual, mes, mes2]) expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${m}`, { itens: vinculos })).status).toBe(200);
  expect((await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId: operacao.id, quantidade: 50, prioridade: 1 })).status).toBe(201);
  await criarMilitar('LIMA', { posto: 'CB', antiguidade: 9 });
  await criarMilitar('ROCHA', { posto: 'SD', antiguidade: 1 });
  await criarMilitar('DIAS', { posto: 'SD', antiguidade: 2 });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('sem a função do adjunto de dia (6.312)', () => {
  it('preEscalaNaoPoeOAdjunto: com a guarnição que tem a função de graduado de dia, a pré-escala não ocupa a vaga sozinha, e a prévia não traz o adjunto', async () => {
    const { previa, novas, atualizar } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    const doPronto = novas.filter((n) => n.servicoId === pronto);
    expect(doPronto.length).toBeGreaterThan(0);
    // ninguém entra na guarnição nem na função: todos no turno, sem função
    expect(doPronto.every((n) => n.guarnicaoId === null && n.funcaoId === null)).toBe(true);
    expect(novas.some((n) => n.funcaoId === graduado)).toBe(false);
    expect(atualizar).toEqual([]);
    for (const campo of ['adjuntos', 'funcaoDoAdjunto', 'adjuntoTrocado']) expect(campo in previa, campo).toBe(false);
    expect(previa.avisos.filter((a) => /adjunto|graduado de dia/i.test(a))).toEqual([]);
  });

  it('escalarAMaoNaoAvisaDoAdjunto: escalar uma praça mais antiga que o graduado do dia não traz aviso, e a alocação é gravada', async () => {
    // o SD ROCHA é o graduado de dia no dia 3 (Pronto A, na GD); o CB LIMA é mais antigo e vai ao PJES do mesmo dia
    await inserir(api.banco, 'alocacao', { militar_id: militar.ROCHA, escala_id: escala, servico_id: pronto, turno_id: (await api.banco.query<{ id: string }>("select t.id from turno t where t.servico_id = $1 and t.letra = 'A'", [pronto])).rows[0]!.id, data: dia(3), origem: 'manual', guarnicao_id: gd, funcao_id: graduado });
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes`, { militarId: militar.LIMA, data: dia(3), turnoId: operacao.turno, guarnicaoId: null, funcaoId: null });
    expect(r.status, await r.clone().text()).toBe(201);
    const corpo = (await r.json()) as { aviso?: string; alocacaoId?: string };
    expect(corpo.alocacaoId).toBeTruthy();
    expect('aviso' in corpo).toBe(false);
  });

  it('funcaoDoAdjuntoAceitaReservaEAcumulo: nas Funções padrão, a função do graduado de dia aceita reserva e acúmulo, e a leitura devolve os dois', async () => {
    try {
      const acumulos = [{ guarnicaoId: abt, funcaoId: combatente }];
      const r = await gravar([{ militarId: militar.LIMA!, guarnicaoId: gd, funcaoId: graduado, acumulos, reservaId: militar.ROCHA! }]);
      expect(r.status, await r.clone().text()).toBe(200);
      const p = await ler();
      expect(militares(p).find((m) => m.nomeGuerra === 'LIMA')!.padrao).toEqual({ guarnicaoId: gd, funcaoId: graduado, acumulos, reservaId: militar.ROCHA });
      expect('funcaoDoAdjuntoId' in p).toBe(false);
    } finally {
      await limpar();
    }
  });

  it('semSugestaoDoMaisAntigo: sem padrão gravado e sem mês anterior, ninguém vem na vaga do adjunto', async () => {
    const p = await ler();
    expect(p.origem).toBe('primeiro');
    expect(militares(p).every((m) => m.padrao === null)).toBe(true);
    expect(militares(p).some((m) => 'sugestao' in m)).toBe(false);
  });

  it('padraoSalvoContinua: o padrão já gravado na vaga do graduado de dia continua ao ler, e o mês seguinte o copia', async () => {
    try {
      expect((await gravar([{ militarId: militar.DIAS!, guarnicaoId: gd, funcaoId: graduado }])).status).toBe(200);
      const p = await ler();
      expect(p.origem).toBe('gravado');
      expect(militares(p).find((m) => m.nomeGuerra === 'DIAS')!.padrao).toEqual({ guarnicaoId: gd, funcaoId: graduado, acumulos: [], reservaId: null });
      const seguinte = await ler(mes2);
      expect(seguinte.origem).toBe('copiado');
      expect(militares(seguinte).find((m) => m.nomeGuerra === 'DIAS')!.padrao).toEqual({ guarnicaoId: gd, funcaoId: graduado, acumulos: [], reservaId: null });
      // quem não tinha padrão segue sem ele: o mais antigo não é posto no lugar de ninguém
      expect(militares(seguinte).filter((m) => m.nomeGuerra !== 'DIAS').every((m) => m.padrao === null)).toBe(true);
    } finally {
      await limpar();
    }
  });

  it('rotaSaiu: a rota da função do adjunto não existe mais (404 no GET e no PUT)', async () => {
    expect((await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/funcao-do-adjunto`)).status).toBe(404);
    expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.gb}/funcao-do-adjunto`, { funcaoAdjuntoId: graduado })).status).toBe(404);
  });
});
