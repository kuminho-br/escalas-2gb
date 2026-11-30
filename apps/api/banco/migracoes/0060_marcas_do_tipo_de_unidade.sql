-- Entrega 6.92: as duas marcas do tipo de unidade, que dizem como a lotação de um militar é escrita, e o tipo "Seção administrativa".
--   aparece_na_lotacao: a unidade deste tipo entra no rótulo da lotação (Divisão não entra: o militar de uma seção não é "da divisão").
--   mostra_unidade_de_cima: o rótulo traz também a primeira unidade de cima que aparece ("1ª SB / 2º GB"); sem a marca, só a unidade ("SP").
-- Nenhuma regra nova lê o código ou o nome do tipo: os códigos "divisao" e "secao" só servem à carga abaixo, e depois tudo lê as marcas.
-- Nenhuma unidade muda de tipo: as seções administrativas o usuário cadastra. Roda numa transação só (a do migrador), é idempotente e não usa o prefixo do esquema.
alter table tipo_unidade add column if not exists aparece_na_lotacao boolean not null default true;
alter table tipo_unidade add column if not exists mostra_unidade_de_cima boolean not null default false;

-- Carga: Divisão não aparece; Seção passa a "Seção de Bombeiros" e mostra a unidade de cima.
update tipo_unidade set aparece_na_lotacao = false where codigo = 'divisao';
update tipo_unidade set nome = 'Seção de Bombeiros', mostra_unidade_de_cima = true where codigo = 'secao' and nome = 'Seção';

-- O tipo novo fica na mesma posição da Seção; só nasce uma vez (e não sobrescreve o que o usuário já tenha mudado).
insert into tipo_unidade (codigo, nome, ordem, aparece_na_lotacao, mostra_unidade_de_cima)
select 'secao_administrativa', 'Seção administrativa', t.ordem, true, false
from tipo_unidade t
where t.codigo = 'secao'
on conflict (codigo) do nothing;
