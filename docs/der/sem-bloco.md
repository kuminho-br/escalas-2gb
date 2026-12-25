# DER: Sem bloco

Tabelas novas que ainda não foram postas num bloco em docs/ferramentas/der/blocos.json.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0131_ese_por_unidade.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (2):** `guarnicao_ese`, `guarnicao_ese_funcao`.
- **De outros blocos, só como caixa:** `ese_item`, `funcao`, `guarnicao`, `unidade`.
- **Relações:** 6. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    guarnicao_ese {
        uuid id PK
        uuid guarnicao_id FK
        uuid unidade_id FK
        text modo
        uuid lancamento_id FK
    }
    guarnicao_ese_funcao {
        uuid id PK
        uuid guarnicao_ese_id FK
        uuid funcao_id FK
        uuid_lista acumuladas
        uuid ese_funcao_id FK
    }
    ese_item
    funcao
    guarnicao
    unidade
    guarnicao ||--o{ guarnicao_ese : "guarnicao_id"
    ese_item |o--o{ guarnicao_ese : "lancamento_id"
    unidade ||--o{ guarnicao_ese : "unidade_id"
    ese_item ||--o{ guarnicao_ese_funcao : "ese_funcao_id"
    funcao ||--o{ guarnicao_ese_funcao : "funcao_id"
    guarnicao_ese ||--o{ guarnicao_ese_funcao : "guarnicao_ese_id"
```
