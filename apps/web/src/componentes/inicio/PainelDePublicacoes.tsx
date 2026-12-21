import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ListaDePublicacoes } from 'contratos';
import { useId } from 'react';
import { useCaixasDoMural, type CaixasDoPainel } from '@/api/mural';
import { consultaPublicacoes } from '@/api/publicacoes';
import { CaixasDoMural } from '@/componentes/inicio/CaixasDoMural';
import { SeloDeEvidencia } from '@/componentes/inicio/SeloDeEvidencia';
import { ItemDaPublicacao } from '@/componentes/publicacoes/ItemDaPublicacao';

/** Quantas publicações a tela inicial mostra (escolha 4). */
export const NA_TELA_INICIAL = 4;

/** As publicações da tela inicial (6.102.5): o painel aparece quando há alguma ou quando a pessoa pode publicar; com a falha, some sem mensagem. */
export function usePublicacoes() {
  const caixas = useCaixasDoMural('publicacoes');
  const consulta = useQuery({ ...consultaPublicacoes(NA_TELA_INICIAL, caixas.origens), placeholderData: keepPreviousData });
  const dados = Array.isArray(consulta.data?.publicacoes) ? consulta.data : undefined;
  // com as caixas à mão (quem tem nível de acesso), o painel não some mesmo com a lista vazia: é nele que se marcam de novo
  const estado: 'esperando' | 'pronto' | 'fora' = dados ? (dados.publicacoes.length || dados.ondePublicar.length || caixas.comCaixas ? 'pronto' : 'fora') : consulta.isPending ? 'esperando' : 'fora';
  return { estado, dados, caixas };
}

/** O painel "Publicações", de cantos arredondados como os de texto: "Publicar", a primeira em destaque, as outras e "Ver todas as publicações". */
export function PainelDePublicacoes({ dados, aoPublicar, caixas, emEvidenciaAte }: { dados: ListaDePublicacoes; aoPublicar: () => void; /** as três caixas (6.228), só para quem tem nível de acesso */ caixas?: CaixasDoPainel; /** 6.183: a coluna está em evidência até este dia: o selo vai no cabeçalho (o fogo é do invólucro) */ emEvidenciaAte?: string }) {
  const titulo = useId();
  return (
    <section aria-labelledby={titulo} className="grid min-w-0 content-start rounded-superficie bg-casco px-4 py-3.5">
      <header className="flex min-h-[var(--altura-controle)] flex-wrap items-center gap-2">
        <h2 id={titulo} className="font-cond text-nome font-semibold">Publicações</h2>
        {emEvidenciaAte && <SeloDeEvidencia />}
        {dados.ondePublicar.length > 0 && (
          <button type="button" onClick={aoPublicar} className="ml-auto inline-flex min-h-[var(--altura-controle)] items-center rounded-xs px-1 text-apoio text-apagado underline underline-offset-4 hover:text-tinta">
            Publicar
          </button>
        )}
      </header>
      {caixas && <CaixasDoMural assunto="publicacoes" rotulo="De onde vêm as publicações" origens={caixas.origens} comAbaixo={caixas.comAbaixo} aoMudar={caixas.mudar} />}
      {dados.publicacoes.length === 0 && caixas && <p className="py-2 text-corpo text-apagado">{caixas.origens.length === 0 ? 'Ligue uma das fichas para ver as publicações.' : 'Nenhuma publicação.'}</p>}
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
