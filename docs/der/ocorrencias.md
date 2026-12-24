# DER: Ocorrências

O registro de ocorrências do 2º GB: os catálogos (natureza, grupo, subgrupo, motivo, município), a área de atendimento, quem despacha, a baixa das guarnições, a ocorrência com o andamento e o empenho e as chaves da fila sem sinal.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0129_exportacao_do_ese_por_intervalo.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (14):** `ocorrencia`, `ocorrencia_andamento`, `ocorrencia_empenho`, `ocorrencia_empenho_militar`, `ocorrencia_natureza`, `ocorrencia_grupo`, `ocorrencia_subgrupo`, `ocorrencia_motivo`, `municipio`, `ocorrencia_area_de_atendimento`, `despachante_habilitado`, `despacho_assumido`, `guarnicao_baixa`, `pedido_da_fila`.
- **De outros blocos, só como caixa:** `funcao`, `guarnicao`, `militar`, `unidade`, `usuario`.
- **Relações:** 31. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    ocorrencia {
        uuid id PK
        uuid unidade_id FK
        text codigo_ibge FK
        uuid natureza_id FK
        uuid grupo_id FK
        uuid subgrupo_id FK
        text outro
        text estado
        timestamptz acionada_em
        date dia_de_servico
        int2 turno_do_mapa
        text endereco
        numeric latitude
        numeric longitude
        text relato
        text origem_do_chamado
        text protocolo_externo
        int4 numero_de_vitimas
        text estado_das_vitimas
        bool oficial_acionado
        uuid registrada_por FK
        timestamptz registrada_em
        timestamptz encerrada_em
        uuid motivo_id FK
        text resumo_final
        text danos_materiais
        bool houve_apoio
        text apoio_quais
        text causa_provavel
        text situacao_do_local
        text avcb
        numeric area_atingida
        text area_unidade
        uuid finalizada_por FK
        timestamptz atualizado_em
    }
    ocorrencia_andamento {
        uuid id PK
        uuid ocorrencia_id FK
        timestamptz quando
        uuid registrado_por FK
        timestamptz registrado_em
        text situacao
        text acoes
        text riscos
        bool precisa_reforco
        text apoio
        text previsao
    }
    ocorrencia_empenho {
        uuid id PK
        uuid ocorrencia_id FK
        uuid guarnicao_id FK
        timestamptz empenhada_em
        uuid empenhada_por FK
        timestamptz saiu_do_quartel
        timestamptz chegou_ao_local
        timestamptz saiu_do_local
        timestamptz chegou_ao_hospital
        timestamptz saiu_do_hospital
        timestamptz chegou_no_zero
        uuid desviada_para FK
    }
    ocorrencia_empenho_militar {
        uuid id PK
        uuid empenho_id FK
        uuid militar_id FK
        uuid funcao_id FK
    }
    ocorrencia_natureza {
        uuid id PK
        text nome UK
        int4 ordem_no_mapa
    }
    ocorrencia_grupo {
        uuid id PK
        uuid natureza_id FK
        text nome
    }
    ocorrencia_subgrupo {
        uuid id PK
        uuid grupo_id FK
        text nome
        bool pede_area
    }
    ocorrencia_motivo {
        uuid id PK
        text nome UK
        text conta_no_mapa
        text linha_no_mapa
        bool exige_classificacao
    }
    municipio {
        uuid id UK
        text codigo_ibge PK
        text nome
    }
    ocorrencia_area_de_atendimento {
        uuid id PK
        text codigo_ibge FK,UK
        uuid unidade_id FK
    }
    despachante_habilitado {
        uuid id PK
        uuid unidade_id FK
        uuid militar_id FK
        uuid incluido_por FK
        timestamptz incluido_em
        uuid tirado_por FK
        timestamptz tirado_em
    }
    despacho_assumido {
        uuid id PK
        uuid militar_id FK
        uuid unidade_id FK
        date dia_de_servico
        timestamptz assumido_em
    }
    guarnicao_baixa {
        uuid id PK
        uuid guarnicao_id FK
        timestamptz desde
        text motivo
        timestamptz previsao_de_volta
        uuid marcada_por FK
        timestamptz voltou_em
        uuid voltou_por FK
    }
    pedido_da_fila {
        uuid chave PK
        uuid usuario_id FK
        text rota
        timestamptz feito_em
    }
    funcao
    guarnicao
    militar
    unidade
    usuario
    usuario |o--o{ despachante_habilitado : "incluido_por"
    militar ||--o{ despachante_habilitado : "militar_id"
    usuario |o--o{ despachante_habilitado : "tirado_por"
    unidade ||--o{ despachante_habilitado : "unidade_id"
    militar ||--o{ despacho_assumido : "militar_id"
    unidade ||--o{ despacho_assumido : "unidade_id"
    guarnicao ||--o{ guarnicao_baixa : "guarnicao_id"
    usuario |o--o{ guarnicao_baixa : "marcada_por"
    usuario |o--o{ guarnicao_baixa : "voltou_por"
    municipio ||--o{ ocorrencia : "codigo_ibge"
    usuario |o--o{ ocorrencia : "finalizada_por"
    ocorrencia_grupo |o--o{ ocorrencia : "grupo_id"
    ocorrencia_motivo |o--o{ ocorrencia : "motivo_id"
    ocorrencia_natureza ||--o{ ocorrencia : "natureza_id"
    usuario ||--o{ ocorrencia : "registrada_por"
    ocorrencia_subgrupo |o--o{ ocorrencia : "subgrupo_id"
    unidade ||--o{ ocorrencia : "unidade_id"
    ocorrencia ||--o{ ocorrencia_andamento : "ocorrencia_id"
    usuario ||--o{ ocorrencia_andamento : "registrado_por"
    municipio ||--o{ ocorrencia_area_de_atendimento : "codigo_ibge"
    unidade ||--o{ ocorrencia_area_de_atendimento : "unidade_id"
    ocorrencia_empenho |o--o{ ocorrencia_empenho : "desviada_para"
    usuario |o--o{ ocorrencia_empenho : "empenhada_por"
    guarnicao ||--o{ ocorrencia_empenho : "guarnicao_id"
    ocorrencia ||--o{ ocorrencia_empenho : "ocorrencia_id"
    ocorrencia_empenho ||--o{ ocorrencia_empenho_militar : "empenho_id"
    funcao |o--o{ ocorrencia_empenho_militar : "funcao_id"
    militar ||--o{ ocorrencia_empenho_militar : "militar_id"
    ocorrencia_natureza ||--o{ ocorrencia_grupo : "natureza_id"
    ocorrencia_grupo ||--o{ ocorrencia_subgrupo : "grupo_id"
    usuario ||--o{ pedido_da_fila : "usuario_id"
```
