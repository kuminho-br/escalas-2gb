// Parâmetros que só existem no sistema novo. `PARAM_CATALOGO` (parametros.ts) é porte do protótipo e tem casos gravados
// (`resolverParametros_`), então não recebe chaves daqui.
import { PARAM_CATALOGO, type DefParametro } from './parametros.ts';

export const PARAM_SISTEMA_NOVO: DefParametro[] = [
  {
    chave: 'FLEXIBILIDADE_VOLUNTARIADO_HORAS', grupo: 'Voluntariado', rotulo: 'Flexibilidade do voluntariado (horas)', tipo: 'inteiro', padrao: 0, min: 0, max: 3,
    descricao: 'Horas que podem faltar no começo ou no fim do turno para o militar ainda contar como voluntário. Buraco no meio do turno não conta.',
  },
  // 6.83: a emenda proibida (RN-24) vira parâmetro (decisão de 28/11). 6.108: não é mais oferecido nem lido; fica a definição para os valores já gravados
  {
    chave: 'PERMITIR_PJES_ANTES_DO_PRONTO', grupo: 'Escala', rotulo: 'Permitir PJES antes do Pronto ou do Saldo?', tipo: 'simnao', padrao: false,
    descricao: 'Sim deixa o militar tirar um PJES e emendar em seguida com um Pronto ou um Saldo. O contrário (Pronto ou Saldo antes do PJES) é sempre permitido.',
  },
  // 6.85: as permutas (decisão de 28/11)
  {
    chave: 'PERMUTA_SERVICOS_DIFERENTES', grupo: 'Permutas', rotulo: 'Permitir permutas entre serviços diferentes?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, só se troca o mesmo serviço (um Pronto por outro Pronto). Ligado, também se troca, por exemplo, um JES por um Pronto. A duração segue a regra das durações diferentes.',
  },
  {
    chave: 'PERMUTA_FUNCOES_DIFERENTES', grupo: 'Permutas', rotulo: 'Permitir permutas entre funções diferentes da guarnição?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, só se troca a mesma função (motorista por motorista). Ligado, quem não puder ocupar a vaga do colega entra no turno sem função.',
  },
  // 6.324 (RN-87): uma chave por restrição das permutas, todas desligadas. Ligada, a regra não barra: a permuta passa e o gestor recebe um aviso
  {
    chave: 'PERMUTA_DURACOES_DIFERENTES', grupo: 'Permutas', rotulo: 'Permitir permutas entre serviços de durações diferentes?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, os dois serviços precisam ter a mesma duração. Ligado, troca-se, por exemplo, um turno de 12 h por um de 6 h, e o gestor recebe um aviso.',
  },
  {
    chave: 'PERMUTA_COM_ACUMULO', grupo: 'Permutas', rotulo: 'Permitir permutas de serviços com acúmulo de funções?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, é preciso tirar os acúmulos antes de permutar. Ligado, o serviço com acúmulo entra na permuta, o acúmulo vai junto para quem assume e o gestor recebe um aviso.',
  },
  {
    chave: 'PERMUTA_MESES_DIFERENTES', grupo: 'Permutas', rotulo: 'Permitir permutas entre meses diferentes?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, os dois serviços precisam ser do mesmo mês. Ligado, troca-se, por exemplo, um serviço de 31/01 por um de 02/02, e o gestor recebe um aviso.',
  },
  {
    chave: 'PERMUTA_SECOES_DIFERENTES', grupo: 'Permutas', rotulo: 'Permitir permutas entre seções diferentes?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, os dois serviços precisam ser da mesma seção. Ligado na unidade que tem as duas seções abaixo, o gestor dela registra a troca pela Grade, com Unidades subordinadas, e recebe um aviso.',
  },
  {
    chave: 'PERMUTA_RELEVAR_AFASTAMENTO', grupo: 'Permutas', rotulo: 'Permitir que assuma o serviço quem está afastado?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, quem está afastado no dia não assume o serviço. Ligado, ele pode assumir e o gestor recebe um aviso.',
  },
  {
    chave: 'PERMUTA_RELEVAR_CNH', grupo: 'Permutas', rotulo: 'Permitir que assuma a vaga quem não tem a CNH dela?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, quem não tem a CNH da vaga entra no turno sem função (ou a permuta é recusada, se as funções são iguais). Ligado, ele fica na vaga e o gestor recebe um aviso.',
  },
  {
    chave: 'PERMUTA_RELEVAR_VOLUNTARIO_PJES', grupo: 'Permutas', rotulo: 'Permitir que assuma um PJES quem não é voluntário PJES?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, só assume um serviço PJES quem tem o cadastro de voluntário PJES. Ligado, qualquer militar pode assumir e o gestor recebe um aviso.',
  },
  {
    chave: 'PERMUTA_RELEVAR_DIARIA_UNICA', grupo: 'Permutas', rotulo: 'Permitir que assuma quem já tem uma diária no dia?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, quem já tem uma diária no dia não assume outra. Ligado, ele pode assumir e o gestor recebe um aviso.',
  },
  {
    chave: 'PERMUTA_RELEVAR_DESCANSO_PJES', grupo: 'Permutas', rotulo: 'Permitir que assuma quem fica sem o descanso depois do PJES ou passa de 24 h de PJES seguidas?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, não assume quem ficaria sem o descanso depois de um PJES ou com mais de 24 h de PJES seguidas. Ligado, ele pode assumir e o gestor recebe um aviso. Dois serviços ao mesmo tempo continuam barrados.',
  },
  {
    chave: 'PERMUTA_RELEVAR_JORNADA', grupo: 'Permutas', rotulo: 'Permitir que assuma quem não é da jornada que tira o serviço?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, só assume o serviço quem é da jornada que o tira (o ADM não tira Pronto, por exemplo). Ligado, qualquer militar pode assumir e o gestor recebe um aviso.',
  },
  {
    chave: 'PERMUTA_PEDIDO_SERVICO_PASSADO', grupo: 'Permutas', rotulo: 'Permitir que o militar peça permuta de serviço que já passou?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, o serviço que já passou só entra em permuta registrada pelo gestor. Ligado, o próprio militar também pede, e o gestor recebe um aviso.',
  },
  {
    chave: 'PERMUTA_PEDIDO_ESCALA_FECHADA', grupo: 'Permutas', rotulo: 'Permitir que o militar peça permuta em escala ainda não aberta?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, o militar só pede permuta em escala que já saiu do rascunho. Ligado, ele também pede em escala ainda não aberta, e o gestor recebe um aviso.',
  },
  // 6.140.1: não é mais oferecido nem lido (o aceite é sempre exigido); fica a definição para os valores já gravados
  {
    chave: 'PERMUTA_PRECISA_ACEITE', grupo: 'Permutas', rotulo: 'Pedidos de permuta precisam do aceite de ambas as partes', tipo: 'simnao', padrao: true,
    descricao: 'Ligado, o pedido feito pelo militar espera o aceite do colega antes de ir para o gestor. Vale para os pedidos feitos pelo próprio militar.',
  },
  {
    chave: 'CICLO_DO_PRONTO_EQUIPES', grupo: 'Equipes', rotulo: 'Equipes no ciclo do Pronto', tipo: 'inteiro', padrao: 4, min: 2, max: 8,
    descricao: 'Quantas equipes revezam no Pronto: cada uma trabalha um dia e folga os seguintes, até a vez dela voltar.',
  },
  // 6.273: a remessa da escala cumprida (processo do mês, passo 16): o prazo é só um aviso
  {
    chave: 'REMESSA_DIA_LIMITE', grupo: 'Escala', rotulo: 'Dia-limite da remessa', tipo: 'inteiro', padrao: 5, min: 1, max: 28,
    descricao: 'Até que dia do mês seguinte a escala cumprida deve ser remessada às instâncias superiores. É só um aviso: depois dele a remessa continua possível.',
  },
  // 6.293 (RN-167): a regra da 6.234 vira uma opção da unidade, ligada por padrão
  {
    chave: 'PRONTO_SO_NO_DIA_DA_EQUIPE', grupo: 'Escala', rotulo: 'Pronto só no dia da equipe', tipo: 'simnao', padrao: true,
    descricao: 'Ligada, o militar do Pronto só aparece como candidato no turno do Pronto nos dias da equipe dele.',
  },
];

/** A definição de uma chave: primeiro o catálogo do protótipo, depois os parâmetros do sistema novo. */
export function defDoSistema(chave: string): DefParametro | null {
  return PARAM_CATALOGO.find((d) => d.chave === chave) ?? PARAM_SISTEMA_NOVO.find((d) => d.chave === chave) ?? null;
}
