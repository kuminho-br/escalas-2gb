# DER do banco

O diagrama entidade-relacionamento do banco do sistema: tabelas, colunas e chaves, tirados das próprias migrações. Mostra o schema `public`; o espelho do Laboratório (schema `laboratorio`) repete as mesmas tabelas. O que cada tabela significa fica no [esquema do banco](../superpowers/specs/2026-11-16-esquema-banco.md).

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0136_escala_desligada.sql`. Não edite à mão: rode o script de novo.

## Como ler

- `||--o{`: uma linha da tabela de cima para várias da de baixo, e a chave é obrigatória. `|o--o{`: a chave pode ficar vazia.
- O rótulo da linha é a coluna que aponta. `PK` é chave primária, `FK` estrangeira e `UK` única.
- Caixa sem colunas: tabela de outro bloco. Tipo terminado em `_lista`: lista de valores (array).

## Blocos

| Bloco | Tabelas | Relações |
|---|---|---|
| [Estrutura, contas e acesso](estrutura.md) | 22 | 32 |
| [Militar (Pecúlio)](militar.md) | 19 | 34 |
| [Cadastros da escala](cadastros.md) | 25 | 48 |
| [Montagem da escala](montagem.md) | 20 | 80 |
| [Escala dos oficiais](oficiais.md) | 7 | 16 |
| [Comunicação, instrução e enquete](comunicacao.md) | 31 | 92 |
| [Ocorrências](ocorrencias.md) | 14 | 31 |
| [Laboratório](laboratorio.md) | 3 | 3 |
| [Sem bloco](sem-bloco.md) | 1 | 3 |
| [Visão geral](geral.md) | 142 | 339 |

O agrupamento fica em [blocos.json](../ferramentas/der/blocos.json). A página publicada, com os mesmos diagramas e botões para copiar o Mermaid, está em [Páginas publicadas](../LEIAME.md#páginas-publicadas).
