-- Entrega 6.102.7: a posição da unidade no mapa (latitude e longitude), ao lado do endereço da 0056. As duas ou nenhuma: a unidade sem posição não aparece no mapa.
-- Roda numa transação só (a do migrador), é idempotente e não usa `public.` (vale para o real e para o espelho).
alter table unidade
  add column if not exists latitude numeric(9,6),
  add column if not exists longitude numeric(9,6);

alter table unidade drop constraint if exists unidade_posicao_inteira;
alter table unidade add constraint unidade_posicao_inteira check ((latitude is null) = (longitude is null));
alter table unidade drop constraint if exists unidade_posicao_no_intervalo;
alter table unidade add constraint unidade_posicao_no_intervalo check (latitude between -90 and 90 and longitude between -180 and 180);
