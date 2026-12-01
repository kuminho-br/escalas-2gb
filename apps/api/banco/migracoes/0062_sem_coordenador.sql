-- Entrega 6.94: o quinto nível (Coordenador, `gestor_lateral`) deixa de existir. Quem o tinha passa a gestor na mesma unidade e no mesmo período (decisão do usuário, 30/11/2026); a camada de
-- visão dele sai de "Quem vê o quê". Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema (vale para o real e para o espelho).

-- 1. a conversão. Quem já é gestor na mesma unidade com um período que se sobrepõe fica só com a linha de gestor (a do Coordenador é apagada), para não ferir a regra de períodos sobrepostos.
do $$
declare
  apagadas int;
  convertidas int;
begin
  delete from papel_usuario l
   where l.papel = 'gestor_lateral'
     and exists (select 1 from papel_usuario g
                  where g.papel = 'gestor' and g.usuario_id = l.usuario_id and g.unidade_id = l.unidade_id
                    and daterange(g.desde, g.ate, '[]') && daterange(l.desde, l.ate, '[]'));
  get diagnostics apagadas = row_count;
  update papel_usuario set papel = 'gestor' where papel = 'gestor_lateral';
  get diagnostics convertidas = row_count;
  raise notice '0062: % linha(s) do Coordenador convertida(s) em gestor, % apagada(s) por já haver gestor no período', convertidas, apagadas;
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
