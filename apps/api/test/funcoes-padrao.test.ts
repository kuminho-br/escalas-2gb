import type { PadroesDoMes } from 'contratos';
import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';
import { gravarPadroes } from '../src/escala/funcoes-padrao.ts';

// 6.182, Tarefa 1: as funções padrão do mês (migração 0098). Cenário fictício (D7): a seção com o ciclo de 4 equipes, Pronto A (08h–20h) e B (20h–08h), a GD (Graduado de dia 1–1, a função da unidade de cima, que é
// a do adjunto de dia) e a ABT (Motorista 1–1 CNH D e Combatente 2–3) nas duas faixas, e a SALV (Combatente 1–2) só na faixa A. Alfa: CB LIMA (o mais antigo), SD ROCHA (CNH B) e SD DIAS (sem CNH). Bravo: CB SOUZA e SD TAVARES (CNH D).
let api: ApiDeTeste;
let escala: string;
let dosOficiais: string;
let pronto: string;
let gd: string;
let abt: string;
let salv: string;
let outra: string;
let graduado: string;
let combatente: string;
let motorista: string;
const equipe: Record<string, string> = {};
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const dia = (m: string, n: number) => `${m}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const A = { inicio: '08:00', fim: '20:00' };
const B = { inicio: '20:00', fim: '08:00' };
const rota = (id = escala, m = mes) => `/api/escalas/${id}/mes/${m}/funcoes-padrao`;

let seq = 0;
async function criarMilitar(nome: string, o: { posto: string; equipe: string; antiguidade: number; cnh?: string[] }) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [o.posto])).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', {
    matricula: `10${String(7200 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, motorista: (o.cnh ?? []).length > 0, cnh: o.cnh ?? [], voluntario_pjes: false, antiguidade: o.antiguidade, de_teste: true,
  });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: equipe[o.equipe], jornada: 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
const ler = async (m = mes, id = escala, quem: 'escalante' | 'semPapel' = 'escalante'): Promise<PadroesDoMes> => {
  const r = await api.pedir(quem, 'GET', rota(id, m));
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
  return r.json();
};
type Vaga = { guarnicaoId: string; funcaoId: string };
const gravar = (padroes: (Vaga & { militarId: string; acumulos?: Vaga[]; reservaId?: string | null })[], m = mes, id = escala, quem: 'escalante' | 'semPapel' = 'escalante') => api.pedir(quem, 'PUT', rota(id, m), { padroes });
const daEquipe = (p: PadroesDoMes, nome: string) => p.equipes.find((e) => e.nome === nome)!.militares;
/** O que o teste gravou sai no fim: os padrões e a marca do mês salvo (6.182.1), para não mudar os outros. */
async function limpar() {
  await api.banco.query('delete from funcao_padrao where escala_id = $1', [escala]);
  await api.banco.query('delete from funcao_padrao_mes where escala_id = $1', [escala]);
}
const resumo = (p: PadroesDoMes, nome: string) => daEquipe(p, nome).map((x) => [x.nomeGuerra, x.padrao ? `${x.padrao.guarnicaoId === gd ? 'GD' : x.padrao.guarnicaoId === abt ? 'ABT' : '?'}` : null, x.sugestao]);
/** O afastamento é do teste: sai no fim, para não mudar os outros (a restrição do banco impede dois que se sobrepõem). */
async function comAfastamento(nome: string, inicio: string, fim: string, tipo: string, teste: () => Promise<void>) {
  const tipoId = (await api.banco.query<{ id: string }>('select id from tipo_afastamento where nome = $1', [tipo])).rows[0]!.id;
  const af = await inserir(api.banco, 'afastamento', { militar_id: militar[nome], tipo_afastamento_id: tipoId, inicio, fim });
  try {
    await teste();
  } finally {
    await api.banco.query('delete from afastamento where id = $1', [af]);
  }
}

