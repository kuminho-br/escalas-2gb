import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErroApi, pedir } from '@/api/cliente';
import { consultaAcompanhamento } from '@/api/enquete';
import { consultaEfetivoDoDia } from '@/api/efetivo-do-dia';
import { consultaCandidatos, consultaEscalaDoMes } from '@/api/escala-do-mes';
import { consultaGrade } from '@/api/grade';
import { OPCOES_PADRAO_DAS_CONSULTAS, criarQueryClient, deveTentarDeNovo, deveTentarDeNovoNaBusca } from '@/lib/consultas';

describe('a busca de militares (item 15 da 6.18)', () => {
  it('o 429 do limite de buscas não tenta de novo: tentar só gasta a janela do minuto, e a frase aparece na hora', () => {
    expect(deveTentarDeNovoNaBusca(0, new ErroApi('Muitas buscas em pouco tempo. Espere um minuto e tente de novo.', 429))).toBe(false);
    // o resto segue a regra das consultas
    expect(deveTentarDeNovoNaBusca(0, new ErroApi('x', 503))).toBe(true);
    expect(deveTentarDeNovoNaBusca(0, new ErroApi('x', 408))).toBe(true);
    expect(deveTentarDeNovoNaBusca(0, new ErroApi('x', 404))).toBe(false);
    expect(deveTentarDeNovoNaBusca(2, new ErroApi('x', 503))).toBe(false);
  });
});

describe('quando uma consulta tenta de novo', () => {
  it('erro 4xx não tenta de novo: o erro aparece na hora (Review Focus 3)', () => {
    expect(deveTentarDeNovo(0, new ErroApi('Ficha não encontrada.', 404))).toBe(false);
    expect(deveTentarDeNovo(0, new ErroApi('Sem permissão.', 403))).toBe(false);
    expect(deveTentarDeNovo(0, new ErroApi('Confira os campos.', 400))).toBe(false);
    expect(deveTentarDeNovo(0, new ErroApi('x', 499))).toBe(false);
  });

  it('sem conexão (status 0) e erro 5xx tentam mais duas vezes', () => {
    expect(deveTentarDeNovo(0, new ErroApi('Sem conexão.', 0))).toBe(true);
    expect(deveTentarDeNovo(1, new ErroApi('x', 500))).toBe(true);
    expect(deveTentarDeNovo(2, new ErroApi('x', 500))).toBe(false);
    expect(deveTentarDeNovo(2, new ErroApi('x', 0))).toBe(false);
  });

  it('um erro que não é da API (falha qualquer) também tenta mais duas vezes', () => {
    expect(deveTentarDeNovo(0, new Error('falha'))).toBe(true);
    expect(deveTentarDeNovo(2, new Error('falha'))).toBe(false);
  });

  it('o cliente de consultas do site usa essa regra', () => {
    const cliente = criarQueryClient();
    expect(cliente).toBeInstanceOf(QueryClient);
    expect(cliente.getDefaultOptions().queries?.retry).toBe(deveTentarDeNovo);
  });
});

// 6.213: o tráfego do banco. Voltar à aba não busca de novo; o que acabou de chegar vale por 30 s (60 s nas telas pesadas); a enquete ao vivo relê a cada 30 s.
describe('o cache das consultas (6.213)', () => {
  it('por padrão, a consulta vale por 30 s e não busca de novo ao voltar à aba', () => {
    const padrao = criarQueryClient().getDefaultOptions().queries;
    expect(padrao?.staleTime).toBe(30_000);
    expect(padrao?.refetchOnWindowFocus).toBe(false);
    expect(OPCOES_PADRAO_DAS_CONSULTAS).toMatchObject({ staleTime: 30_000, refetchOnWindowFocus: false });
  });

  it('as telas pesadas (Grade, Efetivo do dia, Escala do mês e Escolher militar) usam o que já têm por 60 s', () => {
    expect(consultaGrade('u1', '2026-12').staleTime).toBe(60_000);
    expect(consultaEfetivoDoDia('u1', '2026-12-03').staleTime).toBe(60_000);
    expect(consultaEscalaDoMes('e1', 'u1', '2026-12').staleTime).toBe(60_000);
    expect(consultaCandidatos('e1', 'u1', '2026-12', { data: '2026-12-03', inicio: '08:00', fim: '20:00', guarnicaoId: 'g1', funcaoId: 'f1' }).staleTime).toBe(60_000);
  });

  it('depois de gravar, a consulta que estava fresca é buscada de novo na hora (a invalidação vale mais que o cache)', async () => {
    const cliente = criarQueryClient();
    let n = 0;
    const consulta = { queryKey: ['grade', 'u1', '2026-12'], queryFn: async () => ++n, staleTime: 60_000 };
    expect(await cliente.fetchQuery(consulta)).toBe(1);
    expect(await cliente.fetchQuery(consulta)).toBe(1); // fresca: não busca
    await cliente.invalidateQueries({ queryKey: ['grade'] });
    expect(await cliente.fetchQuery(consulta)).toBe(2);
  });

  it('o acompanhamento da enquete relê a cada 30 s (era 5 s) e para no 403', () => {
    const { refetchInterval } = consultaAcompanhamento('q1');
    const intervalo = refetchInterval as (q: { state: { error: unknown } }) => number | false;
    expect(intervalo({ state: { error: null } })).toBe(30_000);
    expect(intervalo({ state: { error: new ErroApi('Só oficial.', 403) } })).toBe(false);
  });
});

// 6.213: qualquer gravação que deu certo deixa o que está no cache velho, mesmo numa tela que não sabe quem mais ela muda (um afastamento muda a Grade): quem abrir a tela de novo busca na hora, como antes do cache.
describe('o cache depois de gravar (6.213)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const respostas = (status: number) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(status < 400 ? {} : { erro: 'x' }), { status, headers: { 'Content-Type': 'application/json' } })));
  const comConsultaFresca = async () => {
    const cliente = criarQueryClient();
    let n = 0;
    const consulta = { queryKey: ['grade', 'u1', '2026-12'], queryFn: async () => ++n, staleTime: 60_000 };
    await cliente.fetchQuery(consulta);
    return { cliente, consulta, buscas: () => n };
  };

  it('uma gravação que deu certo (de qualquer tela) faz a consulta ser buscada de novo na próxima vez', async () => {
    respostas(200);
    const { cliente, consulta, buscas } = await comConsultaFresca();
    await pedir('PUT', '/api/militares/m1/afastamento', {});
    expect(await cliente.fetchQuery(consulta)).toBe(2);
    expect(buscas()).toBe(2);
  });

  it('o que só lê ou só conta (acessos, buscas, visto, quiz, PDF) não gasta o cache', async () => {
    respostas(200);
    const { cliente, consulta } = await comConsultaFresca();
    for (const caminho of ['/api/eu/acessos', '/api/consulta/militares/buscar', '/api/enquetes/q1/visto', '/api/quiz/sessoes/s1/responder', '/api/visualizacao/documentos']) await pedir('POST', caminho, {});
    expect(await cliente.fetchQuery(consulta)).toBe(1);
  });

  it('uma gravação recusada não muda nada', async () => {
    respostas(400);
    const { cliente, consulta } = await comConsultaFresca();
    await expect(pedir('POST', '/api/escalas/e1/alocacoes', {})).rejects.toThrow();
    expect(await cliente.fetchQuery(consulta)).toBe(1);
  });

  it('um GET não gasta o cache', async () => {
    respostas(200);
    const { cliente, consulta } = await comConsultaFresca();
    await pedir('GET', '/api/postos');
    expect(await cliente.fetchQuery(consulta)).toBe(1);
  });
});
