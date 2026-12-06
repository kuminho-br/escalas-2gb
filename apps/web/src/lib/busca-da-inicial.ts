// A busca da tela inicial (6.102.1): os módulos são filtrados aqui, no site; os militares vêm da Consulta. Puro, sem React.
import type { LinkProps } from '@tanstack/react-router';
import type { Eu } from '@/api/eu';
import { emLaboratorio } from '@/laboratorio/modo';
import { cartasDaInicial } from '@/lib/cartas-da-inicial';
import { correspondeABusca } from '@/lib/texto';

export type ModuloNaBusca = { id: string; nome: string; situacao: string; para: LinkProps['to'] };

/** Os módulos das cartas que a pessoa vê, cujo nome ou linha de situação bate com o texto. A carta do Laboratório não entra: ela abre uma janela, e não um endereço. */
export function modulosQueCasam(eu: Eu, texto: string, agora: Date): ModuloNaBusca[] {
  if (!texto.trim()) return [];
  return cartasDaInicial(eu, emLaboratorio())
    .flatMap(({ modulo }): ModuloNaBusca[] => {
      // a enquete dos destaques (6.122) só entra no mosaico, pelo estado dela: a busca não a pede
      if (modulo === 'laboratorio' || modulo === 'enquete') return [];
      if (modulo === 'retornos') return [{ id: 'retornos', nome: 'Retornos do Laboratório', situacao: 'O que acharam das ferramentas em teste.', para: '/laboratorio/retornos' }];
      const para = modulo.rotaDe?.(eu) ?? modulo.rota;
      return para ? [{ id: modulo.id, nome: modulo.nome, situacao: modulo.situacao(eu, agora), para }] : [];
    })
    .filter((m) => correspondeABusca(m.nome, texto) || correspondeABusca(m.situacao, texto));
}
