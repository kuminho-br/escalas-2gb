// Quem tem poder sobre um militar, por módulo (6.130): as notas e as Habilitações da ficha usam a mesma pergunta.
import type { ModuloDaNota } from 'contratos';
import { CADASTRO, ehAdministrador, podeNoAssunto, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { unidadeAtualDoMilitar, unidadesDoAcesso } from './alterar-situacao.ts';

/**
 * Quem tem poder sobre o módulo no militar: no Pecúlio, quem cuida do Pecúlio da lotação dele (o nível na unidade ou acima, ou a competência); nas Escalas, quem escala o militar (o nível em
 * alguma unidade em que ele está, ou a competência de Escalas). Sem lotação, só o administrador.
 */
export async function poderNoModulo(c: Consulta, usuarioId: string, militarId: string, modulo: ModuloDaNota, hoje: string): Promise<boolean> {
  const lotacao = await unidadeAtualDoMilitar(c, militarId, hoje);
  if (!lotacao) return ehAdministrador(c, usuarioId, hoje);
  if (modulo === 'peculio') return podeNoAssunto(c, usuarioId, 'peculio', { unidadeId: lotacao }, hoje);
  for (const u of await unidadesDoAcesso(c, militarId)) if (await temPapel(c, usuarioId, u, CADASTRO, hoje)) return true;
  return podeNoAssunto(c, usuarioId, 'escalas', { unidadeId: lotacao }, hoje);
}
