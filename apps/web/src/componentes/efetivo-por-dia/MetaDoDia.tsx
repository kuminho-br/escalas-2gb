import type { EfetivoDoDia } from 'contratos';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { Button } from '@/componentes/ui/button';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * A meta do dia do Efetivo (6.287, item 248): um botão "Meta do dia" no alto da tela, no lugar da linha com a frase, a etiqueta e o "Voltar ao padrão". O botão leva uma marca discreta quando a meta foi alterada
 * neste dia; o painel preso a ele diz "N guarnições, M ativadas", "Meta alterada neste dia" e, para quem altera, o "Voltar ao padrão" (ligado só com a meta alterada). Fecha com Esc, com o clique fora, ao abrir
 * a confirmação do "Voltar ao padrão" e, como a rota o remonta por dia, ao trocar de dia. Quem só consulta lê a frase, sem o botão.
 */
export function MetaDoDia({ meta, soConsulta, salvando, aoVoltarAoPadrao }: { meta: EfetivoDoDia['meta']; soConsulta: boolean; salvando: boolean; aoVoltarAoPadrao: () => void }) {
  const [aberto, setAberto] = useState(false);
  const alterada = meta.origem === 'dia';
  const frase = meta.total === 0 ? 'nenhuma guarnição' : `${plural(meta.total, 'guarnição', 'guarnições')}, ${plural(meta.ativadas, 'ativada', 'ativadas')}`;
  return (
    <Popover.Root open={aberto} onOpenChange={setAberto}>
      <Popover.Trigger asChild>
        <Button type="button" variant="secundario" aria-label={alterada ? 'Meta do dia, alterada neste dia' : undefined}>
          Meta do dia
          {alterada && <i aria-hidden data-marca-da-meta className="size-2 shrink-0 rounded-full bg-pendencia" />}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={4} collisionPadding={16} aria-label="Meta do dia" className="z-50 grid w-72 max-w-[calc(100vw-2rem)] gap-3 rounded-lg border border-linha bg-superficie p-4 shadow-lg">
          <p className="font-medium">{frase}</p>
          {alterada && <span className="w-fit rounded-full bg-pendencia-fundo px-2 py-0.5 text-xs font-medium text-pendencia">Meta alterada neste dia</span>}
          {!soConsulta && (
            <Button
              type="button"
              variant="secundario"
              size="sm"
              className="w-fit"
              disabled={salvando || !alterada}
              onClick={() => {
                setAberto(false);
                aoVoltarAoPadrao();
              }}
            >
              Voltar ao padrão
            </Button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
