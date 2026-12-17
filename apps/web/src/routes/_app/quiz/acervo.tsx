import { createFileRoute, redirect } from '@tanstack/react-router';

// O acervo do quiz virou o Acervo das Instruções (6.245.1): os baralhos ficam nas pastas dele. O endereço antigo leva para lá.
export const Route = createFileRoute('/_app/quiz/acervo')({
  beforeLoad: () => {
    throw redirect({ to: '/instrucoes/acervo', search: {} });
  },
});
