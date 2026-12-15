import { afterEach, describe, expect, it, vi } from 'vitest';
import { diaDeServicoHoje } from '@/lib/instrucoes';
import { reduzirFoto } from '@/lib/reduzir-foto';
import { simularImagens } from './imagens-falsas';

// 6.204: a foto é reduzida no aparelho antes do envio, e o registro segue o dia de serviço. Fotos de mentira, geradas aqui.
const arquivo = (bytes: number, tipo = 'image/jpeg') => new File([new Uint8Array(bytes)], 'f.jpg', { type: tipo });
afterEach(() => vi.unstubAllGlobals());

describe('reduzirFoto', () => {
  it('a foto de 5 MB e 4000×3000 vai com o lado maior em 1600 e menos de 1 MB, em JPEG (Review Focus 3)', async () => {
    const telas = simularImagens(4000, 3000);
    const r = await reduzirFoto(arquivo(5 * 1024 * 1024));
    expect(telas.at(-1)).toEqual({ largura: 1600, altura: 1200, tipo: 'image/jpeg', qualidade: 0.8 });
    expect(r.size).toBeLessThan(1024 * 1024);
    expect(r.type).toBe('image/jpeg');
  });

  it('a foto já pequena não aumenta nem muda de tamanho (só vira JPEG)', async () => {
    const telas = simularImagens(900, 1200);
    await reduzirFoto(arquivo(300_000, 'image/png'));
    expect(telas.at(-1)).toMatchObject({ largura: 900, altura: 1200, tipo: 'image/jpeg' });
  });

  it('o que não é imagem legível vira a frase', async () => {
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('x'); });
    await expect(reduzirFoto(arquivo(10))).rejects.toThrow('Não deu para ler esta foto. Tente outra.');
  });
});

describe('o dia de serviço no site', () => {
  it('antes das 8h de Recife é o de ontem', () => {
    expect(diaDeServicoHoje(new Date('2026-12-04T10:59:00Z'))).toBe('2026-12-03');
    expect(diaDeServicoHoje(new Date('2026-12-04T11:00:00Z'))).toBe('2026-12-04');
    expect(diaDeServicoHoje(new Date('2027-01-01T03:30:00Z'))).toBe('2026-12-31');
  });
});
