# DER: Estrutura, contas e acesso

A árvore de unidades e o que cada unidade recebe por competência; contas, sessões, níveis de acesso e o que cada camada vê; as configurações herdadas de cima e a auditoria.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0129_exportacao_do_ese_por_intervalo.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (22):** `unidade`, `tipo_unidade`, `competencia`, `parametro`, `feriado`, `usuario`, `conta`, `sessao`, `verificacao`, `codigo_de_acesso`, `pedido_de_codigo`, `papel_usuario`, `acesso_a_modulo`, `modulo_situacao`, `modulo_liberado`, `trafego_por_rota`, `visao_bloco`, `trava`, `mudanca_de_cima`, `aviso_de_mudanca`, `adaptacao_guardada`, `auditoria`.
- **De outros blocos, só como caixa:** `ese_item`, `militar`.
- **Relações:** 32. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    unidade {
        uuid id PK
        text tipo FK
        text sigla
        text nome
        uuid mae_id FK
        ltree caminho UK
        date desde
        date ate
        text cep
        text logradouro
        text numero
        text complemento
        text bairro
        text cidade
        bpchar uf
        numeric latitude
        numeric longitude
        bool atua_em_qualquer_lugar
        uuid ese_ome_id FK
        uuid ese_ponto_base_id FK
    }
    tipo_unidade {
        text codigo PK
        text nome
        int4 ordem
        uuid id
        bool aparece_na_lotacao
        bool mostra_unidade_de_cima
        bool reune_ocorrencias
        bool atende_ocorrencias
    }
    competencia {
        uuid id PK
        uuid unidade_id FK
        text assunto
        uuid alcance_unidade_id FK
        date desde
        date ate
        bool inclui_abaixo
    }
    parametro {
        uuid id PK
        text chave
        uuid unidade_id FK
        date vigencia_desde
        jsonb valor
        text norma_referencia
    }
    feriado {
        uuid id PK
        uuid unidade_id FK
        date data
        text descricao
        bool fixo
    }
    usuario {
        uuid id PK
        text nome
        text email UK
        bool email_verificado
        text imagem
        timestamptz criado_em
        timestamptz atualizado_em
        uuid militar_id FK,UK
        bool ativo
        timestamptz senha_provisoria_ate
        bool som_e_vibracao
        text tema
        jsonb filtros_do_mural
    }
    conta {
        uuid id PK
        uuid usuario_id FK
        text conta_id
        text provedor_id
        text senha
        text token_acesso
        text token_renovacao
        text token_id
        timestamptz expira_token_acesso
        timestamptz expira_token_renovacao
        text escopo
        timestamptz criado_em
        timestamptz atualizado_em
    }
    sessao {
        uuid id PK
        uuid usuario_id FK
        text token UK
        timestamptz expira_em
        text ip
        text agente
        timestamptz criado_em
        timestamptz atualizado_em
    }
    verificacao {
        uuid id PK
        text identificador
        text valor
        timestamptz expira_em
        timestamptz criado_em
        timestamptz atualizado_em
    }
    codigo_de_acesso {
        uuid militar_id FK
        uuid pedido_id PK,FK
        text codigo_resumo
        timestamptz vale_ate
        int4 tentativas
    }
    pedido_de_codigo {
        uuid id PK
        text email_resumo
        text origem_resumo
        uuid militar_id FK
        text situacao
        timestamptz criado_em
        timestamptz concluido_em
    }
    papel_usuario {
        uuid id PK
        uuid usuario_id FK
        uuid unidade_id FK
        text papel
        date desde
        date ate
        uuid delegado_de FK
    }
    acesso_a_modulo {
        uuid usuario_id PK,FK
        text carta PK
        date dia PK
        int4 vezes
    }
    modulo_situacao {
        uuid id UK
        text modulo PK
        text situacao
        uuid mudado_por FK
        timestamptz mudado_em
    }
    modulo_liberado {
        uuid id UK
        text modulo PK
        uuid militar_id PK,FK
        uuid liberado_por FK
        timestamptz liberado_em
    }
    trafego_por_rota {
        date dia PK
        text rota PK
        text metodo PK
        int8 chamadas
        int8 consultas
        int8 linhas
        int8 bytes_lidos
        int8 bytes_enviados
    }
    visao_bloco {
        uuid id UK
        text bloco PK
        text camada PK
        bool ve
    }
    trava {
        uuid id PK
        text assunto
        uuid unidade_id FK
        uuid item_id
        uuid marcada_por FK
        timestamptz marcada_em
        uuid retirada_por FK
        timestamptz retirada_em
    }
    mudanca_de_cima {
        uuid id PK
        text assunto
        uuid item_id
        uuid unidade_id FK
        text_lista o_que
        text modo
        uuid feita_por FK
        timestamptz feita_em
        uuid forcada_por FK
        timestamptz forcada_em
    }
    aviso_de_mudanca {
        uuid id PK
        uuid mudanca_id FK
        uuid adaptacao_id
        uuid unidade_id FK
        timestamptz lido_em
        uuid lido_por FK
    }
    adaptacao_guardada {
        uuid id PK
        text assunto
        uuid adaptacao_id
        uuid unidade_id FK
        uuid mudanca_id FK
        date desde
        date ate
    }
    auditoria {
        int8 id PK
        timestamptz em
        uuid usuario_id
        uuid unidade_id
        text tabela
        text registro_id
        text acao
        jsonb antes
        jsonb depois
    }
    ese_item
    militar
    usuario ||--o{ acesso_a_modulo : "usuario_id"
    mudanca_de_cima ||--o{ adaptacao_guardada : "mudanca_id"
    unidade ||--o{ adaptacao_guardada : "unidade_id"
    usuario |o--o{ aviso_de_mudanca : "lido_por"
    mudanca_de_cima ||--o{ aviso_de_mudanca : "mudanca_id"
    unidade ||--o{ aviso_de_mudanca : "unidade_id"
    militar ||--o{ codigo_de_acesso : "militar_id"
    pedido_de_codigo ||--o{ codigo_de_acesso : "pedido_id"
    unidade ||--o{ competencia : "alcance_unidade_id"
    unidade ||--o{ competencia : "unidade_id"
    usuario ||--o{ conta : "usuario_id"
    unidade ||--o{ feriado : "unidade_id"
    usuario |o--o{ modulo_liberado : "liberado_por"
    militar ||--o{ modulo_liberado : "militar_id"
    usuario |o--o{ modulo_situacao : "mudado_por"
    usuario ||--o{ mudanca_de_cima : "feita_por"
    usuario |o--o{ mudanca_de_cima : "forcada_por"
    unidade ||--o{ mudanca_de_cima : "unidade_id"
    papel_usuario |o--o{ papel_usuario : "delegado_de"
    unidade ||--o{ papel_usuario : "unidade_id"
    usuario ||--o{ papel_usuario : "usuario_id"
    unidade ||--o{ parametro : "unidade_id"
    militar |o--o{ pedido_de_codigo : "militar_id"
    usuario ||--o{ sessao : "usuario_id"
    usuario ||--o{ trava : "marcada_por"
    usuario |o--o{ trava : "retirada_por"
    unidade ||--o{ trava : "unidade_id"
    ese_item |o--o{ unidade : "ese_ome_id"
    ese_item |o--o{ unidade : "ese_ponto_base_id"
    unidade |o--o{ unidade : "mae_id"
    tipo_unidade ||--o{ unidade : "tipo"
    militar ||--o{ usuario : "militar_id"
```
