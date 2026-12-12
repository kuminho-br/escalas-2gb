// A busca da tela inicial (6.102.1): os módulos são filtrados aqui, no site; os militares vêm da Consulta. Puro, sem React.
import type { LinkProps } from '@tanstack/react-router';
import type { DocumentoNoHistorico, EscalaVisivel, LinkUtil } from 'contratos';
import type { Eu } from '@/api/eu';
import { emLaboratorio } from '@/laboratorio/modo';
import { cartasDaInicial } from '@/lib/cartas-da-inicial';
import { rotuloDoDocumento } from '@/lib/documento-pdf';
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

/** As escalas do mês que a conta já vê (a consulta das Escalas), cujo nome ou cuja sigla da unidade bate com o texto. Cada escala entra uma vez por unidade. */
export function escalasQueCasam(escalas: EscalaVisivel[], texto: string): EscalaVisivel[] {
  if (!texto.trim()) return [];
  const vistas = new Set<string>();
  return escalas.filter((e) => {
    const chave = `${e.escalaId}|${e.unidadeId}`;
    if (vistas.has(chave) || !(correspondeABusca(e.nome, texto) || correspondeABusca(e.unidadeSigla, texto))) return false;
    vistas.add(chave);
    return true;
  });
}

/** Os documentos do histórico (6.161) cujo nome, como a Visualização o mostra ("Escala JES · dezembro", "Efetivo do dia · ter 8 dez"), bate com o texto. Já vêm do mais novo para o mais velho. */
export function documentosQueCasam(documentos: DocumentoNoHistorico[], texto: string, agora: Date): DocumentoNoHistorico[] {
  if (!texto.trim()) return [];
  return documentos.filter((d) => correspondeABusca(rotuloDoDocumento(d, agora), texto));
}

/** Os links úteis da pessoa e os da unidade (as duas listas juntas, o da pessoa primeiro), cujo nome bate com o texto. O mesmo nome com o mesmo endereço entra uma vez. */
export function sistemasQueCasam(meus: LinkUtil[], daUnidade: LinkUtil[], texto: string): LinkUtil[] {
  if (!texto.trim()) return [];
  const vistos = new Set<string>();
  return [...meus, ...daUnidade].filter((l) => {
    const chave = `${l.nome}|${l.endereco}`;
    if (vistos.has(chave) || !correspondeABusca(l.nome, texto)) return false;
    vistos.add(chave);
    return true;
  });
}
