# DER: Montagem da escala

O que o escalante lança no mês: alocações, acúmulos, as funções padrão do Pronto e remoções, o estado da escala, o registro das alterações, o voluntariado, as permutas, os documentos gerados, a remessa da escala e a exportação para o ESE.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0129_exportacao_do_ese_por_intervalo.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (20):** `alocacao`, `alocacao_acumulo`, `alocacao_acumulo_retirado`, `funcao_padrao`, `funcao_padrao_acumulo`, `funcao_padrao_mes`, `remocao`, `escala_estado`, `registro_de_alteracao`, `voluntariado_lancamento`, `marca_de_blocos`, `permuta`, `permuta_item`, `oferta_de_permuta`, `resposta_a_oferta`, `modelo_impressao`, `documento_gerado`, `escala_remessa`, `ese_exportacao`, `ese_exportacao_linha`.
- **De outros blocos, só como caixa:** `escala`, `funcao`, `guarnicao`, `militar`, `servico`, `turno`, `unidade`, `usuario`.
- **Relações:** 80. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    alocacao {
        uuid id PK
        uuid militar_id FK
        uuid escala_id FK
        uuid servico_id FK
        uuid turno_id FK
        date data
        uuid guarnicao_id FK
        uuid funcao_id FK
        text origem
        bool presente
        uuid presenca_por FK
        timestamptz presenca_em
        uuid unidade_id FK
    }
    alocacao_acumulo {
        uuid id PK
        uuid alocacao_id FK
        uuid guarnicao_id FK
        uuid funcao_id FK
    }
    alocacao_acumulo_retirado {
        uuid id UK
        uuid alocacao_id PK,FK
        uuid guarnicao_id PK,FK
        uuid funcao_id PK,FK
    }
    funcao_padrao {
        uuid id UK
        uuid escala_id PK,FK
        uuid unidade_id PK,FK
        date mes PK
        uuid militar_id PK,FK
        uuid guarnicao_id FK
        uuid funcao_id FK
        uuid reserva_militar_id FK
    }
    funcao_padrao_acumulo {
        uuid id UK
        uuid escala_id PK,FK
        uuid unidade_id PK,FK
        date mes PK,FK
        uuid militar_id PK,FK
        uuid guarnicao_id PK,FK
        uuid funcao_id PK,FK
        int2 ordem
    }
    funcao_padrao_mes {
        uuid id UK
        uuid escala_id PK,FK
        uuid unidade_id PK,FK
        date mes PK
        uuid salvo_por FK
        timestamptz salvo_em
    }
    remocao {
        uuid id PK
        uuid militar_id FK
        uuid escala_id FK
        uuid servico_id FK
        uuid turno_id FK
        date data
        uuid removida_por FK
        timestamptz removida_em
        uuid guarnicao_id FK
        uuid funcao_id FK
        jsonb acumulos
        bool devolvivel
        uuid unidade_id FK
    }
    escala_estado {
        uuid id UK
        uuid escala_id PK,FK
        date mes PK
        text estado
        bool em_retificacao
        uuid mudou_por FK
        timestamptz mudou_em
        uuid unidade_id PK,FK
    }
    registro_de_alteracao {
        uuid id PK
        timestamptz em
        uuid usuario_id FK
        uuid unidade_id FK
        text tipo
        uuid militar_id FK
        uuid escala_id FK
        date mes
        date data
        jsonb antes
        jsonb depois
        text justificativa
        int8 ordem
    }
    voluntariado_lancamento {
        uuid id PK
        uuid militar_id FK
        date mes
        uuid lancado_por FK
        timestamptz lancado_em
        bool pelo_militar
    }
    marca_de_blocos {
        uuid escala_id PK,FK
        uuid unidade_id PK,FK
        bool monta
        uuid definida_por FK
        timestamptz definida_em
    }
    permuta {
        uuid id PK
        date mes
        uuid registrada_por FK
        timestamptz registrada_em
        text observacao
        uuid unidade_id FK
        int4 numero
        int4 ano
        text motivo
        text situacao
        text registrada_como
        uuid decidida_por FK
        timestamptz decidida_em
        text motivo_da_recusa
        text aviso
        text numero_sei
    }
    permuta_item {
        uuid id PK
        uuid permuta_id FK
        uuid alocacao_id FK
        uuid militar_original_id FK
        bool vigente
        date data
        uuid servico_id FK
        uuid turno_id FK
        uuid guarnicao_original_id FK
        uuid funcao_original_id FK
        uuid militar_novo_id FK
        uuid guarnicao_depois_id FK
        uuid funcao_depois_id FK
    }
    oferta_de_permuta {
        uuid id PK
        uuid alocacao_id FK
        text motivo
        uuid publicada_por FK
        timestamptz publicada_em
        text situacao
        timestamptz fechada_em
        uuid permuta_id FK
    }
    resposta_a_oferta {
        uuid id PK
        uuid oferta_id FK
        uuid militar_id FK
        uuid alocacao_id FK
        timestamptz respondida_em
        bool escolhida
    }
    modelo_impressao {
        uuid id PK
        uuid unidade_id FK
        text documento
        int4 versao
        bytea arquivo
        jsonb marcadores
        uuid enviado_por FK
        timestamptz enviado_em
    }
    documento_gerado {
        uuid id PK
        text documento
        uuid unidade_id FK
        uuid escala_id FK
        date referencia
        uuid modelo_id FK
        bytea xlsx
        bytea pdf
        uuid gerado_por FK
        timestamptz gerado_em
        bool previa
        text titulo
        jsonb previas
    }
    escala_remessa {
        uuid id PK
        uuid escala_id FK
        uuid unidade_id FK
        date mes
        text sei
        text estado_antes
        uuid remessada_por FK
        timestamptz remessada_em
        uuid desfeita_por FK
        timestamptz desfeita_em
    }
    ese_exportacao {
        uuid id PK
        uuid escala_id FK
        uuid unidade_id FK
        date mes
        text tipo
        text estado_da_escala
        timestamptz feita_em
        uuid feita_por FK
        uuid base_id FK
        int4 incluir
        int4 tirar
        date dia
        date ate
    }
    ese_exportacao_linha {
        uuid exportacao_id FK
        text acao
        date dia
        text ome
        text ponto_base
        text grupo
        text lancamento
        text turno
        text categoria
        text funcao
        text matricula
        uuid alocacao_id
    }
    escala
    funcao
    guarnicao
    militar
    servico
    turno
    unidade
    usuario
    escala |o--o{ alocacao : "escala_id"
    funcao |o--o{ alocacao : "funcao_id"
    guarnicao |o--o{ alocacao : "guarnicao_id"
    militar ||--o{ alocacao : "militar_id"
    usuario |o--o{ alocacao : "presenca_por"
    servico ||--o{ alocacao : "servico_id"
    turno ||--o{ alocacao : "turno_id"
    unidade ||--o{ alocacao : "unidade_id"
    alocacao ||--o{ alocacao_acumulo : "alocacao_id"
    funcao ||--o{ alocacao_acumulo : "funcao_id"
    guarnicao ||--o{ alocacao_acumulo : "guarnicao_id"
    alocacao ||--o{ alocacao_acumulo_retirado : "alocacao_id"
    funcao ||--o{ alocacao_acumulo_retirado : "funcao_id"
    guarnicao ||--o{ alocacao_acumulo_retirado : "guarnicao_id"
    escala |o--o{ documento_gerado : "escala_id"
    usuario |o--o{ documento_gerado : "gerado_por"
    modelo_impressao |o--o{ documento_gerado : "modelo_id"
    unidade ||--o{ documento_gerado : "unidade_id"
    escala ||--o{ escala_estado : "escala_id"
    usuario |o--o{ escala_estado : "mudou_por"
    unidade ||--o{ escala_estado : "unidade_id"
    usuario |o--o{ escala_remessa : "desfeita_por"
    escala ||--o{ escala_remessa : "escala_id"
    usuario ||--o{ escala_remessa : "remessada_por"
    unidade ||--o{ escala_remessa : "unidade_id"
    ese_exportacao |o--o{ ese_exportacao : "base_id"
    escala ||--o{ ese_exportacao : "escala_id"
    usuario ||--o{ ese_exportacao : "feita_por"
    unidade ||--o{ ese_exportacao : "unidade_id"
    ese_exportacao ||--o{ ese_exportacao_linha : "exportacao_id"
    escala ||--o{ funcao_padrao : "escala_id"
    funcao ||--o{ funcao_padrao : "funcao_id"
    guarnicao ||--o{ funcao_padrao : "guarnicao_id"
    militar ||--o{ funcao_padrao : "militar_id"
    militar |o--o{ funcao_padrao : "reserva_militar_id"
    unidade ||--o{ funcao_padrao : "unidade_id"
    funcao_padrao ||--o{ funcao_padrao_acumulo : "escala_id,unidade_id,mes,militar_id"
    funcao ||--o{ funcao_padrao_acumulo : "funcao_id"
    guarnicao ||--o{ funcao_padrao_acumulo : "guarnicao_id"
    escala ||--o{ funcao_padrao_mes : "escala_id"
    usuario |o--o{ funcao_padrao_mes : "salvo_por"
    unidade ||--o{ funcao_padrao_mes : "unidade_id"
    usuario |o--o{ marca_de_blocos : "definida_por"
    escala ||--o{ marca_de_blocos : "escala_id"
    unidade ||--o{ marca_de_blocos : "unidade_id"
    usuario |o--o{ modelo_impressao : "enviado_por"
    unidade ||--o{ modelo_impressao : "unidade_id"
    alocacao ||--o{ oferta_de_permuta : "alocacao_id"
    permuta |o--o{ oferta_de_permuta : "permuta_id"
    militar ||--o{ oferta_de_permuta : "publicada_por"
    usuario |o--o{ permuta : "decidida_por"
    usuario |o--o{ permuta : "registrada_por"
    unidade ||--o{ permuta : "unidade_id"
    alocacao |o--o{ permuta_item : "alocacao_id"
    funcao |o--o{ permuta_item : "funcao_depois_id"
    funcao |o--o{ permuta_item : "funcao_original_id"
    guarnicao |o--o{ permuta_item : "guarnicao_depois_id"
    guarnicao |o--o{ permuta_item : "guarnicao_original_id"
    militar ||--o{ permuta_item : "militar_novo_id"
    militar ||--o{ permuta_item : "militar_original_id"
    permuta ||--o{ permuta_item : "permuta_id"
    servico ||--o{ permuta_item : "servico_id"
    turno ||--o{ permuta_item : "turno_id"
    escala |o--o{ registro_de_alteracao : "escala_id"
    militar |o--o{ registro_de_alteracao : "militar_id"
    unidade ||--o{ registro_de_alteracao : "unidade_id"
    usuario |o--o{ registro_de_alteracao : "usuario_id"
    escala |o--o{ remocao : "escala_id"
    funcao |o--o{ remocao : "funcao_id"
    guarnicao |o--o{ remocao : "guarnicao_id"
    militar ||--o{ remocao : "militar_id"
    usuario |o--o{ remocao : "removida_por"
    servico ||--o{ remocao : "servico_id"
    turno ||--o{ remocao : "turno_id"
    unidade ||--o{ remocao : "unidade_id"
    alocacao ||--o{ resposta_a_oferta : "alocacao_id"
    militar ||--o{ resposta_a_oferta : "militar_id"
    oferta_de_permuta ||--o{ resposta_a_oferta : "oferta_id"
    usuario |o--o{ voluntariado_lancamento : "lancado_por"
    militar ||--o{ voluntariado_lancamento : "militar_id"
```
