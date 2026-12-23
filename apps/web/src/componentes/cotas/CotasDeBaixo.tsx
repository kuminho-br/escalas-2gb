import type { CotasDaUnidadeAbaixo } from 'contratos';
import { ItemDaCota } from '@/componentes/cotas/ListaDasCotas';

/**
 * As cotas das unidades de baixo (6.202), sob a lista (6.297): um bloco recolhido que abre ao clicar, só para ver. Cada unidade tem as linhas com a régua e o que se faz para alterar. Sem unidade
 * abaixo, o bloco não aparece. `aberto`: já abre aberto (a unidade que não tem cota própria no mês, em que o bloco é o que há para ver).
 */
export function CotasDeBaixo({ unidades, aberto = false }: { unidades: CotasDaUnidadeAbaixo[]; aberto?: boolean }) {
  if (unidades.length === 0) return null;
  return (
    <details open={aberto} className="mx-3.5 mt-2 mb-1.5 text-apoio text-apagado">
      <summary className="flex min-h-7.5 cursor-pointer items-center font-medium text-tinta">Cotas das unidades de baixo</summary>
      <div className="grid gap-3 pb-1.5">
        {unidades.map((u) => (
          <section key={u.unidadeId} aria-labelledby={`cotas-de-${u.unidadeId}`} className="rounded-controle border border-linha">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2">
              <h3 id={`cotas-de-${u.unidadeId}`} className="font-cond text-nome font-semibold text-tinta">{u.sigla}</h3>
              <p className="text-apoio">{`Para alterar, entre na ${u.sigla}.`}</p>
            </div>
            <ul>
              {u.cotas.map((c) => (
                <li key={c.id ?? `sobra-${c.servicoId}`}>
                  <ItemDaCota cota={c} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </details>
  );
}
