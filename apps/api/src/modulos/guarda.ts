// O guarda do módulo em desenvolvimento (6.244.2, item 218): no real, as rotas de um módulo em desenvolvimento respondem 404, até para o administrador. Quem as usa é o espelho (`/api/lab`, só para o administrador
// e os liberados), com os dados de teste. Publicado o módulo, as rotas voltam a responder sobre o que já estava gravado: nada se apaga.
import { MSG_MODULO_EM_DESENVOLVIMENTO, type IdDoModuloComSituacao, type SituacaoDoModulo } from 'contratos';
import { Hono, type Env, type MiddlewareHandler } from 'hono';
import type { Banco } from '../banco/banco.ts';
import { situacoesDosModulos } from './situacao.ts';

type Situacoes = Record<IdDoModuloComSituacao, SituacaoDoModulo>;

/**
 * Quanto tempo o processo guarda a situação dos módulos. A API roda em vários processos e o `PUT` só limpa o do próprio pedido: nos outros a mudança (publicar, recolher, liberar) leva até este prazo,
 * por isso ele é curto. A consulta é de poucas linhas.
 */
const VALE_MS = 5_000;
let guardadas = new WeakMap<Banco, { ate: number; situacoes: Situacoes }>();
/** Sobe a cada limpeza: a leitura que estava no ar quando alguém limpou não regrava a cópia velha. */
let geracao = 0;

/** A situação de cada módulo, guardada no processo por 5 s por banco (uma consulta a cada tanto, e não uma por pedido). */
export async function situacoesDoProcesso(banco: Banco): Promise<Situacoes> {
  const agora = Date.now();
  const g = guardadas.get(banco);
  if (g && g.ate > agora) return g.situacoes;
  const daLeitura = geracao;
  const situacoes = await situacoesDosModulos(banco);
  // o `PUT` limpou enquanto a leitura corria: ela responde ao pedido que a fez, mas o que leu pode já ser velho
  if (daLeitura === geracao) guardadas.set(banco, { ate: agora + VALE_MS, situacoes });
  return situacoes;
}

/** Esquece o que o processo guardou: o `PUT` da situação a chama, e os testes que mudam a tabela direto. */
export function limparCacheDasSituacoes(): void {
  geracao++;
  guardadas = new WeakMap();
}

/** 404 com a frase se o módulo está em desenvolvimento; senão segue. Uma consulta, a de `situacoesDosModulos`, no máximo a cada 5 s. */
export function guardaDoModulo(banco: Banco, modulo: IdDoModuloComSituacao): MiddlewareHandler {
  return async (c, next) => {
    if ((await situacoesDoProcesso(banco))[modulo] === 'em_desenvolvimento') return c.json({ erro: MSG_MODULO_EM_DESENVOLVIMENTO }, 404);
    await next();
  };
}

/**
 * As mesmas rotas do módulo, cada uma com o guarda na frente. O guarda vai em cada rota (e não num `use('*')`), porque o módulo divide o prefixo `/api` com todos os outros:
 * só as rotas do próprio módulo são guardadas, e a rota nova do módulo nasce guardada.
 */
export function comGuardaDoModulo<E extends Env>(rotas: Hono<E>, banco: Banco, modulo: IdDoModuloComSituacao): Hono<E> {
  const guardado = new Hono<E>();
  const guarda = guardaDoModulo(banco, modulo);
  for (const r of rotas.routes) guardado.on(r.method, r.path, guarda, r.handler as never);
  return guardado;
}
