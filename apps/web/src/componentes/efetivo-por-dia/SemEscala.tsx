import { textoFaixa, type SemEscalaNoEfetivo } from 'contratos';
import { useId } from 'react';
import { Placa } from '@/componentes/Placa';

/**
 * O bloco "Sem escala" (6.106), depois das guarnições: um grupo por serviço sem escala e turno, e em cada linha a placa do militar com a seção dele. É só para ver: quem põe e tira é o painel
 * do dia da Grade. Sem ninguém, o bloco não aparece.
 */
export function SemEscala({ grupos }: { grupos: SemEscalaNoEfetivo[] }) {
  const titulo = useId();
  if (grupos.length === 0) return null;
  const total = grupos.reduce((n, g) => n + g.militares.length, 0);
  return (
    <section aria-labelledby={titulo} className="grid gap-2 rounded-xl border border-linha bg-superficie p-3">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={titulo} className="text-corpo font-semibold">Sem escala</h2>
        <span className="rounded-full bg-passa px-2 text-apoio font-medium">{total}</span>
      </header>
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]">
        {grupos.map((g) => (
          <div key={`${g.servico.id}|${g.inicio}|${g.militares[0]?.alocacaoId}`} className="grid content-start gap-1.5 p-1.5">
            <p className="flex flex-wrap items-baseline gap-x-2 font-cond text-sm font-semibold">
              <span>{g.servico.nome}</span>
              <span className="font-normal text-apagado">{textoFaixa(g.inicio, g.fim)}</span>
            </p>
            <ul className="grid gap-1.5">
              {g.militares.map((m) => (
                <li key={m.alocacaoId}>
                  <Placa
                    patente={m.posto}
                    nome={m.nomeGuerra}
                    servico={{ nome: g.servico.nome, cor: g.servico.cor }}
                    semNomeDoServico
                    dica={[`${m.posto} ${m.nomeGuerra}`, g.servico.nome, m.lotacao].filter(Boolean).join(', ')}
                    extra={<span className="ml-auto min-w-0 truncate pr-1 pl-1 text-apoio text-apagado">{m.lotacao}</span>}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
