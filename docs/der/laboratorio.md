# DER: Laboratório

As ferramentas em teste, as sessões no espelho e o retorno de quem testou. O espelho (schema laboratorio) repete todas as tabelas deste MER.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0129_exportacao_do_ese_por_intervalo.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (3):** `ferramenta_teste`, `laboratorio_sessao`, `retorno_laboratorio`.
- **De outros blocos, só como caixa:** `usuario`.
- **Relações:** 3. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    ferramenta_teste {
        uuid id PK
        text nome
        text o_que_testar
        text caminho
        text situacao
        date inicio
        date fim
    }
    laboratorio_sessao {
        uuid usuario_id PK,FK
        uuid perfil_id
        timestamptz desde
    }
    retorno_laboratorio {
        uuid id PK
        uuid ferramenta_id FK
        uuid usuario_id FK
        text perfil_de_teste
        text tela
        text texto
        int2 nota
        timestamptz criado_em
    }
    usuario
    usuario ||--o{ laboratorio_sessao : "usuario_id"
    ferramenta_teste ||--o{ retorno_laboratorio : "ferramenta_id"
    usuario |o--o{ retorno_laboratorio : "usuario_id"
```
