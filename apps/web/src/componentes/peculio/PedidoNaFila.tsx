import { useQueryClient } from '@tanstack/react-query';
import type { CampoDoPedido, PedidoNaFila as Pedido } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { decidirCampo } from '@/api/pedidos-da-ficha';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Campo } from '@/componentes/Campo';
import { Button } from '@/componentes/ui/button';
import { Textarea } from '@/componentes/ui/textarea';
import { diaEMes, nomeDoCampo, textoDoValor } from '@/lib/pedido-da-ficha';

/** Um campo do pedido: o valor de agora e o pedido lado a lado, e "Aprovar" e "Recusar" (a recusa pede o motivo). Já decidido, diz como ficou. */
function CampoDaFila({ campo, de, aoDecidir }: { campo: CampoDoPedido; de: string; aoDecidir: () => void }) {
  const nome = nomeDoCampo(campo.campo);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [erroDoMotivo, setErroDoMotivo] = useState<string | undefined>();
  const { salvando, travar } = useTrava();
  const decidir = travar(async (acao: 'aprovar' | 'recusar') => {
    setErro(null);
    setErroDoMotivo(undefined);
    if (acao === 'recusar' && !motivo.trim()) {
      setErroDoMotivo('Diga o motivo da recusa.');
      return;
    }
    try {
      await decidirCampo(campo.id, acao, campo.pedido, motivo.trim());
      aoDecidir();
    } catch (e) {
      setErro(mensagemDe(e));
      // o pedido mudou ou já foi decidido: a fila volta a ser lida, com o valor novo
      aoDecidir();
    }
  });
  const decidido = campo.situacao !== 'pendente';
  return (
    <li className="grid gap-2 px-4 py-3">
      <p className="font-medium">{nome}</p>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-apagado">Atual</dt>
          <dd>{textoDoValor(campo.campo, campo.atual)}</dd>
        </div>
        <div>
          <dt className="text-sm text-apagado">Pedido</dt>
          <dd>{textoDoValor(campo.campo, campo.pedido)}</dd>
        </div>
      </dl>
      {decidido ? (
        <p className={campo.situacao === 'recusado' ? 'text-sm text-alerta' : 'text-sm text-apagado'}>
          {campo.situacao === 'aprovado' ? 'Aprovado' : `Recusado: ${campo.motivo ?? ''}`.trim()}
        </p>
      ) : recusando ? (
        <form onSubmit={(e) => { e.preventDefault(); void decidir('recusar'); }} className="grid gap-2">
          <Campo id={`motivo-${campo.id}`} rotulo={`Motivo da recusa de ${nome} (de ${de})`} erro={erroDoMotivo}>
            <Textarea id={`motivo-${campo.id}`} value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
          </Campo>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="perigoso" disabled={salvando}>Confirmar recusa</Button>
            <Button type="button" variant="discreto" disabled={salvando} onClick={() => { setRecusando(false); setErroDoMotivo(undefined); }}>Voltar</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={salvando} aria-label={`Aprovar ${nome} de ${de}`} onClick={() => void decidir('aprovar')}>Aprovar</Button>
          <Button type="button" variant="secundario" disabled={salvando} aria-label={`Recusar ${nome} de ${de}`} onClick={() => setRecusando(true)}>Recusar</Button>
        </div>
      )}
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
    </li>
  );
}

/** Um pedido da fila: quem pediu e, em cada campo pedido, o valor atual e o pedido. Decidido o último campo, o pedido sai da fila. */
export function PedidoNaFila({ pedido, unidadeId }: { pedido: Pedido; unidadeId: string }) {
  const queryClient = useQueryClient();
  const quem = `${pedido.militar.posto} ${pedido.militar.nomeGuerra}`;
  const atualizar = () => void queryClient.invalidateQueries({ queryKey: ['pedidos-da-ficha', unidadeId] });
  return (
    <section aria-label={`Pedido de ${quem}`} className="rounded-lg border border-linha bg-superficie">
      <header className="grid gap-0.5 px-4 py-3">
        <h3 className="font-cond text-lg font-semibold">{quem}</h3>
        <p className="text-sm text-apagado">{[pedido.militar.matricula, pedido.militar.lotacao, `pedido em ${diaEMes(pedido.pedidoEm)}`].filter(Boolean).join(' · ')}</p>
      </header>
      <ul className="divide-y divide-linha border-t border-linha">
        {pedido.campos.map((c) => <CampoDaFila key={c.id} campo={c} de={pedido.militar.nomeGuerra} aoDecidir={atualizar} />)}
      </ul>
    </section>
  );
}
