import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { TAGS_DO_ACERVO, type TagDoAcervo } from 'contratos';
import { consultaAcervo } from '@/api/acervo';
import { mensagemDe } from '@/api/cliente';
import { ArvoreDoAcervo } from '@/componentes/acervo/ArvoreDoAcervo';
import { BuscaDoAcervo } from '@/componentes/acervo/BuscaDoAcervo';
import { PastaAberta } from '@/componentes/acervo/ConteudoDaPasta';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';

export const Route = createFileRoute('/_app/instrucoes_/acervo')({
  validateSearch: (s: Record<string, unknown>): { pasta?: string; q?: string; tag?: TagDoAcervo } => ({
    pasta: typeof s.pasta === 'string' ? s.pasta : undefined,
    q: typeof s.q === 'string' && s.q ? s.q : undefined,
    tag: (TAGS_DO_ACERVO as readonly unknown[]).includes(s.tag) ? (s.tag as TagDoAcervo) : undefined,
  }),
  component: AcervoDasInstrucoes,
});

/** Instruções › Acervo (6.245.1): as pastas que descem na hierarquia, com o material (só link) e os baralhos do quiz. Todos leem; quem monta ganha os botões de criar. */
function AcervoDasInstrucoes() {
  const { eu } = Route.useRouteContext();
  const { pasta, q, tag } = Route.useSearch();
  const navigate = Route.useNavigate();
  const unidadeId = eu.unidade.id;
  const conteudo = useQuery(consultaAcervo(unidadeId, pasta));
  const buscando = (q?.trim().length ?? 0) >= 2 || tag !== undefined;
  return (
    <Moldura titulo="Acervo">
      <BuscaDoAcervo
        unidadeId={unidadeId}
        texto={q ?? ''}
        tag={tag ?? null}
        aoMudar={(texto, novaTag) => void navigate({ search: { pasta, q: texto || undefined, tag: novaTag ?? undefined }, replace: true })}
      />
      {!buscando && conteudo.isPending && <Espera />}
      {!buscando && conteudo.error && <p role="alert" className="text-alerta">{mensagemDe(conteudo.error)}</p>}
      {!buscando && conteudo.data && (
        <div className="grid items-start gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
          <ArvoreDoAcervo conteudo={conteudo.data} />
          <PastaAberta key={pasta ?? 'raiz'} unidadeId={unidadeId} conteudo={conteudo.data} />
        </div>
      )}
    </Moldura>
  );
}
