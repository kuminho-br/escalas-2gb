# DER: Sem bloco

Tabelas novas que ainda não foram postas num bloco em docs/ferramentas/der/blocos.json.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0136_escala_desligada.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (1):** `escala_desligada`.
- **De outros blocos, só como caixa:** `escala`, `unidade`, `usuario`.
- **Relações:** 3. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    escala_desligada {
        uuid id PK
        uuid escala_id FK
        uuid unidade_id FK
        date desde
        date ate
        uuid desligada_por FK
    }
    escala
    unidade
    usuario
    usuario |o--o{ escala_desligada : "desligada_por"
    escala ||--o{ escala_desligada : "escala_id"
    unidade ||--o{ escala_desligada : "unidade_id"
```
