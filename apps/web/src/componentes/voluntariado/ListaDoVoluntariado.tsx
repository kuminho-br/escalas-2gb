import { Link } from '@tanstack/react-router';
import type { MilitarDoVoluntariado, SecaoDoVoluntariado } from 'contratos';
import { Lock } from 'lucide-react';
import { Input } from '@/componentes/ui/input';
import { correspondeABusca } from '@/lib/texto';
import { cn } from '@/lib/utils';

function Linha({ m, abertoId, mes, soLeitura }: { m: MilitarDoVoluntariado; abertoId: string | undefined; mes: string; soLeitura: boolean }) {
  return (
    <li>
      <Link
        id={`vo-${m.militarId}`}
        to="/voluntariado"
        search={{ mes, militar: m.militarId }}
        aria-current={m.militarId === abertoId ? 'true' : undefined}
        className={cn('flex flex-wrap items-baseline gap-x-2 rounded-md border px-3 py-2 text-sm hover:bg-accent', m.militarId === abertoId ? 'border-vinho-texto bg-vinho-texto/5' : 'border-linha')}
      >
        <span className="text-xs text-apagado">{m.posto}</span>
        <span className="font-cond text-base font-semibold">{m.nomeGuerra}</span>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-apagado">
          {m.externo && (
            <>
              {m.externo.origem}
              <span role="img" aria-label="Só para ver" className="inline-flex">
                <Lock aria-hidden className="size-3.5" />
              </span>
            </>
          )}
          {!m.externo && (m.militarId === abertoId && !soLeitura ? 'lançando' : m.lancado ? `${m.dias} ${m.dias === 1 ? 'dia' : 'dias'}` : '')}
        </span>
        {m.peloMilitar && (
          <span className="basis-full text-xs text-apagado">
            Preenchido pelo militar
            {m.correcoes > 0 && ` · Corrigido ${m.correcoes} ${m.correcoes === 1 ? 'vez' : 'vezes'}`}
          </span>
        )}
      </Link>
    </li>
  );
}

function Grupo({ titulo, militares, abertoId, mes, soLeitura }: { titulo: string; militares: MilitarDoVoluntariado[]; abertoId: string | undefined; mes: string; soLeitura: boolean }) {
  return (
    <section aria-label={titulo} className="grid gap-1.5">
      <h2 className="text-xs font-medium text-apagado">{titulo}</h2>
      <ul className="grid gap-1">
        {militares.map((m) => (
          <Linha key={m.militarId} m={m} abertoId={abertoId} mes={mes} soLeitura={soLeitura} />
        ))}
      </ul>
    </section>
  );
}

/**
 * A lista à esquerda (6.247): a busca e os militares agrupados por seção, na ordem de `secoes`, com um subtítulo por seção; no fim, o bloco "De fora (só para ver)" com os externos puxados para as escalas
 * (a unidade de origem e o cadeado). Grupo sem ninguém depois da busca não aparece.
 */
export function ListaDoVoluntariado({ militares, secoes, abertoId, mes, busca, aoBuscar, soLeitura = false }: { militares: MilitarDoVoluntariado[]; secoes: SecaoDoVoluntariado[]; abertoId: string | undefined; mes: string; busca: string; aoBuscar: (t: string) => void; /** unidade só de consulta: o militar aberto não está "lançando" */ soLeitura?: boolean }) {
  // a mesma busca das outras listas: sem acento nem caixa, e a matrícula também sem o hífen (6.225)
  const visiveis = militares.filter((m) => correspondeABusca(`${m.nomeGuerra} ${m.matricula}`, busca));
  const grupos = secoes.map((s) => ({ s, doGrupo: visiveis.filter((m) => !m.externo && m.secao.unidadeId === s.unidadeId) })).filter((g) => g.doGrupo.length > 0);
  const deFora = visiveis.filter((m) => m.externo);
  return (
    <div className="grid content-start gap-3">
      <Input aria-label="Buscar por nome ou matrícula" placeholder="Nome ou matrícula" value={busca} onChange={(e) => aoBuscar(e.target.value)} />
      {grupos.map(({ s, doGrupo }) => (
        <Grupo key={s.unidadeId} titulo={s.sigla} militares={doGrupo} abertoId={abertoId} mes={mes} soLeitura={soLeitura} />
      ))}
      {deFora.length > 0 && <Grupo titulo="De fora (só para ver)" militares={deFora} abertoId={abertoId} mes={mes} soLeitura={soLeitura} />}
      {grupos.length === 0 && deFora.length === 0 && <p className="text-sm text-apagado">Ninguém por aqui.</p>}
    </div>
  );
}
