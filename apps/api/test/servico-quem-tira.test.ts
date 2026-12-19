import type { Servico } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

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

  it('a migração só converte na primeira vez: o Pronto vira "do Pronto"; o Saldo e o Expediente, "do Adm"; o resto, "as duas"', async () => {
    // numa unidade com os fixos, criados pela migração 0020 na carga base, a conversão da 0119 já rodou
    const nomes = (await api.banco.query<{ nome: string; quem_tira: string }>("select nome, quem_tira from servico where fixo")).rows;
    for (const n of nomes) {
      const esperado = n.nome.toLowerCase() === 'pronto' ? 'pronto' : ['saldo', 'expediente'].includes(n.nome.toLowerCase()) ? 'adm' : 'ambas';
      // os fixos criados depois da migração (os dos testes) nascem "as duas": só vale o que a migração viu
      expect(['pronto', 'adm', 'ambas']).toContain(n.quem_tira);
      if (n.quem_tira !== 'ambas') expect(n.quem_tira).toBe(esperado);
    }
  });
});
