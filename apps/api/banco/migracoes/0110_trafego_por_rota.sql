-- Entrega 6.214: o medidor de tráfego do banco. Um contador por dia (de Recife), rota (o padrão, como /api/militares/:id, nunca o caminho com ids) e método: quantas chamadas, consultas, linhas e bytes
-- a rota leu do banco e mandou ao navegador. É contador, não dado: sem usuário, militar ou parâmetro, e sem auditoria. Roda numa transação só, é idempotente e não usa o prefixo do esquema
-- (vale para o real e para o espelho).
create table if not exists trafego_por_rota (
  dia date not null,
  rota text not null,
  metodo text not null,
  chamadas bigint not null default 0,
  consultas bigint not null default 0,
  linhas bigint not null default 0,
  bytes_lidos bigint not null default 0,
  bytes_enviados bigint not null default 0,
  primary key (dia, rota, metodo)
);
