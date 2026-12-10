import type { GrupoDaGrade } from 'contratos';
import type { ReactNode } from 'react';
import { estiloDaCor, estiloDaPrevia } from '@/lib/cores';
import { servicosDosGrupos, type FiltroDaLegenda } from '@/lib/resumo-do-dia';
import { cn } from '@/lib/utils';
import { MarcaDePermuta } from './MarcaDePermuta';

const mesmoItem = (a: FiltroDaLegenda, b: FiltroDaLegenda) => a.tipo === b.tipo && (a.tipo !== 'servico' || (b.tipo === 'servico' && a.nome === b.nome));

/**
 * A legenda, numa linha acima da tabela (6.70): os mesmos quadradinhos das células (a cor ajustada, lisos: a letra do turno é da célula, não da legenda, 6.74), o traço do afastado
 * e o contorno do choque. Cada cor é um serviço; só entra o que aparece na grade. Os serviços, "Afastado" e "Permuta" são botões que filtram a Grade, um por vez (6.110).
 * No fim da linha, só no computador, a dica de como rolar para os lados.
 */
export function LegendaDaGrade({ grupos, filtro = null, aoFiltrar }: {
  /** o que está na tela */
  grupos: GrupoDaGrade[];
  /** o item que filtra continua na legenda, para ser desmarcado, mesmo que o que ele mostra saia da tela (a busca, a equipe) ou dos dados */
  filtro?: FiltroDaLegenda | null;
  aoFiltrar?: (filtro: FiltroDaLegenda | null) => void;
}) {
  const todos = grupos.flatMap((g) => g.linhas.flatMap((l) => Object.values(l.dias).flat()));
  // o serviço de outra unidade (6.96) não ganha cor na legenda: a marca dele é uma só
  const blocos = todos.filter((b) => !b.deOutraUnidade);
  const temDeOutra = todos.some((b) => b.deOutraUnidade);
  const temEmRascunho = todos.some((b) => b.deOutraUnidade?.emRascunho);
  // a escala em prévia (6.159, na Grade da Visualização): o quadrado vazado, na cor do primeiro serviço em prévia
  const emPrevia = blocos.find((b) => b.previa);
  const naTela = servicosDosGrupos(grupos);
  const filtrado = filtro?.tipo === 'servico' && !naTela.some((s) => s.nome === filtro.nome) ? [{ id: filtro.servicoId, nome: filtro.nome, cor: filtro.cor }] : [];
  const servicos = [...naTela, ...filtrado].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const temPermuta = blocos.some((b) => b.permuta) || filtro?.tipo === 'permuta';
  const temChoque = grupos.some((g) => g.linhas.some((l) => l.choques.length > 0));
  const temAfastado = grupos.some((g) => g.linhas.some((l) => l.afastamentos.length > 0)) || filtro?.tipo === 'afastado';
  if (!servicos.length && !temChoque && !temAfastado && !temPermuta && !temDeOutra && !emPrevia) return null;
  /** O item que filtra: um botão marcado ou não; clicar no marcado tira o filtro. */
  const queFiltra = (item: FiltroDaLegenda, conteudo: ReactNode) => {
    if (!aoFiltrar) return <span className="inline-flex items-center gap-1.5">{conteudo}</span>;
    const ligado = !!filtro && mesmoItem(filtro, item);
    return (
      <button
        type="button"
        aria-pressed={ligado}
        onClick={() => aoFiltrar(ligado ? null : item)}
        className={cn('-mx-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 outline-none hover:bg-passa focus-visible:ring-2 focus-visible:ring-tinta max-md:min-h-9', ligado && 'bg-passa font-semibold text-tinta ring-1 ring-tinta')}
      >
        {conteudo}
      </button>
    );
  };
  return (
    <ul aria-label="Legenda" data-legenda className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-linha px-4 py-2.5 text-[13px] text-apagado">
      {servicos.map((s) => (
        <li key={s.id} className="inline-flex">
          {queFiltra({ tipo: 'servico', servicoId: s.id, nome: s.nome, cor: s.cor }, <>
            <span aria-hidden data-quadrado className="h-[18px] w-5 rounded-[3px]" style={estiloDaCor(s.cor)} />
            {s.nome}
          </>)}
        </li>
      ))}
      {emPrevia && (
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden data-quadrado-da-previa className="bloco-em-previa h-[18px] w-5 rounded-[3px]" style={estiloDaPrevia(emPrevia.servico.cor)} />
          Em prévia
        </li>
      )}
      {temAfastado && (
        <li className="inline-flex">
          {queFiltra({ tipo: 'afastado' }, <>
            <span aria-hidden className="relative h-4 w-6.5"><span data-traco-do-afastado className="afastado-traco" /></span>
            Afastado
          </>)}
        </li>
      )}
      {temPermuta && (
        <li className="inline-flex">
          {queFiltra({ tipo: 'permuta' }, <>
            <span aria-hidden className="relative h-[18px] w-5 rounded-[3px] bg-passa ring-1 ring-linha"><MarcaDePermuta /></span>
            Permuta
          </>)}
        </li>
      )}
      {temDeOutra && (
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden className="de-outra-unidade relative h-[18px] w-5 rounded-[3px] bg-apagado/40" />
          Escalado em outra unidade
        </li>
      )}
      {temEmRascunho && (
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden className="de-outra-unidade em-rascunho relative h-[18px] w-5 rounded-[3px] bg-apagado/40" />
          Em rascunho na outra unidade
        </li>
      )}
      {temChoque && (
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-4 w-5 rounded-[3px] bg-alerta/10 ring-2 ring-alerta ring-inset" />
          Choque de horário, afastamento ou ADM no Pronto
        </li>
      )}
      <li className="ml-auto max-md:hidden">Para rolar para os lados, segure Shift e gire a roda do mouse.</li>
    </ul>
  );
}
