import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aoLimite, carregarGoogleMaps, chaveDoGoogle, esquecerLimiteDoDia, limiteDoDiaAtingido, MapaIndisponivel, registrarLimiteDoDia } from '@/lib/google-maps';
import { hoje } from '@/lib/meses';

// 6.210.3: o Google Maps só carrega quando alguém pede, e nunca sem a chave (que é da conta da unidade: aqui só uma fictícia). Nenhuma chamada ao Google nos testes.
const scripts = () => [...document.querySelectorAll<HTMLScriptElement>('script[src*="googleapis"]')];
const janela = window as unknown as Record<string, unknown>;

beforeEach(() => {
  vi.unstubAllEnvs();
  localStorage.clear();
});
afterEach(() => {
  scripts().forEach((s) => s.remove());
  delete janela.google;
  delete janela.__iniciarGoogleMaps;
  delete janela.gm_authFailure;
  vi.unstubAllEnvs();
});

const recusa = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof MapaIndisponivel ? e.motivo : 'outro';
  }
  return 'carregou';
};

describe('sem a chave', () => {
  it('não há chave, não se chama o Google e o motivo é "sem-chave"', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', '');
    const busca = vi.spyOn(globalThis, 'fetch');
    expect(chaveDoGoogle()).toBeNull();
    expect(await recusa(carregarGoogleMaps())).toBe('sem-chave');
    expect(scripts()).toHaveLength(0);
    expect(busca).not.toHaveBeenCalled();
    busca.mockRestore();
  });

  it('espaços e um valor em branco também não são chave', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', '   ');
    expect(chaveDoGoogle()).toBeNull();
  });
});

describe('com a chave', () => {
  beforeEach(() => vi.stubEnv('VITE_GOOGLE_MAPS_KEY', 'chave-ficticia-de-teste'));

  it('carrega o script uma vez só, com a chave, em português, e responde quando o Google chama de volta', async () => {
    const a = carregarGoogleMaps();
    const b = carregarGoogleMaps();
    expect(scripts()).toHaveLength(1);
    const url = new URL(scripts()[0]!.src);
    expect(url.searchParams.get('key')).toBe('chave-ficticia-de-teste');
    expect(url.searchParams.get('loading')).toBe('async');
    expect(url.searchParams.get('language')).toBe('pt-BR');
    expect(url.searchParams.get('region')).toBe('BR');
    const maps = { importLibrary: vi.fn() };
    janela.google = { maps };
    (janela.__iniciarGoogleMaps as () => void)();
    expect(await a).toBe(maps);
    expect(await b).toBe(maps);
    // já carregado: sem outro script
    expect(await carregarGoogleMaps()).toBe(maps);
    expect(scripts()).toHaveLength(1);
  });

  it('o script que não carrega falha com "falhou" e deixa tentar de novo', async () => {
    const primeira = carregarGoogleMaps();
    scripts()[0]!.dispatchEvent(new Event('error'));
    expect(await recusa(primeira)).toBe('falhou');
    expect(scripts()).toHaveLength(0);
    const segunda = carregarGoogleMaps();
    expect(scripts()).toHaveLength(1);
    janela.google = { maps: {} };
    (janela.__iniciarGoogleMaps as () => void)();
    await segunda;
  });

  it('o limite do dia: depois dele, nem o script carrega até o dia seguinte', async () => {
    registrarLimiteDoDia();
    expect(limiteDoDiaAtingido()).toBe(true);
    expect(await recusa(carregarGoogleMaps())).toBe('limite');
    expect(scripts()).toHaveLength(0);
    // a marca de ontem não vale
    localStorage.setItem('escalas2gb.mapa-limite', '2000-01-01');
    expect(limiteDoDiaAtingido()).toBe(false);
    expect(localStorage.getItem('escalas2gb.mapa-limite')).not.toBe(hoje() + 'x');
  });

  it('esquecer o limite deixa tentar de novo (a chave pode ter sido corrigida no Google Cloud)', async () => {
    registrarLimiteDoDia();
    esquecerLimiteDoDia();
    expect(limiteDoDiaAtingido()).toBe(false);
  });

  it('o script que não responde em 15 s falha com "falhou" e deixa tentar de novo', async () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_KEY', 'chave-ficticia-de-teste');
    vi.useFakeTimers();
    try {
      const p = recusa(carregarGoogleMaps());
      await vi.advanceTimersByTimeAsync(15_001);
      expect(await p).toBe('falhou');
      expect(scripts()).toHaveLength(0);
      const outra = carregarGoogleMaps();
      expect(scripts()).toHaveLength(1);
      // termina o carregamento, para não deixar pedido pendente para o teste seguinte
      janela.google = { maps: {} };
      (janela.__iniciarGoogleMaps as () => void)();
      await outra;
    } finally {
      vi.useRealTimers();
    }
  });

  it('o Google avisa que a chave ou a cota falhou (gm_authFailure): vira limite do dia e quem escuta é avisado', async () => {
    const aviso = vi.fn();
    const sair = aoLimite(aviso);
    void carregarGoogleMaps();
    janela.google = { maps: {} };
    (janela.__iniciarGoogleMaps as () => void)();
    (janela.gm_authFailure as () => void)();
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(limiteDoDiaAtingido()).toBe(true);
    sair();
    registrarLimiteDoDia();
    expect(aviso).toHaveBeenCalledTimes(1);
  });
});