beforeAll(async () => {
  api = await montarApi();
  for (const nome of ['Alfa', 'Bravo', 'Charlie', 'Delta']) equipe[nome] = await equipePadrao(api.banco, nome);
  graduado = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Graduado de dia' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  pronto = ((await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string }).id;
  await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'A', ...A });
  await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'B', ...B });
  const guarnicao = async (nome: string, prioridade: number, composicao: unknown[]) =>
    (await (await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade, ativa: true, composicao } })).json()).id as string;
  gd = await guarnicao('GD', 1, [{ funcaoId: graduado, minimo: 1, maximo: 1, cnhExigida: null }]);
  abt = await guarnicao('ABT', 2, [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }, { funcaoId: combatente, minimo: 2, maximo: 3, cnhExigida: null }]);
  salv = await guarnicao('SALV', 3, [{ funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }]);
  outra = await guarnicao('Fora da escala', 4, [{ funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }]);
  const nova = async (nome: string, vinculos: unknown[]) => {
    const id = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome })).json()).id as string;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${id}/servicos`, { servicoIds: [pronto] })).status).toBe(200);
    for (const m of [atual, mes]) expect((await api.pedir('escalante', 'PUT', `/api/escalas/${id}/vinculos/${m}`, { itens: vinculos })).status).toBe(200);
    return id;
  };
  escala = await nova('Ordinário', [{ guarnicaoId: gd, ...A }, { guarnicaoId: gd, ...B }, { guarnicaoId: abt, ...A }, { guarnicaoId: abt, ...B }, { guarnicaoId: salv, ...A }]);
  dosOficiais = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Oficiais', titulo: 'Oficiais', militares_doc: 'todos', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
  expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.gb}/funcao-do-adjunto`, { funcaoAdjuntoId: graduado })).status).toBe(200);
  await criarMilitar('LIMA', { posto: 'CB', equipe: 'Alfa', antiguidade: 9 });
  await criarMilitar('ROCHA', { posto: 'SD', equipe: 'Alfa', antiguidade: 1, cnh: ['B'] });
  await criarMilitar('DIAS', { posto: 'SD', equipe: 'Alfa', antiguidade: 2 });
  await criarMilitar('SOUZA', { posto: 'CB', equipe: 'Bravo', antiguidade: 8 });
  await criarMilitar('TAVARES', { posto: 'SD', equipe: 'Bravo', antiguidade: 3, cnh: ['D'] });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('os padrões de um mês sem padrões gravados nem mês anterior', () => {
  it('origem primeiro: todos sem padrão, fora a sugestão do adjunto de cada equipe (o mais antigo, com o selo)', async () => {
    const p = await ler();
    expect(p).toMatchObject({ mes, origem: 'primeiro', copiadoDe: null });
    // as equipes na ordem do ciclo; os militares do mais antigo ao mais moderno (o posto, depois a antiguidade)
    // (a Charlie e a Delta, sem militar do Pronto, não entram)
    expect(p.equipes.map((e) => e.nome)).toEqual(['Alfa', 'Bravo']);
    expect(daEquipe(p, 'Alfa').map((x) => x.nomeGuerra)).toEqual(['LIMA', 'ROCHA', 'DIAS']);
    expect(resumo(p, 'Alfa')).toEqual([['LIMA', 'GD', true], ['ROCHA', null, false], ['DIAS', null, false]]);
    expect(resumo(p, 'Bravo')).toEqual([['SOUZA', 'GD', true], ['TAVARES', null, false]]);
    expect(daEquipe(p, 'Alfa')[0]).toMatchObject({ posto: 'CB', matricula: expect.any(String), cnh: [], motorista: false, afastamento: null, padrao: { guarnicaoId: gd, funcaoId: graduado }, avisoCnh: null });
  });

  it('a sugestão pula quem está afastado no dia 1, e a linha dele traz o afastamento', async () => {
    await comAfastamento('LIMA', dia(mes, 1), dia(mes, 15), 'Férias', async () => {
      const p = await ler();
      expect(resumo(p, 'Alfa')).toEqual([['LIMA', null, false], ['ROCHA', 'GD', true], ['DIAS', null, false]]);
      const [m, n] = [Number(mes.slice(5)), 15];
      expect(daEquipe(p, 'Alfa')[0]!.afastamento).toBe(`férias de 1 a ${n}/${m}`);
    });
    // afastado só depois do dia 1: continua sendo o sugerido, e o afastamento aparece na linha
    await comAfastamento('LIMA', dia(mes, 5), dia(mes, 8), 'Curso', async () => {
      const p = await ler();
      expect(resumo(p, 'Alfa')[0]).toEqual(['LIMA', 'GD', true]);
      expect(daEquipe(p, 'Alfa')[0]!.afastamento).toBe(`curso de 5 a 8/${Number(mes.slice(5))}`);
    });
  });

  it('a guarnição que só existe numa faixa traz só aquele turno; a das duas, os dois; a função traz o máximo e a CNH', async () => {
    const p = await ler();
    expect(p.guarnicoes.map((g) => [g.nome, g.turnos])).toEqual([['GD', ['A', 'B']], ['ABT', ['A', 'B']], ['SALV', ['A']]]);
    expect(p.guarnicoes.find((g) => g.nome === 'ABT')!.funcoes).toEqual([
      { funcaoId: motorista, funcao: 'Motorista', minimo: 1, maximo: 1, cnhExigida: 'D' },
      { funcaoId: combatente, funcao: 'Combatente', minimo: 2, maximo: 3, cnhExigida: null },
    ]);
    // a guarnição de fora da escala não entra
    expect(p.guarnicoes.some((g) => g.guarnicaoId === outra)).toBe(false);
  });
});

