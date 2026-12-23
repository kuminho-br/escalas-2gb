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
    chave: 'PERMUTA_SERVICOS_DIFERENTES', grupo: 'Permutas', rotulo: 'Permitir permutas entre serviços diferentes (de mesma carga horária)?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, só se troca o mesmo serviço (um Pronto por outro Pronto). Ligado, também se troca, por exemplo, um JES por um Pronto de mesma carga horária.',
  },
  {
    chave: 'PERMUTA_FUNCOES_DIFERENTES', grupo: 'Permutas', rotulo: 'Permitir permutas entre funções diferentes da guarnição?', tipo: 'simnao', padrao: false,
    descricao: 'Desligado, só se troca a mesma função (motorista por motorista). Ligado, quem não puder ocupar a vaga do colega entra no turno sem função.',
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
