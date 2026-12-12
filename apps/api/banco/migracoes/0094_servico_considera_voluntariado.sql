-- Entrega 6.174: o serviço diz, no cadastro, se considera o voluntariado (sim/não). A opção decide se a escolha do militar confere o voluntariado (RN-48) e se os horários do serviço cortam os blocos do dia
-- nas escalas marcadas (RN-107). Antes isso era fixo no código pelo tipo (PJES e diária, sim; ordinário, não).
-- A conversão pelo tipo é só desta vez: os serviços de PJES e de diária que já existem começam ligados e os ordinários, desligados, para a escolha do militar não mudar no dia da entrega. O serviço novo nasce desligado.
-- Roda numa transação só (a do migrador), sem o prefixo do esquema (vale para o real e para o espelho) e idempotente: só age se a coluna ainda não existe, então uma segunda execução não religa o que o usuário desligou.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'servico' and column_name = 'considera_voluntariado') then
    alter table servico add column considera_voluntariado boolean not null default false;
    update servico set considera_voluntariado = true where tipo in ('pjes', 'diaria');
  end if;
end $$;
