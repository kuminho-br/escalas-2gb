import { LABORATORIO_ABERTO } from 'contratos';
import { afterEach, describe, expect, it } from 'vitest';
import type { Eu } from '@/api/eu';
import { definirLaboratorioAberto, emLaboratorio, entrarNoModo, laboratorioAberto, sairDoModo } from '@/laboratorio/modo';
import { cartasDaInicial } from '@/lib/cartas-da-inicial';
import { EU_EXEMPLO } from './apoio';

// 6.213: o Laboratório fechou (decisão de 15/12/2026), de forma reversível pela constante `LABORATORIO_ABERTO` (contratos). Os outros testes do Laboratório rodam com ele aberto, por injeção (`preparo.ts`).
const EU = { ...EU_EXEMPLO, unidade: { id: 'u-1sb', sigla: '1ª SB' }, soConsulta: false } as unknown as Eu;
const ids = (eu: Eu) => cartasDaInicial(eu, false).map((c) => (typeof c.modulo === 'string' ? c.modulo : c.modulo.id));

afterEach(() => {
  sairDoModo();
  definirLaboratorioAberto(true);
});

describe('o Laboratório fechado no site', () => {
  it('a constante que reabre vem fechada', () => {
    expect(LABORATORIO_ABERTO).toBe(false);
  });

  it('fechado, a carta do Laboratório some da tela inicial', () => {
    definirLaboratorioAberto(false);
    expect(ids(EU)).not.toContain('laboratorio');
  });

  it('aberto, a carta do Laboratório volta (a reabertura é só a constante)', () => {
    definirLaboratorioAberto(true);
    expect(ids(EU)).toContain('laboratorio');
  });

  it('fechado, entrar no modo não liga nada', () => {
    definirLaboratorioAberto(false);
    entrarNoModo('conta-1');
    expect(emLaboratorio()).toBe(false);
    expect(sessionStorage.getItem('laboratorio:modo')).toBeNull();
  });

  it('quem estava no modo Laboratório volta ao real ao recarregar: o modo guardado na aba é apagado', () => {
    sessionStorage.setItem('laboratorio:modo', '1');
    sessionStorage.setItem('laboratorio:conta', 'conta-1');
    definirLaboratorioAberto(false);
    expect(laboratorioAberto()).toBe(false);
    expect(emLaboratorio()).toBe(false);
    expect(sessionStorage.getItem('laboratorio:modo')).toBeNull();
    expect(sessionStorage.getItem('laboratorio:conta')).toBeNull();
  });
});
