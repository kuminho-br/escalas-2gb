import type { GradeDoMes, PainelDoDia } from 'contratos';
import { MSG_SO_ADM, MSG_SO_PRONTO } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { avaliarCandidatos, MSG_EXTERNO_SO_EM_OPERACOES, motivoDeFora } from '../src/escala/elegibilidade.ts';
import { montarPainelDoDia } from '../src/grade/dia.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.265 (RN-174): a jornada do militar contra a marca "Quem tira" do serviço, e não contra o nome. Cenário fictício (D7), dezembro de 2026: a escala Ordinário com Pronto, Saldo e um "Plantão Fictício"
// (todos ordinários, 08–20), o Expediente sem escala, e quatro militares: um do Pronto, um do Adm, um que passa do Pronto ao Adm no dia 16 e um externo.
fixarHoje();

let api: ApiDeTeste;
let escala: string;
const servico: Record<string, { id: string; a: string }> = {};
const militar: Record<string, string> = {};
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const FAIXA = { inicio: '08:00', fim: '20:00' };

async function criarServico(nome: string, quemTira: 'pronto' | 'adm' | 'ambas', extra: Record<string, unknown> = {}) {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo: 'ordinario', cor: '#2F8F5B', quem_tira: quemTira, ...extra });
  servico[nome] = { id, a: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: FAIXA.inicio, fim: FAIXA.fim }) };
}
const motivo = (nome: string, data: string, servicoNome: string) =>
  motivoDeFora(api.banco, { escalaId: escala, unidadeId: api.ids.secao, data, ...FAIXA, guarnicaoId: null, funcaoId: null, militarId: militar[nome]!, turnoId: servico[servicoNome]!.a });
const alocar = (nome: string, servicoNome: string, data: string, comEscala = true) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: comEscala ? escala : null, unidade_id: api.ids.secao, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]!.a, data, origem: 'manual' });
const marcar = (servicoNome: string, quemTira: string) => api.banco.query('update servico set quem_tira = $2 where id = $1', [servico[servicoNome]!.id, quemTira]);

beforeAll(async () => {
  api = await montarApi();
  await criarServico('Pronto', 'pronto');
  await criarServico('Saldo', 'adm');
  await criarServico('Plantão Fictício', 'ambas');
  await criarServico('Expediente', 'adm', { sem_escala: true });
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.Saldo!.id, servico['Plantão Fictício']!.id] })).status).toBe(200);
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const ativa = await situacaoDoMilitar(api.banco, 'Ativa');
  let seq = 0;
  const criar = async (nome: string, periodos: { unidade?: string; jornada: 'pronto' | 'adm'; desde: string; ate?: string }[]) => {
    seq++;
    militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(1700 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, de_teste: true });
    for (const p of periodos) await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: p.unidade ?? api.ids.secao, jornada: p.jornada, desde: p.desde, ate: p.ate ?? null, situacao_id: ativa });
  };
  await criar('DOPRONTO', [{ jornada: 'pronto', desde: '2026-11-01' }]);
  await criar('DOADM', [{ jornada: 'adm', desde: '2026-11-01' }]);
  await criar('MUDA', [{ jornada: 'pronto', desde: '2026-11-01', ate: dia(15) }, { jornada: 'adm', desde: dia(16) }]);
  const outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  await criar('EXTERNO', [{ unidade: outraSecao, jornada: 'pronto', desde: '2026-11-01' }]);
  await api.banco.query('insert into vinculo_externo (militar_id, unidade_id, desde) values ($1, $2, $3::date)', [militar.EXTERNO, api.ids.secao, '2026-11-01']);
});
afterAll(async () => {
  await api.fechar();
});

