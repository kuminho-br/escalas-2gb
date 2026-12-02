import type { DesfazerAdaptacao, NovaAdaptacao } from 'contratos';
import { pedir } from './cliente';

// A adaptação (6.98.6) e a trava do item: o serviço, a guarnição e a escala usam as mesmas rotas. O nome do tipo é também o assunto da trava.

export type TipoAdaptavel = 'servicos' | 'guarnicoes' | 'escalas';

export const adaptarCadastro = (tipo: TipoAdaptavel, id: string, d: NovaAdaptacao) => pedir<{ id: string }>('POST', `/api/${tipo}/${id}/adaptar`, d);
export const desfazerAdaptacao = (tipo: TipoAdaptavel, id: string, d: DesfazerAdaptacao) => pedir<{ id: string; apagada: boolean }>('POST', `/api/${tipo}/${id}/desfazer-adaptacao`, d);
export const travarItem = (tipo: TipoAdaptavel, unidadeId: string, itemId: string) => pedir('POST', `/api/unidades/${unidadeId}/travas`, { assunto: tipo, itemId });
export const destravarItem = (tipo: TipoAdaptavel, unidadeId: string, itemId: string) => pedir('DELETE', `/api/unidades/${unidadeId}/travas/${tipo}?item=${itemId}`);