describe('o afastado o mês inteiro (6.192)', () => {
  it('só quando os afastamentos cobrem todos os dias do mês, mesmo em dois períodos', async () => {
    const ultimo = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).getUTCDate();
    const doLima = async () => daEquipe(await ler(), 'Alfa')[0]!.afastadoOMesInteiro;
    await comAfastamento('LIMA', dia(mes, 1), dia(mes, 15), 'Férias', async () => {
      expect(await doLima()).toBe(false);
      await comAfastamento('LIMA', dia(mes, 16), dia(mes, ultimo), 'Curso', async () => {
        expect(await doLima()).toBe(true);
      });
    });
  });
});

describe('o PUT grava o mês inteiro', () => {
  it('o GET devolve origem gravado, sem sugestão; o segundo PUT substitui o primeiro (não acrescenta)', async () => {
    expect((await gravar([{ militarId: militar.LIMA!, guarnicaoId: abt, funcaoId: combatente }, { militarId: militar.ROCHA!, guarnicaoId: gd, funcaoId: graduado }])).status).toBe(200);
    const p = await ler();
    expect(p).toMatchObject({ origem: 'gravado', copiadoDe: null });
    // gravado: nada de sugestão, nem para quem ficou sem padrão (o DIAS) e nem para o mais antigo de cada equipe
    expect(resumo(p, 'Alfa')).toEqual([['LIMA', 'ABT', false], ['ROCHA', 'GD', false], ['DIAS', null, false]]);
    expect(resumo(p, 'Bravo')).toEqual([['SOUZA', null, false], ['TAVARES', null, false]]);
    expect((await gravar([{ militarId: militar.DIAS!, guarnicaoId: abt, funcaoId: combatente }])).status).toBe(200);
    const q = await ler();
    expect(resumo(q, 'Alfa')).toEqual([['LIMA', null, false], ['ROCHA', null, false], ['DIAS', 'ABT', false]]);
    // lista vazia vale e apaga as linhas do mês; o mês fica gravado, vazio (6.182.1: a marca do mês salvo)
    expect((await gravar([])).status).toBe(200);
    expect((await api.banco.query('select 1 from funcao_padrao where escala_id = $1', [escala])).rows).toEqual([]);
    expect(await ler()).toMatchObject({ origem: 'gravado', copiadoDe: null });
    await limpar();
  });

  it('recusa, com 400 por militar, a guarnição que não é do Pronto da escala e a função que não é da guarnição', async () => {
    const r = await gravar([{ militarId: militar.LIMA!, guarnicaoId: outra, funcaoId: combatente }, { militarId: militar.ROCHA!, guarnicaoId: gd, funcaoId: combatente }, { militarId: militar.DIAS!, guarnicaoId: abt, funcaoId: combatente }]);
    expect(r.status).toBe(400);
    const corpo = (await r.json()) as { erro: string; campos: Record<string, string> };
    expect(Object.keys(corpo.campos).sort()).toEqual([militar.LIMA!, militar.ROCHA!].sort());
    // nada foi gravado (a transação é uma só)
    expect((await api.banco.query('select 1 from funcao_padrao where escala_id = $1', [escala])).rows).toEqual([]);
    // militar que não é do Pronto da escala também
    const fora = await api.pedir('escalante', 'PUT', rota(), { padroes: [{ militarId: '00000000-0000-4000-8000-000000000000', guarnicaoId: gd, funcaoId: graduado }] });
    expect(fora.status).toBe(400);
  });
});

