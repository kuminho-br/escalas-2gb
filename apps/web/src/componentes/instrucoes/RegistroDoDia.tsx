import { useQuery } from '@tanstack/react-query';
import type { RegistroDoDiaNoPainel } from 'contratos';
import { mensagemDe } from '@/api/cliente';
import { consultaRegistrosDoDia } from '@/api/instrucoes';
import { FotosDoRegistro } from '@/componentes/instrucoes/Fotos';
import { Espera } from '@/componentes/resposta/Espera';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { diaDaSemanaEMes } from '@/lib/instrucoes';

/**
 * O registro de um dia, aberto pelo Painel (6.270, item 207): só para ler. Um bloco por registro (a sigla aparece quando há mais de um, o dia da unidade e o das de baixo): quem ministrou, o adjunto,
 * a presença como foi gravada, a observação e as fotos, sem apagar nada. Corrigir continua sendo pelo "Registrar".
 */
export function RegistroDoDia({ unidadeId, instrucaoId, titulo, data, aoFechar }: { unidadeId: string; instrucaoId: string; titulo: string; data: string; aoFechar: () => void }) {
  const lidos = useQuery(consultaRegistrosDoDia(unidadeId, instrucaoId, data));
  const registros = lidos.data?.registros ?? [];
  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto) aoFechar(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{titulo}: {diaDaSemanaEMes(data)}</DialogTitle>
          <DialogDescription>O registro enviado neste dia, só para ler.</DialogDescription>
        </DialogHeader>
        {lidos.isPending && <Espera />}
        {lidos.error && <p role="alert" className="text-alerta">{mensagemDe(lidos.error)}</p>}
        {lidos.data && registros.length === 0 && <p className="text-apagado">Este dia não tem registro.</p>}
        <div className="grid gap-5">
          {registros.map((r) => <Registro key={r.unidadeId} r={r} comSigla={registros.length > 1} />)}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Registro({ r, comSigla }: { r: RegistroDoDiaNoPainel; comSigla: boolean }) {
  return (
    <section aria-label={comSigla ? r.sigla : 'Registro'} className="grid gap-3">
      {comSigla && <h3 className="border-b border-linha pb-1 font-cond text-bloco font-semibold">{r.sigla}</h3>}
      <p className="text-corpo">
        <b>{r.horario}</b>, com {r.quemMinistrou}.
        {r.adjunto && <span className="block text-apagado">Adjunto de dia: {r.adjunto}</span>}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <section className="grid content-start gap-1.5">
          <h4 className="font-cond text-nome font-semibold">Presentes ({r.presentes.length})</h4>
          {r.presentes.length === 0 ? <p className="text-apoio text-apagado">Ninguém na lista.</p> : <ul className="grid gap-1">{r.presentes.map((p) => <li key={p.nome} className="text-corpo">{p.nome}</li>)}</ul>}
        </section>
        <section className="grid content-start gap-1.5">
          <h4 className="font-cond text-nome font-semibold">Não participaram ({r.ausentes.length})</h4>
          {r.ausentes.length === 0 ? <p className="text-apoio text-apagado">Ninguém faltou.</p> : (
            <ul className="grid gap-1">{r.ausentes.map((a) => <li key={a.nome} className="text-corpo">{a.nome}<small className="block text-apoio text-apagado">{a.motivo ?? 'sem motivo'}</small></li>)}</ul>
          )}
        </section>
      </div>
      {r.observacao && <p className="text-corpo"><span className="block text-apoio text-apagado">Observação</span>{r.observacao}</p>}
      <FotosDoRegistro unidadeId={r.unidadeId} guardadas={r.fotos} podeApagar={false} />
    </section>
  );
}
