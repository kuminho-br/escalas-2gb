// Quem pode usar o espelho (6.244.2, item 218): o administrador e a conta liberada em ao menos um módulo em desenvolvimento. O espelho é onde o módulo em desenvolvimento roda, com dados de teste;
// para os outros, `/api/lab/*` responde 404 e o espelho nem é consultado. Provisório: o liberado só nas Instruções alcança também as outras rotas do espelho, mas só vê dados de teste.
import { ID_DOS_MODULOS, MSG_MODULO_EM_DESENVOLVIMENTO } from 'contratos';
import type { MiddlewareHandler } from 'hono';
import { conferirSessao, ehAdministrador } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import type { Banco } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { situacoesDoProcesso } from '../modulos/guarda.ts';

/** Só o banco real é consultado (o administrador, a situação guardada no processo e as liberações): nunca o espelho. */
export async function podeUsarOEspelho(banco: Banco, usuarioId: string): Promise<boolean> {
  if (await ehAdministrador(banco, usuarioId, hojeRecife())) return true;
  const situacoes = await situacoesDoProcesso(banco);
  const emDesenvolvimento = ID_DOS_MODULOS.filter((m) => situacoes[m] === 'em_desenvolvimento');
  if (!emDesenvolvimento.length) return false;
  const { rows } = await banco.query(
    'select 1 from modulo_liberado l join usuario u on u.militar_id = l.militar_id where u.id = $1 and u.ativo and l.modulo = any($2::text[]) limit 1',
    [usuarioId, emDesenvolvimento],
  );
  return rows.length > 0;
}

/**
 * O guarda de `/api/lab/*`, antes da checagem de migração: a conta com sessão que não é do administrador nem de um liberado recebe 404 com a frase, e o espelho não é tocado.
 * Sem sessão válida o pedido segue, e a recusa de sempre (401) vem do guarda do Laboratório.
 */
export function guardaDoEspelho(banco: Banco, auth: Auth): MiddlewareHandler {
  return async (c, next) => {
    const conta = await conferirSessao(banco, auth, c.req.raw.headers);
    if (conta.ok) {
      // sem as tabelas dos módulos (a 0114 ainda não foi aplicada) a pergunta falha: o pedido segue, e a checagem de migração (ou o guarda do Laboratório) responde 503, e não 500
      const pode = await podeUsarOEspelho(banco, conta.usuarioId).catch(() => true);
      if (!pode) return c.json({ erro: MSG_MODULO_EM_DESENVOLVIMENTO }, 404);
    }
    await next();
  };
}
