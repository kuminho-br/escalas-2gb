/** "12 perguntas", "1 pergunta", "sem perguntas". */
export const quantas = (n: number) => (n === 0 ? 'sem perguntas' : `${n} ${n === 1 ? 'pergunta' : 'perguntas'}`);
/** "da 3ª SB", "do 2º GB", "de DivOp". */
export const daUnidade = (sigla: string) => `${/^\d+º/.test(sigla) ? 'do' : /^\d+ª/.test(sigla) ? 'da' : 'de'} ${sigla}`;
/** "2026-11-27" -> "27/11". */
export const diaCurto = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
