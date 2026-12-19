-- Entrega 6.265 (item 236): o serviço diz, no cadastro, quem o tira: o militar do Pronto, o do Adm ou os dois ("Quem tira"). As recusas e as marcas da jornada (RN-03, antes só para o Pronto e o Saldo, reconhecidos
-- pelo nome) passam a ler essa marca (RN-174); o nome do serviço deixa de decidir a jornada.
-- A conversão pelo nome e pelo tipo é só desta vez: o Pronto começa `pronto`; o Saldo e o Expediente, `adm`; os demais (PJES, Diária e os outros ordinários), `ambas`, para a escolha do militar não mudar no dia da entrega. O serviço novo nasce `ambas`.
-- Roda numa transação só (a do migrador), sem o prefixo do esquema (vale para o real e para o espelho) e idempotente: só age se a coluna ainda não existe, então uma segunda execução não desfaz o que o usuário marcou.
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'servico' and column_name = 'quem_tira') then
    alter table servico add column quem_tira text not null default 'ambas' check (quem_tira in ('pronto', 'adm', 'ambas'));
    update servico set quem_tira = 'pronto' where lower(btrim(nome)) = 'pronto';
    update servico set quem_tira = 'adm' where lower(btrim(nome)) in ('saldo', 'expediente');
  end if;
end $$;
