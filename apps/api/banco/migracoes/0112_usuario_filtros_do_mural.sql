-- Entrega 6.228: as caixas do mural (avisos e publicações da tela inicial): "Das unidades acima", "Da minha unidade" e "Das unidades abaixo". A escolha é da conta e vale em todo aparelho, cada painel à parte:
-- { "avisos": ["acima", "minha"], "publicacoes": ["acima", "minha"] }. Nulo quer dizer o padrão (acima e minha). Sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente,
-- como o tema (0108).
alter table usuario add column if not exists filtros_do_mural jsonb;
