# DER: Sem bloco

Tabelas novas que ainda não foram postas num bloco em docs/ferramentas/der/blocos.json.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0135_oficiais_externo.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (1):** `oficiais_externo`.
- **De outros blocos, só como caixa:** `escala`, `militar`.
- **Relações:** 2. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    oficiais_externo {
        uuid id PK
        uuid escala_id FK
        uuid militar_id FK
        date desde
        date ate
        text observacao
    }
    escala
    militar
    escala ||--o{ oficiais_externo : "escala_id"
    militar ||--o{ oficiais_externo : "militar_id"
```
