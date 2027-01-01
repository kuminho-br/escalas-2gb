# DER: Cadastros da escala

Serviços e turnos, funções e guarnições (com versões e composição), as escalas e as metas que dizem quantas vagas cada dia tem; cotas e dias vermelhos; o catálogo do ESE e as equivalências das funções; o serviço que cumpre cada papel (rodízio, administrativo, operacional) por unidade.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0136_escala_desligada.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (26):** `servico`, `turno`, `funcao`, `atividade`, `guarnicao`, `guarnicao_versao`, `composicao`, `escala`, `escala_servico`, `escala_vinculo_versao`, `escala_guarnicao`, `escala_desligada`, `meta_padrao_versao`, `meta_padrao_item`, `meta_dia`, `meta_dia_item`, `ordem_escala_versao`, `ordem_escala_item`, `cota`, `cota_dia`, `dia_vermelho`, `ese_item`, `guarnicao_funcao_ese`, `guarnicao_ese`, `guarnicao_ese_funcao`, `servico_do_papel`.
- **De outros blocos, só como caixa:** `militar`, `unidade`, `usuario`.
- **Relações:** 51. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    servico {
        uuid id PK
        uuid unidade_id FK
        text nome
        text tipo
        text operacao
        text rotulo_impressao
        text cor
        bool ativo
        bool tira_do_expediente
        uuid adapta_id FK
        date adaptacao_desde
        date adaptacao_ate
        bool sem_escala
        bool considera_voluntariado
        uuid ese_categoria_id FK
        text quem_tira
    }
    turno {
        uuid id PK
        uuid servico_id FK
        text letra
        time inicio
        time fim
        uuid ese_turno_id FK
    }
    funcao {
        uuid id PK
        uuid unidade_id FK
        text nome
        bool despacha_ocorrencias
        bool chefe_da_guarnicao
    }
    atividade {
        uuid id PK
        text nome
        bool ativo
    }
    guarnicao {
        uuid id PK
        uuid unidade_id FK
        text nome
        uuid atividade_id FK
        uuid adapta_id FK
        date adaptacao_desde
        date adaptacao_ate
        uuid ese_lancamento_id FK
    }
    guarnicao_versao {
        uuid id PK
        uuid guarnicao_id FK
        date vigencia_desde
        text viatura
        text tipo_viatura
        int4 prioridade
        bool ativa
        text telefone_funcional
    }
    composicao {
        uuid id PK
        uuid guarnicao_versao_id FK
        uuid funcao_id FK
        int4 minimo
        int4 maximo
        text cnh_exigida
        int4 ordem
    }
    escala {
        uuid id PK
        uuid unidade_id FK
        text nome
        text titulo
        text militares_doc
        text dias_doc
        bool ativa
        bool monta_blocos_voluntariado
        text distribuicao
        uuid adapta_id FK
        date adaptacao_desde
        date adaptacao_ate
        bool resumo_por_militar
        uuid assinante_id FK
        text assinante_funcao
        bool servico_no_pdf
    }
    escala_servico {
        uuid escala_id PK,FK
        uuid servico_id PK,FK
        int4 ordem
        text papel
    }
    escala_vinculo_versao {
        uuid id PK
        uuid escala_id FK
        date vigencia_desde
    }
    escala_guarnicao {
        uuid id PK
        uuid versao_id FK
        uuid guarnicao_id FK
        time inicio
        time fim
    }
    escala_desligada {
        uuid id PK
        uuid escala_id FK
        uuid unidade_id FK
        date desde
        date ate
        uuid desligada_por FK
    }
    meta_padrao_versao {
        uuid id PK
        uuid unidade_id FK
        date desde
    }
    meta_padrao_item {
        uuid id PK
        uuid versao_id FK
        uuid guarnicao_id FK
        int4 ordem
    }
    meta_dia {
        uuid id PK
        uuid unidade_id FK
        date data
    }
    meta_dia_item {
        uuid id PK
        uuid meta_dia_id FK
        uuid guarnicao_id FK
        int4 ordem
    }
    ordem_escala_versao {
        uuid id PK
        uuid escala_id FK
        date vigencia_desde
    }
    ordem_escala_item {
        uuid id UK
        uuid versao_id PK,FK
        int4 posicao PK
        uuid guarnicao_id FK
        uuid funcao_id FK
        int4 vaga
    }
    cota {
        uuid id PK
        date mes
        uuid unidade_id FK
        uuid servico_id FK
        int4 quantidade
        int4 prioridade
        bool acumula
    }
    cota_dia {
        uuid id UK
        uuid cota_id PK,FK
        date data PK
        int4 minimo
        int4 maximo
    }
    dia_vermelho {
        uuid id UK
        uuid escala_id PK,FK
        date dia PK
        uuid unidade_id PK,FK
    }
    ese_item {
        uuid id PK
        text tipo
        text nome
        text codigo_ese
        uuid pai_id FK
        bool so_no_editar
        bool ativo
        int4 ordem
    }
    guarnicao_funcao_ese {
        uuid id UK
        uuid guarnicao_id PK,FK
        uuid funcao_id PK,FK
        uuid ese_funcao_id FK
    }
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
    servico_do_papel {
        uuid id UK
        uuid unidade_id PK,FK
        text papel PK
        uuid servico_id FK
    }
    militar
    unidade
    usuario
    funcao ||--o{ composicao : "funcao_id"
    guarnicao_versao ||--o{ composicao : "guarnicao_versao_id"
    servico ||--o{ cota : "servico_id"
    unidade ||--o{ cota : "unidade_id"
    cota ||--o{ cota_dia : "cota_id"
    escala ||--o{ dia_vermelho : "escala_id"
    unidade ||--o{ dia_vermelho : "unidade_id"
    escala |o--o{ escala : "adapta_id"
    militar |o--o{ escala : "assinante_id"
    unidade ||--o{ escala : "unidade_id"
    usuario |o--o{ escala_desligada : "desligada_por"
    escala ||--o{ escala_desligada : "escala_id"
    unidade ||--o{ escala_desligada : "unidade_id"
    guarnicao ||--o{ escala_guarnicao : "guarnicao_id"
    escala_vinculo_versao ||--o{ escala_guarnicao : "versao_id"
    escala ||--o{ escala_servico : "escala_id"
    servico ||--o{ escala_servico : "servico_id"
    escala ||--o{ escala_vinculo_versao : "escala_id"
    ese_item |o--o{ ese_item : "pai_id"
    unidade ||--o{ funcao : "unidade_id"
    guarnicao |o--o{ guarnicao : "adapta_id"
    atividade |o--o{ guarnicao : "atividade_id"
    ese_item |o--o{ guarnicao : "ese_lancamento_id"
    unidade ||--o{ guarnicao : "unidade_id"
    guarnicao ||--o{ guarnicao_ese : "guarnicao_id"
    ese_item |o--o{ guarnicao_ese : "lancamento_id"
    unidade ||--o{ guarnicao_ese : "unidade_id"
    ese_item ||--o{ guarnicao_ese_funcao : "ese_funcao_id"
    funcao ||--o{ guarnicao_ese_funcao : "funcao_id"
    guarnicao_ese ||--o{ guarnicao_ese_funcao : "guarnicao_ese_id"
    ese_item ||--o{ guarnicao_funcao_ese : "ese_funcao_id"
    funcao ||--o{ guarnicao_funcao_ese : "funcao_id"
    guarnicao ||--o{ guarnicao_funcao_ese : "guarnicao_id"
    guarnicao ||--o{ guarnicao_versao : "guarnicao_id"
    unidade ||--o{ meta_dia : "unidade_id"
    guarnicao ||--o{ meta_dia_item : "guarnicao_id"
    meta_dia ||--o{ meta_dia_item : "meta_dia_id"
    guarnicao ||--o{ meta_padrao_item : "guarnicao_id"
    meta_padrao_versao ||--o{ meta_padrao_item : "versao_id"
    unidade ||--o{ meta_padrao_versao : "unidade_id"
    funcao ||--o{ ordem_escala_item : "funcao_id"
    guarnicao ||--o{ ordem_escala_item : "guarnicao_id"
    ordem_escala_versao ||--o{ ordem_escala_item : "versao_id"
    escala ||--o{ ordem_escala_versao : "escala_id"
    servico |o--o{ servico : "adapta_id"
    ese_item |o--o{ servico : "ese_categoria_id"
    unidade ||--o{ servico : "unidade_id"
    servico ||--o{ servico_do_papel : "servico_id"
    unidade ||--o{ servico_do_papel : "unidade_id"
    ese_item |o--o{ turno : "ese_turno_id"
    servico ||--o{ turno : "servico_id"
```
