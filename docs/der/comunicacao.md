# DER: Comunicação, instrução e enquete

Avisos, publicações e leituras, arquivos e links, missões, instruções com aplicação, participação e o acervo de conteúdo, o quiz e a enquete dos destaques.

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0121_pedido_do_voluntariado.sql`. Não edite à mão: rode o script de novo.

- **Tabelas do bloco (32):** `aviso`, `publicacao`, `publicacao_leitura`, `arquivo`, `link_util`, `link_da_unidade`, `modulo_em_evidencia`, `imagem_do_modulo`, `ajuda_texto`, `missao`, `missao_destinatario`, `instrucao`, `instrucao_config`, `instrucao_material`, `instrucao_aplicacao`, `instrucao_participacao`, `instrucao_foto`, `instrucao_leitura`, `quiz_baralho`, `quiz_cartao`, `quiz_sessao`, `quiz_jogador`, `quiz_resposta`, `enquete`, `enquete_categoria`, `enquete_voto`, `enquete_visto`, `acervo_pasta`, `acervo_material`, `acervo_nome_adaptado`, `acervo_trava`, `acervo_espalhado`.
- **De outros blocos, só como caixa:** `equipe`, `funcao`, `militar`, `unidade`, `usuario`.
- **Relações:** 94. A legenda está no [índice do DER](LEIAME.md).

```mermaid
erDiagram
    aviso {
        uuid id PK
        uuid unidade_id FK
        uuid autor_id FK
        text titulo
        text texto
        bool fixado
        date vale_ate
        timestamptz publicado_em
        timestamptz retirado_em
        uuid retirado_por FK
    }
    publicacao {
        uuid id PK
        uuid unidade_id FK
        uuid autor_id FK
        text titulo
        text resumo
        text texto
        text endereco UK
        uuid capa_id FK
        text anexo_nome
        text anexo_link
        uuid anexo_arquivo_id FK
        bool anexo_arquivo_apagado
        timestamptz publicada_em
        timestamptz atualizada_em
        timestamptz retirada_em
        uuid retirada_por FK
    }
    publicacao_leitura {
        uuid publicacao_id PK,FK
        uuid militar_id PK,FK
        timestamptz aberta_em
    }
    arquivo {
        uuid id PK
        uuid unidade_id FK
        text nome
        text tipo
        int4 tamanho
        bytea conteudo
        uuid enviado_por FK
        timestamptz enviado_em
    }
    link_util {
        uuid id PK
        uuid usuario_id FK
        int4 ordem
        text nome
        text endereco
        text icone
        text galeria
        text iniciais
        text cor
        bytea imagem
        timestamptz criado_em
    }
    link_da_unidade {
        uuid id PK
        uuid unidade_id FK
        uuid autor_id FK
        int4 ordem
        text nome
        text endereco
        text icone
        text galeria
        text iniciais
        text cor
        bytea imagem
        timestamptz criado_em
    }
    modulo_em_evidencia {
        uuid id PK
        uuid unidade_id FK
        text modulo
        date ate
        uuid posto_por FK
        timestamptz posto_em
    }
    imagem_do_modulo {
        uuid id UK
        uuid unidade_id PK,FK
        text modulo PK
        uuid arquivo_id FK
        uuid posta_por FK
        timestamptz posta_em
    }
    ajuda_texto {
        uuid id PK
        uuid unidade_id FK
        text chave
        text texto
        uuid atualizado_por FK
        timestamptz atualizado_em
    }
    missao {
        uuid id PK
        uuid unidade_id FK
        uuid autor_id FK
        text texto
        date prazo
        text modo
        text destino
        uuid destino_unidade_id FK
        bool destino_so_a_unidade
        uuid destino_equipe_id FK
        text destino_papel
        timestamptz criada_em
        timestamptz cancelada_em
        uuid cancelada_por FK
        timestamptz cumprida_em
        uuid cumprida_por FK
        uuid marcada_por FK
    }
    missao_destinatario {
        uuid id UK
        uuid missao_id PK,FK
        uuid militar_id PK,FK
        timestamptz incluido_em
        timestamptz tirado_em
        uuid tirado_por FK
        timestamptz cumprida_em
        uuid marcada_por FK
    }
    instrucao {
        uuid id PK
        uuid unidade_id FK
        text titulo
        text objetivo
        date inicio
        date fim
        text quem_ministra
        uuid cadastrada_por FK
        timestamptz cadastrada_em
    }
    instrucao_config {
        uuid id UK
        uuid unidade_id PK,FK
        uuid funcao_adjunto_id FK
    }
    instrucao_material {
        uuid id PK
        uuid instrucao_id FK
        text titulo
        text link
        uuid arquivo_id FK
        bool arquivo_apagado
        int4 ordem
        uuid acervo_material_id FK
        bool material_apagado
    }
    instrucao_aplicacao {
        uuid id PK
        uuid instrucao_id FK
        uuid unidade_id FK
        date data
        time horario
        text quem_ministrou
        uuid adjunto_id FK
        uuid registrada_por FK
        timestamptz enviada_em
        text observacao
    }
    instrucao_participacao {
        uuid id UK
        uuid aplicacao_id PK,FK
        uuid militar_id PK,FK
        bool presente
        text motivo
    }
    instrucao_foto {
        uuid id PK
        uuid aplicacao_id FK
        uuid arquivo_id FK
        uuid enviada_por FK
        timestamptz enviada_em
        uuid apagada_por FK
        timestamptz apagada_em
    }
    instrucao_leitura {
        uuid id UK
        uuid instrucao_id PK,FK
        uuid militar_id PK,FK
        timestamptz lida_em
        uuid registrada_por FK
        bool pelo_proprio
    }
    quiz_baralho {
        uuid id PK
        uuid unidade_id FK
        text nome
        uuid criado_por FK
        timestamptz criado_em
        uuid origem_baralho_id FK
        uuid origem_unidade_id FK
        timestamptz copiado_em
        uuid pasta_id FK
    }
    quiz_cartao {
        uuid id PK
        uuid baralho_id FK
        text pergunta
        text tipo
        text a
        text b
        text c
        text d
        text certa
        int4 tempo_segundos
        int4 ordem
        timestamptz retirado_em
    }
    quiz_sessao {
        uuid id PK
        uuid baralho_id FK
        uuid unidade_id FK
        uuid instrucao_id FK
        uuid conduz_usuario_id FK
        date data
        time horario
        text estado
        uuid cartao_atual_id FK
        timestamptz liberada_em
        timestamptz criada_em
        timestamptz encerrada_em
    }
    quiz_jogador {
        uuid id UK
        uuid sessao_id PK,FK
        uuid militar_id PK,FK
        text equipe
        int4 pontos
        int4 sequencia
        timestamptz entrou_em
    }
    quiz_resposta {
        uuid id UK
        uuid sessao_id PK,FK
        uuid cartao_id PK,FK
        uuid militar_id PK,FK
        text alternativa
        bool acertou
        int4 milissegundos
        int4 pontos
        timestamptz em
    }
    enquete {
        uuid id PK
        text titulo
        uuid unidade_id FK
        timestamptz abre_em
        timestamptz fecha_em
        bool de_teste
        uuid criada_por FK
        timestamptz criada_em
        bool oficiais_votam
    }
    enquete_categoria {
        uuid id PK
        uuid enquete_id FK
        text nome
        int4 ordem
        text jornada
        text arte
    }
    enquete_voto {
        uuid id PK
        int8 ordem
        uuid enquete_id FK
        uuid categoria_id FK
        uuid votante_id FK
        uuid votado_id FK
        timestamptz votado_em
    }
    enquete_visto {
        uuid enquete_id PK,FK
        uuid usuario_id PK,FK
        int8 ate_ordem
        timestamptz visto_em
    }
    acervo_pasta {
        uuid id PK
        uuid unidade_id FK
        uuid pasta_pai_id FK
        text nome
        uuid criado_por FK
        timestamptz criado_em
    }
    acervo_material {
        uuid id PK
        uuid pasta_id FK
        uuid unidade_id FK
        text titulo
        text link
        text descricao
        text_lista tags
        int4 ordem
        uuid criado_por FK
        timestamptz criado_em
    }
    acervo_nome_adaptado {
        uuid id PK
        uuid pasta_id FK
        uuid unidade_id FK
        text nome
        uuid adaptado_por FK
        timestamptz adaptado_em
    }
    acervo_trava {
        uuid id PK
        uuid pasta_id FK
        uuid unidade_id FK
        uuid travado_por FK
        timestamptz travado_em
    }
    acervo_espalhado {
        uuid id PK
        uuid pasta_id FK
        uuid material_id FK
        uuid unidade_id FK
        uuid espalhado_por FK
        timestamptz espalhado_em
    }
    equipe
    funcao
    militar
    unidade
    usuario
    usuario |o--o{ acervo_espalhado : "espalhado_por"
    acervo_material |o--o{ acervo_espalhado : "material_id"
    acervo_pasta |o--o{ acervo_espalhado : "pasta_id"
    unidade ||--o{ acervo_espalhado : "unidade_id"
    usuario |o--o{ acervo_material : "criado_por"
    acervo_pasta ||--o{ acervo_material : "pasta_id"
    unidade ||--o{ acervo_material : "unidade_id"
    usuario |o--o{ acervo_nome_adaptado : "adaptado_por"
    acervo_pasta ||--o{ acervo_nome_adaptado : "pasta_id"
    unidade ||--o{ acervo_nome_adaptado : "unidade_id"
    usuario |o--o{ acervo_pasta : "criado_por"
    acervo_pasta |o--o{ acervo_pasta : "pasta_pai_id"
    unidade ||--o{ acervo_pasta : "unidade_id"
    acervo_pasta ||--o{ acervo_trava : "pasta_id"
    usuario |o--o{ acervo_trava : "travado_por"
    unidade ||--o{ acervo_trava : "unidade_id"
    usuario |o--o{ ajuda_texto : "atualizado_por"
    unidade ||--o{ ajuda_texto : "unidade_id"
    usuario |o--o{ arquivo : "enviado_por"
    unidade ||--o{ arquivo : "unidade_id"
    usuario ||--o{ aviso : "autor_id"
    usuario |o--o{ aviso : "retirado_por"
    unidade ||--o{ aviso : "unidade_id"
    usuario |o--o{ enquete : "criada_por"
    unidade ||--o{ enquete : "unidade_id"
    enquete ||--o{ enquete_categoria : "enquete_id"
    enquete ||--o{ enquete_visto : "enquete_id"
    usuario ||--o{ enquete_visto : "usuario_id"
    enquete_categoria ||--o{ enquete_voto : "categoria_id"
    enquete ||--o{ enquete_voto : "enquete_id"
    militar ||--o{ enquete_voto : "votado_id"
    militar ||--o{ enquete_voto : "votante_id"
    arquivo ||--o{ imagem_do_modulo : "arquivo_id"
    usuario |o--o{ imagem_do_modulo : "posta_por"
    unidade ||--o{ imagem_do_modulo : "unidade_id"
    usuario |o--o{ instrucao : "cadastrada_por"
    unidade ||--o{ instrucao : "unidade_id"
    militar |o--o{ instrucao_aplicacao : "adjunto_id"
    instrucao ||--o{ instrucao_aplicacao : "instrucao_id"
    usuario |o--o{ instrucao_aplicacao : "registrada_por"
    unidade ||--o{ instrucao_aplicacao : "unidade_id"
    funcao |o--o{ instrucao_config : "funcao_adjunto_id"
    unidade ||--o{ instrucao_config : "unidade_id"
    usuario |o--o{ instrucao_foto : "apagada_por"
    instrucao_aplicacao |o--o{ instrucao_foto : "aplicacao_id"
    arquivo |o--o{ instrucao_foto : "arquivo_id"
    usuario |o--o{ instrucao_foto : "enviada_por"
    instrucao ||--o{ instrucao_leitura : "instrucao_id"
    militar ||--o{ instrucao_leitura : "militar_id"
    usuario |o--o{ instrucao_leitura : "registrada_por"
    acervo_material |o--o{ instrucao_material : "acervo_material_id"
    arquivo |o--o{ instrucao_material : "arquivo_id"
    instrucao ||--o{ instrucao_material : "instrucao_id"
    instrucao_aplicacao ||--o{ instrucao_participacao : "aplicacao_id"
    militar ||--o{ instrucao_participacao : "militar_id"
    usuario |o--o{ link_da_unidade : "autor_id"
    unidade ||--o{ link_da_unidade : "unidade_id"
    usuario ||--o{ link_util : "usuario_id"
    usuario ||--o{ missao : "autor_id"
    usuario |o--o{ missao : "cancelada_por"
    militar |o--o{ missao : "cumprida_por"
    equipe |o--o{ missao : "destino_equipe_id"
    unidade |o--o{ missao : "destino_unidade_id"
    usuario |o--o{ missao : "marcada_por"
    unidade ||--o{ missao : "unidade_id"
    usuario |o--o{ missao_destinatario : "marcada_por"
    militar ||--o{ missao_destinatario : "militar_id"
    missao ||--o{ missao_destinatario : "missao_id"
    usuario |o--o{ missao_destinatario : "tirado_por"
    usuario |o--o{ modulo_em_evidencia : "posto_por"
    unidade ||--o{ modulo_em_evidencia : "unidade_id"
    arquivo |o--o{ publicacao : "anexo_arquivo_id"
    usuario ||--o{ publicacao : "autor_id"
    arquivo |o--o{ publicacao : "capa_id"
    usuario |o--o{ publicacao : "retirada_por"
    unidade ||--o{ publicacao : "unidade_id"
    militar ||--o{ publicacao_leitura : "militar_id"
    publicacao ||--o{ publicacao_leitura : "publicacao_id"
    usuario |o--o{ quiz_baralho : "criado_por"
    quiz_baralho |o--o{ quiz_baralho : "origem_baralho_id"
    unidade |o--o{ quiz_baralho : "origem_unidade_id"
    acervo_pasta ||--o{ quiz_baralho : "pasta_id"
    unidade ||--o{ quiz_baralho : "unidade_id"
    quiz_baralho ||--o{ quiz_cartao : "baralho_id"
    militar ||--o{ quiz_jogador : "militar_id"
    quiz_sessao ||--o{ quiz_jogador : "sessao_id"
    quiz_cartao ||--o{ quiz_resposta : "cartao_id"
    militar ||--o{ quiz_resposta : "militar_id"
    quiz_sessao ||--o{ quiz_resposta : "sessao_id"
    quiz_baralho ||--o{ quiz_sessao : "baralho_id"
    quiz_cartao |o--o{ quiz_sessao : "cartao_atual_id"
    usuario |o--o{ quiz_sessao : "conduz_usuario_id"
    instrucao |o--o{ quiz_sessao : "instrucao_id"
    unidade ||--o{ quiz_sessao : "unidade_id"
```
