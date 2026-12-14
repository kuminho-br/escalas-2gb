import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ListaDePublicacoes } from 'contratos';
import { useId } from 'react';
import { consultaPublicacoes } from '@/api/publicacoes';
import { SeloDeEvidencia } from '@/componentes/inicio/SeloDeEvidencia';
import { ItemDaPublicacao } from '@/componentes/publicacoes/ItemDaPublicacao';

/** Quantas publicações a tela inicial mostra (escolha 4). */
export const NA_TELA_INICIAL = 4;

/** As publicações da tela inicial (6.102.5): o painel aparece quando há alguma ou quando a pessoa pode publicar; com a falha, some sem mensagem. */
export function usePublicacoes() {
  const consulta = useQuery(consultaPublicacoes(NA_TELA_INICIAL));
  const dados = Array.isArray(consulta.data?.publicacoes) ? consulta.data : undefined;
  const estado: 'esperando' | 'pronto' | 'fora' = dados ? (dados.publicacoes.length || dados.ondePublicar.length ? 'pronto' : 'fora') : consulta.isPending ? 'esperando' : 'fora';
  return { estado, dados };
}

/** O painel "Publicações", de cantos arredondados como os de texto: "Publicar", a primeira em destaque, as outras e "Ver todas as publicações". */
export function PainelDePublicacoes({ dados, aoPublicar, emEvidenciaAte }: { dados: ListaDePublicacoes; aoPublicar: () => void; /** 6.183: a coluna está em evidência até este dia: o selo vai no cabeçalho (o fogo é do invólucro) */ emEvidenciaAte?: string }) {
  const titulo = useId();
  return (
    <section aria-labelledby={titulo} className="grid min-w-0 content-start rounded-superficie bg-casco px-4 py-3.5">
      <header className="flex min-h-[var(--altura-controle)] flex-wrap items-center gap-2">
        <h2 id={titulo} className="font-cond text-nome font-semibold">Publicações</h2>
        {emEvidenciaAte && <SeloDeEvidencia ate={emEvidenciaAte} />}
        {dados.ondePublicar.length > 0 && (
          <button type="button" onClick={aoPublicar} className="ml-auto inline-flex min-h-[var(--altura-controle)] items-center rounded-xs px-1 text-apoio text-apagado underline underline-offset-4 hover:text-tinta">
            Publicar
          </button>
        )}
      </header>
      {dados.publicacoes.length > 0 && (
        <>
          <ul className="grid divide-y divide-linha">
            {dados.publicacoes.slice(0, NA_TELA_INICIAL).map((p, i) => (
              <li key={p.id} className="min-w-0">
                <ItemDaPublicacao publicacao={p} destaque={i === 0} />
              </li>
            ))}
          </ul>
          <Link to="/publicacoes" className="inline-flex min-h-[var(--altura-controle)] items-center justify-self-start rounded-xs text-apoio text-apagado underline underline-offset-4 hover:text-tinta">
            Ver todas as publicações
          </Link>
        </>
      )}
    </section>
  );
}
