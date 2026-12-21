import { ehAdministrador, ehGestorNaUnidade, ehMilitarComum, type Eu } from '@/api/eu';
import type { SecaoDoMenu } from '@/componentes/PainelComMenu';

/** As abas das configurações da escala (entrega 6.26): valem para a unidade de trabalho e ficam no módulo de escalas. As gerais ficam em /configuracoes. */
export const ABAS_DA_ESCALA = ['regras', 'equipes', 'voluntariado', 'meta', 'ajuda'] as const;
/** A aba dos modelos de guarnição saiu de Configurações da escala na 6.291 (a lista voltou ao menu, em /guarnicoes): o endereço de antes (`?aba=modelos`) leva a ela. */
export const ABA_DOS_MODELOS = 'modelos';
export type AbaDaEscala = (typeof ABAS_DA_ESCALA)[number];

/** As abas das configurações gerais. A das enquetes (6.122) tem o endereço próprio, /destaques/enquetes, e saiu do menu na 6.183 (o endereço antigo continua levando a ela). */
export const ABAS_GERAIS = ['preferencias', 'postos', 'funcoes', 'situacoes', 'ese', 'tipos', 'travas', 'quem-ve-o-que', 'evidencias', 'imagens', 'trafego', 'modulos', 'enquetes'] as const;
export type AbaGeral = (typeof ABAS_GERAIS)[number];

/** Os blocos do menu das configurações gerais (6.183). */
export const BLOCO_PREFERENCIAS = 'Minhas preferências';
export const BLOCO_DO_SISTEMA = 'Configurações do Sistema';

/**
 * As seções das configurações gerais que esta pessoa vê, na ordem do menu, em dois blocos: "Minhas preferências", para todos, e "Configurações do Sistema", para quem tem nível de acesso, cada uma com o
 * portão de hoje. As duas novas, "Módulos em evidência" e "Imagens dos módulos" (com o selo "Nova"), são do gestor e do administrador da unidade de trabalho. As Enquetes saíram do menu.
 */
export function secoesDasConfiguracoes(eu: Eu): (SecaoDoMenu & { valor: AbaGeral })[] {
  const sistema = (valor: AbaGeral, nome: string, nova = false) => ({ valor, nome, bloco: BLOCO_DO_SISTEMA, ...(nova ? { nova } : {}) });
  return [
    { valor: 'preferencias', nome: 'Preferências', bloco: BLOCO_PREFERENCIAS },
    ...(ehMilitarComum(eu)
      ? []
      : [
          sistema('postos', 'Patentes'), sistema('funcoes', 'Funções do militar'), sistema('situacoes', 'Situações do militar'), ...(ehAdministrador(eu) ? [sistema('ese', 'Listas do ESE', true)] : []), sistema('tipos', 'Tipos de afastamento'), sistema('travas', 'Travas'),
          ...(ehAdministrador(eu) ? [sistema('quem-ve-o-que', 'Quem vê o quê'), sistema('trafego', 'Tráfego do banco'), sistema('modulos', 'Módulos')] : []),
          ...(ehGestorNaUnidade(eu) ? [sistema('evidencias', 'Módulos em evidência', true), sistema('imagens', 'Imagens dos módulos', true)] : []),
        ]),
  ];
}
