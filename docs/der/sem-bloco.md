# DER: Sem bloco

Tabelas novas que ainda não foram postas num bloco em docs/ferramentas/der/blocos.json.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0100_evidencia_e_imagens_dos_modulos.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (2):** `imagem_do_modulo`, `modulo_em_evidencia`.
- **De outros blocos, só como caixa:** `arquivo`, `unidade`, `usuario`.
- **Relações:** 5. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    imagem_do_modulo {
        uuid id UK
        uuid unidade_id PK,FK
        text modulo PK
        uuid arquivo_id FK
        uuid posta_por FK
        timestamptz posta_em
    }
    modulo_em_evidencia {
        uuid id PK
        uuid unidade_id FK
        text modulo
        date ate
        uuid posto_por FK
        timestamptz posto_em
    }
    arquivo
    unidade
    usuario
    arquivo ||--o{ imagem_do_modulo : "arquivo_id"
    usuario |o--o{ imagem_do_modulo : "posta_por"
    unidade ||--o{ imagem_do_modulo : "unidade_id"
    usuario |o--o{ modulo_em_evidencia : "posto_por"
    unidade ||--o{ modulo_em_evidencia : "unidade_id"
```
