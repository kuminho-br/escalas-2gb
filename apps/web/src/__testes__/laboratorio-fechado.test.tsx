import { LABORATORIO_ABERTO, LABORATORIO_FECHADO } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { foiCancelado, navegador, pedir } from '@/api/cliente';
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

// 6.217: a aba que ainda estava em modo Laboratório (aberta antes de fechar) sai do modo sozinha, sem mostrar erro, quando a API responde que está fechado.
describe('a aba antiga, ainda em modo Laboratório', () => {
  it('a resposta "O Laboratório está fechado." tira a aba do modo, leva ao real e não mostra erro', async () => {
    definirLaboratorioAberto(true);
    entrarNoModo('conta-1');
    expect(emLaboratorio()).toBe(true);
    const ir = vi.spyOn(navegador, 'ir').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ erro: LABORATORIO_FECHADO }), { status: 404, headers: { 'Content-Type': 'application/json' } })));
    await expect(pedir('GET', '/api/postos')).rejects.toSatisfy((e) => foiCancelado(e));
    expect(sessionStorage.getItem('laboratorio:modo')).toBeNull();
    expect(sessionStorage.getItem('laboratorio:conta')).toBeNull();
    expect(ir).toHaveBeenCalledWith('/');
    vi.unstubAllGlobals();
    ir.mockRestore();
  });

  it('um 404 comum continua sendo erro, e o modo não muda', async () => {
    definirLaboratorioAberto(true);
    entrarNoModo('conta-1');
    const ir = vi.spyOn(navegador, 'ir').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ erro: 'Não encontrado.' }), { status: 404, headers: { 'Content-Type': 'application/json' } })));
    await expect(pedir('GET', '/api/postos')).rejects.toMatchObject({ status: 404, message: 'Não encontrado.' });
    expect(emLaboratorio()).toBe(true);
    expect(ir).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    ir.mockRestore();
  });
});
