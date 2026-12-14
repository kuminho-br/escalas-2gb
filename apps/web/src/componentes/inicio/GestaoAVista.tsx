import type { GestaoAVista as Dados } from 'contratos';
import { useId } from 'react';
import { emLaboratorio } from '@/laboratorio/modo';
import { cn } from '@/lib/utils';

/**
 * A "Gestão à vista" da tela inicial (6.102.6, `.d-hud.e-vista` da proposta F): embaixo dos módulos, na coluna da esquerda, quatro números grandes com legenda, e em âmbar o que pede atenção. Quem tem nível
 * de acesso vê os da unidade; quem não tem, "Você, em dezembro". A seção não anima (a chegada é a dos cartões, que quem a põe na tela dá). O que fica ao lado do título (a sigla da unidade e ", agora", ou o
 * posto e o nome) quebra de linha, sem rolar para o lado.
 */
export function GestaoAVista({ dados }: { dados: Dados }) {
  const titulo = useId();
  // as Instruções ainda são só do Laboratório: fora dele, o número delas não aparece (6.188, item 182). É o mesmo teste do módulo em `lib/modulos.ts` ('instrucoes', `ve`): quando ele sair de lá, sai este
  const numeros = emLaboratorio() ? dados.numeros : dados.numeros.filter((n) => !n.instrucao);
  return (
    <section aria-labelledby={titulo} className="quinas-vermelhas chanfrado grid min-w-0 content-start gap-2.5 overflow-clip bg-casco px-4 py-3.5">
      <h2 id={titulo} className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 font-cond text-nome leading-none font-semibold">
        {dados.titulo}
        <span className="min-w-0 text-apoio font-normal break-words text-apagado">{dados.aoLado}</span>
      </h2>
      {/* com três números são três colunas, também no celular: em duas sobraria um buraco */}
      <ul className={cn('grid gap-2', numeros.length === 3 ? 'grid-cols-3' : 'grid-cols-2 md:grid-cols-4')}>
        {numeros.map((n) => (
          <li key={n.legenda} data-atencao={n.atencao ? '' : undefined} className="chanfrado-numero relative min-w-0 bg-casco2 px-2.5 pt-2.5 pb-3">
            <b className={cn('block font-numero text-vista font-bold', n.atencao && 'text-falta')}>{n.valor}</b>
            <small className="block text-xs text-apagado">
              {n.legenda}
              {n.atencao && <span className="sr-only">pede atenção</span>}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}
