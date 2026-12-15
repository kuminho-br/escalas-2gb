import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { CampoDoPedido } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaFilaDePedidos } from '@/api/pedidos-da-ficha';
import { unidadeDoPeculio } from '@/api/peculio';
import { Moldura } from '@/componentes/Moldura';
import { PedidoNaFila } from '@/componentes/peculio/PedidoNaFila';
import { SecoesQueOMilitarEdita } from '@/componentes/peculio/SecoesQueOMilitarEdita';
import { Espera } from '@/componentes/resposta/Espera';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/peculio_/atualizacoes')({
  component: AtualizacoesPedidas,
});

type Filtro = 'todos' | 'aguardando' | 'meus';
const FILTROS: { id: Filtro; rotulo: string }[] = [
  { id: 'todos', rotulo: 'Todos' },
  { id: 'aguardando', rotulo: 'Aguardando' },
  { id: 'meus', rotulo: 'Em análise por mim' },
];

/**
 * Atualizações pedidas (Pecúlio, 6.116 e 6.127, mockup aprovado com a DESIGN): os pedidos de atualização da ficha que os militares da unidade de trabalho e das de baixo enviaram. Cada campo pedido é um item, agrupado
 * por militar e, dentro dele, por seção, com o valor registrado ao lado do pedido: aprovar (vale na hora), recusar (com o motivo) ou marcar que está analisando ("Em análise por … desde …", que o setor todo vê e não trava ninguém).
 * Os filtros do alto separam o que aguarda e o que a própria pessoa analisa. Embaixo, a configuração das seções que o militar pode editar.
 */
function AtualizacoesPedidas() {
  const { eu } = Route.useRouteContext();
  const unidade = unidadeDoPeculio(eu);
  const fila = useQuery(consultaFilaDePedidos(unidade.id));
  const [filtro, setFiltro] = useState<Filtro>('todos');
  // "Em análise por mim": o texto de quem analisa é "posto nome de guerra" (o posto sem " BM"), como o servidor o escreve
  const meuNome = `${eu.militar.postoGrad.replace(/\s*BM$/i, '')} ${eu.militar.nomeGuerra}`;
  const souEu = (por: string) => por === meuNome;
  const passa = (f: Filtro) => (c: CampoDoPedido) => (f === 'todos' ? true : f === 'aguardando' ? c.situacao === 'pendente' && !c.emAnalise : c.situacao === 'pendente' && Boolean(c.emAnalise && souEu(c.emAnalise.por)));
  const campos = fila.data?.flatMap((p) => p.campos) ?? [];
  const visiveis = fila.data?.filter((p) => p.campos.some(passa(filtro))) ?? [];
  return (
    <div className="mx-auto w-full max-w-288">
      <Moldura titulo="Atualizações pedidas">
        <div className="@container grid gap-3.5 text-corpo">
          <p className="max-w-[72ch] text-apoio text-apagado">{`Os pedidos dos militares da ${unidade.sigla} e das unidades de baixo. Cada campo pedido é um item: aprove, recuse ou marque que está analisando.`}</p>
          {fila.isPending && <Espera />}
          {fila.error && <p role="alert" className="text-alerta">{mensagemDe(fila.error)}</p>}
          {fila.data && fila.data.length === 0 && <p className="text-apagado">Nenhum pedido aguardando.</p>}
          {fila.data && fila.data.length > 0 && (
            <>
              <div role="radiogroup" aria-label="Mostrar" className="flex flex-wrap gap-1.5">
                {FILTROS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={filtro === f.id}
                    onClick={() => setFiltro(f.id)}
                    className={cn(
                      'inline-flex min-h-8 items-center gap-1.5 rounded-full border border-linha bg-superficie px-3 text-apoio leading-none font-medium text-tinta hover:border-tinta',
                      filtro === f.id && 'border-tinta bg-tinta text-superficie',
                    )}
                  >
                    {f.rotulo}{' '}
                    <b className={cn('inline-grid h-4.5 min-w-5 place-items-center rounded-full bg-passa px-1.5 font-semibold text-tinta', filtro === f.id && 'bg-superficie/20 text-superficie')}>{campos.filter(passa(f.id)).length}</b>
                  </button>
                ))}
              </div>
              {visiveis.length === 0 ? (
                <p className="text-apagado">Nenhum campo neste filtro.</p>
              ) : (
                <div className="grid gap-3.5">
                  {visiveis.map((p) => <PedidoNaFila key={p.id} pedido={p} unidadeId={unidade.id} passa={passa(filtro)} souEu={souEu} />)}
                </div>
              )}
            </>
          )}
        </div>
        <SecoesQueOMilitarEdita unidadeId={unidade.id} sigla={unidade.sigla} />
      </Moldura>
    </div>
  );
}
