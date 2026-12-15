import { describe, expect, it } from 'vitest';
import { formatarCoordenadas, lerCoordenadas } from '@/lib/coordenadas';

// 6.210.3 (decisão 18): as coordenadas coladas do celular ou do Google Maps marcam o local. Só números fictícios.
describe('lerCoordenadas: o decimal', () => {
  it.each([
    ['-8.05, -34.9', -8.05, -34.9],
    ['-8.05,-34.9', -8.05, -34.9],
    ['-8.05 -34.9', -8.05, -34.9],
    ['  -8.0476 ;  -34.877  ', -8.0476, -34.877],
    ['-8,0476; -34,877', -8.0476, -34.877],
    ['-8,0476 -34,877', -8.0476, -34.877],
    ['(-8.05, -34.9)', -8.05, -34.9],
    ['8.05, 34.9', 8.05, 34.9],
    ['-8.05\t-34.9', -8.05, -34.9],
  ])('%s', (texto, lat, lng) => {
    expect(lerCoordenadas(texto)).toEqual({ lat, lng });
  });
});

describe('lerCoordenadas: graus, minutos e segundos', () => {
  it.each([
    [`8°03'12"S 34°52'30"W`, -(8 + 3 / 60 + 12 / 3600), -(34 + 52 / 60 + 30 / 3600)],
    [`8°03'12" S, 34°52'30" O`, -(8 + 3 / 60 + 12 / 3600), -(34 + 52 / 60 + 30 / 3600)],
    [`-8°03'12", -34°52'30"`, -(8 + 3 / 60 + 12 / 3600), -(34 + 52 / 60 + 30 / 3600)],
    [`8º 3′ 12,5″ S 34º 52′ 30,25″ W`, -(8 + 3 / 60 + 12.5 / 3600), -(34 + 52 / 60 + 30.25 / 3600)],
    [`8°03'S 34°52'W`, -(8 + 3 / 60), -(34 + 52 / 60)],
    [`8°S 34°W`, -8, -34],
    [`8°03'12"N 34°52'30"E`, 8 + 3 / 60 + 12 / 3600, 34 + 52 / 60 + 30 / 3600],
    [`8°03'12"N 34°52'30"L`, 8 + 3 / 60 + 12 / 3600, 34 + 52 / 60 + 30 / 3600],
  ])('%s', (texto, lat, lng) => {
    const c = lerCoordenadas(texto)!;
    expect(c).not.toBeNull();
    expect(c.lat).toBeCloseTo(lat, 6);
    expect(c.lng).toBeCloseTo(lng, 6);
  });
});

describe('lerCoordenadas: o que não é coordenada', () => {
  it.each([
    [''], ['   '], ['Rua das Acácias'], ['-8.05'], ['-8.05, -34.9, 12'], ['abc, def'], ['91, 10'], ['-8.05, 181'], ['-91 -34'], [`8°63'12"S 34°52'30"W`], [`8°03'72"S 34°52'30"W`], ['-8.05, -34.9 Rua 12'], ['1234'], [`8°03'12"S`],
  ])('%j', (texto) => {
    expect(lerCoordenadas(texto)).toBeNull();
  });
});

describe('formatarCoordenadas', () => {
  it('escreve com cinco casas, do jeito que se cola de volta', () => {
    expect(formatarCoordenadas({ lat: -8.0476123, lng: -34.877 })).toBe('-8.04761, -34.87700');
    expect(lerCoordenadas(formatarCoordenadas({ lat: -8.05, lng: -34.9 }))).toEqual({ lat: -8.05, lng: -34.9 });
  });
});
