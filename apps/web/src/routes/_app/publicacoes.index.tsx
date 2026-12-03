import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { mensagemDe } from '@/api/cliente';
import { consultaPublicacoes } from '@/api/publicacoes';
import { ItemDaPublicacao } from '@/componentes/publicacoes/ItemDaPublicacao';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';

export const Route = createFileRoute('/_app/publicacoes/')({ component: Publicacoes });

/** Todas as publicações que a pessoa vê (6.102.5), da mais nova para a mais velha, até 100. */
function Publicacoes() {
  const lista = useQuery(consultaPublicacoes(100));
  return (
    <Moldura titulo="Publicações" leitura>
      {lista.isPending && <Espera />}
      {lista.isError && <p role="alert" className="text-corpo text-alerta">{mensagemDe(lista.error)}</p>}
      {lista.data?.publicacoes.length === 0 && <p className="py-6 text-corpo text-apagado">Nenhuma publicação.</p>}
      {!!lista.data?.publicacoes.length && (
        <ul className="grid divide-y divide-linha rounded-superficie border border-linha bg-superficie px-4">
          {lista.data.publicacoes.map((p) => (
            <li key={p.id} className="min-w-0"><ItemDaPublicacao publicacao={p} /></li>
          ))}
        </ul>
      )}
    </Moldura>
  );
}