describe('a escolha do militar lê a marca do serviço', () => {
  it('um serviço novo "do Adm" recusa o militar do Pronto com a frase; "as duas" aceita os dois', async () => {
    await marcar('Plantão Fictício', 'adm');
    expect(await motivo('DOPRONTO', dia(8), 'Plantão Fictício')).toBe(MSG_SO_ADM);
    expect(await motivo('DOADM', dia(8), 'Plantão Fictício')).toBeNull();
    await marcar('Plantão Fictício', 'ambas');
    expect(await motivo('DOPRONTO', dia(8), 'Plantão Fictício')).toBeNull();
    expect(await motivo('DOADM', dia(8), 'Plantão Fictício')).toBeNull();
    await marcar('Plantão Fictício', 'pronto');
    expect(await motivo('DOADM', dia(8), 'Plantão Fictício')).toBe(MSG_SO_PRONTO);
    expect(await motivo('DOPRONTO', dia(8), 'Plantão Fictício')).toBeNull();
    await marcar('Plantão Fictício', 'ambas');
  });

  it('o Saldo (do Adm) recusa o militar do Pronto, e o Pronto recusa o do Adm', async () => {
    expect(await motivo('DOPRONTO', dia(8), 'Saldo')).toBe(MSG_SO_ADM);
    expect(await motivo('DOADM', dia(8), 'Saldo')).toBeNull();
    expect(await motivo('DOADM', dia(8), 'Pronto')).toBe(MSG_SO_PRONTO);
  });

  it('o nome não decide: um serviço de outro nome, marcado "do Adm", recusa o Pronto, e o Saldo marcado "as duas" aceita', async () => {
    await marcar('Saldo', 'ambas');
    expect(await motivo('DOPRONTO', dia(8), 'Saldo')).toBeNull();
    await marcar('Saldo', 'adm');
  });

  it('o externo no ordinário continua com a frase do externo, e não com a da jornada', async () => {
    await marcar('Plantão Fictício', 'adm');
    expect(await motivo('EXTERNO', dia(8), 'Plantão Fictício')).toBe(MSG_EXTERNO_SO_EM_OPERACOES);
    await marcar('Plantão Fictício', 'ambas');
  });

  it('quem muda de jornada no dia 16 vale pela jornada do dia da vaga', async () => {
    expect(await motivo('MUDA', dia(10), 'Saldo')).toBe(MSG_SO_ADM);
    expect(await motivo('MUDA', dia(20), 'Saldo')).toBeNull();
    expect(await motivo('MUDA', dia(10), 'Pronto')).toBeNull();
    expect(await motivo('MUDA', dia(20), 'Pronto')).toBe(MSG_SO_PRONTO);
  });

  it('a lista de "Escolher militar" traz o militar da outra jornada fora, com o motivo', async () => {
    const r = await avaliarCandidatos(api.banco, { escalaId: escala, unidadeId: api.ids.secao, data: dia(8), ...FAIXA, guarnicaoId: null, funcaoId: null });
    const doPronto = r.aptos.find((a) => a.nomeGuerra === 'DOPRONTO')!;
    expect(doPronto.servicos.map((s) => s.nome).sort()).toEqual(['Plantão Fictício', 'Pronto']);
    const doAdm = r.aptos.find((a) => a.nomeGuerra === 'DOADM')!;
    expect(doAdm.servicos.map((s) => s.nome).sort()).toEqual(['Plantão Fictício', 'Saldo']);
  });
});

