// As rotas de negócio do sistema, montadas num lugar só: o real as monta em `/api` sobre o banco real e o Laboratório (6.59) em `/api/lab` sobre o espelho,
// as duas vezes pela mesma lista. Quem entra de um lado entra do outro, e a rota nova nasce nos dois, salvo o que é só do real (`noReal`).
import type { IdDoModuloComSituacao } from 'contratos';
import type { Env, Hono } from 'hono';
import type { Auth } from './auth.ts';
import type { Banco } from './banco/banco.ts';
import { rotasAdaptacao } from './cadastros/adaptacao.ts';
import { rotasMudancas } from './cadastros/mudanca.ts';
import { rotasConfiguracoes } from './cadastros/configuracoes.ts';
import { rotasCotas } from './cadastros/cotas.ts';
import { rotasCompetencias } from './cadastros/competencias.ts';
import { rotasEstrutura } from './cadastros/estrutura.ts';
import { rotasTiposDeUnidade } from './cadastros/tipos-de-unidade.ts';
import { rotasExternos } from './cadastros/externos.ts';
import { rotasEquipes } from './cadastros/equipes.ts';
import { rotasTravas } from './travas/travas.ts';
import { rotasFeriados } from './cadastros/feriados.ts';
import { rotasFuncoesDoMilitar } from './cadastros/funcoes-do-militar.ts';
import { rotasGuarnicoes } from './cadastros/guarnicoes.ts';
import { rotasEscalas } from './cadastros/escalas.ts';
import { rotasDoLote } from './cadastros/lote.ts';
import { rotasMilitares } from './cadastros/militares.ts';
import { rotasPedidosDaFicha } from './pedidos-da-ficha/rotas.ts';
import { rotasNotas } from './notas/rotas.ts';
import { rotasServicos } from './cadastros/servicos.ts';
import { rotasDoCatalogoDoEse } from './ese/catalogo.ts';
import { rotasDasEquivalenciasDoEse } from './ese/equivalencias.ts';
import { rotasDaExportacaoDoEse } from './ese/rotas-da-exportacao.ts';
import { rotasSituacoes } from './cadastros/situacoes.ts';
import { IMPORTADORES, MODULO_DA_IMPORTACAO } from './importacao/registro.ts';
import { rotasImportacao } from './importacao/rotas.ts';
import { rotasPlanilhaDaEstrutura } from './importacao/estrutura-rotas.ts';
import { rotasEfetivo } from './efetivo/rotas.ts';
import { rotasOficiais } from './oficiais/rotas.ts';
import { rotasDoAcervo } from './acervo/rotas.ts';
import { rotasInstrucoes } from './instrucoes/rotas.ts';
import { rotasAjuda } from './ajuda/rotas.ts';
import { rotasPermutas } from './permutas/rotas.ts';
import { rotasQuiz } from './quiz/rotas.ts';
import { rotasEscalaDoMes } from './escala/rotas.ts';
import { rotasDaRemessa } from './escala/remessa-rotas.ts';
import { rotasDaFuncaoDoAdjunto } from './escala/funcao-do-adjunto-rotas.ts';
import { rotasEnquete } from './enquete/rotas.ts';
import { rotasGrade } from './grade/rotas.ts';
import { rotasPainelDoMes } from './painel-do-mes/rotas.ts';
import { rotasAvisos } from './avisos/rotas.ts';
import { rotasLinksDaUnidade } from './links-da-unidade/rotas.ts';
import { rotasDoMural } from './mural/rotas.ts';
import { rotasEvidencia } from './inicio/evidencia.ts';
import { rotasImagens } from './inicio/imagens.ts';
import { rotasInicio } from './inicio/rotas.ts';
import { rotasMissoes } from './missoes/rotas.ts';
import { rotasOcorrencias } from './ocorrencias/rotas.ts';
import { rotasPublicacoes } from './publicacoes/rotas.ts';
import { rotasVisualizacao } from './escala/visualizacao-rotas.ts';
import { rotasVoluntariado } from './voluntariado/rotas.ts';
import { rotasVisao } from './visao/rotas.ts';
import { rotasAcesso } from './usuarios/rotas.ts';
import { rotasTrafego } from './trafego/rotas.ts';
import { comGuardaDoModulo, guardaDoModulo } from './modulos/guarda.ts';
import { rotasModulos } from './modulos/rotas.ts';

export interface OpcoesDasRotas {
  agora?: () => Date;
  limiteDeBuscas?: number;
  freioDasMarcasMs?: number;
  /** O que é só do real, e no Laboratório não existe (404): as contas de usuário (dar nível, senha provisória, desativar), a enquete dos destaques e o medidor de tráfego. As Instruções, o quiz e as Ocorrências existem nos dois, com o guarda de situação no real (6.244.2). */
  noReal: boolean;
}

