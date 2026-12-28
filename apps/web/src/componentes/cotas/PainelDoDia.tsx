import { nomeDoMes } from 'contratos';
import { TriangleAlert, X } from 'lucide-react';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Contador } from '@/componentes/ui/contador';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { diaDaSemanaPorExtenso } from '@/lib/meses';
import { cn } from '@/lib/utils';
import type { DiaDoRascunho } from '@/componentes/cotas/useRascunhoDosDias';

/** As teclas que o campo Máximo não deixa entrar: o que faz um número deixar de ser inteiro (a vírgula e o ponto, o expoente e os sinais). */
const NAO_E_INTEIRO = new Set([',', '.', 'e', 'E', '+', '-']);

/**
 * O painel do dia (6.297): a reserva do dia com o menos e o mais, o máximo e a caixa "Sem cota neste dia". No computador fica ao lado do calendário (ou embaixo, na tela média); no celular
 * sobe de baixo como folha (`folha`). Quem só consulta lê o que está gravado. Com a caixa marcada, a reserva e o máximo se desligam. `falta` é quanto a soma das reservas ainda pode subir até a cota.
 */
export function PainelDoDia({ data, dia, falta, feriado, soLeitura, folha, recusa, conferindo, aoFechar, aoMudarMeta, aoMudarMaximo, aoSairDoMaximo, aoMarcarSemCota }: {
  data: string;
  dia: DiaDoRascunho | undefined;
  falta: number;
  feriado: string | undefined;
  soLeitura: boolean;
  folha: boolean;
  /** a frase de quando a caixa não marcou: quem está escalado no dia (ou o erro da conferência) */
  recusa: string | null;
  /** a conferência de quem está escalado está em andamento */
  conferindo: boolean;
  aoFechar: () => void;
  aoMudarMeta: (n: number) => void; // a reserva do dia
  aoMudarMaximo: (texto: string) => void;
  aoSairDoMaximo: () => void;
  aoMarcarSemCota: (sim: boolean) => void;
}) {
  const n = Number(data.slice(8, 10));
  const meta = dia?.minimo ?? 0;
  const semCota = dia?.maximo === 0;
  const semana = diaDaSemanaPorExtenso(data);
  const titulo = `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${n} de ${nomeDoMes(data.slice(0, 7))}`;
  return (
    <aside
      aria-label={`O dia ${n}`}
      onKeyDown={(e) => e.key === 'Escape' && aoFechar()}
      className={cn('grid content-start gap-3', folha ? 'fixed inset-x-0 bottom-0 z-40 max-h-[85dvh] overflow-y-auto rounded-t-superficie border-t border-linha bg-superficie px-4 pt-3 pb-5 shadow-por-cima' : 'rounded-superficie border border-linha bg-fundo px-3.5 pt-3 pb-3.5')}
    >
      {folha && <span aria-hidden className="mx-auto h-1.5 w-11 rounded-full bg-linha" />}
      <header className="flex items-center justify-between gap-2">
        <h4 className="font-cond text-nome font-semibold">{titulo}</h4>
        <Button type="button" variant="discreto" size="icon-sm" className="rounded-full text-apagado" aria-label="Fechar o dia" onClick={aoFechar}>
          <X aria-hidden />
        </Button>
      </header>
      {feriado && <p className="text-apoio text-alerta">{`Feriado: ${feriado}`}</p>}
      {soLeitura ? (
        <p className="text-corpo">{semCota ? 'Sem cota neste dia.' : meta > 0 ? `Reserva ${meta}, ${dia?.maximo ? `máximo ${dia.maximo}` : 'sem máximo'}.` : 'Sem reserva: o dia aceita a cota.'}</p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2.5">
            <span className="text-apoio font-medium">Reserva do dia</span>
            <Contador rotulo={`Reserva do dia ${n}`} nomeDosBotoes={`a reserva do dia ${n}`} valor={semCota ? 0 : meta} minimo={0} maximo={semCota ? 0 : Math.min(10000, meta + falta)} aoMudar={aoMudarMeta} />
          </div>
          <div className="flex items-center justify-between gap-2.5">
            <Label htmlFor={`maximo-${data}`} className="text-apoio font-medium">Máximo</Label>
            <Input
              id={`maximo-${data}`}
              type="number"
              min={Math.max(1, meta)}
              max={10000}
              step={1}
              inputMode="numeric"
              className="w-28"
              placeholder="sem limite"
              aria-label={`Máximo do dia ${n}`}
              disabled={semCota || meta === 0}
              value={dia?.maximo ?? ''}
              // 6.315 (item 86): só inteiros. A vírgula, o ponto e os sinais não entram ao digitar; colar só vale se for um inteiro; e o que chegar por outro caminho (a troca do valor sem a tecla) com decimal é recusado
              onKeyDown={(e) => {
                // os atalhos (Ctrl+"-" do zoom, Cmd+V…) seguem livres: só a tecla sozinha é recusada
                if (!e.ctrlKey && !e.metaKey && !e.altKey && NAO_E_INTEIRO.has(e.key)) e.preventDefault();
              }}
              onPaste={(e) => {
                if (!/^\d+$/.test(e.clipboardData.getData('text').trim())) e.preventDefault();
              }}
              onChange={(e) => {
                const campo = e.target;
                // o teclado virtual que não manda a tecla: o texto inválido ("12,") chega como campo vazio com `badInput`, e não é um limite apagado; volta ao que estava
                if (campo.validity.badInput || !/^\d*$/.test(campo.value)) {
                  campo.value = dia?.maximo == null ? '' : String(dia.maximo);
                  return;
                }
                aoMudarMaximo(campo.value);
              }}
              onBlur={aoSairDoMaximo}
            />
          </div>
          {falta === 0 && !semCota && <p className="text-apoio text-pendencia">As reservas já usam todo o disponível do mês.</p>}
          <label className={cn('flex cursor-pointer items-start gap-2.5 rounded-controle border bg-superficie p-2.5', semCota ? 'border-tinta' : 'border-linha')}>
            <Checkbox className="mt-0.5" checked={semCota} disabled={conferindo} onChange={(e) => aoMarcarSemCota(e.target.checked)} />
            <span className="grid gap-0.5">
              <b className="text-corpo font-semibold">Sem cota neste dia</b>
              <small className="text-xs text-apagado">O dia some da Escala do mês e não recebe ninguém deste serviço.</small>
            </span>
          </label>
          {recusa && <p role="alert" className="flex items-start gap-2 rounded-controle bg-alerta-fundo p-2.5 text-apoio text-alerta"><TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />{recusa}</p>}
        </>
      )}
    </aside>
  );
}
