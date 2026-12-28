# DER: Militar (Pecúlio)

O cadastro do militar e tudo o que muda com o tempo: o histórico funcional (a tabela rastreio) guarda, por período, lotação, equipe, quadro e situação. Os pedidos de atualização da ficha e as notas sobre o militar (com os lembretes que viram Missão) também moram aqui.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0134_papel_na_escala_dos_oficiais.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (19):** `militar`, `posto_grad`, `quadro`, `quadro_posto_grad`, `funcao_militar`, `situacao_militar`, `rastreio`, `equipe`, `equipe_desligada`, `ancora_do_ciclo`, `afastamento`, `tipo_afastamento`, `disponibilidade`, `vinculo_externo`, `secao_editavel`, `pedido_de_atualizacao`, `pedido_campo`, `nota_do_militar`, `nota_lembrete`.
- **De outros blocos, só como caixa:** `missao`, `unidade`, `usuario`.
- **Relações:** 34. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    militar {
        uuid id PK
        text matricula UK
        uuid posto_grad_id FK
        text nome_guerra
        int4 antiguidade
        bool motorista
        text_lista cnh
        bool voluntario_pjes
        text nome_completo
        text sexo
        int2 nascimento_dia
        int2 nascimento_mes
        text telefone
        text email
        text comportamento
        text comportamento_boletim
        int2 nascimento_ano
        text cpf
        text cep
        text logradouro
        text numero
        text complemento
        text bairro
        text cidade
        text uf
        uuid funcao_militar_id FK
        bool abono_permanencia
        text email_pessoal
        text rg_funcional
        bool de_teste
        text voluntario_pjes_processo
        bool voluntario_pjes_conferido
        uuid voluntario_pjes_conferido_por FK
        timestamptz voluntario_pjes_conferido_em
        date voluntario_pjes_saiu_em
    }
    posto_grad {
        uuid id PK
        text sigla UK
        text nome
        int4 ordem UK
    }
    quadro {
        uuid id PK
        text sigla UK
        text nome
        int4 ordem UK
        bool oficial
    }
    quadro_posto_grad {
        uuid quadro_id PK,FK
        uuid posto_grad_id PK,FK
    }
    funcao_militar {
        uuid id PK
        text nome
        bool ativo
    }
    situacao_militar {
        uuid id PK
        text nome
        bool escalavel
        bool ativo
        bool padrao
    }
    rastreio {
        uuid id PK
        uuid militar_id FK
        uuid unidade_id FK
        uuid equipe_id FK
        text jornada
        date desde
        date ate
        uuid quadro_id FK
        uuid situacao_id FK
    }
    equipe {
        uuid id PK
        uuid unidade_id FK
        text nome
        int4 posicao_ciclo
        text tipo
        bool ativa
    }
    equipe_desligada {
        uuid id PK
        uuid equipe_id FK
        uuid unidade_id FK
        date desde
        date ate
    }
    ancora_do_ciclo {
        uuid id PK
        uuid unidade_id FK
        int4 posicao
        date data
        uuid definida_por FK
        timestamptz definida_em
        int8 ordem
    }
    afastamento {
        uuid id PK
        uuid militar_id FK
        date inicio
        date fim
        uuid tipo_afastamento_id FK
        text motivo
        text boletim
    }
    tipo_afastamento {
        uuid id PK
        text nome
        bool ativo
    }
    disponibilidade {
        uuid id PK
        uuid militar_id FK
        date data
        int4 inicio_min
        int4 fim_min
        text origem
        uuid marcado_por FK
        timestamptz marcado_em
    }
    vinculo_externo {
        uuid id PK
        uuid militar_id FK
        uuid unidade_id FK
        date desde
        date ate
        text observacao
    }
    secao_editavel {
        uuid id PK
        uuid unidade_id FK
        text secao
        bool editavel
        uuid definida_por FK
        timestamptz definida_em
    }
    pedido_de_atualizacao {
        uuid id PK
        uuid militar_id FK
        text situacao
        timestamptz pedido_em
        timestamptz concluido_em
        timestamptz visto_em
    }
    pedido_campo {
        uuid id PK
        uuid pedido_id FK
        text secao
        text campo
        jsonb valor_atual
        jsonb valor_pedido
        text situacao
        text motivo
        uuid decidido_por FK
        timestamptz decidido_em
        uuid analisando_por FK
        timestamptz analisando_desde
        timestamptz ciente_em
    }
    nota_do_militar {
        uuid id PK
        uuid militar_id FK
        text texto
        date prazo
        text modulo
        uuid autor_id FK
        timestamptz criada_em
        timestamptz encerrada_em
        uuid encerrada_por FK
        text encerrada_como
    }
    nota_lembrete {
        uuid id PK
        uuid nota_id FK
        text tipo
        uuid militar_id FK
        uuid unidade_id FK
        text assunto
        uuid missao_id FK
        int2 ordem
    }
    missao
    unidade
    usuario
    militar ||--o{ afastamento : "militar_id"
    tipo_afastamento ||--o{ afastamento : "tipo_afastamento_id"
    usuario |o--o{ ancora_do_ciclo : "definida_por"
    unidade ||--o{ ancora_do_ciclo : "unidade_id"
    usuario |o--o{ disponibilidade : "marcado_por"
    militar ||--o{ disponibilidade : "militar_id"
    unidade ||--o{ equipe : "unidade_id"
    equipe ||--o{ equipe_desligada : "equipe_id"
    unidade ||--o{ equipe_desligada : "unidade_id"
    funcao_militar |o--o{ militar : "funcao_militar_id"
    posto_grad ||--o{ militar : "posto_grad_id"
    usuario |o--o{ militar : "voluntario_pjes_conferido_por"
    usuario |o--o{ nota_do_militar : "autor_id"
    usuario |o--o{ nota_do_militar : "encerrada_por"
    militar ||--o{ nota_do_militar : "militar_id"
    militar |o--o{ nota_lembrete : "militar_id"
    missao ||--o{ nota_lembrete : "missao_id"
    nota_do_militar ||--o{ nota_lembrete : "nota_id"
    unidade |o--o{ nota_lembrete : "unidade_id"
    usuario |o--o{ pedido_campo : "analisando_por"
    usuario |o--o{ pedido_campo : "decidido_por"
    pedido_de_atualizacao ||--o{ pedido_campo : "pedido_id"
    militar ||--o{ pedido_de_atualizacao : "militar_id"
    posto_grad ||--o{ quadro_posto_grad : "posto_grad_id"
    quadro ||--o{ quadro_posto_grad : "quadro_id"
    equipe |o--o{ rastreio : "equipe_id"
    militar ||--o{ rastreio : "militar_id"
    quadro |o--o{ rastreio : "quadro_id"
    situacao_militar ||--o{ rastreio : "situacao_id"
    unidade ||--o{ rastreio : "unidade_id"
    usuario |o--o{ secao_editavel : "definida_por"
    unidade ||--o{ secao_editavel : "unidade_id"
    militar ||--o{ vinculo_externo : "militar_id"
    unidade ||--o{ vinculo_externo : "unidade_id"
```
