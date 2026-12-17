// A situação dos módulos (6.244, item 218): cada módulo é publicado ou em desenvolvimento. Sem linha em `modulo_situacao`, vale o padrão do código (`SITUACAO_PADRAO`). O em desenvolvimento só aparece
// para os administradores e as matrículas liberadas em `modulo_liberado`. Nada aqui apaga o que o módulo gravou: a situação só decide quem vê.
import { ID_DOS_MODULOS, SITUACAO_PADRAO, type IdDoModuloComSituacao, type ModulosDoEu, type SituacaoDoModulo } from 'contratos';
import { ehAdministrador } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';

/** A situação de cada módulo, numa consulta: a linha do administrador, ou o padrão onde não há linha. */
export async function situacoesDosModulos(c: Consulta): Promise<Record<IdDoModuloComSituacao, SituacaoDoModulo>> {
  const { rows } = await c.query<{ modulo: IdDoModuloComSituacao; situacao: SituacaoDoModulo }>('select modulo, situacao from modulo_situacao');
  const situacoes = { ...SITUACAO_PADRAO };
  for (const r of rows) situacoes[r.modulo] = r.situacao;
  return situacoes;
}

/**
 * O que a conta vê: os módulos em desenvolvimento e, entre eles, os liberados. O administrador tem todos liberados; os outros, só os que têm linha para o militar da conta.
 * Na ordem de `ID_DOS_MODULOS`. São no máximo duas consultas (a situação e, para quem não é administrador, as liberações); a do administrador é a de `ehAdministrador`.
 */
export async function modulosDoEu(c: Consulta, usuarioId: string, hoje: string): Promise<ModulosDoEu> {
  const situacoes = await situacoesDosModulos(c);
  const emDesenvolvimento = ID_DOS_MODULOS.filter((m) => situacoes[m] === 'em_desenvolvimento');
  if (await ehAdministrador(c, usuarioId, hoje)) return { emDesenvolvimento, liberado: [...emDesenvolvimento] };
  const { rows } = await c.query<{ modulo: IdDoModuloComSituacao }>(
    'select l.modulo from modulo_liberado l join usuario u on u.militar_id = l.militar_id where u.id = $1 and u.ativo',
    [usuarioId],
  );
  const dele = new Set(rows.map((r) => r.modulo));
  return { emDesenvolvimento, liberado: emDesenvolvimento.filter((m) => dele.has(m)) };
}
