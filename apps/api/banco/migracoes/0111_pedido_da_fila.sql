-- Entrega 6.210.5: a fila sem sinal das ocorrências. O aparelho guarda o que a pessoa fez sem sinal e manda de novo quando o sinal volta; cada envio leva uma chave (um uuid) e a API a reserva na mesma
-- transação da gravação, para um envio repetido (a resposta se perdeu no caminho) nunca gravar duas vezes. A tabela guarda só a chave, quem, a rota e a hora: nada do corpo, que traz as vítimas. É registro
-- técnico, como o tráfego: sem auditoria; as chaves de mais de 7 dias são apagadas a cada reserva. Roda numa transação só, é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
create table if not exists pedido_da_fila (
  chave uuid primary key,
  usuario_id uuid not null references usuario (id),
  rota text not null,
  feito_em timestamptz not null
);
create index if not exists pedido_da_fila_feito_em on pedido_da_fila (feito_em);
