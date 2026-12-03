// O depósito de arquivos (6.88): o conteúdo fica no Postgres (`bytea`), até 4 MB, porque um pedido na Vercel vai até 4,5 MB. Serve ao material da instrução agora e às fotos e ao Acervo depois.
import type { Consulta } from '../banco/banco.ts';

import { LIMITE_DO_ARQUIVO, MSG_ARQUIVO_GRANDE, MSG_ARQUIVO_TIPO } from 'contratos';

export const TAMANHO_MAXIMO = LIMITE_DO_ARQUIVO;
/** Os tipos aceitos: PDF, Word, Excel, PowerPoint, JPG e PNG, pelo tipo que o navegador declara (ou, sem ele, pela extensão do nome). */
export const TIPOS_ACEITOS = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
] as const;
const PELA_EXTENSAO: Record<string, (typeof TIPOS_ACEITOS)[number]> = { pdf: TIPOS_ACEITOS[0], docx: TIPOS_ACEITOS[1], xlsx: TIPOS_ACEITOS[2], pptx: TIPOS_ACEITOS[3], jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };

export { MSG_ARQUIVO_GRANDE, MSG_ARQUIVO_TIPO };

/** Uma recusa do depósito (tamanho ou tipo): a rota responde 400 com a frase. */
export class RecusaDoArquivo extends Error {}

/** O tipo que vale para o arquivo: a extensão do nome precisa ser de um tipo aceito, e o tipo declarado, quando vem, precisa ser o dela (um .exe com o tipo de PDF não passa); sem tipo declarado, vale o da extensão. */
export function tipoAceito(nome: string, declarado: string): string | null {
  const daExtensao = PELA_EXTENSAO[nome.toLowerCase().split('.').at(-1) ?? ''];
  if (!daExtensao) return null;
  // o navegador às vezes não sabe o tipo (application/octet-stream ou vazio): vale a extensão
  if (!declarado || declarado === 'application/octet-stream') return daExtensao;
  return declarado === daExtensao ? daExtensao : null;
}

export type ArquivoGuardado = { id: string; nome: string; tipo: string; tamanho: number };

/** Guarda o arquivo na unidade. Recusa o que passa de 4 MB, o vazio e o tipo fora da lista. */
export async function guardarArquivo(tx: Consulta, unidadeId: string, usuarioId: string, f: { nome: string; tipo: string; conteudo: Uint8Array }): Promise<ArquivoGuardado> {
  if (f.conteudo.byteLength > TAMANHO_MAXIMO) throw new RecusaDoArquivo(MSG_ARQUIVO_GRANDE);
  const tipo = tipoAceito(f.nome, f.tipo);
  if (!tipo || f.conteudo.byteLength === 0) throw new RecusaDoArquivo(MSG_ARQUIVO_TIPO);
  const nome = f.nome.trim().slice(0, 200) || 'arquivo';
  const { rows } = await tx.query<{ id: string }>('insert into arquivo (unidade_id, nome, tipo, tamanho, conteudo, enviado_por) values ($1, $2, $3, $4, $5, $6) returning id', [unidadeId, nome, tipo, f.conteudo.byteLength, f.conteudo, usuarioId]);
  return { id: rows[0]!.id, nome, tipo, tamanho: f.conteudo.byteLength };
}

/** O arquivo com o conteúdo e a unidade dona (quem chama confere o acesso a ela); null se não existe. */
export async function lerArquivo(c: Consulta, id: string): Promise<{ unidadeId: string; nome: string; tipo: string; conteudo: Uint8Array } | null> {
  const r = (await c.query<{ unidade_id: string; nome: string; tipo: string; conteudo: Uint8Array }>('select unidade_id, nome, tipo, conteudo from arquivo where id = $1', [id])).rows[0];
  return r ? { unidadeId: r.unidade_id, nome: r.nome, tipo: r.tipo, conteudo: r.conteudo } : null;
}

/** A resposta com o arquivo: o nome no cabeçalho (com o de reserva sem acentos), sem guardar no navegador e sem adivinhar o tipo. `inline` mostra na própria página (a capa de uma publicação). */
export function respostaDoArquivo(a: { nome: string; tipo: string; conteudo: Uint8Array }, disposicao: 'attachment' | 'inline' = 'attachment'): Response {
  const ascii = a.nome.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const completo = encodeURIComponent(a.nome).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return new Response(new Uint8Array(a.conteudo), {
    headers: { 'Content-Type': a.tipo, 'Content-Disposition': `${disposicao}; filename="${ascii}"; filename*=UTF-8''${completo}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

/** Apaga o arquivo; os materiais que o usavam ficam, marcados como "arquivo apagado". */
export async function apagarArquivo(tx: Consulta, id: string): Promise<void> {
  await tx.query('delete from arquivo where id = $1', [id]);
}
