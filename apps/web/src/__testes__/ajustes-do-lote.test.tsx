import { describe, expect, it } from 'vitest';
import { ajustesVazios, motivoAcertado, restaDaCota, vagaCheia } from '@/componentes/grade/lote/ajustes-do-lote';

// 6.279: o lote lê o mapa uma vez; o que os próprios cliques mudam (a cota gasta, a vaga que enche) a tela acerta, sem ler o mapa de novo.
const FRASE = 'A cota de JES em dezembro de 2026 acabou. Para escalar mais, aumente a cota na tela Cotas.';
const COTA = { quantidade: 3, usadas: 1, fraseEsgotada: FRASE };
const ctx = (extra: Partial<Parameters<typeof motivoAcertado>[1]> = {}) => ({ fraseEsgotada: FRASE, resta: 2, rotuloDaVaga: 'Chefe, ABT', cheia: false, pagaCota: true, ...extra });

describe('restaDaCota', () => {
  it('sem cota (serviço ordinário), não há o que restar', () => {
    expect(restaDaCota(null, ajustesVazios())).toBeNull();
  });
  it('o que o mapa diz menos o que o lote gastou, sem passar de zero', () => {
    expect(restaDaCota(COTA, ajustesVazios())).toBe(2);
    expect(restaDaCota(COTA, { ...ajustesVazios(), cota: 1 })).toBe(1);
    expect(restaDaCota(COTA, { ...ajustesVazios(), cota: 5 })).toBe(0);
    // o desfazer devolve
    expect(restaDaCota(COTA, { ...ajustesVazios(), cota: -1 })).toBe(3);
  });
});

describe('vagaCheia', () => {
  const vaga = { maximo: 1, ocupados: { '2026-12-05': 1 } };
  it('sem a vaga no mapa, ou com máximo livre, nunca enche', () => {
    expect(vagaCheia(undefined, '2026-12-05', ajustesVazios())).toBe(false);
    expect(vagaCheia({ maximo: null, ocupados: { '2026-12-05': 9 } }, '2026-12-05', ajustesVazios())).toBe(false);
  });
  it('enche pelo que o mapa trouxe', () => {
    expect(vagaCheia(vaga, '2026-12-05', ajustesVazios())).toBe(true);
    expect(vagaCheia(vaga, '2026-12-06', ajustesVazios())).toBe(false);
  });
  it('enche pelo que o lote escalou no dia, e esvazia com o desfazer', () => {
    expect(vagaCheia(vaga, '2026-12-06', { ...ajustesVazios(), vagaPorDia: new Map([['2026-12-06', 1]]) })).toBe(true);
    expect(vagaCheia({ maximo: 2, ocupados: { '2026-12-06': 2 } }, '2026-12-06', { ...ajustesVazios(), vagaPorDia: new Map([['2026-12-06', -1]]) })).toBe(false);
  });
});

describe('motivoAcertado', () => {
  it('livre no mapa, com cota e vaga: continua livre', () => {
    expect(motivoAcertado(null, ctx())).toBeNull();
  });
  it('livre no mapa, mas a vaga encheu com os cliques do lote: "<vaga> já preenchido"', () => {
    expect(motivoAcertado(null, ctx({ cheia: true }))).toBe('Chefe, ABT já preenchido');
  });
  it('livre no mapa, mas a cota acabou com os cliques do lote: a frase da cota', () => {
    expect(motivoAcertado(null, ctx({ resta: 0 }))).toBe(FRASE);
  });
  it('quem já está no turno sem função (vai para a vaga) não gasta cota: a cota esgotada não o trava', () => {
    expect(motivoAcertado(null, ctx({ resta: 0, pagaCota: false }))).toBeNull();
  });
  it('sem frase da cota (serviço sem cota), a cota não trava', () => {
    expect(motivoAcertado(null, ctx({ resta: null, fraseEsgotada: null }))).toBeNull();
  });
  it('a cota que o desfazer liberou destrava só a frase da cota esgotada', () => {
    expect(motivoAcertado(FRASE, ctx({ resta: 1 }))).toBeNull();
    expect(motivoAcertado(FRASE, ctx({ resta: 0 }))).toBe(FRASE);
    expect(motivoAcertado('Afastado', ctx({ resta: 1 }))).toBe('Afastado');
  });
  it('a vaga que o desfazer esvaziou destrava só o "<vaga> já preenchido"', () => {
    expect(motivoAcertado('Chefe, ABT já preenchido', ctx({ cheia: false }))).toBeNull();
    expect(motivoAcertado('Chefe, ABT já preenchido', ctx({ cheia: true }))).toBe('Chefe, ABT já preenchido');
    expect(motivoAcertado('Motorista, ABT já preenchido', ctx({ cheia: false }))).toBe('Motorista, ABT já preenchido');
  });
  it('o motivo que não é da cota nem da vaga fica como o mapa disse', () => {
    expect(motivoAcertado('Afastado', ctx({ cheia: true, resta: 0 }))).toBe('Afastado');
  });
});
