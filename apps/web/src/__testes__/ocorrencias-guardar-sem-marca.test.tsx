// 6.217 (item 6, o M-1 da 6.216): corrigir pelo Histórico uma ocorrência de outro dia põe a ocorrência na lista do serviço guardada; a marca do dado não muda, e a releitura barata devolveria "nada mudou"
// por até 5 minutos. O `guardarOcorrencia` apaga a marca do dado guardado: a próxima releitura vem inteira.
import { QueryClient } from '@tanstack/react-query';
import type { Ocorrencia, ServicoDeOcorrencias } from 'contratos';
import { describe, expect, it } from 'vitest';
import { lerComMarca } from '@/api/ocorrencias-marca';
import { CHAVE_DO_SERVICO, guardarOcorrencia } from '@/api/ocorrencias-cache';
import { vi } from 'vitest';
import { ACIONADA, FINALIZADA, servico } from './apoio-ocorrencias';

describe('guardarOcorrencia e a marca da releitura barata', () => {
  const comMarca = (): ServicoDeOcorrencias => ({ ...servico({ ocorrencias: [ACIONADA] }), marca: 'm-antiga' });

  it('apaga a marca do dado guardado, e o resto do serviço fica como estava', () => {
    const cliente = new QueryClient();
    cliente.setQueryData(CHAVE_DO_SERVICO, comMarca());
    const corrigida: Ocorrencia = { ...FINALIZADA, id: 'o-de-outro-dia', diaDeServico: '2026-12-13' };
    guardarOcorrencia(cliente, corrigida);
    const guardado = cliente.getQueryData<ServicoDeOcorrencias>(CHAVE_DO_SERVICO)!;
    expect(guardado.marca).toBeUndefined();
    expect(guardado.ocorrencias.map((o) => o.id)).toEqual(['o-de-outro-dia', 'o-acionada']);
    expect(guardado.versao).toBe(comMarca().versao);
  });

  it('a releitura seguinte não manda a marca (vem o dia inteiro), e não fica 5 minutos com a ocorrência de outro dia', async () => {
    const cliente = new QueryClient();
    cliente.setQueryData(CHAVE_DO_SERVICO, comMarca());
    guardarOcorrencia(cliente, { ...FINALIZADA, id: 'o-de-outro-dia', diaDeServico: '2026-12-13' });
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (e: RequestInfo | URL) => {
      urls.push(String(e));
      return new Response(JSON.stringify({ ...comMarca(), marca: 'm-nova' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));
    const lida = await lerComMarca<ServicoDeOcorrencias>(cliente, CHAVE_DO_SERVICO, (m) => `/api/ocorrencias/servico${m ? `?marca=${m}` : ''}`);
    expect(urls).toEqual(['/api/ocorrencias/servico']);
    expect(lida.marca).toBe('m-nova');
    expect(lida.ocorrencias.map((o) => o.id)).toEqual(['o-acionada']);
    vi.unstubAllGlobals();
  });

  it('sem dado guardado, não faz nada', () => {
    const cliente = new QueryClient();
    guardarOcorrencia(cliente, FINALIZADA);
    expect(cliente.getQueryData(CHAVE_DO_SERVICO)).toBeUndefined();
  });
});
