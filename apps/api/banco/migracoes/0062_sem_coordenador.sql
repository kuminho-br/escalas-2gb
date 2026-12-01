-- Entrega 6.94: o quinto nível (Coordenador, `gestor_lateral`) deixa de existir. Quem o tinha passa a gestor na mesma unidade e no mesmo período (decisão do usuário, 30/11/2026); a camada de
-- visão dele sai de "Quem vê o quê". Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

-- 1. a conversão. A linha do Coordenador só é apagada quando um período de gestor da mesma pessoa e unidade a cobre inteira (sobraria uma linha repetida); se o gestor cobre só uma parte, ela é
-- convertida, para ninguém perder o nível no pedaço que fica de fora (a tabela admite duas linhas de gestor que se sobrepõem, e a pessoa só aparece uma vez onde se lê o nível).
do $$
declare
  apagadas int;
  convertidas int;
begin
  delete from papel_usuario l
   where l.papel = 'gestor_lateral'
     and exists (select 1 from papel_usuario g
                  where g.papel = 'gestor' and g.usuario_id = l.usuario_id and g.unidade_id = l.unidade_id
                    and daterange(g.desde, g.ate, '[]') @> daterange(l.desde, l.ate, '[]'));
  get diagnostics apagadas = row_count;
  update papel_usuario set papel = 'gestor' where papel = 'gestor_lateral';
  get diagnostics convertidas = row_count;
  raise notice '0062: % linha(s) do Coordenador convertida(s) em gestor, % apagada(s) por já haver gestor cobrindo o período inteiro', convertidas, apagadas;
end $$;

-- 2. a camada do quinto nível sai da borda das camadas de visão
delete from visao_bloco where camada = 'gestor_lateral';
alter table visao_bloco drop constraint if exists visao_bloco_camada_check;
alter table visao_bloco add constraint visao_bloco_camada_check check (camada in ('todos', 'oficial'));

-- 3. o nível sai do que se pode gravar, e o gatilho que o limitava à raiz some
drop trigger if exists papel_gestor_lateral on papel_usuario;
drop function if exists papel_gestor_lateral_fora_da_raiz();
alter table papel_usuario drop constraint if exists papel_usuario_papel_check;
alter table papel_usuario add constraint papel_usuario_papel_check check (papel in ('administrador', 'gestor', 'escalante'));
