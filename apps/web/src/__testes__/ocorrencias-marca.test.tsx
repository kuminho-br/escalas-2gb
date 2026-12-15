import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { consultaServico } from '@/api/ocorrencias';
import { consultaEspelho, consultaIncendios, consultaTabela } from '@/api/ocorrencias-consultas';

// 6.216: a releitura manda a marca que recebeu; se nada mudou, a tela fica com o mesmo dado (o mesmo objeto, sem redesenhar). Dados fictícios.
type Resposta = Record<string, unknown>;
let respostas: Resposta[];
let fetchFalso: ReturnType<typeof vi.fn>;
let queryClient: QueryClient;
const urls = () => fetchFalso.mock.calls.map(([e]) => String(e));

beforeEach(() => {
  respostas = [];
  fetchFalso = vi.fn(async () => {
    const corpo = respostas.shift() ?? {};
    return new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchFalso);
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});

const HOJE = '2026-12-14';
const SERVICO = (marca: string): Resposta => ({ dia: HOJE, ocorrencias: [], guarnicoes: [], versao: `v-${marca}`, marca, eu: { despacha: true, por: 'escala', podeAssumir: false, unidadeSugeridaId: null } });
const TABELA = (marca: string): Resposta => ({ dia: HOJE, emAndamento: true, ocorrencias: [], contagens: { todas: 0, acionada: 0, em_andamento: 0, finalizada: 0, anulada: 0 }, marca });
const ESPELHO = (marca: string): Resposta => ({ dia: HOJE, emAndamento: true, abertas: 0, anuladas: 0, parcial: false, sbs: [], linhas: [], somadas: [], paralelo: null, marca });
const INCENDIOS = (marca: string): Resposta => ({ dia: HOJE, incendios: [], parcial: false, marca });

const CONSULTAS = [
  { nome: 'o serviço', consulta: () => consultaServico(), cheia: SERVICO, parte: '/api/ocorrencias/servico' },
  { nome: 'a Tabela', consulta: () => consultaTabela(HOJE, HOJE, { estado: 'em_andamento' }), cheia: TABELA, parte: '/api/ocorrencias/tabela' },
  { nome: 'o Espelho', consulta: () => consultaEspelho(HOJE, HOJE), cheia: ESPELHO, parte: '/api/ocorrencias/espelho' },
  { nome: 'os Incêndios', consulta: () => consultaIncendios(HOJE, HOJE), cheia: INCENDIOS, parte: '/api/ocorrencias/incendios-florestais' },
] as const;

for (const { nome, consulta, cheia, parte } of CONSULTAS) {
  describe(`a releitura barata: ${nome}`, () => {
    const ler = () => queryClient.fetchQuery({ ...consulta(), staleTime: 0 } as never) as Promise<{ marca?: string }>;

    it('sem dado guardado, não manda a marca', async () => {
      respostas.push(cheia('m1'));
      await ler();
      expect(urls()).toHaveLength(1);
      expect(urls()[0]).not.toContain('marca=');
      expect(urls()[0]).toContain(parte);
    });

    it('a segunda leitura manda a marca e, se nada mudou, mantém o mesmo objeto na tela', async () => {
      respostas.push(cheia('m1'));
      const primeira = await ler();
      respostas.push({ semMudanca: true, marca: 'm1' });
      const segunda = await ler();
      expect(urls()[1]).toContain('marca=m1');
      expect(segunda).toBe(primeira);
      expect(queryClient.getQueryData(consulta().queryKey)).toBe(primeira);
    });

    it('a resposta nova troca a tela e a marca seguinte é a nova', async () => {
      respostas.push(cheia('m1'));
      const primeira = await ler();
      respostas.push(cheia('m2'));
      const segunda = await ler();
      expect(segunda).not.toBe(primeira);
      expect(segunda.marca).toBe('m2');
      // o que a tela mostra é o dado do cache (o TanStack compartilha o que não mudou): sem mudança, o objeto continua o mesmo
      const naTela = queryClient.getQueryData(consulta().queryKey);
      respostas.push({ semMudanca: true, marca: 'm2' });
      expect(await ler()).toBe(naTela);
      expect(queryClient.getQueryData(consulta().queryKey)).toBe(naTela);
      expect(urls()[2]).toContain('marca=m2');
    });

    it('sem mudança sem dado guardado (a tela abriu de novo): pede outra vez, sem a marca', async () => {
      respostas.push({ semMudanca: true, marca: 'm1' }, cheia('m1'));
      const lida = await ler();
      expect(lida.marca).toBe('m1');
      expect(urls()).toHaveLength(2);
      expect(urls()[1]).not.toContain('marca=');
    });
  });
}

describe('a marca vai no endereço junto do resto', () => {
  it('a Tabela leva o dia, o filtro e a marca; o serviço, só a marca', async () => {
    const tabela = consultaTabela(HOJE, HOJE, { estado: 'em_andamento', sb: 'u-1sb' });
    respostas.push(TABELA('m1'), { semMudanca: true, marca: 'm1' });
    await queryClient.fetchQuery({ ...tabela, staleTime: 0 } as never);
    await queryClient.fetchQuery({ ...tabela, staleTime: 0 } as never);
    const q = new URL(urls()[1]!, 'http://localhost').searchParams;
    expect([q.get('dia'), q.get('estado'), q.get('sb'), q.get('marca')]).toEqual([HOJE, 'em_andamento', 'u-1sb', 'm1']);
  });

  it('o dado sem marca (resposta de antes) nunca manda a marca', async () => {
    respostas.push({ ...SERVICO('x'), marca: undefined }, SERVICO('m2'));
    await queryClient.fetchQuery({ ...consultaServico(), staleTime: 0 } as never);
    await queryClient.fetchQuery({ ...consultaServico(), staleTime: 0 } as never);
    expect(urls()[1]).not.toContain('marca=');
  });
});
