// A API de teste do quiz, com o relógio do teste (6.205: as rotas do quiz já vêm no `criarApp`, como no real).
import { criarApp } from '../src/app.ts';
import { montarApi, SEGREDO_DE_TESTE, type ApiDeTeste } from './apoio-api.ts';

export const apiComQuiz = (agora?: () => Date): Promise<ApiDeTeste> =>
  montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, segredo: SEGREDO_DE_TESTE, agora }));
