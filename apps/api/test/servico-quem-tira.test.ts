import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Servico } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { desligarOCenarioAntigo } from './banco-teste.ts';

// 6.265 (RN-174): a marca "Quem tira" no cadastro do serviço. Cenário fictício (D7): CBMPE › 2º GB › 1ª SB; o escalante é o auxiliar da 1ª SB.
let api: ApiDeTeste;
const secao = () => `/api/unidades/${api.ids.secao}`;
const dados = (nome: string, extra: Record<string, unknown> = {}) => ({ nome, tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', ...extra });
const criar = async (nome: string, extra: Record<string, unknown> = {}): Promise<Servico> => {
  const r = await api.pedir('escalante', 'POST', `${secao()}/servicos`, dados(nome, extra));
  expect(r.status).toBe(201);
  return r.json();
};

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('a marca "Quem tira" no cadastro do serviço', () => {
  it('o serviço novo, sem o campo, nasce "as duas"', async () => {
    expect((await criar('Plantão fictício')).quemTira).toBe('ambas');
  });

  it('o cadastro novo com a marca grava; o GET e a lista a devolvem', async () => {
    const s = await criar('Ronda fictícia', { quemTira: 'pronto' });
    expect(s.quemTira).toBe('pronto');
    expect(((await (await api.pedir('escalante', 'GET', `/api/servicos/${s.id}`)).json()) as Servico).quemTira).toBe('pronto');
    const lista: Servico[] = await (await api.pedir('escalante', 'GET', `${secao()}/servicos`)).json();
    expect(lista.find((x) => x.id === s.id)?.quemTira).toBe('pronto');
  });

  it('a edição com a marca grava, e a edição sem o campo mantém o valor', async () => {
    const s = await criar('Escala fictícia');
    const r = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Escala fictícia', { quemTira: 'adm' }));
    expect(r.status).toBe(200);
    expect(((await r.json()) as Servico).quemTira).toBe('adm');
    const sem = await api.pedir('escalante', 'PATCH', `/api/servicos/${s.id}`, dados('Escala fictícia', { cor: '#C08A1E' }));
    expect(((await sem.json()) as Servico).quemTira).toBe('adm');
  });

  it('um valor que não existe é 400 no campo quemTira', async () => {
    const r = await api.pedir('escalante', 'POST', `${secao()}/servicos`, dados('Inválido fictício', { quemTira: 'todos' }));
    expect(r.status).toBe(400);
    expect(Object.keys((await r.json()).campos)).toEqual(['quemTira']);
  });

  it('a adaptação de um serviço "do Adm" nasce "do Adm"', async () => {
    const origem: Servico = await (await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/servicos`, dados('Saldo de cima fictício', { quemTira: 'adm' }))).json();
    const mes = somarDias(hojeRecife(), 40).slice(0, 7);
    const r = await api.pedir('admin', 'POST', `/api/servicos/${origem.id}/adaptar`, { unidadeId: api.ids.secao, desde: mes });
    expect(r.status).toBe(201);
    const copia = ((await r.json()) as { id: string }).id;
    expect((await api.banco.query<{ quem_tira: string }>('select quem_tira from servico where id = $1', [copia])).rows[0]!.quem_tira).toBe('adm');
  });

  it('quem não altera o cadastro recebe a mesma recusa de hoje (403)', async () => {
    const s = await criar('Alheio fictício');
    expect((await api.pedir('semPapel', 'PATCH', `/api/servicos/${s.id}`, dados('Alheio fictício', { quemTira: 'adm' }))).status).toBe(403);
    expect((await api.pedir('semPapel', 'POST', `${secao()}/servicos`, dados('Outro fictício', { quemTira: 'adm' }))).status).toBe(403);
  });

  it('a migração 0119 converte pelo nome só na primeira vez: o Pronto vira "do Pronto"; o Saldo e o Expediente, "do Adm"; o resto, "as duas"; e rodar de novo não desfaz o que o usuário marcou', async () => {
    // o estado de antes da 0119: a coluna ainda não existe; os serviços entram sem a marca
    const secao = api.ids.secao;
    await desligarOCenarioAntigo(api.banco); // a regra de teste do cenário antigo lê quem_tira, que este teste tira
    await api.banco.exec('alter table servico drop column quem_tira');
    const nomes: [string, string][] = [[' pronto ', 'ordinario'], ['SALDO', 'ordinario'], ['Expediente', 'ordinario'], ['JES', 'pjes'], ['Bioma fictício', 'diaria'], ['Plantão Ordinário Fictício', 'ordinario']];
    const ids = new Map<string, string>();
    for (const [nome, tipo] of nomes) {
      ids.set(nome, (await api.banco.query<{ id: string }>('insert into servico (unidade_id, nome, tipo, cor) values ($1, $2, $3, $4) returning id', [secao, nome, tipo, '#2F8F5B'])).rows[0]!.id);
    }
    const sql = readFileSync(join(PASTA_MIGRACOES, '0119_quem_tira_o_servico.sql'), 'utf8');
    await api.banco.exec(sql);
    const marcas = async () => Object.fromEntries(await Promise.all([...ids].map(async ([nome, id]) => [nome.trim().toLowerCase(), (await api.banco.query<{ quem_tira: string }>('select quem_tira from servico where id = $1', [id])).rows[0]!.quem_tira] as const)));
    expect(await marcas()).toEqual({ pronto: 'pronto', saldo: 'adm', expediente: 'adm', jes: 'ambas', 'bioma fictício': 'ambas', 'plantão ordinário fictício': 'ambas' });
    // o usuário muda o Saldo para "as duas": a segunda execução não o desfaz
    await api.banco.query('update servico set quem_tira = $2 where id = $1', [ids.get('SALDO'), 'ambas']);
    await api.banco.exec(sql);
    expect((await marcas()).saldo).toBe('ambas');
    // a coluna só aceita os três valores
    await expect(api.banco.query('update servico set quem_tira = $2 where id = $1', [ids.get('SALDO'), 'todos'])).rejects.toThrow();
  });
});