describe('o mês copiado do anterior', () => {
  it('sem padrões gravados no mês, copia o anterior, com copiadoDe e a sugestão refeita; só o que muda vale ao salvar', async () => {
    expect((await gravar([{ militarId: militar.LIMA!, guarnicaoId: gd, funcaoId: graduado }, { militarId: militar.ROCHA!, guarnicaoId: abt, funcaoId: combatente }, { militarId: militar.DIAS!, guarnicaoId: abt, funcaoId: combatente }], atual)).status).toBe(200);
    try {
      const p = await ler();
      expect(p).toMatchObject({ origem: 'copiado', copiadoDe: atual });
      // o LIMA tinha o adjunto copiado: sai, e a sugestão do mês novo entra (ele de novo, o mais antigo); os outros ficam como estavam
      expect(resumo(p, 'Alfa')).toEqual([['LIMA', 'GD', true], ['ROCHA', 'ABT', false], ['DIAS', 'ABT', false]]);
      // a Bravo não tinha nada: só a sugestão
      expect(resumo(p, 'Bravo')).toEqual([['SOUZA', 'GD', true], ['TAVARES', null, false]]);
      // ler não grava: o mês continua sem linhas
      expect((await api.banco.query('select 1 from funcao_padrao where escala_id = $1 and mes = $2::date', [escala, `${mes}-01`])).rows).toEqual([]);
      // quem tinha o adjunto copiado e está afastado no dia 1 fica sem padrão, e a sugestão vai para o seguinte não afastado
      await comAfastamento('LIMA', dia(mes, 1), dia(mes, 3), 'Férias', async () => {
        const q = await ler();
        expect(resumo(q, 'Alfa')).toEqual([['LIMA', null, false], ['ROCHA', 'GD', true], ['DIAS', 'ABT', false]]);
      });
    } finally {
      await limpar();
    }
  });
});

