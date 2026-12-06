import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { mensagemDe } from '@/api/cliente';
import { consultaFilaDePedidos } from '@/api/pedidos-da-ficha';
import { unidadeDoPeculio } from '@/api/peculio';
import { Moldura } from '@/componentes/Moldura';
import { PedidoNaFila } from '@/componentes/peculio/PedidoNaFila';
import { SecoesQueOMilitarEdita } from '@/componentes/peculio/SecoesQueOMilitarEdita';
import { Espera } from '@/componentes/resposta/Espera';

export const Route = createFileRoute('/_app/peculio_/atualizacoes')({
  component: AtualizacoesPedidas,
});

/**
 * Atualizações pedidas (Pecúlio, 6.116): os pedidos de atualização da ficha que os militares da unidade de trabalho e das de baixo enviaram, campo a campo, com o valor atual ao lado do pedido, para
 * aprovar (vale na hora) ou recusar (com o motivo); e a configuração das seções que o militar pode editar.
 */
function AtualizacoesPedidas() {
  const { eu } = Route.useRouteContext();
  const unidade = unidadeDoPeculio(eu);
  const fila = useQuery(consultaFilaDePedidos(unidade.id));
  return (
    <Moldura titulo="Atualizações pedidas" leitura>
      {fila.isPending && <Espera />}
      {fila.error && <p role="alert" className="text-alerta">{mensagemDe(fila.error)}</p>}
      {fila.data && fila.data.length === 0 && <p className="text-apagado">Nenhum pedido aguardando.</p>}
      {fila.data && fila.data.length > 0 && <div className="grid gap-3">{fila.data.map((p) => <PedidoNaFila key={p.id} pedido={p} unidadeId={unidade.id} />)}</div>}
      <SecoesQueOMilitarEdita unidadeId={unidade.id} sigla={unidade.sigla} />
    </Moldura>
  );
}
