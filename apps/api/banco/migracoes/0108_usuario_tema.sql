-- Entrega 6.208 (item 195): o tema da conta. "padrao" é como hoje (a tela inicial escura, o resto claro); "escuro" leva o escuro a todas as telas; "claro" (a tela inicial clara) ainda não é oferecido.
-- Vale em todo aparelho em que a pessoa entrar, como o "Som e vibração" (0095). Sem o prefixo do esquema (vale para o real e para o espelho do Laboratório) e idempotente: uma segunda execução não mexe
-- no que a pessoa escolheu.
alter table usuario add column if not exists tema text not null default 'padrao' check (tema in ('padrao', 'claro', 'escuro'));
