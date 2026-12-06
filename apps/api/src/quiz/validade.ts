// Uma sala aberta há mais que isto foi esquecida (o celular de quem conduzia morreu, ou ninguém tocou em "Encerrar"): ela sai das salas e é encerrada quando outra abre na unidade.
export const VALIDADE_DA_SALA_MS = 12 * 3_600_000;
export const limiteDaSala = (agora: Date) => new Date(agora.getTime() - VALIDADE_DA_SALA_MS);
