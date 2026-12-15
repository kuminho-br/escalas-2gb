import { createFileRoute, redirect } from '@tanstack/react-router';
import { buscaDaGrade, temBuscaDaGrade, type BuscaDaGrade } from '@/lib/busca-da-grade';

type Busca = BuscaDaGrade & { aviso?: 'outro-papel' | 'laboratorio-encerrado' | 'grade-so-na-confeccao' };

/** O endereço da tela inicial (a tela é desenhada pelo layout `_inicio`). */
export const Route = createFileRoute('/_app/_inicio/')({
  // a Grade geral era a página inicial: os favoritos antigos (/?mes=…) continuam levando a ela, agora em /grade
  validateSearch: (s: Record<string, unknown>): Busca => ({ ...buscaDaGrade(s), aviso: s.aviso === 'outro-papel' || s.aviso === 'laboratorio-encerrado' || s.aviso === 'grade-so-na-confeccao' ? s.aviso : undefined }),
  beforeLoad: ({ search }) => {
    const { aviso: _aviso, ...grade } = search;
    if (temBuscaDaGrade(grade)) throw redirect({ to: '/grade', search: grade });
  },
});
