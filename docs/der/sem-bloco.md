# DER: Sem bloco

Tabelas novas que ainda não foram postas num bloco em docs/ferramentas/der/blocos.json.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0111_pedido_da_fila.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (1):** `pedido_da_fila`.
- **De outros blocos, só como caixa:** `usuario`.
- **Relações:** 1. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    pedido_da_fila {
        uuid chave PK
        uuid usuario_id FK
        text rota
        timestamptz feito_em
    }
    usuario
    usuario ||--o{ pedido_da_fila : "usuario_id"
```
