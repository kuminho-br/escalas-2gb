import type { OrigemNoMural } from 'contratos';
import { useId } from 'react';
import { Checkbox } from '@/componentes/ui/checkbox';

/** O que cada caixa diz, exatamente (6.228). */
const CAIXAS: { origem: OrigemNoMural; texto: string }[] = [
  { origem: 'acima', texto: 'Das unidades acima' },
  { origem: 'minha', texto: 'Da minha unidade' },
  { origem: 'abaixo', texto: 'Das unidades abaixo' },
];

/** As caixas de um painel do mural: de onde vem o que aparece. Somáveis; a "abaixo" só vem para quem tem nível de acesso. A escolha fica na conta. Discretas: uma linha, sem tomar o lugar do conteúdo. */
export function CaixasDoMural({ origens, comAbaixo, aoMudar, rotulo }: { origens: OrigemNoMural[]; comAbaixo: boolean; aoMudar: (novas: OrigemNoMural[]) => void; /** o nome do grupo para o leitor de tela: "Avisos vindos de…" */ rotulo: string }) {
  const id = useId();
  return (
    <div role="group" aria-label={rotulo} data-caixas-do-mural className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {CAIXAS.filter((c) => comAbaixo || c.origem !== 'abaixo').map((c) => (
        <label key={c.origem} htmlFor={`${id}-${c.origem}`} className="inline-flex min-h-[var(--altura-controle)] items-center gap-2 text-apoio text-apagado">
          <Checkbox id={`${id}-${c.origem}`} checked={origens.includes(c.origem)} onChange={(e) => aoMudar(e.target.checked ? [...origens, c.origem] : origens.filter((o) => o !== c.origem))} />
          {c.texto}
        </label>
      ))}
    </div>
  );
}
