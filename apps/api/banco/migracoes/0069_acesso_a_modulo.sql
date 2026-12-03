-- Entrega 6.102.2: os acessos da pessoa a cada carta da tela inicial, para o tamanho das cartas seguir o uso dos últimos 30 dias. Um registro por pessoa, carta e dia, com o contador.
-- É uso, não cadastro: sem auditoria. Roda numa transação só, é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).
create table if not exists acesso_a_modulo (
  usuario_id uuid not null references usuario (id) on delete cascade,
  carta text not null check (carta in ('escalas', 'peculio', 'peculio-digital', 'estrutura', 'visualizacao', 'minha-ficha', 'instrucoes', 'configuracoes')),
  dia date not null,
  vezes int not null default 1 check (vezes > 0),
  primary key (usuario_id, carta, dia)
);
