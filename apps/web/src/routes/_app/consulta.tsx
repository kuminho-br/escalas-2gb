import { createFileRoute, redirect } from '@tanstack/react-router';

/** O endereço antigo da Consulta de militares (favoritos, links): leva à tela equivalente do Pecúlio Geral, com a busca. */
export const Route = createFileRoute('/_app/consulta')({
  // `?unidade=` de um link antigo é ignorado: a pesquisa abre sem filtro de unidade (a lotação é da aba "Pela árvore", 6.63.1)
  validateSearch: (s: Record<string, unknown>): { texto?: string } => ({
    texto: typeof s.texto === 'string' && s.texto.trim() ? s.texto.trim() : undefined,
  }),
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/peculio/pesquisar', search, replace: true });
  },
});
