import type { MeuPedidoDaFicha, PedidoDaFicha } from 'contratos';
import { Secao } from '@/componentes/militares/Secao';
import { diaEMes, nomeDoCampo, textoDoValor } from '@/lib/pedido-da-ficha';

/** Um campo do pedido com o resultado: "aguardando", "Aprovado" ou "Recusado: motivo". */
function Resultado({ campo }: { campo: PedidoDaFicha['campos'][number] }) {
  const quanto = campo.situacao === 'aprovado' ? 'Aprovado' : campo.situacao === 'recusado' ? `Recusado: ${campo.motivo ?? ''}`.trim() : 'Aguardando a análise';
  return (
    <li className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <span className="font-medium">{nomeDoCampo(campo.campo)}</span>
      <span className="text-apagado">{textoDoValor(campo.campo, campo.pedido)}</span>
      <span className={campo.situacao === 'recusado' ? 'text-alerta' : 'text-apagado'}>{quanto}</span>
    </li>
  );
}

/**
 * O pedido de atualização do militar (6.116), no alto de "Minha ficha": o que espera a análise ("Atualização pedida em dd/mm: aguardando a análise.") e, depois, o resultado de cada campo
 * ("Aprovado" ou "Recusado: motivo"). Sem pedido nenhum, nada aparece.
 */
export function PedidoDaMinhaFicha({ pedido }: { pedido: MeuPedidoDaFicha }) {
  const { aguardando, ultimo } = pedido;
  if (!aguardando && !ultimo) return null;
  return (
    <Secao titulo="Pedido de atualização">
      <div className="grid gap-4">
        {aguardando && (
          <div className="grid gap-2">
            <p>{`Atualização pedida em ${diaEMes(aguardando.pedidoEm)}: aguardando a análise.`}</p>
            <ul aria-label="Campos do pedido que espera" className="grid gap-1 text-sm">{aguardando.campos.map((c) => <Resultado key={c.id} campo={c} />)}</ul>
          </div>
        )}
        {ultimo && (
          <div className="grid gap-2">
            <p>{`Atualização pedida em ${diaEMes(ultimo.pedidoEm)} e analisada em ${diaEMes(ultimo.concluidoEm ?? ultimo.pedidoEm)}.`}</p>
            <ul aria-label="Resultado do último pedido" className="grid gap-1 text-sm">{ultimo.campos.map((c) => <Resultado key={c.id} campo={c} />)}</ul>
          </div>
        )}
      </div>
    </Secao>
  );
}