describe('a gravação e o fechamento da escala', () => {
  it('escalar o militar do Pronto num serviço "do Adm" é 409 com a frase, e nada é gravado; o do Adm grava', async () => {
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes`, { militarId: militar.DOPRONTO, data: dia(9), turnoId: servico.Saldo!.a, guarnicaoId: null, funcaoId: null });
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe(MSG_SO_ADM);
    expect(Number((await api.banco.query<{ n: string }>('select count(*) as n from alocacao where militar_id = $1 and data = $2::date', [militar.DOPRONTO, dia(9)])).rows[0]!.n)).toBe(0);
    const ok = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes`, { militarId: militar.DOADM, data: dia(9), turnoId: servico.Saldo!.a, guarnicaoId: null, funcaoId: null });
    expect(ok.status).toBe(201);
  });

  it('o Expediente lançado sem escala para o militar do Pronto é recusado com a frase do Adm', async () => {
    const r = await api.pedir('escalante', 'POST', `${secao()}/alocacoes-sem-escala`, { militarId: militar.DOPRONTO, data: dia(11), turnoId: servico.Expediente!.a });
    expect(r.status).toBe(409);
    expect(((await r.json()) as { erro: string }).erro).toBe(MSG_SO_ADM);
    const doAdm = await api.pedir('escalante', 'POST', `${secao()}/alocacoes-sem-escala`, { militarId: militar.DOADM, data: dia(11), turnoId: servico.Expediente!.a });
    expect(doAdm.status).toBe(201);
  });

  it('fechar a escala com uma alocação que viola a regra não é recusado, e a alocação continua lá', async () => {
    // o dado antigo (lançado antes da marca): o do Pronto já está num serviço "do Adm"
    await alocar('DOPRONTO', 'Saldo', dia(12));
    expect((await api.pedir('gestorGb', 'POST', `/api/escalas/${escala}/mes/${MES}/publicar`)).status).toBe(200);
    expect(Number((await api.banco.query<{ n: string }>('select count(*) as n from alocacao where militar_id = $1 and data = $2::date', [militar.DOPRONTO, dia(12)])).rows[0]!.n)).toBe(1);
  });
});

describe('a Grade e o painel do dia marcam pela marca', () => {
  const grade = async () => (await (await api.pedir('escalante', 'GET', `${secao()}/grade/${MES}`)).json()) as GradeDoMes;
  const linhaDe = (g: GradeDoMes, nome: string) => g.grupos.flatMap((x) => x.linhas).find((l) => l.militarId === militar[nome])!;

  it('a Grade marca o dia 10 de quem muda de jornada no dia 16 e não o dia 20, num serviço "do Adm"', async () => {
    await alocar('MUDA', 'Saldo', dia(10));
    await alocar('MUDA', 'Saldo', dia(20));
    const linhas = (await grade()).grupos.flatMap((x) => x.linhas).filter((l) => l.militarId === militar.MUDA);
    const marcados = linhas.flatMap((l) => l.choques);
    expect(marcados).toContain(dia(10));
    expect(marcados).not.toContain(dia(20));
  });

  it('a Grade marca também o militar do Pronto no serviço "do Adm" e o do Adm no "do Pronto"; o do Adm no Saldo não', async () => {
    await alocar('DOADM', 'Pronto', dia(22));
    await alocar('DOADM', 'Saldo', dia(23));
    const g = await grade();
    expect(linhaDe(g, 'DOPRONTO').choques).toContain(dia(12));
    expect(linhaDe(g, 'DOADM').choques).toContain(dia(22));
    expect(linhaDe(g, 'DOADM').choques).not.toContain(dia(23));
  });

  it('o painel do dia mostra a frase da regra, e as opções do militar do Pronto não trazem o Saldo nem o serviço "do Adm"', async () => {
    const p = (await montarPainelDoDia(api.banco, api.ids.secao, militar.DOPRONTO!, dia(12))) as PainelDoDia;
    expect(p.choques).toContain(MSG_SO_ADM);
    await marcar('Plantão Fictício', 'adm');
    try {
      const livre = (await montarPainelDoDia(api.banco, api.ids.secao, militar.DOPRONTO!, dia(14))) as PainelDoDia;
      const nomes = [...new Set(livre.opcoes.flatMap((o) => o.servicos.map((s) => s.nome)))].sort();
      expect(nomes).toEqual(['Pronto']);
      const doAdm = (await montarPainelDoDia(api.banco, api.ids.secao, militar.DOADM!, dia(14))) as PainelDoDia;
      expect([...new Set(doAdm.opcoes.flatMap((o) => o.servicos.map((s) => s.nome)))].sort()).toEqual(['Expediente', 'Plantão Fictício', 'Saldo']);
    } finally {
      await marcar('Plantão Fictício', 'ambas');
    }
  });
});
