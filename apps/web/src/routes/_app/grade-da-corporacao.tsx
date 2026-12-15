import { createFileRoute, redirect } from '@tanstack/react-router';

// O endereço antigo da Grade da Visualização (6.159, fechada na 6.213): vai para a tela inicial, com o aviso de onde a Grade geral ficou.
export const Route = createFileRoute('/_app/grade-da-corporacao')({
  beforeLoad: () => {
    throw redirect({ to: '/', search: { aviso: 'grade-so-na-confeccao' }, replace: true });
  },
});