describe('o mês copiado do anterior', () => {
  it('o mês anterior sem padrões gravados (ninguém abriu e salvou): copia do último mês que tem, e a cópia não se perde mês a mês (revisão final)', async () => {
    expect((await gravar([{ militarId: militar.ROCHA!, guarnicaoId: abt, funcaoId: combatente }], atual)).status).toBe(200);
    try {
      // `mes` (o seguinte ao atual) não tem nada gravado; o mês depois dele copia do atual, e não cai em "primeiro"
      const dois = somarMeses(mes, 1);
      const p = await ler(dois);
      expect(p).toMatchObject({ origem: 'copiado', copiadoDe: atual });
      expect(resumo(p, 'Alfa').find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', 'ABT', false]);
      // um mês anterior a todos os gravados não copia de um mês de depois
      expect(await ler(somarMeses(atual, -1))).toMatchObject({ origem: 'primeiro', copiadoDe: null });
    } finally {
      await limpar();
    }
  });
});

describe('o mês salvo vazio (6.182.1)', () => {
  const umPadrao = (nome: string) => ({ militarId: militar[nome]!, guarnicaoId: abt, funcaoId: combatente, acumulos: [], reservaId: null });

  it('esvaziar todos os padrões de um mês copiado e salvar fica gravado: o GET volta gravado e vazio, e o mês seguinte copia o vazio', async () => {
    expect((await gravar([umPadrao('ROCHA')], atual)).status).toBe(200);
    try {
      expect(await ler()).toMatchObject({ origem: 'copiado', copiadoDe: atual });
      expect((await gravar([])).status).toBe(200);
      const p = await ler();
      expect(p).toMatchObject({ origem: 'gravado', copiadoDe: null });
      // gravado e vazio: ninguém tem padrão, nem a sugestão do adjunto
      expect(resumo(p, 'Alfa')).toEqual([['LIMA', null, false], ['ROCHA', null, false], ['DIAS', null, false]]);
      expect((await api.banco.query('select 1 from funcao_padrao where escala_id = $1 and mes = $2::date', [escala, `${mes}-01`])).rows).toEqual([]);
      // o mês seguinte copia o vazio: "Copiado de" este mês, sem o padrão do ROCHA (que só o mês atual tem), e só a sugestão do adjunto
      const q = await ler(somarMeses(mes, 1));
      expect(q).toMatchObject({ origem: 'copiado', copiadoDe: mes });
      expect(resumo(q, 'Alfa')).toEqual([['LIMA', 'GD', true], ['ROCHA', null, false], ['DIAS', null, false]]);
    } finally {
      await limpar();
    }
  });

  it('a cópia vem do último mês com marca, e não do último mês com linhas', async () => {
    expect((await gravar([umPadrao('ROCHA')], atual)).status).toBe(200);
    expect((await gravar([], mes)).status).toBe(200);
    try {
      const q = await ler(somarMeses(mes, 1));
      expect(q).toMatchObject({ origem: 'copiado', copiadoDe: mes });
      expect(resumo(q, 'Alfa').find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', null, false]);
    } finally {
      await limpar();
    }
  });

  it('o PUT grava a marca do mês, com quem salvou, e regrava sem duplicar', async () => {
    expect((await gravar([umPadrao('ROCHA')])).status).toBe(200);
    expect((await gravar([umPadrao('DIAS')])).status).toBe(200);
    try {
      const marcas = (await api.banco.query<{ salvo_por: string }>('select salvo_por from funcao_padrao_mes where escala_id = $1 and unidade_id = $2 and mes = $3::date', [escala, api.ids.secao, `${mes}-01`])).rows;
      expect(marcas).toEqual([{ salvo_por: api.usuarios.escalante }]);
    } finally {
      await limpar();
    }
  });

  it('dois PUTs ao mesmo tempo não dão erro, e o mês fica com um dos dois', async () => {
    try {
      const respostas = await Promise.all([gravar([umPadrao('ROCHA')]), gravar([umPadrao('DIAS')])]);
      expect(respostas.map((r) => r.status)).toEqual([200, 200]);
      const linhas = (await api.banco.query('select militar_id from funcao_padrao where escala_id = $1 and mes = $2::date', [escala, `${mes}-01`])).rows;
      expect(linhas).toHaveLength(1);
      expect((await api.banco.query('select 1 from funcao_padrao_mes where escala_id = $1 and mes = $2::date', [escala, `${mes}-01`])).rows).toHaveLength(1);
    } finally {
      await limpar();
    }
  });

  it('o PUT pega a trava de escala, unidade e mês antes de mexer no mês (o banco de teste não corre em paralelo: a trava só se prova pelo comando)', async () => {
    try {
      const comandos: { sql: string; parametros: unknown[] | undefined }[] = [];
      await api.banco.transacao(async (tx) => {
        const espiao = {
          query: <T,>(sql: string, parametros?: unknown[]) => {
            comandos.push({ sql, parametros });
            return tx.query<T>(sql, parametros);
          },
          exec: (sql: string) => tx.exec(sql),
        };
        await gravarPadroes(espiao, api.usuarios.escalante, escala, api.ids.secao, mes, { padroes: [umPadrao('ROCHA')] });
      });
      const trava = comandos.findIndex((c) => c.sql.includes('pg_advisory_xact_lock'));
      const primeiraEscrita = comandos.findIndex((c) => /^\s*(delete|insert)/i.test(c.sql));
      expect(trava).toBeGreaterThanOrEqual(0);
      expect(trava).toBeLessThan(primeiraEscrita);
      expect(String(comandos[trava]!.parametros?.[0])).toContain(escala);
      expect(String(comandos[trava]!.parametros?.[0])).toContain(api.ids.secao);
      expect(String(comandos[trava]!.parametros?.[0])).toContain(mes);
    } finally {
      await limpar();
    }
  });
});

describe('o aviso de CNH', () => {
  it('vem quando o padrão pede uma CNH que o militar não tem (com o que ele tem, ou "não tem CNH"), e some quando ele a tem', async () => {
    expect((await gravar([
      { militarId: militar.ROCHA!, guarnicaoId: abt, funcaoId: motorista }, { militarId: militar.DIAS!, guarnicaoId: abt, funcaoId: motorista }, { militarId: militar.TAVARES!, guarnicaoId: abt, funcaoId: motorista },
    ])).status).toBe(200);
    try {
      const p = await ler();
      expect(daEquipe(p, 'Alfa').find((x) => x.nomeGuerra === 'ROCHA')!.avisoCnh).toBe('Pede CNH D; no cadastro ele tem B. Entra sem função até você trocar.');
      expect(daEquipe(p, 'Alfa').find((x) => x.nomeGuerra === 'DIAS')!.avisoCnh).toBe('Pede CNH D; no cadastro ele não tem CNH. Entra sem função até você trocar.');
      expect(daEquipe(p, 'Bravo').find((x) => x.nomeGuerra === 'TAVARES')!.avisoCnh).toBeNull();
    } finally {
      await limpar();
    }
  });
});

describe('a guarnição do padrão que saiu da escala (6.182.1)', () => {
  const TEXTO = 'A guarnição do padrão (Fora da escala) não está mais nesta escala. Ele fica sem padrão até você trocar.';
  /** Grava direto no banco o que o PUT recusaria: o padrão de uma guarnição que já não é do Pronto da escala (ela saiu depois de o padrão ser salvo). */
  async function gravarForaDaEscala(m: string, nome: string) {
    await api.banco.query('insert into funcao_padrao (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id) values ($1, $2, $3::date, $4, $5, $6)', [escala, api.ids.secao, `${m}-01`, militar[nome], outra, combatente]);
    await api.banco.query('insert into funcao_padrao_mes (escala_id, unidade_id, mes) values ($1, $2, $3::date) on conflict do nothing', [escala, api.ids.secao, `${m}-01`]);
  }

  it('o militar volta sem padrão, com o aviso da guarnição que saiu; os outros não trazem aviso', async () => {
    await gravarForaDaEscala(mes, 'ROCHA');
    try {
      const p = await ler();
      const rocha = daEquipe(p, 'Alfa').find((x) => x.nomeGuerra === 'ROCHA')!;
      expect(rocha).toMatchObject({ padrao: null, avisoGuarnicao: TEXTO });
      expect(p.equipes.flatMap((e) => e.militares).filter((x) => x.avisoGuarnicao).map((x) => x.nomeGuerra)).toEqual(['ROCHA']);
    } finally {
      await limpar();
    }
  });

  it('no mês copiado o aviso também vem; e quem ganhou outro padrão (a sugestão do adjunto) não traz o aviso', async () => {
    await gravarForaDaEscala(atual, 'ROCHA');
    await gravarForaDaEscala(atual, 'LIMA');
    try {
      const p = await ler();
      expect(p.origem).toBe('copiado');
      // o ROCHA segue sem padrão, com o aviso; o LIMA, o mais antigo, ganha a sugestão do adjunto e já tem padrão
      expect(daEquipe(p, 'Alfa').find((x) => x.nomeGuerra === 'ROCHA')).toMatchObject({ padrao: null, avisoGuarnicao: TEXTO });
      expect(daEquipe(p, 'Alfa').find((x) => x.nomeGuerra === 'LIMA')).toMatchObject({ sugestao: true, avisoGuarnicao: null });
    } finally {
      await limpar();
    }
  });
});

describe('quem pode e em que escala', () => {
  it('quem só consulta recebe 403 (no GET e no PUT); a escala dos oficiais recebe 409', async () => {
    expect((await api.pedir('semPapel', 'GET', rota())).status).toBe(403);
    expect((await gravar([], mes, escala, 'semPapel')).status).toBe(403);
    const get = await api.pedir('escalante', 'GET', rota(dosOficiais));
    expect(get.status).toBe(409);
    expect((await gravar([], mes, dosOficiais)).status).toBe(409);
    expect((await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/2026-13/funcoes-padrao`)).status).toBe(400);
  });
});

describe('os acúmulos do padrão (6.192)', () => {
  const vaga = (guarnicaoId: string, funcaoId: string): Vaga => ({ guarnicaoId, funcaoId });
  const lima = (acumulos: Vaga[]) => ({ militarId: militar.LIMA!, guarnicaoId: abt, funcaoId: combatente, acumulos });
  const doLima = async (m = mes) => daEquipe(await ler(m), 'Alfa').find((x) => x.nomeGuerra === 'LIMA')!;
  const gravados = async () => (await api.banco.query('select 1 from funcao_padrao_acumulo where escala_id = $1', [escala])).rows.length;

  it('grava e lê dois acúmulos, na ordem; a leitura diz qual é a função do adjunto', async () => {
    try {
      const acumulos = [vaga(salv, combatente), vaga(abt, motorista)];
      expect((await gravar([lima(acumulos), { militarId: militar.ROCHA!, guarnicaoId: abt, funcaoId: combatente }])).status).toBe(200);
      const p = await ler();
      expect(p.funcaoDoAdjuntoId).toBe(graduado);
      expect((await doLima()).padrao).toEqual({ guarnicaoId: abt, funcaoId: combatente, acumulos, reservaId: null });
      expect(daEquipe(p, 'Alfa').find((x) => x.nomeGuerra === 'ROCHA')!.padrao!.acumulos).toEqual([]);
      // salvar de novo, sem acúmulo, tira os que havia
      expect((await gravar([lima([])])).status).toBe(200);
      expect(await gravados()).toBe(0);
    } finally {
      await limpar();
    }
  });

  it('recusa, por militar, o acúmulo igual à principal, o repetido, o da função do adjunto e o fora da escala; nada é gravado', async () => {
    const recusa = async (acumulos: Vaga[], frase: string) => {
      const r = await gravar([lima(acumulos)]);
      expect(r.status).toBe(400);
      expect(((await r.json()) as { campos: Record<string, string> }).campos[militar.LIMA!]).toBe(frase);
    };
    await recusa([vaga(abt, combatente)], 'O acúmulo repete uma função que ele já tem.');
    await recusa([vaga(salv, combatente), vaga(salv, combatente)], 'O acúmulo repete uma função que ele já tem.');
    await recusa([vaga(gd, graduado)], 'A função do adjunto de dia não se acumula.');
    await recusa([vaga(outra, combatente)], 'Esta guarnição não é do Pronto desta escala neste mês.');
    await recusa([vaga(salv, motorista)], 'Esta função não é da guarnição.');
    expect((await api.banco.query('select 1 from funcao_padrao where escala_id = $1', [escala])).rows).toEqual([]);
  });

  it('o quarto acúmulo é recusado', async () => {
    const r = await gravar([lima([vaga(salv, combatente), vaga(abt, motorista), vaga(gd, combatente), vaga(abt, graduado)])]);
    expect(r.status).toBe(400);
    expect(await gravados()).toBe(0);
  });

  it('o mês seguinte vem copiado com os acúmulos, inclusive os de quem volta a ser o adjunto sugerido', async () => {
    try {
      const acumulos = [vaga(salv, combatente)];
      expect((await gravar([{ militarId: militar.LIMA!, guarnicaoId: gd, funcaoId: graduado, acumulos }, { militarId: militar.ROCHA!, guarnicaoId: abt, funcaoId: combatente, acumulos }], atual)).status).toBe(200);
      const p = await ler();
      expect(p).toMatchObject({ origem: 'copiado', copiadoDe: atual });
      expect((await doLima()).padrao).toEqual({ guarnicaoId: gd, funcaoId: graduado, acumulos, reservaId: null });
      expect(daEquipe(p, 'Alfa').find((x) => x.nomeGuerra === 'ROCHA')!.padrao!.acumulos).toEqual(acumulos);
      expect(daEquipe(p, 'Bravo').find((x) => x.nomeGuerra === 'SOUZA')!.padrao!.acumulos).toEqual([]);
    } finally {
      await limpar();
    }
  });

  it('o acúmulo de guarnição que saiu da escala não vem na lista, e a linha avisa', async () => {
    try {
      expect((await gravar([lima([])])).status).toBe(200);
      await api.banco.query('insert into funcao_padrao_acumulo (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id, ordem) values ($1, $2, $3::date, $4, $5, $6, 1)', [escala, api.ids.secao, `${mes}-01`, militar.LIMA, outra, combatente]);
      expect(await doLima()).toMatchObject({
        padrao: { guarnicaoId: abt, funcaoId: combatente, acumulos: [] },
        avisoGuarnicao: 'A guarnição de um acúmulo (Fora da escala) não está mais nesta escala. Ele sai no próximo salvamento.',
      });
    } finally {
      await limpar();
    }
  });
});

describe('a reserva do padrão (6.193)', () => {
  const com = (nome: string, reserva: string | null) => ({ militarId: militar[nome]!, guarnicaoId: abt, funcaoId: combatente, reservaId: reserva ? militar[reserva]! : null });
  const doNome = async (nome: string, m = mes) => (await ler(m)).equipes.flatMap((e) => e.militares).find((x) => x.nomeGuerra === nome)!;

  it('grava e lê a reserva; sem ela, vem nula', async () => {
    try {
      expect((await gravar([com('LIMA', 'ROCHA'), com('DIAS', null)])).status).toBe(200);
      expect((await doNome('LIMA')).padrao!.reservaId).toBe(militar.ROCHA);
      expect((await doNome('DIAS')).padrao!.reservaId).toBeNull();
    } finally {
      await limpar();
    }
  });

  it('recusa a de outra equipe, a própria pessoa e a da vaga do adjunto; nada é gravado', async () => {
    const recusa = async (padrao: Parameters<typeof gravar>[0][number], frase: string) => {
      const r = await gravar([padrao]);
      expect(r.status).toBe(400);
      expect(((await r.json()) as { campos: Record<string, string> }).campos[militar.LIMA!]).toBe(frase);
    };
    await recusa(com('LIMA', 'SOUZA'), 'A reserva precisa ser da mesma equipe.');
    await recusa(com('LIMA', 'LIMA'), 'A reserva precisa ser outro militar.');
    await recusa({ militarId: militar.LIMA!, guarnicaoId: gd, funcaoId: graduado, reservaId: militar.ROCHA! }, 'A vaga do adjunto de dia não tem reserva.');
    expect((await api.banco.query('select 1 from funcao_padrao where escala_id = $1', [escala])).rows).toEqual([]);
  });

  it('o mês seguinte copia a reserva; quem já não é da mesma equipe não vem', async () => {
    try {
      expect((await gravar([com('ROCHA', 'DIAS')], atual)).status).toBe(200);
      // uma reserva de outra equipe gravada direto (quem trocou de equipe depois de o mês ser salvo)
      await api.banco.query('insert into funcao_padrao (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id, reserva_militar_id) values ($1, $2, $3::date, $4, $5, $6, $7)', [escala, api.ids.secao, `${atual}-01`, militar.DIAS, abt, combatente, militar.SOUZA]);
      expect(await ler()).toMatchObject({ origem: 'copiado' });
      expect((await doNome('ROCHA')).padrao!.reservaId).toBe(militar.DIAS);
      expect((await doNome('DIAS')).padrao).toMatchObject({ funcaoId: combatente, reservaId: null });
    } finally {
      await limpar();
    }
  });
});

describe('a vaga do adjunto sem reserva ao ler (6.284)', () => {
  it('uma reserva gravada direto na vaga do adjunto de dia não volta na leitura (a vaga do adjunto não tem reserva, 6.193)', async () => {
    try {
      // o mês fica salvo (a marca), e a linha do adjunto com reserva entra direto: o PUT a recusaria; ela vem de um mês antigo ou de um acerto no banco
      expect((await gravar([{ militarId: militar.DIAS!, guarnicaoId: abt, funcaoId: combatente, reservaId: null }], mes)).status).toBe(200);
      await api.banco.query('insert into funcao_padrao (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id, reserva_militar_id) values ($1, $2, $3::date, $4, $5, $6, $7)', [escala, api.ids.secao, `${mes}-01`, militar.LIMA, gd, graduado, militar.ROCHA]);
      const resposta = await ler(mes);
      expect(resposta.origem).toBe('gravado');
      const lima = resposta.equipes.flatMap((e) => e.militares).find((x) => x.nomeGuerra === 'LIMA')!;
      expect(lima.padrao).toMatchObject({ guarnicaoId: gd, funcaoId: graduado, reservaId: null });
    } finally {
      await limpar();
    }
  });
});

describe('o acúmulo que saiu (6.197)', () => {
  const doLima = async () => daEquipe(await ler(), 'Alfa').find((x) => x.nomeGuerra === 'LIMA')!;
  /** Grava o padrão do LIMA e, direto no banco, um acúmulo que o PUT recusaria (deixou de valer depois). */
  async function comAcumuloGravado(guarnicaoId: string, funcaoId: string, principal: Vaga = { guarnicaoId: abt, funcaoId: combatente }) {
    await api.banco.query('insert into funcao_padrao (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id) values ($1, $2, $3::date, $4, $5, $6)', [escala, api.ids.secao, `${mes}-01`, militar.LIMA, principal.guarnicaoId, principal.funcaoId]);
    await api.banco.query('insert into funcao_padrao_mes (escala_id, unidade_id, mes) values ($1, $2, $3::date)', [escala, api.ids.secao, `${mes}-01`]);
    await api.banco.query('insert into funcao_padrao_acumulo (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id, ordem) values ($1, $2, $3::date, $4, $5, $6, 1)', [escala, api.ids.secao, `${mes}-01`, militar.LIMA, guarnicaoId, funcaoId]);
  }
  const caso = async (guarnicaoId: () => string, funcaoId: () => string, saiu: string[], principal?: () => Vaga) => {
    await comAcumuloGravado(guarnicaoId(), funcaoId(), principal?.());
    try {
      expect((await doLima()).acumulosQueSairam).toEqual(saiu);
    } finally {
      await limpar();
    }
  };

  it('a função que saiu da composição, a que virou a do adjunto e a principal que deixou de valer', async () => {
    await caso(() => salv, () => motorista, ['Motorista, SALV']);
    await caso(() => gd, () => graduado, ['Graduado de dia, GD']);
    // a principal não vale mais (a função não é da guarnição): o militar fica sem padrão, e o acúmulo dele é dito
    await caso(() => salv, () => combatente, ['Combatente, SALV'], () => ({ guarnicaoId: salv, funcaoId: motorista }));
  });

  it('o que vale não aparece; a guarnição que saiu da escala segue só no aviso dela', async () => {
    await caso(() => salv, () => combatente, []);
    await comAcumuloGravado(outra, combatente);
    try {
      expect(await doLima()).toMatchObject({ acumulosQueSairam: [], avisoGuarnicao: 'A guarnição de um acúmulo (Fora da escala) não está mais nesta escala. Ele sai no próximo salvamento.' });
    } finally {
      await limpar();
    }
  });
});
