// A API de teste com as rotas do quiz montadas sobre o próprio banco do teste (em produção elas só existem no Laboratório, sobre o espelho: `quiz-banco.test.ts` prova isso).
import { criarApp } from '../src/app.ts';
import { rotasQuiz } from '../src/quiz/rotas.ts';
import { montarApi, SEGREDO_DE_TESTE, type ApiDeTeste } from './apoio-api.ts';

export const apiComQuiz = (agora?: () => Date): Promise<ApiDeTeste> =>
  montarApi(({ banco, auth }) => {
    const app = criarApp({ banco, auth, limiteDeBuscas: Infinity, segredo: SEGREDO_DE_TESTE, agora });
    app.route('/api', rotasQuiz({ banco, auth, agora }));
    return app;
  });
