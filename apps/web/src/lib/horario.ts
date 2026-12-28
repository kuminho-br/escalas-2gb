// O horário do turno num formato só em todo o sistema (6.315 e 6.315.1, item 46): "8h às 20h". A regra mora em `contratos` (a API e o site usam a mesma); este arquivo só a entrega ao site.
export { horaDoTurno, horarioDoTurno } from 'contratos';
