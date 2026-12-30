import { mesPorExtenso, type Parametro } from 'contratos';
import { useState } from 'react';
import { AvisoDeTrava } from '@/componentes/AvisoDeTrava';
import { MudarParametro, textoDoValor } from '@/componentes/configuracoes/MudarParametro';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { CHAVES_DAS_PERMUTAS } from '@/lib/regras-das-permutas';

/** O "desde" de uma regra: o mês da vigência, de onde vem na herança ou o padrão do sistema (o mesmo da tabela de Regras do processo, que tem o cabeçalho "Desde"; aqui a palavra vai no texto, 6.325). */
function Desde({ p }: { p: Parametro }) {
  if (p.origem === 'padrao') return <span className="text-apagado">padrão do sistema</span>;
  return (
    <>
      desde {mesPorExtenso(p.vigencia)}
      {p.origem === 'herdada' && <span className="block text-apagado">vem do {p.unidadeSigla}</span>}
    </>
  );
}

/**
 * A janela "Regras das permutas" (6.324, RN-87): uma chave por restrição das permutas, em três blocos (o par, quem assume o serviço, o pedido do militar). Cada chave tem vigência e herança como as outras
 * regras do processo: o valor, desde quando vale e o "Mudar a partir de…" (só quem pode mudar). Ligada, a regra não barra: a permuta passa com um aviso ao gestor.
 */
export function RegrasDasPermutas({ unidadeId, parametros, podeMudar, aoFechar }: { unidadeId: string; parametros: Parametro[]; podeMudar: boolean; aoFechar: () => void }) {
  const [mudando, setMudando] = useState<Parametro | null>(null);
  const porChave = new Map(parametros.map((p) => [p.chave, p]));

  return (
    <>
      <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
        <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto overflow-x-hidden max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Regras das permutas</DialogTitle>
            <DialogDescription>Ligada, a regra não barra: a permuta passa com um aviso ao gestor.</DialogDescription>
          </DialogHeader>
          <AvisoDeTrava assunto="regras" unidadeId={unidadeId} />
          <div className="grid gap-5">
            {CHAVES_DAS_PERMUTAS.map(({ bloco, chaves }, i) => (
              <section key={bloco} aria-labelledby={`bloco-das-permutas-${i}`} className="grid gap-1.5">
                <h3 id={`bloco-das-permutas-${i}`} className="font-cond text-base font-semibold">{bloco}</h3>
                <ul className="divide-y divide-linha rounded-xl border border-linha bg-superficie">
                  {chaves.flatMap((chave) => {
                    const p = porChave.get(chave);
                    if (!p) return [];
                    return (
                      <li key={chave} className="grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                        <div className="min-w-0">
                          <span className="font-medium">{p.rotulo}</span>
                          {p.descricao && <span className="block max-w-[60ch] text-sm text-apagado">{p.descricao}</span>}
                        </div>
                        <div className="flex items-center gap-4 sm:justify-end">
                          <span className="font-cond text-base">{textoDoValor(p)}</span>
                          <span className="min-w-28 text-sm"><Desde p={p} /></span>
                          {podeMudar && (
                            <Button variant="secundario" size="sm" className="max-sm:h-11" aria-label={`Mudar a partir de…: ${p.rotulo}`} onClick={() => setMudando(p)}>
                              Mudar a partir de…
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          {/* dentro da janela, e não ao lado: assim o foco que passa para o formulário não conta como "fora" e não fecha a janela de baixo */}
          {mudando && <MudarParametro unidadeId={unidadeId} parametro={mudando} aoFechar={() => setMudando(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
