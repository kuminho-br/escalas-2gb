import type { Hono } from 'hono';
import { somarMeses, type Posto } from 'contratos';
import { expect } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import type { ApiDeTeste } from './apoio-api.ts';

// Os registros "alheios" e a varredura de rotas do teste de isolamento: um de cada tipo na unidade `outra`, criados pelo administrador (papel na raiz),
// e a lista de todas as rotas com :u ou :id, já com os ids trocados. Servem ao isolamento (o escalante de outra seção) e às escalas só para leitura
// (o chefe de uma divisão irmã). Dados fictícios (D7).
const atual = hojeRecife().slice(0, 7);

async function pelaRaiz(api: ApiDeTeste, metodo: string, caminho: string, corpo: unknown): Promise<any> {
  const r = await api.pedir('admin', metodo, caminho, corpo);
  expect([200, 201]).toContain(r.status);
  return r.json();
}

/** Um registro de cada tipo na unidade `outra`; devolve o id de cada um, pelo nome do recurso no endereço (`servicos`, `militares`…). */
export async function criarRegistrosAlheios(api: ApiDeTeste, outra: string): Promise<Record<string, string>> {
  const ids: Record<string, string> = {};
  const u = `/api/unidades/${outra}`;
  const servico = await pelaRaiz(api, 'POST', `${u}/servicos`, { nome: 'Alheio', tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' });
  ids.servicos = servico.id;
  ids.turnos = (await pelaRaiz(api, 'POST', `/api/servicos/${servico.id}/turnos`, { letra: 'A', inicio: '08:00', fim: '16:00' })).turnos[0].id;
  ids.cotas = (await pelaRaiz(api, 'POST', `${u}/cotas`, { mes: somarMeses(atual, 1), servicoId: servico.id, quantidade: 2, prioridade: 1 })).id;
  ids.escalas = (await pelaRaiz(api, 'POST', `${u}/escalas`, { nome: 'Alheia' })).id;
  ids.guarnicoes = (await pelaRaiz(api, 'POST', `${u}/guarnicoes`, { nome: 'Alheia', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [] } })).id;
  ids.funcoes = (await pelaRaiz(api, 'POST', `${u}/funcoes`, { nome: 'Alheia' })).id;
  ids.equipes = (await pelaRaiz(api, 'POST', `${u}/equipes`, { nome: 'Equipe alheia', tipo: 'adm' })).id;
  ids.feriados = (await pelaRaiz(api, 'POST', `${u}/feriados`, { data: `${somarMeses(atual, 1)}-15`, descricao: 'Alheio', fixo: false })).id;
  const postos: Posto[] = await (await api.pedir('admin', 'GET', '/api/postos')).json();
  const equipe = await inserir(api.banco, 'equipe', { unidade_id: outra, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  const militar = await pelaRaiz(api, 'POST', `${u}/militares`, {
    matricula: '100980-1', postoGradId: postos[0]!.id, nomeCompleto: 'Fulano de Tal Alheio', nomeGuerra: 'ALHEIO', antiguidade: 1, motorista: false, cnh: [], voluntarioPjes: false,
    lotacao: { equipeId: equipe, jornada: 'pronto', desde: `${atual}-01` },
  });
  ids.militares = militar.id;
  // uma nota sobre o militar alheio (6.130): ler, escrever e encerrar são de quem tem poder sobre ele
  ids.notas = await inserir(api.banco, 'nota_do_militar', { militar_id: militar.id, texto: 'Nota alheia', modulo: 'peculio' });
  const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento where ativo limit 1')).rows[0]!.id;
  const afastamento = await pelaRaiz(api, 'POST', `/api/militares/${militar.id}/afastamentos`, { tipoAfastamentoId: tipo, inicio: `${atual}-03`, fim: `${atual}-05` });
  ids.afastamentos = afastamento.id;
  // alocação e remoção da escala da unidade (Fase 4)
  await inserir(api.banco, 'escala_servico', { escala_id: ids.escalas, servico_id: ids.servicos, ordem: 1 }, 'escala_id');
  const chave = { militar_id: militar.id, escala_id: ids.escalas, servico_id: ids.servicos, turno_id: ids.turnos };
  ids.alocacoes = await inserir(api.banco, 'alocacao', { ...chave, data: `${atual}-05`, origem: 'manual' });
  ids.remocoes = await inserir(api.banco, 'remocao', { ...chave, data: `${atual}-06` });
  // papel dado na unidade (fase 6)
  ids.papeis = await inserir(api.banco, 'papel_usuario', { usuario_id: api.usuarios.semPapel, unidade_id: outra, papel: 'escalante', desde: '2026-11-01' });
  // a árvore de unidades (6.25): mover, extinguir, excluir e renomear a unidade alheia
  ids.unidades = outra;
  // um aviso da unidade alheia (6.56): editar e retirar é de quem tem nível de acesso nela (ou acima) ou do autor
  ids.avisos = (await pelaRaiz(api, 'POST', '/api/avisos', { unidadeId: outra, titulo: 'Alheio', texto: 'Aviso da unidade alheia.', fixado: false })).id;
  // um link da unidade alheia (6.128): editar e retirar é de quem tem alcance de cadastro sobre ela; a imagem é de quem vê o link
  ids['links-da-unidade'] = await inserir(api.banco, 'link_da_unidade', { unidade_id: outra, ordem: 1, nome: 'Alheio', endereco: 'https://alheio.exemplo.test/', icone: 'galeria', galeria: 'portal' });
  // acúmulo da alocação alheia (Fase 4.1.1)
  ids.acumulos = await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: ids.alocacoes, guarnicao_id: ids.guarnicoes, funcao_id: ids.funcoes });
  // uma permuta da unidade alheia (6.85): autorizar, recusar e desfazer são da gestão dela
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const outroMilitar = await inserir(api.banco, 'militar', { matricula: '100981-2', posto_grad_id: sd, nome_guerra: 'ALHEIO2' });
  const outraAlocacao = await inserir(api.banco, 'alocacao', { ...chave, militar_id: outroMilitar, data: `${atual}-07`, origem: 'manual' });
  await api.banco.transacao(async (tx) => {
    const permuta = await inserir(tx, 'permuta', { unidade_id: outra, mes: `${atual}-01`, numero: 1, ano: Number(atual.slice(0, 4)), motivo: 'alheia', situacao: 'aguardando_aprovacao', registrada_como: 'gestor' });
    ids.permutas = permuta;
    ids['minhas-permutas'] = permuta;
    for (const [alocacaoId, original, novo, data] of [[ids.alocacoes, militar.id, outroMilitar, `${atual}-05`], [outraAlocacao, outroMilitar, militar.id, `${atual}-07`]] as const) {
      await inserir(tx, 'permuta_item', { permuta_id: permuta, alocacao_id: alocacaoId, militar_original_id: original, militar_novo_id: novo, data, servico_id: ids.servicos, turno_id: ids.turnos });
    }
  });
  // uma instrução, um material e um arquivo da unidade alheia (6.88): ler, marcar a leitura e mexer no cronograma são da unidade dela
  ids.instrucoes = await inserir(api.banco, 'instrucao', { unidade_id: outra, titulo: 'Alheia', inicio: `${atual}-01`, fim: `${atual}-28`, quem_ministra: 'Fulano' });
  ids.arquivos = await inserir(api.banco, 'arquivo', { unidade_id: outra, nome: 'alheio.pdf', tipo: 'application/pdf', tamanho: 3, conteudo: Buffer.from([1, 2, 3]) });
  ids.materiais = await inserir(api.banco, 'instrucao_material', { instrucao_id: ids.instrucoes, titulo: 'Alheio', arquivo_id: ids.arquivos });
  // uma pasta e um material do acervo da unidade alheia (6.245.1), e um baralho, uma pergunta e uma sala aberta do quiz dela (6.205): o acervo é de quem monta na unidade dona (e o que é de cima, de quem lê como ela), e a sala, de quem está de serviço nela
  ids.pastas = await inserir(api.banco, 'acervo_pasta', { unidade_id: outra, nome: 'Alheia' });
  ids['materiais-do-acervo'] = await inserir(api.banco, 'acervo_material', { pasta_id: ids.pastas, unidade_id: outra, titulo: 'Material alheio', link: 'https://exemplo.test/alheio' });
  ids.espalhados = await inserir(api.banco, 'acervo_espalhado', { pasta_id: ids.pastas, unidade_id: outra });
  ids.baralhos = await inserir(api.banco, 'quiz_baralho', { pasta_id: ids.pastas, unidade_id: outra, nome: 'Alheio' });
  ids.cartoes = await inserir(api.banco, 'quiz_cartao', { baralho_id: ids.baralhos, pergunta: 'Alheia', tipo: 'multipla', a: 'Sim', b: 'Não', certa: 'A', tempo_segundos: 20, ordem: 1 });
  ids.sessoes = await inserir(api.banco, 'quiz_sessao', { baralho_id: ids.baralhos, unidade_id: outra, data: `${atual}-05`, horario: '14:00' });
  // uma foto de um registro da instrução alheia (6.204): ver e apagar são da unidade dela (ou da SICT)
  const aplicacaoAlheia = await inserir(api.banco, 'instrucao_aplicacao', { instrucao_id: ids.instrucoes, unidade_id: outra, data: `${atual}-02`, horario: '10:00' });
  const arquivoDaFoto = await inserir(api.banco, 'arquivo', { unidade_id: outra, nome: 'alheia.jpg', tipo: 'image/jpeg', tamanho: 3, conteudo: Buffer.from([1, 2, 3]) });
  ids.fotos = await inserir(api.banco, 'instrucao_foto', { aplicacao_id: aplicacaoAlheia, arquivo_id: arquivoDaFoto });
  // uma competência da unidade alheia (6.93): mudar ou excluir é do administrador e de quem tem nível de gestão acima dela
  ids.competencias = await inserir(api.banco, 'competencia', { unidade_id: outra, assunto: 'escalas', alcance_unidade_id: outra, desde: '2026-01-01' });
  // uma publicação da unidade alheia (6.102.5): alterar, retirar e mexer nos arquivos é do autor e de quem tem nível de acesso nela (ou acima)
  ids.publicacoes = await inserir(api.banco, 'publicacao', { unidade_id: outra, autor_id: api.usuarios.admin, titulo: 'Alheia', resumo: 'r', texto: 't', endereco: 'alheia' });
  // uma mudança de cima e o aviso dela na unidade alheia (6.98.7): forçar e ficar ciente são dela
  ids.mudancas = await inserir(api.banco, 'mudanca_de_cima', { assunto: 'servicos', item_id: ids.servicos, unidade_id: outra, o_que: '{os dados}', feita_por: api.usuarios.admin });
  ids['avisos-de-mudanca'] = await inserir(api.banco, 'aviso_de_mudanca', { mudanca_id: ids.mudancas, adaptacao_id: ids.servicos, unidade_id: outra });
  // uma enquete aberta da unidade alheia (6.122): candidatos e voto são de quem vota nela, o acompanhamento é dos oficiais dela e o prazo é do administrador
  ids.enquetes = await inserir(api.banco, 'enquete', { unidade_id: outra, titulo: 'Alheia', abre_em: new Date(Date.now() - 86_400_000).toISOString(), fecha_em: new Date(Date.now() + 7 * 86_400_000).toISOString(), criada_por: api.usuarios.admin });
  await inserir(api.banco, 'enquete_categoria', { enquete_id: ids.enquetes, nome: 'Destaque operacional', ordem: 1, jornada: 'pronto', arte: 'operacional' });
  // um módulo em evidência da unidade alheia (6.183): tirar da evidência é do gestor dela (ou de cima)
  ids.evidencias = await inserir(api.banco, 'modulo_em_evidencia', { unidade_id: outra, modulo: 'quiz', ate: `${somarMeses(atual, 1)}-15` });
  // um pedido de atualização da ficha do militar da unidade alheia (6.116): aprovar e recusar o campo é de quem cuida do Pecúlio dela
  const pedido = await inserir(api.banco, 'pedido_de_atualizacao', { militar_id: militar.id });
  ids['pedidos-da-ficha'] = await inserir(api.banco, 'pedido_campo', { pedido_id: pedido, secao: 'contato', campo: 'telefone', valor_atual: 'null', valor_pedido: '"(81) 90000-0000"' });
  // uma ocorrência da unidade alheia com uma guarnição empenhada (6.210.1): ver e mexer são de quem tem nível nela, de quem despacha no grupamento e da guarnição
  const natureza = await inserir(api.banco, 'ocorrencia_natureza', { nome: 'Natureza alheia' });
  await inserir(api.banco, 'municipio', { codigo_ibge: '2600999', nome: 'Município alheio' });
  ids.ocorrencias = await inserir(api.banco, 'ocorrencia', { unidade_id: outra, codigo_ibge: '2600999', natureza_id: natureza, acionada_em: `${atual}-02T12:00:00Z`, dia_de_servico: `${atual}-02`, turno_do_mapa: 1, registrada_por: api.usuarios.admin, estado_das_vitimas: 'alheio' });
  ids.empenhos = await inserir(api.banco, 'ocorrencia_empenho', { ocorrencia_id: ids.ocorrencias, guarnicao_id: ids.guarnicoes, empenhada_em: `${atual}-02T12:05:00Z`, empenhada_por: api.usuarios.admin });
  // os cadastros das ocorrências (6.210.1): os do administrador, e o habilitado da unidade alheia
  ids.naturezas = natureza;
  ids.grupos = await inserir(api.banco, 'ocorrencia_grupo', { natureza_id: natureza, nome: 'Grupo alheio' });
  ids.subgrupos = await inserir(api.banco, 'ocorrencia_subgrupo', { grupo_id: ids.grupos, nome: 'Subgrupo alheio' });
  ids.motivos = (await api.banco.query<{ id: string }>('select id from ocorrencia_motivo limit 1')).rows[0]!.id;
  ids.despachantes = await inserir(api.banco, 'despachante_habilitado', { unidade_id: outra, militar_id: militar.id, incluido_por: api.usuarios.admin });
  // uma exportação para o ESE da unidade alheia (6.264.2): o script gravado é de quem altera a escala dela
  ids.exportacoes = await inserir(api.banco, 'ese_exportacao', { escala_id: ids.escalas, unidade_id: outra, mes: `${somarMeses(atual, 1)}-01`, tipo: 'completa', estado_da_escala: 'previa', feita_por: api.usuarios.admin, incluir: 0, tirar: 0 });
  return ids;
}

export type RotaDaVarredura = { metodo: string; modelo: string; caminho: string };

/**
 * Toda rota com :u ou :id, com os ids dos registros alheios no lugar. Ficam de fora os catálogos do sistema (/api/sistema, as situações do militar, os
 * postos e os quadros: não são de uma unidade e têm regra própria, a do administrador na raiz), a consulta (/api/consulta: aberta a toda pessoa com conta,
 * só lê e só traz a Identificação e os blocos que a borda das camadas libera; testes em consulta.test.ts) e a borda (/api/visao: do administrador).
 */
export function rotasDaVarredura(hono: Hono, ids: Record<string, string>, outra: string): RotaDaVarredura[] {
  const rotas: RotaDaVarredura[] = [];
  const mes = somarMeses(atual, 1);
  for (const r of hono.routes) {
    // o Laboratório (/api/lab) tem a varredura dele, em laboratorio-isolamento.test.ts: aqui valem as rotas do real
    if (r.method === 'ALL' || !r.path.startsWith('/api/') || r.path.startsWith('/api/lab/')) continue;
    if (!(r.path.includes(':u') || r.path.includes(':id'))) continue;
    // a leitura da ajuda (6.91) é de qualquer conta com sessão (não é dado sensível, e quem só consulta a unidade também vê a Grade): só a escrita é da gestão da unidade
    if (r.method === 'GET' && r.path === '/api/unidades/:u/ajuda') continue;
    // o rodapé da tela inicial (6.102.1) também é de qualquer conta com sessão: a sigla, o nome e o endereço do quartel
    if (r.method === 'GET' && r.path === '/api/unidades/:id/rodape') continue;
    // 6.183: o que está em evidência e a imagem em vigor de cada módulo são o que a tela inicial mostra a toda conta da unidade (como o rodapé): só a escrita é da gestão (testes em evidencia-dos-modulos.test.ts e imagens-dos-modulos.test.ts)
    if (r.method === 'GET' && (r.path === '/api/unidades/:u/evidencias' || r.path === '/api/unidades/:u/imagens-dos-modulos')) continue;
    // os links úteis (6.102.3) são da conta, e não de uma unidade: cada pessoa vê e tira só os seus (testes em links-uteis.test.ts)
    if (r.path.startsWith('/api/eu/links')) continue;
    // a leitura das publicações (6.102.5: marcar como aberta, a capa e o anexo) é de quem a vê; para os outros, 404 (testes em publicacoes.test.ts e publicacoes-arquivos.test.ts)
    if (r.path === '/api/publicacoes/:id/aberta' || (r.method === 'GET' && (r.path === '/api/publicacoes/:id/capa' || r.path === '/api/publicacoes/:id/anexo'))) continue;
    // o "Ciente" do militar no campo decidido do próprio pedido (6.127) é da conta: o campo de outro militar responde 403 (testes em pedido-em-analise.test.ts)
    if (r.path.startsWith('/api/eu/ficha/pedido/campos/')) continue;
    // a imagem do ícone de um link da unidade (6.128) é de quem vê o link (a lotação de hoje e as unidades de cima); para os outros, 404 (testes em links-da-unidade.test.ts)
    if (r.method === 'GET' && r.path === '/api/links-da-unidade/:id/imagem') continue;
    // no quiz (6.205), responder e avançar são da própria sala (quem entrou e quem conduz) e copiar pede a pasta de destino no corpo: o corpo vazio responde 400 antes (testes em quiz-sessao.test.ts e quiz-acervo.test.ts)
    if (/^\/api\/quiz\/(sessoes\/:id\/(responder|avancar)|baralhos\/:id\/copiar)$/.test(r.path)) continue;
    // as missões (6.102.4) são de quem as recebe e de quem as cadastrou: para os outros, 404 (testes em missoes.test.ts e missoes-do-autor.test.ts)
    if (r.path.startsWith('/api/missoes')) continue;
    // o mural de permutas (6.140.2) é da própria pessoa: escolher e retirar, só quem publicou; responder, só com um serviço seu da mesma unidade (testes em permutas-mural.test.ts)
    if (r.path.startsWith('/api/minhas-permutas/mural')) continue;
    if (['/api/sistema', '/api/situacoes-do-militar', '/api/funcoes-do-militar', '/api/ese/itens', '/api/postos', '/api/quadros', '/api/consulta', '/api/tipos-de-unidade', '/api/visualizacao', '/api/laboratorio'].some((p) => r.path.startsWith(p))) continue;
    // `/api/pedidos-da-ficha/campos/:id/...` (6.116): o campo do pedido é do recurso `pedidos-da-ficha`
    // (e o recurso de `/api/unidades/:u/evidencias/:id` é o último trecho antes do `:id`)
    // (e o do quiz, `/api/quiz/baralhos/:id/...`, é o trecho depois de `quiz`)
    // (e o da ordem dos materiais do acervo, 6.245.1, `/api/acervo/pastas/:id/ordem`, e o do nome e da trava, 6.245.2, `/api/unidades/:u/acervo/pastas/:id/nome|trava`, é `pastas`)
    // (e o da marca dos blocos da unidade, 6.236, `/api/unidades/:u/escalas/:id/blocos-do-voluntariado`, é `escalas`)
    // (e o desligar e o religar da escala herdada na unidade, 6.322, `/api/unidades/:u/escalas/:id/desligar|religar`, são `escalas`)
    // (e o registro do dia no Painel das instruções, 6.270, `/api/unidades/:u/instrucoes/:id/registros`, é `instrucoes`)
    // (o material do acervo, `/api/acervo/materiais/:id`, não é o material da instrução, `/api/materiais/:id`: tem o registro dele)
    const recurso = r.path.startsWith('/api/acervo/materiais/') ? 'materiais-do-acervo' : /^\/api\/(?:quiz\/)?([a-z-]+)\/(?:campos\/)?:id/.exec(r.path)?.[1] ?? /\/([a-z-]+)\/:id(?:\/blocos-do-voluntariado|\/desligar|\/religar|\/ordem|\/nome|\/trava|\/registros)?$/.exec(r.path)?.[1];
    if (r.path.includes(':id') && !(recurso && ids[recurso])) throw new Error(`recurso sem registro de teste: ${r.path}`);
    const caminho = r.path.replace(':u', outra).replace(':id', recurso ? ids[recurso]! : 'x').replace(':mes', mes).replace(':cadastro', 'feriados').replace(':chave', 'grade');
    rotas.push({ metodo: r.method, modelo: r.path, caminho });
  }
  return rotas;
}
