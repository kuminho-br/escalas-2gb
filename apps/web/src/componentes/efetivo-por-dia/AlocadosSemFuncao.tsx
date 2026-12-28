import type { SemFuncaoNoEfetivo } from 'contratos';
import { useId } from 'react';
import { AlvoSemFuncao, PlacaPegavel, useDarFuncao } from '@/componentes/dar-funcao/DarFuncao';
import { Placa } from '@/componentes/Placa';
import type { Pegavel } from '@/lib/dar-funcao';
import { horarioDoTurno } from '@/lib/horario';

type Militar = SemFuncaoNoEfetivo['militares'][number];

/** Quem está sem função se pega pela alocação: a escala e a faixa do grupo, e nenhuma vaga de origem. */
const pegavelDe = (m: Militar, g: Pick<SemFuncaoNoEfetivo, 'escalaId' | 'inicio' | 'fim'>, data: string): Pegavel => ({
  alocacaoId: m.alocacaoId, nome: `${m.posto} ${m.nomeGuerra}`, escalaId: g.escalaId, data, inicio: g.inicio, fim: g.fim, motorista: m.motorista, cnh: m.cnh, de: null,
});

/**
 * A faixa "Alocados sem função" (6.76), em cima dos cartões: um grupo por escala e faixa, com o horário e as placas de quem está no turno sem função. Na placa vai a CNH,
 * porque é ela que decide onde ele cabe. A faixa encolhe a cada militar que recebe função e some quando não há ninguém; se alguém foi pego de uma vaga e o turno dele não tem
 * ninguém sem função, o grupo aparece só com a área de soltar ("Solte aqui para tirar a função. Ele continua no turno.").
 * Só entra quem tem o turno no próprio dia (6.133, item 153): quem ficou sem função no turno de ontem que passa da meia-noite é de ontem, e a função se dá lá.
 * Quem entrou por uma permuta autorizada leva na placa quem saiu, como a placa da guarnição (6.138, item 152); a permuta não muda a alocação nem a contagem.
 */
export function AlocadosSemFuncao({ grupos, data }: { grupos: SemFuncaoNoEfetivo[]; /** o dia do efetivo */ data: string }) {
  const titulo = useId();
  const { pego } = useDarFuncao();
  // os turnos de quem está pego (o trecho que emenda tem mais de um, 6.97): o que não tem ninguém sem função ganha o grupo só com a área de soltar
  const doPego: SemFuncaoNoEfetivo[] = pego?.de ? (pego.alocacoes ?? [{ escalaId: pego.escalaId, inicio: pego.inicio, fim: pego.fim }]).map((a) => ({ escalaId: a.escalaId, escala: '', inicio: a.inicio, fim: a.fim, militares: [] })) : [];
  const faltam = doPego.filter((d) => !grupos.some((g) => g.escalaId === d.escalaId && g.inicio === d.inicio && g.fim === d.fim));
  const todos: SemFuncaoNoEfetivo[] = faltam.length ? [...grupos, ...faltam] : grupos;
  if (todos.length === 0) return null;
  const total = grupos.reduce((n, g) => n + g.militares.length, 0);
  const variasEscalas = new Set(todos.map((g) => g.escalaId)).size > 1;
  const cabeca = (g: SemFuncaoNoEfetivo) => (
    <p className="flex flex-wrap items-baseline gap-x-2 font-cond text-sm font-semibold">
      <span>{horarioDoTurno(g.inicio, g.fim)}</span>
      {variasEscalas && g.escala && <span className="font-normal text-apagado">{g.escala}</span>}
    </p>
  );
  return (
    <section aria-labelledby={titulo} className="grid gap-2 rounded-xl border border-linha bg-superficie p-3">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={titulo} className="text-corpo font-semibold">Alocados sem função</h2>
        {total > 0 && <span className="rounded-full bg-passa px-2 text-apoio font-medium">{total}</span>}
        {(total > 0 || pego) && <p className="text-apoio text-apagado">Arraste o militar para uma vaga, ou toque nele e depois na vaga.</p>}
      </header>
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))]">
        {todos.map((g) => (
          <AlvoSemFuncao key={`${g.escalaId}|${g.inicio}|${g.fim}`} escalaId={g.escalaId} data={data} inicio={g.inicio} fim={g.fim} className="grid content-start gap-1.5 p-1.5">
            {cabeca(g)}
            <div className="flex flex-wrap gap-1.5">
              {g.militares.map((m) => (
                <PlacaPegavel key={m.alocacaoId} pegavel={pegavelDe(m, g, data)} className="w-full sm:w-56">
                  <Placa
                    patente={m.posto}
                    nome={m.nomeGuerra}
                    servico={{ nome: m.servico.nome, cor: m.servico.cor }}
                    extra={m.cnh.length > 0 ? <span className="font-medium">{`CNH ${m.cnh.join(', ')}`}</span> : undefined}
                    // 6.138 (item 152): a permuta autorizada, com o desenho da 6.125 (o selo "Saiu", o nome de quem saiu riscado e a linha tracejada), como na placa da guarnição
                    permuta={m.permutaDe ? { deixou: `${m.permutaDe.posto} ${m.permutaDe.nomeGuerra}` } : undefined}
                    className="w-full"
                  />
                </PlacaPegavel>
              ))}
            </div>
          </AlvoSemFuncao>
        ))}
      </div>
    </section>
  );
}
