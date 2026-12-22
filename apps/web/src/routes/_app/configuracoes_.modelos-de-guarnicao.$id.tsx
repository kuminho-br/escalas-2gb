import { createFileRoute, redirect } from '@tanstack/react-router';

// Endereço de antes da 6.291 (favoritos e links): a ficha do modelo de guarnição voltou a ser /guarnicoes/:id, no menu da Confecção.
export const Route = createFileRoute('/_app/configuracoes_/modelos-de-guarnicao/$id')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/guarnicoes/$id', params: { id: params.id }, replace: true });
  },
});
