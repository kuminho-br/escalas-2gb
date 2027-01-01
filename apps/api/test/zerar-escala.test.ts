import type { EscalaDoMes, PreviaDoZerar } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.182, Tarefa 3: o "Zerar escala". Cenário fictício (D7): a seção com a escala Ordinário (o Pronto A e B), o Expediente sem escala, um PJES e uma diária, e quatro militares da Alfa. Hoje é 28/12/2026 (o mês que se zera
// é janeiro de 2027, ainda por começar; o relógio só anda poucos dias, para a sessão do teste não vencer). O que a pré-escala pôs tem `origem = 'pre_escala'`; o que foi lançado à mão, `manual`.
fixarHoje('2026-12-28');
const MES = '2027-01';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
let api: ApiDeTeste;
let escala: string;
let dosOficiais: string;
let servico: Record<string, string> = {};
let turno: Record<string, string> = {};
let guarnicao: string;
let funcaoId: string;
const militar: Record<string, string> = {};
const rota = (id = escala) => `/api/escalas/${id}/mes/${MES}/zerar`;
const secao = () => `/api/unidades/${api.ids.secao}`;

async function criarMilitar(nome: string, antiguidade: number) {
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(7600 + Object.keys(militar).length).padStart(4, '0')}-${Object.keys(militar).length % 10}`, posto_grad_id: posto, nome_guerra: nome, antiguidade, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: await equipePadrao(api.banco, 'Alfa'), jornada: 'pronto', desde: '2026-10-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
const alocar = (nome: string, s: string, t: string, data: string, o: { origem?: string; escalaId?: string | null; guarnicao?: string | null; funcao?: string | null } = {}) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: o.escalaId === undefined ? escala : o.escalaId, unidade_id: api.ids.secao, servico_id: servico[s], turno_id: turno[t], data, origem: o.origem ?? 'manual', modelo_id: o.guarnicao ?? null, funcao_id: o.funcao ?? null,
  });
const total = async (sql: string, params: unknown[] = []) => (await api.banco.query<{ n: number }>(`select count(*)::int as n from (${sql}) x`, params)).rows[0]!.n;
const doMes = (extra = '') => `select a.id from alocacao a where a.unidade_id = '${api.ids.secao}' and a.data >= '${MES}-01'::date and a.data < '2027-02-01'::date ${extra}`;
const ler = async (id = escala, quem: 'escalante' | 'semPapel' = 'escalante') => api.pedir(quem, 'GET', rota(id));
const zerar = (id = escala, quem: 'escalante' | 'semPapel' = 'escalante') => api.pedir(quem, 'POST', rota(id));
const hoje = (data: string) => vi.setSystemTime(new Date(`${data}T15:00:00Z`));
/** Um instante exato (UTC): Recife está 3 horas atrás, e é aí que o dia de lá e o dia de UTC diferem. */
const agora = (instante: string) => vi.setSystemTime(new Date(instante));

beforeAll(async () => {
  api = await montarApi();
  funcaoId = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  const novoServico = async (chave: string, nome: string, tipo: string, extra: object = {}) => {
    servico[chave] = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B', ...extra });
  };
  await novoServico('pronto', 'Pronto', 'ordinario');
  await novoServico('exp', 'Expediente', 'ordinario', { sem_escala: true });
  // o PJES e a diária fazem parte da escala (o banco só aceita a alocação de serviço que é dela); o Expediente não tem escala
  await novoServico('pjes', 'JES', 'pjes');
  await novoServico('diaria', 'Diária', 'diaria');
  for (const [chave, s, letra, inicio, fim] of [['A', 'pronto', 'A', '08:00', '20:00'], ['B', 'pronto', 'B', '20:00', '08:00'], ['exp', 'exp', 'A', '08:00', '16:00'], ['pjes', 'pjes', 'A', '08:00', '20:00'], ['diaria', 'diaria', 'A', '08:00', '16:00']] as const) {
    turno[chave] = await inserir(api.banco, 'turno', { servico_id: servico[s], letra, inicio, fim });
  }
  guarnicao = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: api.ids.secao, nome: 'ABT' });
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.pronto, servico.pjes, servico.diaria] })).status).toBe(200);
  dosOficiais = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Oficiais', titulo: 'Oficiais', militares_doc: 'todos', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
  for (const [i, n] of ['ALFA1', 'ALFA2', 'ALFA3', 'ALFA4'].entries()) await criarMilitar(n, i + 1);
}, 120000);
afterAll(async () => {
  await api.fechar();
});

/** O mês do cenário: o que a pré-escala pôs (3 no Pronto, 1 deles numa função e com um acúmulo; 2 no expediente), as remoções e o que foi lançado à mão. */
async function montarMes() {
  const ids: Record<string, string> = {};
  ids.p1 = await alocar('ALFA1', 'pronto', 'A', dia(1), { origem: 'pre_escala' });
  ids.p2 = await alocar('ALFA2', 'pronto', 'A', dia(1), { origem: 'pre_escala', guarnicao, funcao: funcaoId });
  ids.p3 = await alocar('ALFA3', 'pronto', 'B', dia(1), { origem: 'pre_escala' });
  await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: ids.p2, modelo_id: guarnicao, funcao_id: funcaoId });
  ids.e1 = await alocar('ALFA1', 'exp', 'exp', dia(4), { origem: 'pre_escala', escalaId: null });
  ids.e2 = await alocar('ALFA2', 'exp', 'exp', dia(4), { origem: 'pre_escala', escalaId: null });
  // o que fica: o Pronto à mão (Escolher militar), o PJES, a diária e uma troca
  ids.m1 = await alocar('ALFA4', 'pronto', 'A', dia(2), { origem: 'manual' });
  ids.j1 = await alocar('ALFA1', 'pjes', 'pjes', dia(9), { origem: 'manual' });
  ids.d1 = await alocar('ALFA2', 'diaria', 'diaria', dia(10), { origem: 'manual' });
  ids.d2 = await alocar('ALFA3', 'diaria', 'diaria', dia(11), { origem: 'manual' });
  // as remoções do mês: do Pronto (da escala) e do expediente (sem escala) saem; a do PJES fica
  const remocao = (nome: string, s: string, t: string, data: string, escalaId: string | null) => inserir(api.banco, 'remocao', { militar_id: militar[nome], escala_id: escalaId, unidade_id: api.ids.secao, servico_id: servico[s], turno_id: turno[t], data });
  ids.r1 = await remocao('ALFA4', 'pronto', 'B', dia(3), escala);
  ids.r2 = await remocao('ALFA4', 'exp', 'exp', dia(5), null);
  ids.r3 = await remocao('ALFA3', 'pjes', 'pjes', dia(6), null);
  return ids;
}
const limpar = async () => {
  await api.banco.query('delete from remocao where unidade_id = $1', [api.ids.secao]);
  await api.banco.query('delete from alocacao where unidade_id = $1', [api.ids.secao]);
  await api.banco.query('delete from escala_estado where escala_id = $1', [escala]);
};

describe('o que o Zerar apaga e o que fica', () => {
  it('a prévia conta o que sai (o Pronto da pré-escala, inclusive o que está numa função, e o expediente), as remoções e o que fica por tipo', async () => {
    await montarMes();
    try {
      const r = await ler();
      expect(r.status).toBe(200);
      expect((await r.json()) as PreviaDoZerar).toEqual({ pode: true, motivo: null, saem: 5, remocoes: 2, expedienteFica: false, ficam: { total: 4, pjes: 1, diarias: 2, trocas: 1 } });
    } finally {
      await limpar();
    }
  });

  it('zerar apaga as alocações pre_escala do mês, inclusive as que estão numa função, e o expediente da pré-escala, com os acúmulos; o que foi lançado à mão fica (Review Focus 1)', async () => {
    const ids = await montarMes();
    try {
      const r = await zerar();
      expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
      expect(((await r.json()) as { sairam: number; escala: EscalaDoMes }).sairam).toBe(5);
      expect(await total(doMes("and a.origem = 'pre_escala'"))).toBe(0);
      expect(await total('select 1 from alocacao_acumulo where alocacao_id = $1', [ids.p2])).toBe(0);
      // ficam: o Pronto à mão, o PJES e as diárias
      expect((await api.banco.query<{ id: string }>(doMes())).rows.map((x) => x.id).sort()).toEqual([ids.m1, ids.j1, ids.d1, ids.d2].sort());
    } finally {
      await limpar();
    }
  });

  it('zerar apaga as remoções do mês dos serviços da escala e do expediente, e deixa as de outro serviço', async () => {
    const ids = await montarMes();
    try {
      expect((await zerar()).status).toBe(200);
      expect((await api.banco.query<{ id: string }>('select id from remocao where unidade_id = $1', [api.ids.secao])).rows.map((x) => x.id)).toEqual([ids.r3]);
    } finally {
      await limpar();
    }
  });

  it('a alocação de uma permuta vigente fica, mesmo sendo da pré-escala, e conta em "ficam" (decisão E)', async () => {
    const ids = await montarMes();
    await api.banco.transacao(async (tx) => {
      const p = await inserir(tx, 'permuta', { mes: `${MES}-01`, unidade_id: api.ids.secao, numero: 71, ano: 2027, motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: ids.p1, militar_original_id: militar.ALFA4, militar_novo_id: militar.ALFA1, data: dia(1), servico_id: servico.pronto, turno_id: turno.A });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: ids.m1, militar_original_id: militar.ALFA1, militar_novo_id: militar.ALFA4, data: dia(2), servico_id: servico.pronto, turno_id: turno.A });
    });
    try {
      expect((await (await ler()).json()) as PreviaDoZerar).toMatchObject({ saem: 4, ficam: { total: 5, trocas: 2 } });
      expect((await zerar()).status).toBe(200);
      expect(await total('select 1 from alocacao where id = $1', [ids.p1])).toBe(1);
    } finally {
      // a permuta se apaga inteira, na mesma transação (o banco confere os dois itens no fim dela)
      await api.banco.transacao(async (tx) => {
        await tx.query('delete from permuta_item');
        await tx.query('delete from permuta');
      });
      await limpar();
    }
  });
});

describe('o expediente é de todas as escalas da unidade (6.182.1)', () => {
  /** Uma segunda escala de pré-escala da unidade, com o Pronto dela; `comPreEscala` põe nela um serviço da pré-escala no mês. */
  async function outraEscala(comPreEscala: boolean) {
    const id = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Extra' })).json()).id as string;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds: [servico.pronto] })).status).toBe(200);
    const alocacaoDela = comPreEscala ? await alocar('ALFA4', 'pronto', 'B', dia(8), { origem: 'pre_escala', escalaId: id }) : null;
    return { id, alocacaoDela };
  }
  const apagar = async (id: string) => {
    await limpar();
    await api.banco.query('delete from escala_servico where escala_id = $1', [id]);
    await api.banco.query('delete from escala where id = $1', [id]);
  };

  it('com outra escala de pré-escala na unidade, o Zerar deixa o expediente e as remoções dele, e diz por quê', async () => {
    const ids = await montarMes();
    const outra = await outraEscala(true);
    try {
      // sai só o Pronto desta escala (3) e a remoção dele; o expediente (2) e a remoção dele ficam, e a outra escala não é tocada
      expect((await (await ler()).json()) as PreviaDoZerar).toEqual({ pode: true, motivo: null, saem: 3, remocoes: 1, expedienteFica: true, ficam: { total: 4, pjes: 1, diarias: 2, trocas: 1 } });
      const r = await zerar();
      expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
      expect(((await r.json()) as { sairam: number }).sairam).toBe(3);
      const resto = (await api.banco.query<{ id: string }>(doMes("and a.origem = 'pre_escala'"))).rows.map((x) => x.id).sort();
      expect(resto).toEqual([ids.e1, ids.e2, outra.alocacaoDela!].sort());
      expect((await api.banco.query<{ id: string }>('select id from remocao where unidade_id = $1', [api.ids.secao])).rows.map((x) => x.id).sort()).toEqual([ids.r2, ids.r3].sort());
    } finally {
      await apagar(outra.id);
    }
  });

  it('sozinha, a escala leva o expediente: a outra escala da unidade ainda sem pré-escala no mês não o segura', async () => {
    const ids = await montarMes();
    const outra = await outraEscala(false);
    try {
      expect((await (await ler()).json()) as PreviaDoZerar).toMatchObject({ saem: 5, remocoes: 2, expedienteFica: false });
      expect((await zerar()).status).toBe(200);
      expect(await total('select 1 from alocacao where id = any($1::uuid[])', [[ids.e1, ids.e2]])).toBe(0);
      expect(await total('select 1 from remocao where id = $1', [ids.r2])).toBe(0);
    } finally {
      await apagar(outra.id);
    }
  });

  it('sem expediente da pré-escala no mês, a prévia não diz que o expediente fica', async () => {
    await alocar('ALFA1', 'pronto', 'A', dia(1), { origem: 'pre_escala' });
    const outra = await outraEscala(true);
    try {
      expect((await (await ler()).json()) as PreviaDoZerar).toMatchObject({ saem: 1, expedienteFica: false });
    } finally {
      await apagar(outra.id);
    }
  });
});

describe('as condições do Zerar', () => {
  it('fora do rascunho: 409 com "Só dá para zerar em rascunho. Esta escala já tem prévia."', async () => {
    await montarMes();
    await api.banco.query("insert into escala_estado (escala_id, unidade_id, mes, estado) values ($1, $2, $3::date, 'previa')", [escala, api.ids.secao, `${MES}-01`]);
    try {
      expect(await (await ler()).json()).toMatchObject({ pode: false, motivo: 'Só dá para zerar em rascunho. Esta escala já tem prévia.' });
      const r = await zerar();
      expect(r.status).toBe(409);
      expect(((await r.json()) as { erro: string }).erro).toBe('Só dá para zerar em rascunho. Esta escala já tem prévia.');
      expect(await total(doMes("and a.origem = 'pre_escala'"))).toBe(5);
    } finally {
      await limpar();
    }
  });

  it('no dia 1 do mês: 409 com "Só dá para zerar antes de o mês começar."; no último dia do mês anterior, passa (Review Focus 5)', async () => {
    await montarMes();
    try {
      hoje('2027-01-01');
      expect(await (await ler()).json()).toMatchObject({ pode: false, motivo: 'Só dá para zerar antes de o mês começar.' });
      const r = await zerar();
      expect(r.status).toBe(409);
      expect(((await r.json()) as { erro: string }).erro).toBe('Só dá para zerar antes de o mês começar.');
      // 00:30 do dia 1 em Recife já é o mês começado (03:30 em UTC)
      agora('2027-01-01T03:30:00Z');
      expect(await (await ler()).json()).toMatchObject({ pode: false, motivo: 'Só dá para zerar antes de o mês começar.' });
      expect((await zerar()).status).toBe(409);
      // 23:30 do último dia do mês anterior em Recife já é dia 1 em UTC (02:30), e ainda passa
      agora('2027-01-01T02:30:00Z');
      expect(await (await ler()).json()).toMatchObject({ pode: true });
      expect((await zerar()).status).toBe(200);
    } finally {
      hoje('2026-12-28');
      await limpar();
    }
  });

  it('sem nada da pré-escala: 409 com "Nada para zerar: a pré-escala ainda não foi gerada neste mês."', async () => {
    await alocar('ALFA4', 'pronto', 'A', dia(2), { origem: 'manual' });
    try {
      expect(await (await ler()).json()).toMatchObject({ pode: false, motivo: 'Nada para zerar: a pré-escala ainda não foi gerada neste mês.', saem: 0 });
      const r = await zerar();
      expect(r.status).toBe(409);
      expect(((await r.json()) as { erro: string }).erro).toBe('Nada para zerar: a pré-escala ainda não foi gerada neste mês.');
    } finally {
      await limpar();
    }
  });

  it('quem só consulta recebe 403, e a escala dos oficiais, 409', async () => {
    expect((await ler(escala, 'semPapel')).status).toBe(403);
    expect((await zerar(escala, 'semPapel')).status).toBe(403);
    expect((await ler(dosOficiais)).status).toBe(409);
    expect((await zerar(dosOficiais)).status).toBe(409);
    expect((await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/2027-13/zerar`)).status).toBe(400);
  });
});

describe('a Escala do mês diz o que os botões precisam', () => {
  it('traz preEscala com gerados e se dá para zerar (com o motivo quando não); a escala dos oficiais não a traz', async () => {
    const lerMes = async (id = escala) => (await (await api.pedir('escalante', 'GET', `/api/escalas/${id}/mes/${MES}`)).json()) as EscalaDoMes;
    expect((await lerMes()).preEscala).toEqual({ gerados: 0, zerar: { pode: false, motivo: 'Nada para zerar: a pré-escala ainda não foi gerada neste mês.' } });
    await montarMes();
    try {
      expect((await lerMes()).preEscala).toEqual({ gerados: 5, zerar: { pode: true } });
      hoje('2027-01-01');
      expect((await lerMes()).preEscala).toEqual({ gerados: 5, zerar: { pode: false, motivo: 'Só dá para zerar antes de o mês começar.' } });
      expect(await lerMes(dosOficiais)).not.toHaveProperty('preEscala');
    } finally {
      hoje('2026-12-28');
      await limpar();
    }
  });
});
