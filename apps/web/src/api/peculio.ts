import { queryOptions } from '@tanstack/react-query';
import type { ListaDoPeculio } from 'contratos';
import { pedir } from './cliente';
import { alcancesDoPeculio, noAlcanceDoPeculio, type Eu } from './eu';

/**
 * O Pecúlio da unidade: os militares lotados na unidade e nas de baixo no mês (`incluirAsDeBaixo`, o padrão) ou só os lotados direto nela
 * (`abaixo=nao`), e os aniversariantes do mês.
 */
export const consultaPeculio = (unidadeId: string, mes: string, incluirAsDeBaixo = true) =>
  queryOptions({
    queryKey: ['peculio', unidadeId, mes, incluirAsDeBaixo],
    queryFn: () => pedir<ListaDoPeculio>('GET', `/api/unidades/${unidadeId}/peculio?mes=${mes}${incluirAsDeBaixo ? '' : '&abaixo=nao'}`),
  });

/**
 * A unidade do módulo: a unidade em que as telas trabalham (a escolhida no Topo), quando a pessoa tem nível de acesso nela ou numa unidade acima dela (se não é só de consulta); nunca sobe sozinha
 * para a unidade de cima só porque tem nível lá (o administrador da raiz com a 1ª SB no Topo vê a 1ª SB, e não a corporação inteira). Numa unidade só de consulta
 * (que não é de nenhum nível de acesso da pessoa), vale o nível dela na unidade mais alta; sem nível, a própria unidade das telas.
 */
export function unidadeDoPeculio(eu: Eu): { id: string; sigla: string } {
  // unidade só de consulta é, por definição, a que a pessoa não tem nível nela nem acima (comparar a sigla erraria com a mesma sigla em dois grupamentos)
  if (eu.soConsulta && eu.papeis.length > 0) {
    const nivelDe = (id: string) => eu.unidades.find((u) => u.id === id)?.nivel ?? Number.MAX_SAFE_INTEGER;
    const maisAlto = [...eu.papeis].sort((a, b) => nivelDe(a.unidadeId) - nivelDe(b.unidadeId))[0]!;
    return { id: maisAlto.unidadeId, sigla: maisAlto.unidadeSigla };
  }
  return { id: eu.unidade.id, sigla: eu.unidade.sigla };
}

/**
 * Quem cadastra militar novo: quem cuida do assunto Pecúlio (a competência, 6.93), na unidade em que tem nível de acesso e no alcance dela. Substitui a regra de "nível acima da seção":
 * o auxiliar da seção também cadastra na própria seção (decisão 5), e a Seção de Pessoal, em todo o grupamento. A API confere de qualquer jeito.
 */
export function podeCadastrarMilitar(eu: Pick<Eu, 'papeis' | 'unidades' | 'assuntos'>): boolean {
  // há alguma unidade de trabalho dela no alcance do Pecúlio (o botão não aparece com a lista de seções vazia)
  return alcancesDoPeculio(eu).length > 0;
}

/** As seções em que a pessoa pode cadastrar: as que estão no alcance do Pecúlio dela. */
export function secoesDoCadastro<S extends { id: string }>(eu: Pick<Eu, 'papeis' | 'unidades' | 'assuntos'>, secoes: S[]): S[] {
  return secoes.filter((s) => {
    const u = eu.unidades.find((x) => x.id === s.id);
    return !!u && noAlcanceDoPeculio(eu, u);
  });
}

/** Depois de gravar (importação do Pecúlio, ficha): a lista volta a buscar. */
export const atualizarPeculio = (queryClient: { invalidateQueries: (o: { queryKey: unknown[] }) => unknown }) => void queryClient.invalidateQueries({ queryKey: ['peculio'] });
