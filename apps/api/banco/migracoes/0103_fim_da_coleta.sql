-- Entrega 6.186.1: o fim da coleta do voluntariado (item 197). Desde a 6.186 o voluntariado se muda de hoje até o fim do mês seguinte, sem abrir nem fechar coleta, e nada lê esta tabela.
-- As linhas de `auditoria` de quando ela existia ficam. Roda numa transação só (a do migrador), vale para o esquema real e o espelho e pode rodar de novo.
drop table if exists voluntariado_coleta;
