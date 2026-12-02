// A adaptação (6.98.6): a unidade de baixo grava a sua cópia de um serviço, de uma guarnição ou de uma escala de cima, ligada à origem e válida a partir de um mês.

/** O cadastro que é a adaptação de um de cima: a origem, a sigla da dona dela e os meses (aaaa-mm) em que vale; `ate` nulo: segue valendo. */
export type Adaptacao = { origemId: string; de: string; desde: string; ate: string | null };
