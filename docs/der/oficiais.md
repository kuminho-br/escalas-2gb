# DER: Escala dos oficiais

A rodada de cotas do mês: participantes, os oficiais de outras unidades trazidos para a escala, cotas, coberturas, saldo acumulado e o memorial de cálculo.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0135_oficiais_externo.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (7):** `oficiais_mes`, `oficiais_participante`, `oficiais_cota`, `oficiais_cobertura`, `oficiais_saldo`, `oficiais_memorial`, `oficiais_externo`.
- **De outros blocos, só como caixa:** `alocacao`, `escala`, `militar`, `unidade`, `usuario`.
- **Relações:** 16. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    oficiais_mes {
        uuid id PK
        uuid unidade_id FK
        date mes
        uuid_lista ordem_manual
        timestamptz aberto_em
        timestamptz fechada_em
        timestamptz encerrada_em
        uuid escala_id FK
    }
    oficiais_participante {
        uuid id UK
        uuid mes_id PK,FK
        uuid militar_id PK,FK
    }
    oficiais_cota {
        uuid id UK
        uuid mes_id PK,FK
        uuid militar_id PK,FK
        int4 ordem
        int4 dias
        numeric devido
        int4 cota
        bool sobra
    }
    oficiais_cobertura {
        uuid id UK
        uuid alocacao_id PK,FK
        uuid saiu_militar_id FK
    }
    oficiais_saldo {
        uuid id PK
        uuid unidade_id FK
        uuid militar_id FK
        uuid mes_id FK
        text tipo
        numeric valor
        int4 tirado
        numeric devido
        int4 turnos_dia
        int4 turnos_noite
        text motivo
        uuid usuario_id FK
        timestamptz criado_em
    }
    oficiais_memorial {
        uuid id PK
        uuid mes_id FK
        timestamptz criado_em
        uuid usuario_id FK
        text motivo
        jsonb conta
    }
    oficiais_externo {
        uuid id PK
        uuid escala_id FK
        uuid militar_id FK
        date desde
        date ate
        text observacao
    }
    alocacao
    escala
    militar
    unidade
    usuario
    alocacao ||--o{ oficiais_cobertura : "alocacao_id"
    militar ||--o{ oficiais_cobertura : "saiu_militar_id"
    oficiais_mes ||--o{ oficiais_cota : "mes_id"
    militar ||--o{ oficiais_cota : "militar_id"
    escala ||--o{ oficiais_externo : "escala_id"
    militar ||--o{ oficiais_externo : "militar_id"
    oficiais_mes ||--o{ oficiais_memorial : "mes_id"
    usuario |o--o{ oficiais_memorial : "usuario_id"
    escala ||--o{ oficiais_mes : "escala_id"
    unidade ||--o{ oficiais_mes : "unidade_id"
    oficiais_mes ||--o{ oficiais_participante : "mes_id"
    militar ||--o{ oficiais_participante : "militar_id"
    oficiais_mes |o--o{ oficiais_saldo : "mes_id"
    militar ||--o{ oficiais_saldo : "militar_id"
    unidade ||--o{ oficiais_saldo : "unidade_id"
    usuario |o--o{ oficiais_saldo : "usuario_id"
```
