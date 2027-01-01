# Esquema do banco: a escala dos oficiais

Parte do [esquema do banco](../2026-11-16-esquema-banco.md). A escala dos oficiais é uma escala comum com a distribuição "rodada de cotas"; as regras estão em [escala-dos-oficiais.md](../../../negocio/regras/escala-dos-oficiais.md).

Cada serviço da escala tem um papel (`escala_servico.papel`, migração `0134_papel_na_escala_dos_oficiais`): `saldo`, o da rodada, ou `lancado_antes`, os lançados à mão antes dela, como o JES. O nome do serviço não decide mais. Os lugares do mês são um por dia e por turno do serviço de papel `saldo`.

Os lançamentos são `alocacao` comuns da escala (os lançados antes com `origem = 'manual'`; o Saldo da rodada com `origem = 'distribuicao'`); o lugar vazio não é gravado. Todas as tabelas têm auditoria.

### oficiais_mes
Um mês de uma escala de rodada de cotas (único por escala e mês, `mes` no dia 1). `unidade_id` é a unidade do saldo. `ordem_manual` guarda a ordem à mão dos oficiais sem antiguidade. 

As etapas: `aberto_em` ("Abrir o mês": daí em diante há cotas), `fechada_em` (a primeira publicação: as cotas param de mudar) e `encerrada_em` (a remessa: o saldo não muda mais). O banco só aceita fechar um mês aberto e encerrar um fechado. Entre abrir e fechar, as cotas se refazem sozinhas. 

Antes da 6.142 as duas últimas vinham dos botões "Fechar" e "Encerrar". Criada na `0027_escala_dos_oficiais`; a `0036_oficiais_escala_comum` a ligou à escala (`escala_id`) e renomeou `cotas_em` para `aberto_em`.

### oficiais_participante
Quem o gestor marcou para a rodada do mês (uma linha por mês e militar). Ser elegível (QOC ou QOA, com situação que deixa escalar, na unidade ou abaixo, ou trazido de outra unidade em `oficiais_externo`) não basta: só o marcado entra nas cotas. O mês novo vem com as marcas do anterior (no primeiro, ninguém vem marcado), e a tela marca como "novo" quem não participou no mês anterior. Apagar o mês apaga as marcas. Migração `0030_oficiais_participantes`.

### oficiais_externo
O oficial de outra unidade que o gestor traz para a rodada, por período (`desde`, `ate` opcional) e com `observacao` opcional. Os períodos do mesmo oficial na mesma escala não se sobrepõem, e um gatilho só aceita escala de rodada de cotas. Migração `0135_oficiais_externo`.

### oficiais_cota
A cota de saldo de cada participante, gravada na última vez em que as cotas foram feitas: a `ordem` (única no mês), os `dias` presentes, o `devido` com seis casas, a `cota` inteira e a `sobra` (se recebeu o turno a mais). Migração `0027_escala_dos_oficiais`.

### oficiais_cobertura
Quem saiu de um lugar quando o nome foi trocado com as cotas já congeladas (`saiu_militar_id`): quem cobre ganha o turno, e quem saiu não fica devendo. Uma por alocação; apagar a alocação apaga a cobertura. Migração `0036_oficiais_escala_comum`.

### oficiais_saldo
Os lançamentos do saldo de cada oficial, por unidade; o saldo acumulado é a soma de `valor`. Três tipos:

- `mes`: calculado na publicação e refeito a cada republicação, com o tirado, o devido e os turnos de dia e de noite;
- `entrada`: a média de quem já estava, para quem chega;
- `ajuste`: lançado pelo gestor, com `motivo` obrigatório (até 200) e o usuário.

Só o ajuste pode não ter mês; fora dele, há um por oficial, mês e tipo. Nos turnos, "dia" ou "noite" vem do horário em que o turno começa. Migração `0027_escala_dos_oficiais`.

### oficiais_memorial
Cada recálculo das cotas e do saldo: quando, quem, o `motivo` e a `conta` inteira (`jsonb`), para explicar o número depois. Migração `0039_oficiais_memorial`.

### dia_vermelho
Um dia ruim, que ninguém quer tirar, marcado pelo escalante. Ligado à escala (e não ao mês dos oficiais), para servir às outras escalas depois; desde a `0066_unidade_nas_tabelas_do_mes`, também à unidade (chave: escala, unidade e dia). Apagar a escala apaga os dias. Conta só no serviço ordinário e não muda a cota. Migração `0037_dias_vermelhos`.
