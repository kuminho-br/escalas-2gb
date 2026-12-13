import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirPorGet } from '@/api/cliente';

// 6.176: o PDF que o navegador não deixa abrir em aba nova é baixado. Tudo fictício. (O vitest só roda `.test.tsx`: este arquivo não tem JSX, mas leva a mesma extensão.)
const CAMINHO = '/api/visualizacao/documentos/d1/pdf';
const resposta = (cabecalhos: Record<string, string> = {}) => new Response(new Blob(['%PDF-1.4 fictício']), { status: 200, headers: { 'Content-Type': 'application/pdf', ...cabecalhos } });
let baixados: { href: string; nome: string }[];

beforeEach(() => {
  baixados = [];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:pdf-ficticio'), revokeObjectURL: vi.fn() }));
  // o clique no link de download não faz nada no jsdom: só anota o que seria baixado
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    baixados.push({ href: this.href, nome: this.download });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('abrirPorGet (6.176)', () => {
  it('com a aba aberta, ela vai para o endereço do arquivo, devolve "aba" e nada é baixado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => resposta()));
    const aba = { location: { href: '' }, close: vi.fn() };
    vi.stubGlobal('open', vi.fn(() => aba));
    expect(await abrirPorGet(CAMINHO)).toBe('aba');
    expect(aba.location.href).toBe('blob:pdf-ficticio');
    expect(aba.close).not.toHaveBeenCalled();
    expect(baixados).toEqual([]);
  });

  it('com o pop-up bloqueado nas duas tentativas, baixa o arquivo uma vez só, com o nome do cabeçalho, e devolve "baixado" (Review Focus 2)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => resposta({ 'Content-Disposition': 'attachment; filename="Efetivo do dia 12-12.pdf"' })));
    const abrir = vi.fn(() => null);
    vi.stubGlobal('open', abrir);
    expect(await abrirPorGet(CAMINHO)).toBe('baixado');
    expect(baixados).toEqual([{ href: 'blob:pdf-ficticio', nome: 'Efetivo do dia 12-12.pdf' }]);
    // a aba vazia nunca existiu; a segunda tentativa foi a do endereço do arquivo
    expect(abrir).toHaveBeenNthCalledWith(1, '', '_blank');
    expect(abrir).toHaveBeenNthCalledWith(2, 'blob:pdf-ficticio', '_blank');
  });

  it('o nome do arquivo vem também do formato com acento (filename*) e, sem o cabeçalho, é documento.pdf', async () => {
    vi.stubGlobal('open', vi.fn(() => null));
    vi.stubGlobal('fetch', vi.fn(async () => resposta({ 'Content-Disposition': "attachment; filename*=UTF-8''Escala%20de%20dezembro.pdf" })));
    await abrirPorGet(CAMINHO);
    vi.stubGlobal('fetch', vi.fn(async () => resposta()));
    await abrirPorGet(CAMINHO);
    expect(baixados.map((b) => b.nome)).toEqual(['Escala de dezembro.pdf', 'documento.pdf']);
  });

  it('a primeira tentativa bloqueada e a segunda aberta: o arquivo abre na aba, e nada é baixado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => resposta()));
    const abrir = vi.fn().mockReturnValueOnce(null).mockReturnValueOnce({ location: { href: '' }, close: vi.fn() });
    vi.stubGlobal('open', abrir);
    expect(await abrirPorGet(CAMINHO)).toBe('aba');
    expect(baixados).toEqual([]);
  });

  it('o pedido que falha fecha a aba, devolve o erro da API e não baixa nada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ erro: 'Documento não encontrado.' }), { status: 404, headers: { 'Content-Type': 'application/json' } })));
    const aba = { location: { href: '' }, close: vi.fn() };
    vi.stubGlobal('open', vi.fn(() => aba));
    await expect(abrirPorGet(CAMINHO)).rejects.toThrow('Documento não encontrado.');
    expect(aba.close).toHaveBeenCalled();
    expect(baixados).toEqual([]);
  });
});