/** Monta as rotas de negócio em `/api` da aplicação dada (a do real) ou em qualquer app que a pessoa dê: o prefixo vem de quem monta. */
export function montarRotasDoSistema(app: Hono, comAuth: { banco: Banco; auth: Auth }, opcoes: OpcoesDasRotas, prefixo = '/api'): void {
  app.route(prefixo, rotasConfiguracoes(comAuth));
  app.route(prefixo, rotasGuarnicoes(comAuth));
  app.route(prefixo, rotasMilitares(comAuth));
  app.route(prefixo, rotasPedidosDaFicha(comAuth));
  app.route(prefixo, rotasNotas({ ...comAuth, agora: opcoes.agora, freioDasMarcasMs: opcoes.freioDasMarcasMs }));
  app.route(prefixo, rotasDoLote(comAuth));
  if (opcoes.noReal) app.route(prefixo, rotasAcesso(comAuth));
  // a enquete dos destaques (6.122) é votação de verdade: só no real
  if (opcoes.noReal) app.route(prefixo, rotasEnquete({ ...comAuth, agora: opcoes.agora }));
  app.route(prefixo, rotasServicos(comAuth));
  // o catálogo do ESE e as equivalências nos cadastros (6.264.1)
  app.route(prefixo, rotasDoCatalogoDoEse(comAuth));
  app.route(prefixo, rotasDasEquivalenciasDoEse(comAuth));
  // a exportação da escala para o ESE (6.264.2)
  app.route(prefixo, rotasDaExportacaoDoEse(comAuth));
  app.route(prefixo, rotasSituacoes(comAuth));
  app.route(prefixo, rotasFuncoesDoMilitar(comAuth));
  app.route(prefixo, rotasCotas(comAuth));
  app.route(prefixo, rotasFeriados(comAuth));
  app.route(prefixo, rotasEquipes(comAuth));
  app.route(prefixo, rotasTravas(comAuth));
  app.route(prefixo, rotasAdaptacao(comAuth));
  app.route(prefixo, rotasMudancas(comAuth));
  app.route(prefixo, rotasExternos(comAuth));
  app.route(prefixo, rotasEstrutura(comAuth));
  app.route(prefixo, rotasPlanilhaDaEstrutura(comAuth));
  app.route(prefixo, rotasTiposDeUnidade(comAuth));
  app.route(prefixo, rotasCompetencias(comAuth));
  app.route(prefixo, rotasEscalas(comAuth));
  app.route(prefixo, rotasEscalaDoMes(comAuth));
  app.route(prefixo, rotasDaRemessa({ ...comAuth, agora: opcoes.agora }));
  app.route(prefixo, rotasDaFuncaoDoAdjunto(comAuth));
  app.route(prefixo, rotasPermutas(comAuth));
  // as Instruções (com o Quiz) e as Ocorrências têm situação (6.244): no real, em desenvolvimento, as rotas respondem 404; no espelho (o Laboratório e o modo de teste dos módulos) respondem sempre, sobre os dados de teste
  const doModulo = <T extends Env>(rotas: Hono<T>, modulo: IdDoModuloComSituacao): Hono<T> => (opcoes.noReal ? comGuardaDoModulo(rotas, comAuth.banco, modulo) : rotas);
  app.route(prefixo, doModulo(rotasInstrucoes(comAuth), 'instrucoes'));
  app.route(prefixo, doModulo(rotasQuiz({ ...comAuth, agora: opcoes.agora }), 'instrucoes'));
  // o acervo das Instruções (6.245): as pastas, o material por link e os baralhos do quiz dentro delas; é das Instruções, então segue a situação delas
  app.route(prefixo, doModulo(rotasDoAcervo({ ...comAuth, agora: opcoes.agora }), 'instrucoes'));
  app.route(prefixo, rotasAjuda(comAuth));
  app.route(prefixo, rotasVisualizacao({ ...comAuth, agora: opcoes.agora }));
  app.route(prefixo, rotasAvisos({ ...comAuth, agora: opcoes.agora }));
  app.route(prefixo, rotasDoMural({ ...comAuth, agora: opcoes.agora }));
  app.route(prefixo, rotasLinksDaUnidade({ ...comAuth, agora: opcoes.agora }));
  app.route(prefixo, rotasMissoes({ ...comAuth, agora: opcoes.agora, noReal: opcoes.noReal }));
  app.route(prefixo, doModulo(rotasOcorrencias({ ...comAuth, agora: opcoes.agora }), 'ocorrencias'));
  app.route(prefixo, rotasInicio({ ...comAuth, agora: opcoes.agora }));
  app.route(prefixo, rotasEvidencia({ ...comAuth, agora: opcoes.agora }));
  app.route(prefixo, rotasImagens(comAuth));
  app.route(prefixo, rotasPublicacoes({ ...comAuth, agora: opcoes.agora }));
  app.route(prefixo, rotasEfetivo(comAuth));
  app.route(prefixo, rotasGrade(comAuth));
  app.route(prefixo, rotasPainelDoMes(comAuth));
  app.route(prefixo, rotasOficiais(comAuth));
  app.route(prefixo, rotasVoluntariado({ ...comAuth, limiteDeBuscas: opcoes.limiteDeBuscas }));
  app.route(prefixo, rotasVisao({ ...comAuth, limiteDeBuscas: opcoes.limiteDeBuscas }));
  // a importação que grava nos dados de um módulo em desenvolvimento responde 404 no real, como as rotas do módulo (6.244.3): o modelo, a prévia e a confirmação
  if (opcoes.noReal) {
    for (const [cadastro, modulo] of Object.entries(MODULO_DA_IMPORTACAO)) {
      // no Hono `/x/*` também casa `/x`: um só uso cobre a prévia, a confirmação e o modelo
      app.use(`${prefixo}/unidades/:u/importacao/${cadastro}/*`, guardaDoModulo(comAuth.banco, modulo));
    }
  }
  app.route(prefixo, rotasImportacao(comAuth, IMPORTADORES));
  // o medidor de tráfego (6.214) mede o banco real: só no real
  if (opcoes.noReal) app.route(prefixo, rotasTrafego({ ...comAuth, agora: opcoes.agora }));
  // a situação dos módulos (6.244.1) é do real: o espelho tem as tabelas, sem uso
  if (opcoes.noReal) app.route(prefixo, rotasModulos(comAuth));
}
