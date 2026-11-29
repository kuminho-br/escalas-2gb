-- Entrega 6.87: o endereço da unidade, em campos separados como o do militar. Todos nulos: a unidade sem endereço usa o da unidade de cima mais próxima que tenha cidade (a cidade sai no documento da permuta).
-- Roda numa transação só (a do migrador), é idempotente e não usa `public.` (vale para o real e para o espelho).
alter table unidade
  add column if not exists cep text,
  add column if not exists logradouro text,
  add column if not exists numero text,
  add column if not exists complemento text,
  add column if not exists bairro text,
  add column if not exists cidade text,
  add column if not exists uf char(2);
