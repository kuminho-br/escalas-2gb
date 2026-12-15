import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apagarArquivo, guardarArquivo, lerArquivo, MSG_ARQUIVO_GRANDE, MSG_ARQUIVO_TIPO, RecusaDoArquivo, TAMANHO_MAXIMO } from '../src/instrucoes/arquivos.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.88, Task 1: o depósito de arquivos. Dados fictícios (D7).
let api: ApiDeTeste;
const PDF = 'application/pdf';
const guardar = (nome: string, tipo: string, tamanho: number) => api.banco.transacao((tx) => guardarArquivo(tx, api.ids.secao, api.usuarios.escalante, { nome, tipo, conteudo: new Uint8Array(tamanho).fill(7) }));

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

describe('o depósito de arquivos (6.88)', () => {
  it('guarda e devolve o arquivo com o nome, o tipo e o tamanho', async () => {
    const g = await guardar('manual.pdf', PDF, 1000);
    expect(g).toMatchObject({ nome: 'manual.pdf', tipo: PDF, tamanho: 1000 });
    const lido = await lerArquivo(api.banco, g.id);
    expect(lido).toMatchObject({ unidadeId: api.ids.secao, nome: 'manual.pdf', tipo: PDF });
    // 6.213: a leitura não traz o conteúdo (só a resposta do arquivo o lê, depois do ETag)
    expect(lido).not.toHaveProperty('conteudo');
    expect((await api.banco.query<{ n: number }>('select octet_length(conteudo)::int as n from arquivo where id = $1', [g.id])).rows[0]!.n).toBe(1000);
    expect(await lerArquivo(api.banco, '00000000-0000-4000-8000-000000000000')).toBeNull();
  });

  it('arquivo maior que 4 MB é recusado com a frase; com exatamente 4 MB, passa', async () => {
    await expect(guardar('grande.pdf', PDF, TAMANHO_MAXIMO + 1)).rejects.toThrow(MSG_ARQUIVO_GRANDE);
    await expect(guardar('grande.pdf', PDF, TAMANHO_MAXIMO + 1)).rejects.toBeInstanceOf(RecusaDoArquivo);
    expect((await guardar('limite.pdf', PDF, TAMANHO_MAXIMO)).tamanho).toBe(TAMANHO_MAXIMO);
  });

  it('tipo fora da lista é recusado com a frase; os seis tipos passam, e sem tipo vale a extensão', async () => {
    await expect(guardar('programa.exe', 'application/x-msdownload', 10)).rejects.toThrow(MSG_ARQUIVO_TIPO);
    await expect(guardar('texto.txt', 'text/plain', 10)).rejects.toThrow(MSG_ARQUIVO_TIPO);
    // um .exe com o tipo de PDF no nome só passa pelo tipo declarado; sem tipo declarado, a extensão decide
    await expect(guardar('programa.exe', '', 10)).rejects.toThrow(MSG_ARQUIVO_TIPO);
    for (const [nome, tipo] of [['a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], ['a.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], ['a.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'], ['a.jpg', 'image/jpeg'], ['a.png', 'image/png']] as const) {
      expect((await guardar(nome, tipo, 10)).tipo).toBe(tipo);
    }
    expect((await guardar('sem-tipo.pdf', '', 10)).tipo).toBe(PDF);
    expect((await guardar('foto.JPEG', 'application/octet-stream', 10)).tipo).toBe('image/jpeg');
  });

  it('arquivo vazio é recusado', async () => {
    await expect(guardar('vazio.pdf', PDF, 0)).rejects.toThrow(MSG_ARQUIVO_TIPO);
  });

  it('apagar o arquivo deixa o material sem ele, marcado como arquivo apagado', async () => {
    const instrucao = await inserir(api.banco, 'instrucao', { unidade_id: api.ids.secao, titulo: 'T', inicio: '2026-12-01', fim: '2026-12-06', quem_ministra: 'X' });
    const g = await guardar('m.pdf', PDF, 10);
    const m = await inserir(api.banco, 'instrucao_material', { instrucao_id: instrucao, titulo: 'M', arquivo_id: g.id });
    await api.banco.transacao((tx) => apagarArquivo(tx, g.id));
    const linha = (await api.banco.query<{ arquivo_id: string | null; arquivo_apagado: boolean }>('select arquivo_id, arquivo_apagado from instrucao_material where id = $1', [m])).rows[0]!;
    expect(linha).toEqual({ arquivo_id: null, arquivo_apagado: true });
    expect(await lerArquivo(api.banco, g.id)).toBeNull();
  });
});
