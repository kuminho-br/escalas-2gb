import { useQueryClient } from '@tanstack/react-query';
import { MOTIVO_DA_RECUSA_DO_COLEGA, ROTULO_DA_SITUACAO, type ItemDaPermuta, type MinhaPermuta } from 'contratos';
import { useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { aceitarPedido, cancelarPedido, recusarPedido } from '@/api/permutas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import { diaCurto, horarioCurto, TOM_DA_SITUACAO } from './situacao';

/** "ter 1, 7h às 19h" */
const quando = (i: ItemDaPermuta) => `${diaCurto(i.data)}, ${horarioCurto(i.inicio, i.fim)}`;

/** Os dois serviços da permuta, do ponto de vista de quem vê: o que ele deixa e o do colega. */
function lados(p: MinhaPermuta): { meu: ItemDaPermuta; dele: ItemDaPermuta } {
  const meu = p.itens.find((i) => i.deixa.militarId === p.euId) ?? p.itens[0];
  return { meu, dele: meu === p.itens[0] ? p.itens[1] : p.itens[0] };
}

/**
 * "Minhas permutas" (6.86): as do militar no mês, nas duas pontas. O pedido que espera o aceite dele diz "Esperando você" e traz "Recusar" e "Aceitar"; as outras mostram a situação, o número e o resultado.
 * Quem pediu e o colega aparecem pelo cadastro do militar (posto e nome de guerra).
 */
export function MinhasPermutas({ permutas }: { permutas: MinhaPermuta[] }) {
  // o que espera por mim vem primeiro; o resto segue a ordem da API (a mais nova primeiro)
  const ordenadas = [...permutas.filter((p) => p.esperaVoce), ...permutas.filter((p) => !p.esperaVoce)];
  return (
    <section aria-labelledby="minhas-permutas" className="grid max-w-3xl gap-2">
      <h2 id="minhas-permutas" className="font-cond text-xl font-semibold">Minhas permutas</h2>
      <ul className="grid gap-2">
        {ordenadas.map((p) => <li key={p.id}><Pedido p={p} /></li>)}
      </ul>
    </section>
  );
}

function Pedido({ p }: { p: MinhaPermuta }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const [erro, setErro] = useState<string | null>(null);
  const { meu, dele } = lados(p);
  const colega = dele.deixa.nome;
  const agir = travar(async (fazer: () => Promise<MinhaPermuta>, texto: string) => {
    setErro(null);
    try {
      await fazer();
      avisar({ texto });
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });

  const euPedi = p.pediu?.militarId === p.euId;
  const etiqueta = p.esperaVoce ? 'Esperando você' : p.situacao === 'cancelada' ? (euPedi ? 'Cancelada por você' : 'Cancelada por quem pediu') : ROTULO_DA_SITUACAO[p.situacao];
  // quem pediu pode desistir enquanto o pedido não é autorizado (6.109)
  const cancelavel = euPedi && (p.situacao === 'aguardando_aceite' || p.situacao === 'aguardando_aprovacao');
  const tom = TOM_DA_SITUACAO[p.situacao];
  return (
    <article aria-label={`Permuta ${p.numero}`} className="grid gap-2 rounded-xl border border-linha bg-superficie p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <b className="font-cond text-nome">{p.esperaVoce && p.pediu ? `Pedido de ${p.pediu.nome}` : `Com ${colega}`}</b>
        <span className={cn('rounded-full px-2 py-0.5 text-apoio font-medium', tom)}>{etiqueta}</span>
      </div>
      {p.esperaVoce ? (
        <>
          <table className="w-full text-corpo">
            <thead>
              <tr className="text-left text-apoio text-apagado">
                <th scope="col" className="font-normal"><span className="sr-only">Serviço</span></th>
                <th scope="col" className="font-normal">Você</th>
                <th scope="col" className="font-normal">{colega}</th>
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row" className="py-0.5 pr-3 text-left font-normal text-apagado">Deixa</th><td>{quando(meu)}</td><td>{quando(dele)}</td></tr>
              <tr><th scope="row" className="py-0.5 pr-3 text-left font-normal text-apagado">Assume</th><td>{quando(dele)}</td><td>{quando(meu)}</td></tr>
            </tbody>
          </table>
          <p className="text-corpo">Motivo: {p.motivo} Aceito, o pedido vai ao gestor da unidade.</p>
          {p.avisos.length > 0 && (
            <ul aria-label="Avisos" className="grid gap-1 text-sm text-pendencia">
              {p.avisos.map((a) => <li key={a}>{a}</li>)}
            </ul>
          )}
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secundario" className="max-sm:min-h-11" disabled={salvando} onClick={() => void agir(() => recusarPedido(queryClient, p.id), 'Você recusou o pedido.')}>Recusar</Button>
            <Button type="button" className="max-sm:min-h-11" disabled={salvando} onClick={() => void agir(() => aceitarPedido(queryClient, p.id), 'Você aceitou. O pedido foi ao gestor da unidade.')}>Aceitar</Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-corpo">{p.situacao === 'recusada' || p.situacao === 'desfeita' || p.situacao === 'cancelada' ? `Você deixaria ${quando(meu)} e assumiria ${quando(dele)}.` : `Você deixa ${quando(meu)} e assume ${quando(dele)}.`} Nº {p.numero}.</p>
          {cancelavel && (
            <>
              {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
              <div className="flex justify-end">
                <Button type="button" variant="secundario" className="max-sm:min-h-11" disabled={salvando} onClick={() => void agir(() => cancelarPedido(queryClient, p.id), 'Pedido cancelado.')}>Cancelar pedido</Button>
              </div>
            </>
          )}
          {p.situacao === 'recusada' && p.motivoDaRecusa && <p className="text-corpo text-apagado">{p.motivoDaRecusa === MOTIVO_DA_RECUSA_DO_COLEGA ? p.motivoDaRecusa : `Motivo da recusa: ${p.motivoDaRecusa}`}</p>}
        </>
      )}
    </article>
  );
}
