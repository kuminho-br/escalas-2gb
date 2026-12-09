-- 6.134 (item 138): a função "sem limite". A 0010 (entrega 3.1) tinha deixado `maximo` obrigatório ("não existe sem limite no sistema novo"); agora o máximo em branco quer dizer sem limite:
-- a guarnição mistura função fixa e função aberta (o Expediente: um chefe e quantos auxiliares precisar). O check da 0003 (`maximo is null or maximo >= minimo`) segue valendo para o que tem número.
alter table composicao alter column maximo drop not null;
