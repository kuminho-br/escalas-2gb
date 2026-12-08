import { mesPorExtenso, type EscalaDosOficiais } from 'contratos';
import { AlertTriangle, Check, Info } from 'lucide-react';
import type { ReactNode } from 'react';

const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function Caixa({ tom = 'info', children }: { tom?: 'info' | 'aviso' | 'ok'; children: ReactNode }) {
  const Icone = tom === 'aviso' ? AlertTriangle : tom === 'ok' ? Check : Info;
  return (
    <div
      className={`flex gap-2.5 rounded-lg border px-3 py-2.5 text-sm ${tom === 'aviso' ? 'border-pendencia/40 bg-pendencia-fundo text-pendencia' : 'border-linha bg-superficie'}`}
    >
      <Icone className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="grid gap-2">{children}</div>
    </div>
  );
}

/** As mensagens fixas da etapa e os avisos de afastado. */
export function MensagensDoMes({ escala: e }: { escala: EscalaDosOficiais }) {
  return (
    <div className="grid gap-2" aria-live="polite">
      {e.etapa === 'fechada' && e.fechadaEm && (
        <Caixa>
          <p>
            {e.fechadaSemSaldo
              ? `Escala fechada em ${dataBr(e.fechadaEm)}, antes de a publicação passar a calcular o saldo: este mês continua como está, e o saldo dele não é calculado. Se precisar, lance um ajuste no painel de saldo. Clique num turno para trocar o nome: quem cobre ganha o turno, e quem saiu não fica devendo.`
              : `Escala publicada: as cotas estão congeladas desde ${dataBr(e.fechadaEm)} e o saldo do mês está calculado. Clique num turno para trocar o nome: quem cobre ganha o turno, e quem saiu não fica devendo. A correção entra no saldo quando a escala for republicada.`}
          </p>
        </Caixa>
      )}
      {e.etapa === 'encerrada' && e.encerradaEm && (
        <Caixa tom="ok">
          <p>Mês encerrado em {dataBr(e.encerradaEm)}. O saldo de {mesPorExtenso(e.mes)} já está no painel. Correções agora só por ajuste no painel de saldo.</p>
        </Caixa>
      )}
      {e.avisos.map((a) => (
        <Caixa key={`${a.dia}|${a.turnoId}`} tom="aviso">
          <p>{a.texto}</p>
        </Caixa>
      ))}
    </div>
  );
}
