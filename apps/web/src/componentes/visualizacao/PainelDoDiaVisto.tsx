import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaPainelDoDiaVisto } from '@/api/visualizacao';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { estiloDaCor } from '@/lib/cores';
import { diaPorExtenso, horaCurta } from '@/lib/efetivo-da-corporacao';
import { diaDaSemanaPorExtenso } from '@/lib/meses';
import { NOME_JORNADA } from '@/lib/militares';

/** '2026-12-08' -> 'Terça-feira, 8 de dezembro de 2026'. */
function dataDoPainel(data: string): string {
  const semana = diaDaSemanaPorExtenso(data);
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${diaPorExtenso(data).split(', ')[1]}`;
}

/**
 * O painel do dia de um militar na Grade da Visualização (6.159): o militar, o dia por extenso, "Afastado" (sem o tipo) e os serviços que a conta pode ver, cada um com a escala, a guarnição
 * e a função, e a marca "Prévia" quando a escala ainda pode mudar. Só leitura: sem trocar, remover, permutar, adicionar e sem o voluntariado. No computador fica ao lado da grade; no celular
 * sobe como uma folha, como o painel do dia da Grade da Confecção.
 */
export function PainelDoDiaVisto({ unidadeId, militarId, data, aoFechar }: { /** a unidade da linha escolhida */ unidadeId: string; militarId: string; data: string; aoFechar: () => void }) {
  const painel = useQuery(consultaPainelDoDiaVisto(unidadeId, militarId, data));
  const raiz = useRef<HTMLElement>(null);
  // ao abrir, o foco vai para o painel; Esc fecha
  useEffect(() => raiz.current?.focus(), []);
  const teclar = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && !e.defaultPrevented) aoFechar();
  };
  const p = painel.data;
  const nome = p ? `${p.militar.posto} ${p.militar.nomeGuerra}` : null;
  return (
    <aside
      ref={raiz}
      tabIndex={-1}
      onKeyDown={teclar}
      aria-label={nome ? `Dia de ${nome}` : 'Dia do militar'}
      className="outline-none max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:max-h-[64dvh] max-md:overflow-hidden max-md:rounded-t-2xl max-md:border-t max-md:border-linha max-md:bg-superficie max-md:shadow-2xl motion-safe:max-md:animate-sobe md:max-lg:fixed md:max-lg:inset-0 md:max-lg:top-[var(--faixa)] md:max-lg:z-40 md:max-lg:overflow-y-auto md:max-lg:bg-fundo md:max-lg:p-3 lg:sticky lg:top-4 lg:self-start motion-safe:lg:animate-desliza"
    >
      {/* no celular o painel é uma folha que sobe de baixo (até 64% da altura): a alça mostra que é uma folha, e o corpo rola dentro dela */}
      <span aria-hidden className="mx-auto mt-2 mb-1 block h-1 w-10 rounded-full bg-linha md:hidden" />
      <div data-corpo-da-folha className="divide-y divide-linha rounded-superficie border border-linha bg-superficie max-md:max-h-[calc(64dvh-1.25rem)] max-md:overflow-y-auto max-md:rounded-none max-md:border-0">
        <header className="flex items-start gap-2.5 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <h2 className="font-cond text-2xl leading-tight font-semibold">{nome ?? <Espera linhas={1} className="w-48" />}</h2>
            {p && (
              <>
                <p className="mt-1 text-corpo text-apagado">
                  Matrícula {p.militar.matricula}, {p.militar.equipe ? `equipe ${p.militar.equipe}, ` : ''}jornada {NOME_JORNADA[p.militar.jornada]}
                </p>
                {p.militar.cnh.length > 0 && <span className="mt-2 inline-block rounded border border-linha px-1.5 text-apoio">CNH {[...p.militar.cnh].sort().at(-1)}</span>}
              </>
            )}
          </div>
          <Button type="button" variant="discreto" size="icon" aria-label="Fechar" className="rounded-full max-md:size-11" onClick={aoFechar}>
            <X aria-hidden />
          </Button>
        </header>

        {painel.error && <p role="alert" className="px-4 py-3.5 text-corpo text-alerta">{mensagemDe(painel.error)}</p>}
        {p && (
          <>
            <section className="grid gap-1.5 px-4 py-3.5 text-corpo">
              <p className="text-nome font-medium">{dataDoPainel(p.data)}</p>
              {p.afastado && <p className="rounded-controle bg-pendencia-fundo px-2.5 py-1.5 font-medium text-pendencia">Afastado</p>}
            </section>
            <section className="px-4 py-3.5">
              {p.servicos.length === 0 ? (
                <p className="text-corpo text-apagado">Sem serviço neste dia.</p>
              ) : (
                <ul className="grid gap-3">
                  {p.servicos.map((s, i) => {
                    const onde = [s.escala, s.guarnicao, s.funcao].filter(Boolean).join(' · ');
                    return (
                      <li key={i} aria-label={`${s.servico.nome} ${s.letra}, ${horaCurta(s.inicio)} às ${horaCurta(s.fim)}${s.previa ? ', em prévia' : ''}`} className="grid gap-1 rounded-superficie border border-linha px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-corpo">
                          <span className="rounded px-1.5 font-cond font-semibold whitespace-nowrap" style={estiloDaCor(s.servico.cor)}>{`${s.servico.nome} ${s.letra}`}</span>
                          <span>{`${horaCurta(s.inicio)} às ${horaCurta(s.fim)}`}</span>
                          {s.previa && <Etiqueta tipo="falta" className="font-semibold">Prévia</Etiqueta>}
                        </div>
                        {onde && <p className="text-corpo text-apagado">{onde}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
