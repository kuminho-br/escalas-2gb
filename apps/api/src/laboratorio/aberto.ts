// O Laboratório está aberto? Vale `LABORATORIO_ABERTO` (contratos, 6.213): fechado, `/api/lab/*` responde 404 (o guarda está em `rotas-lab.ts`). Só os testes trocam o valor, para provar os dois estados.
import { LABORATORIO_ABERTO } from 'contratos';

let aberto = LABORATORIO_ABERTO;
export const laboratorioAberto = (): boolean => aberto;
export const definirLaboratorioAberto = (v: boolean): void => {
  aberto = v;
};
