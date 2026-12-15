import { Link } from '@tanstack/react-router';
import type { LinhaDaBusca, LinhaDaConsulta } from 'contratos';
import { Checkbox } from '@/componentes/ui/checkbox';
import { marcarTrecho } from '@/lib/marcar-trecho';
import { cn } from '@/lib/utils';
import type { ProcurarEm } from './EstadoDaPesquisa';
import { useSelecao } from './Selecao';

/** O texto com o trecho achado marcado (6.63): só nos campos em que a busca procurou. */
function Marcado({ texto, palavras, ligado }: { texto: string; palavras: string[]; ligado: boolean }) {
  if (!ligado || palavras.length === 0) return <>{texto}</>;
  return (
    <>
      {marcarTrecho(texto, palavras).map((p, i) => (p.marcado ? <mark key={i} className="rounded-xs bg-pendencia-fundo text-inherit">{p.texto}</mark> : <span key={i}>{p.texto}</span>))}
    </>
  );
}

const JORNADA = { pronto: 'Pronto', adm: 'ADM' } as const;

/**
 * A ficha do militar no resultado do Pecúlio Geral (6.135): a patente e o nome de guerra grandes (o nome é o link para a ficha completa ou de consulta, e a ficha toda é a área do toque),
 * embaixo o nome completo, a matrícula, o quadro, a jornada e a situação, e, no canto de cima, a placa da lotação de sempre ("1ª SB / 2º GB") e a etiqueta da equipe. O trecho que a busca achou
 * fica marcado, nos campos em que ela procurou. Para quem tem nível de acesso (`selecionavel`), a marca de selecionar fica ao lado, fora do link: marcar não abre a ficha. Quem a pessoa
 * não pode alterar tem a marca desligada.
 *
 * "Sem equipe" só aparece quando a linha traz os dados da escala (a jornada vem): quem está fora do alcance da pessoa vem sem equipe, jornada e situação, e não é "sem equipe".
 */
export function FichaDoResultado({ m, texto, nao, palavras, em, selecionavel = false }: { m: LinhaDaConsulta & Partial<LinhaDaBusca>; texto: string; nao: string; palavras: string[]; em: ProcurarEm; selecionavel?: boolean }) {
  const selecao = useSelecao();
  const alteravel = m.podeAlterar === true;
  const selecionado = selecionavel && selecao.tem(m.id);
  const veEscala = Boolean(m.jornada);
  const embaixo = [m.quadro, m.jornada ? JORNADA[m.jornada] : null, m.situacao].filter(Boolean);
  return (
    <li className={cn('relative grid items-center gap-x-3 gap-y-1 rounded-superficie border border-linha bg-superficie px-3 py-2.5 transition-colors hover:border-encaixe', selecionavel ? 'grid-cols-[auto_minmax(0,1fr)] md:grid-cols-[auto_minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_auto]', selecionado && 'border-tinta shadow-[inset_4px_0_0_var(--color-vinho-texto)]')}>
      {selecionavel && (
        <span className="relative z-10 row-span-2 grid place-items-center self-center md:row-span-1">
          <Checkbox
            aria-label={`Selecionar ${m.postoGrad} ${m.nomeGuerra}`}
            checked={selecao.tem(m.id)}
            disabled={!alteravel}
            title={alteravel ? undefined : 'Você não tem nível de acesso sobre este militar.'}
            onChange={() => alteravel && selecao.alternar(m as LinhaDaBusca)}
          />
        </span>
      )}
      <div className="grid min-w-0 gap-0.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
          <span className="shrink-0 font-cond text-apoio font-semibold text-apagado">{m.postoGrad}</span>
          <Link
            to="/peculio/militar/$id"
            params={{ id: m.id }}
            search={{ de: 'pesquisa', texto: texto || undefined, nao: nao || undefined }}
            className="shrink-0 font-cond text-nome leading-tight font-bold text-tinta after:absolute after:inset-0 after:content-[''] hover:underline hover:underline-offset-3"
          >
            <Marcado texto={m.nomeGuerra} palavras={palavras} ligado={em.nomeDeGuerra} />
          </Link>
        </div>
        <p className="text-apoio [overflow-wrap:anywhere] text-apagado">
          {m.nomeCompleto && <span className="max-md:hidden"><Marcado texto={m.nomeCompleto} palavras={palavras} ligado={em.nomeCompleto} />, </span>}
          <Marcado texto={m.matricula} palavras={palavras} ligado={em.matricula} />
          {embaixo.length > 0 && `, ${embaixo.join(', ')}`}
        </p>
      </div>
      {/* a lotação: a placa de sempre, no canto de cima; embaixo dela, a equipe (no celular, as duas descem para a linha de baixo) */}
      <div className={cn('row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 md:row-start-1 md:grid md:justify-items-end md:gap-1.5', selecionavel ? 'col-start-2 md:col-start-3' : 'col-start-1 md:col-start-2')}>
        {/* acima da área de toque da ficha (o link cobre a ficha toda): a dica com o caminho inteiro aparece ao passar o mouse */}
        <span title={m.lotacao ?? undefined} className="relative z-10 min-w-0 max-w-full truncate rounded-sm border border-linha bg-superficie px-1.5 font-cond text-apoio leading-5 font-medium whitespace-nowrap text-tinta">{m.lotacao ?? 'Sem lotação'}</span>
        {veEscala && (
          <span className="flex flex-wrap gap-1 md:justify-end">
            {m.equipe ? (
              <span className="rounded-full bg-passa px-1.75 text-apoio whitespace-nowrap text-tinta">{`Equipe ${m.equipe}`}</span>
            ) : (
              <span className="rounded-full border border-dashed border-linha px-1.75 text-apoio whitespace-nowrap text-apagado">Sem equipe</span>
            )}
          </span>
        )}
      </div>
    </li>
  );
}
