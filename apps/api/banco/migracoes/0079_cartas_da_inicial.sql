-- Entrega 6.113: um só Pecúlio e Meu voluntariado na tela inicial. Os acessos contados da carta antiga "Pecúlio Digital" (`peculio-digital`) somam-se aos do Pecúlio (`peculio`), por pessoa e dia, e a
-- lista de cartas do banco passa a ser a do contrato: sai `peculio-digital`, entra `meu-voluntariado`. Roda numa transação só (a do migrador), é idempotente (na segunda vez não há o que somar) e não
-- usa o prefixo do esquema (vale para o real e para o espelho).
insert into acesso_a_modulo (usuario_id, carta, dia, vezes)
  select usuario_id, 'peculio', dia, vezes from acesso_a_modulo where carta = 'peculio-digital'
  on conflict (usuario_id, carta, dia) do update set vezes = acesso_a_modulo.vezes + excluded.vezes;

delete from acesso_a_modulo where carta = 'peculio-digital';

alter table acesso_a_modulo drop constraint if exists acesso_a_modulo_carta_check;
alter table acesso_a_modulo add constraint acesso_a_modulo_carta_check
  check (carta in ('escalas', 'peculio', 'estrutura', 'visualizacao', 'minha-ficha', 'meu-voluntariado', 'instrucoes', 'configuracoes'));
