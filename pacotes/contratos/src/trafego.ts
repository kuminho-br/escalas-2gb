// O medidor de tráfego do banco (6.214): o que cada rota leu do banco e mandou ao navegador, por dia. Só o administrador lê. Sem dado pessoal: a rota é o padrão (`/api/militares/:id`), nunca o caminho.

/** Os números de uma rota, ou a soma de várias, num período. Os bytes são os do resultado das consultas (lidos) e os do corpo da resposta (enviados). */
export type NumerosDoTrafego = { chamadas: number; consultas: number; linhas: number; bytesLidos: number; bytesEnviados: number };

export type RotaDoTrafego = NumerosDoTrafego & { rota: string; metodo: string };

/** O total de um dia, para ver o dia e a semana lado a lado. */
export type DiaDoTrafego = NumerosDoTrafego & { dia: string };

/** `dias`: quantos dias o período tem (1 ou 7), terminando em `ate`. `rotas` vem das que mais leram para as que menos leram; `semana` são sempre os 7 dias que terminam em `ate`, um por dia (zeros se não houve pedido). */
export type TrafegoDoBanco = {
  dias: 1 | 7;
  desde: string;
  ate: string;
  total: NumerosDoTrafego;
  rotas: RotaDoTrafego[];
  semana: DiaDoTrafego[];
};

export const PERIODOS_DO_TRAFEGO = [1, 7] as const;
