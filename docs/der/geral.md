# DER: visão geral

Todas as 142 tabelas e as 339 relações num desenho só, sem as colunas. As colunas estão nos blocos do [índice do DER](LEIAME.md).

Gerado por `docs/ferramentas/der/gerar-der.mjs` a partir das migrações até `0136_escala_desligada.sql`. Não edite à mão: rode o script de novo.

```mermaid
erDiagram
    acervo_espalhado
    acervo_material
    acervo_nome_adaptado
    acervo_pasta
    acervo_trava
    acesso_a_modulo
    adaptacao_guardada
    afastamento
    ajuda_texto
    alocacao
    alocacao_acumulo
    alocacao_acumulo_retirado
    ancora_do_ciclo
    arquivo
    atividade
    auditoria
    aviso
    aviso_de_mudanca
    codigo_de_acesso
    competencia
    composicao
    conta
    cota
    cota_dia
    despachante_habilitado
    despacho_assumido
    dia_vermelho
    disponibilidade
    documento_gerado
    enquete
    enquete_categoria
    enquete_visto
    enquete_voto
    equipe
    equipe_desligada
    escala
    escala_desligada
    escala_estado
    escala_guarnicao
    escala_remessa
    escala_servico
    escala_vinculo_versao
    ese_exportacao
    ese_exportacao_linha
    ese_item
    feriado
    ferramenta_teste
    funcao
    funcao_militar
    funcao_padrao
    funcao_padrao_acumulo
    funcao_padrao_mes
    guarnicao
    guarnicao_baixa
    guarnicao_ese
    guarnicao_ese_funcao
    guarnicao_funcao_ese
    guarnicao_versao
    imagem_do_modulo
    instrucao
    instrucao_aplicacao
    instrucao_foto
    instrucao_leitura
    instrucao_material
    instrucao_participacao
    laboratorio_sessao
    link_da_unidade
    link_util
    marca_de_blocos
    meta_dia
    meta_dia_item
    meta_padrao_item
    meta_padrao_versao
    militar
    missao
    missao_destinatario
    modelo_impressao
    modulo_em_evidencia
    modulo_liberado
    modulo_situacao
    mudanca_de_cima
    municipio
    nota_do_militar
    nota_lembrete
    ocorrencia
    ocorrencia_andamento
    ocorrencia_area_de_atendimento
    ocorrencia_empenho
    ocorrencia_empenho_militar
    ocorrencia_grupo
    ocorrencia_motivo
    ocorrencia_natureza
    ocorrencia_subgrupo
    oferta_de_permuta
    oficiais_cobertura
    oficiais_cota
    oficiais_externo
    oficiais_memorial
    oficiais_mes
    oficiais_participante
    oficiais_saldo
    ordem_escala_item
    ordem_escala_versao
    papel_usuario
    parametro
    pedido_campo
    pedido_da_fila
    pedido_de_atualizacao
    pedido_de_codigo
    permuta
    permuta_item
    posto_grad
    publicacao
    publicacao_leitura
    quadro
    quadro_posto_grad
    quiz_baralho
    quiz_cartao
    quiz_jogador
    quiz_resposta
    quiz_sessao
    rastreio
    registro_de_alteracao
    remocao
    resposta_a_oferta
    retorno_laboratorio
    secao_editavel
    servico
    servico_do_papel
    sessao
    situacao_militar
    tipo_afastamento
    tipo_unidade
    trafego_por_rota
    trava
    turno
    unidade
    usuario
    verificacao
    vinculo_externo
    visao_bloco
    voluntariado_lancamento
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
    usuario ||--o{ acesso_a_modulo : "usuario_id"
    mudanca_de_cima ||--o{ adaptacao_guardada : "mudanca_id"
    unidade ||--o{ adaptacao_guardada : "unidade_id"
    militar ||--o{ afastamento : "militar_id"
    tipo_afastamento ||--o{ afastamento : "tipo_afastamento_id"
    usuario |o--o{ ajuda_texto : "atualizado_por"
    unidade ||--o{ ajuda_texto : "unidade_id"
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
    usuario |o--o{ ancora_do_ciclo : "definida_por"
    unidade ||--o{ ancora_do_ciclo : "unidade_id"
    usuario |o--o{ arquivo : "enviado_por"
    unidade ||--o{ arquivo : "unidade_id"
    usuario ||--o{ aviso : "autor_id"
    usuario |o--o{ aviso : "retirado_por"
    unidade ||--o{ aviso : "unidade_id"
    usuario |o--o{ aviso_de_mudanca : "lido_por"
    mudanca_de_cima ||--o{ aviso_de_mudanca : "mudanca_id"
    unidade ||--o{ aviso_de_mudanca : "unidade_id"
    militar ||--o{ codigo_de_acesso : "militar_id"
    pedido_de_codigo ||--o{ codigo_de_acesso : "pedido_id"
    unidade ||--o{ competencia : "alcance_unidade_id"
    unidade ||--o{ competencia : "unidade_id"
    funcao ||--o{ composicao : "funcao_id"
    guarnicao_versao ||--o{ composicao : "guarnicao_versao_id"
    usuario ||--o{ conta : "usuario_id"
    servico ||--o{ cota : "servico_id"
    unidade ||--o{ cota : "unidade_id"
    cota ||--o{ cota_dia : "cota_id"
    usuario |o--o{ despachante_habilitado : "incluido_por"
    militar ||--o{ despachante_habilitado : "militar_id"
    usuario |o--o{ despachante_habilitado : "tirado_por"
    unidade ||--o{ despachante_habilitado : "unidade_id"
    militar ||--o{ despacho_assumido : "militar_id"
    unidade ||--o{ despacho_assumido : "unidade_id"
    escala ||--o{ dia_vermelho : "escala_id"
    unidade ||--o{ dia_vermelho : "unidade_id"
    usuario |o--o{ disponibilidade : "marcado_por"
    militar ||--o{ disponibilidade : "militar_id"
    escala |o--o{ documento_gerado : "escala_id"
    usuario |o--o{ documento_gerado : "gerado_por"
    modelo_impressao |o--o{ documento_gerado : "modelo_id"
    unidade ||--o{ documento_gerado : "unidade_id"
    usuario |o--o{ enquete : "criada_por"
    unidade ||--o{ enquete : "unidade_id"
    enquete ||--o{ enquete_categoria : "enquete_id"
    enquete ||--o{ enquete_visto : "enquete_id"
    usuario ||--o{ enquete_visto : "usuario_id"
    enquete_categoria ||--o{ enquete_voto : "categoria_id"
    enquete ||--o{ enquete_voto : "enquete_id"
    militar ||--o{ enquete_voto : "votado_id"
    militar ||--o{ enquete_voto : "votante_id"
    unidade ||--o{ equipe : "unidade_id"
    equipe ||--o{ equipe_desligada : "equipe_id"
    unidade ||--o{ equipe_desligada : "unidade_id"
    escala |o--o{ escala : "adapta_id"
    militar |o--o{ escala : "assinante_id"
    unidade ||--o{ escala : "unidade_id"
    usuario |o--o{ escala_desligada : "desligada_por"
    escala ||--o{ escala_desligada : "escala_id"
    unidade ||--o{ escala_desligada : "unidade_id"
    escala ||--o{ escala_estado : "escala_id"
    usuario |o--o{ escala_estado : "mudou_por"
    unidade ||--o{ escala_estado : "unidade_id"
    guarnicao ||--o{ escala_guarnicao : "guarnicao_id"
    escala_vinculo_versao ||--o{ escala_guarnicao : "versao_id"
    usuario |o--o{ escala_remessa : "desfeita_por"
    escala ||--o{ escala_remessa : "escala_id"
    usuario ||--o{ escala_remessa : "remessada_por"
    unidade ||--o{ escala_remessa : "unidade_id"
    escala ||--o{ escala_servico : "escala_id"
    servico ||--o{ escala_servico : "servico_id"
    escala ||--o{ escala_vinculo_versao : "escala_id"
    ese_exportacao |o--o{ ese_exportacao : "base_id"
    escala ||--o{ ese_exportacao : "escala_id"
    usuario ||--o{ ese_exportacao : "feita_por"
    unidade ||--o{ ese_exportacao : "unidade_id"
    ese_exportacao ||--o{ ese_exportacao_linha : "exportacao_id"
    ese_item |o--o{ ese_item : "pai_id"
    unidade ||--o{ feriado : "unidade_id"
    unidade ||--o{ funcao : "unidade_id"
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
    guarnicao |o--o{ guarnicao : "adapta_id"
    atividade |o--o{ guarnicao : "atividade_id"
    ese_item |o--o{ guarnicao : "ese_lancamento_id"
    unidade ||--o{ guarnicao : "unidade_id"
    guarnicao ||--o{ guarnicao_baixa : "guarnicao_id"
    usuario |o--o{ guarnicao_baixa : "marcada_por"
    usuario |o--o{ guarnicao_baixa : "voltou_por"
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
    arquivo ||--o{ imagem_do_modulo : "arquivo_id"
    usuario |o--o{ imagem_do_modulo : "posta_por"
    unidade ||--o{ imagem_do_modulo : "unidade_id"
    usuario |o--o{ instrucao : "cadastrada_por"
    unidade ||--o{ instrucao : "unidade_id"
    militar |o--o{ instrucao_aplicacao : "adjunto_id"
    instrucao ||--o{ instrucao_aplicacao : "instrucao_id"
    usuario |o--o{ instrucao_aplicacao : "registrada_por"
    unidade ||--o{ instrucao_aplicacao : "unidade_id"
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
    usuario ||--o{ laboratorio_sessao : "usuario_id"
    usuario |o--o{ link_da_unidade : "autor_id"
    unidade ||--o{ link_da_unidade : "unidade_id"
    usuario ||--o{ link_util : "usuario_id"
    usuario |o--o{ marca_de_blocos : "definida_por"
    escala ||--o{ marca_de_blocos : "escala_id"
    unidade ||--o{ marca_de_blocos : "unidade_id"
    unidade ||--o{ meta_dia : "unidade_id"
    guarnicao ||--o{ meta_dia_item : "guarnicao_id"
    meta_dia ||--o{ meta_dia_item : "meta_dia_id"
    guarnicao ||--o{ meta_padrao_item : "guarnicao_id"
    meta_padrao_versao ||--o{ meta_padrao_item : "versao_id"
    unidade ||--o{ meta_padrao_versao : "unidade_id"
    funcao_militar |o--o{ militar : "funcao_militar_id"
    posto_grad ||--o{ militar : "posto_grad_id"
    usuario |o--o{ militar : "voluntario_pjes_conferido_por"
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
    usuario |o--o{ modelo_impressao : "enviado_por"
    unidade ||--o{ modelo_impressao : "unidade_id"
    usuario |o--o{ modulo_em_evidencia : "posto_por"
    unidade ||--o{ modulo_em_evidencia : "unidade_id"
    usuario |o--o{ modulo_liberado : "liberado_por"
    militar ||--o{ modulo_liberado : "militar_id"
    usuario |o--o{ modulo_situacao : "mudado_por"
    usuario ||--o{ mudanca_de_cima : "feita_por"
    usuario |o--o{ mudanca_de_cima : "forcada_por"
    unidade ||--o{ mudanca_de_cima : "unidade_id"
    usuario |o--o{ nota_do_militar : "autor_id"
    usuario |o--o{ nota_do_militar : "encerrada_por"
    militar ||--o{ nota_do_militar : "militar_id"
    militar |o--o{ nota_lembrete : "militar_id"
    missao ||--o{ nota_lembrete : "missao_id"
    nota_do_militar ||--o{ nota_lembrete : "nota_id"
    unidade |o--o{ nota_lembrete : "unidade_id"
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
    alocacao ||--o{ oferta_de_permuta : "alocacao_id"
    permuta |o--o{ oferta_de_permuta : "permuta_id"
    militar ||--o{ oferta_de_permuta : "publicada_por"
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
    funcao ||--o{ ordem_escala_item : "funcao_id"
    guarnicao ||--o{ ordem_escala_item : "guarnicao_id"
    ordem_escala_versao ||--o{ ordem_escala_item : "versao_id"
    escala ||--o{ ordem_escala_versao : "escala_id"
    papel_usuario |o--o{ papel_usuario : "delegado_de"
    unidade ||--o{ papel_usuario : "unidade_id"
    usuario ||--o{ papel_usuario : "usuario_id"
    unidade ||--o{ parametro : "unidade_id"
    usuario |o--o{ pedido_campo : "analisando_por"
    usuario |o--o{ pedido_campo : "decidido_por"
    pedido_de_atualizacao ||--o{ pedido_campo : "pedido_id"
    usuario ||--o{ pedido_da_fila : "usuario_id"
    militar ||--o{ pedido_de_atualizacao : "militar_id"
    militar |o--o{ pedido_de_codigo : "militar_id"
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
    arquivo |o--o{ publicacao : "anexo_arquivo_id"
    usuario ||--o{ publicacao : "autor_id"
    arquivo |o--o{ publicacao : "capa_id"
    usuario |o--o{ publicacao : "retirada_por"
    unidade ||--o{ publicacao : "unidade_id"
    militar ||--o{ publicacao_leitura : "militar_id"
    publicacao ||--o{ publicacao_leitura : "publicacao_id"
    posto_grad ||--o{ quadro_posto_grad : "posto_grad_id"
    quadro ||--o{ quadro_posto_grad : "quadro_id"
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
    equipe |o--o{ rastreio : "equipe_id"
    militar ||--o{ rastreio : "militar_id"
    quadro |o--o{ rastreio : "quadro_id"
    situacao_militar ||--o{ rastreio : "situacao_id"
    unidade ||--o{ rastreio : "unidade_id"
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
    ferramenta_teste ||--o{ retorno_laboratorio : "ferramenta_id"
    usuario |o--o{ retorno_laboratorio : "usuario_id"
    usuario |o--o{ secao_editavel : "definida_por"
    unidade ||--o{ secao_editavel : "unidade_id"
    servico |o--o{ servico : "adapta_id"
    ese_item |o--o{ servico : "ese_categoria_id"
    unidade ||--o{ servico : "unidade_id"
    servico ||--o{ servico_do_papel : "servico_id"
    unidade ||--o{ servico_do_papel : "unidade_id"
    usuario ||--o{ sessao : "usuario_id"
    usuario ||--o{ trava : "marcada_por"
    usuario |o--o{ trava : "retirada_por"
    unidade ||--o{ trava : "unidade_id"
    ese_item |o--o{ turno : "ese_turno_id"
    servico ||--o{ turno : "servico_id"
    ese_item |o--o{ unidade : "ese_ome_id"
    ese_item |o--o{ unidade : "ese_ponto_base_id"
    unidade |o--o{ unidade : "mae_id"
    tipo_unidade ||--o{ unidade : "tipo"
    militar ||--o{ usuario : "militar_id"
    militar ||--o{ vinculo_externo : "militar_id"
    unidade ||--o{ vinculo_externo : "unidade_id"
    usuario |o--o{ voluntariado_lancamento : "lancado_por"
    militar ||--o{ voluntariado_lancamento : "militar_id"
```
