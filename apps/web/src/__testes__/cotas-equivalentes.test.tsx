import type { Cota } from 'contratos';
import { describe, expect, it } from 'vitest';
import { restantesPorServico } from '@/lib/cotas';

// 6.211: a cota lançada no JES de cima vale para o JES que a escala usa; a Escala do mês casa a cota com os serviços dela pelos equivalentes. Dados fictícios.
const JES_DE_CIMA = 'jes-dinter';
const JES_DA_ESCALA = 'jes-raiz';
const cota = (extra: Partial<Cota> = {}): Cota => ({
  id: 'c1', mes: '2027-01', servicoId: JES_DE_CIMA, quantidade: 10, prioridade: 1, acumula: true, servico: 'JES', cor: '#6E56A8', distribuidas: 4, usadaPeloSeguinte: 0, sobra: null, disponivel: 10, dias: [], ...extra,
});

describe('as cotas restantes da Escala do mês', () => {
  it('a cota do JES de cima aparece para a escala que usa o JES dela, com o que sobra', () => {
    const doMes = restantesPorServico([cota({ equivalentes: [JES_DE_CIMA, JES_DA_ESCALA] })], [JES_DA_ESCALA]);
    expect(doMes).toEqual([{ servicoId: JES_DE_CIMA, servico: 'JES', cor: '#6E56A8', quantidade: 10, usadas: 4 }]);
  });

  it('sem equivalentes (resposta antiga) vale só o serviço da cota; e o que não é equivalente não aparece', () => {
    expect(restantesPorServico([cota()], [JES_DA_ESCALA])).toEqual([]);
    expect(restantesPorServico([cota()], [JES_DE_CIMA])).toHaveLength(1);
    expect(restantesPorServico([cota({ equivalentes: [JES_DE_CIMA] })], [JES_DA_ESCALA])).toEqual([]);
  });

  it('sem filtro, todas', () => {
    expect(restantesPorServico([cota()])).toHaveLength(1);
  });
});
