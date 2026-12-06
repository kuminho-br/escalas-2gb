import { ehAdministrador, ehMilitarComum, type EuDaApi } from '@/api/eu';
import type { SecaoDoMenu } from '@/componentes/PainelComMenu';

/** As abas das configurações da escala (entrega 6.26): valem para a unidade de trabalho e ficam no módulo de escalas. As gerais ficam em /configuracoes. */
export const ABAS_DA_ESCALA = ['regras', 'equipes', 'voluntariado', 'modelos', 'meta', 'ajuda'] as const;
export type AbaDaEscala = (typeof ABAS_DA_ESCALA)[number];

/** As abas das configurações gerais. A das enquetes (6.122) tem o endereço próprio, /destaques/enquetes. */
export const ABAS_GERAIS = ['preferencias', 'postos', 'funcoes', 'situacoes', 'tipos', 'travas', 'quem-ve-o-que', 'enquetes'] as const;
export type AbaGeral = (typeof ABAS_GERAIS)[number];

/** As seções das configurações gerais que esta pessoa vê, na ordem do menu. */
export function secoesDasConfiguracoes(eu: EuDaApi): (SecaoDoMenu & { valor: AbaGeral })[] {
  return [
    { valor: 'preferencias', nome: 'Minhas preferências' },
    ...(ehMilitarComum(eu) ? [] : ([
      { valor: 'postos', nome: 'Postos e graduações' }, { valor: 'funcoes', nome: 'Funções do militar' },
      { valor: 'situacoes', nome: 'Situações do militar' }, { valor: 'tipos', nome: 'Tipos de afastamento' },
      { valor: 'travas', nome: 'Travas' },
    ] as const)),
    ...(ehAdministrador(eu) ? ([{ valor: 'quem-ve-o-que', nome: 'Quem vê o quê' }, { valor: 'enquetes', nome: 'Enquetes' }] as const) : []),
  ];
}
