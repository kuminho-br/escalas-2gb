import { Link } from '@tanstack/react-router';
import { mesPorExtenso, type MilitarDoVoluntariado, type SecaoDoVoluntariado } from 'contratos';
import { Lock } from 'lucide-react';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { correspondeABusca } from '@/lib/texto';
import { cn } from '@/lib/utils';

function Linha({ m, abertoId, mes }: { m: MilitarDoVoluntariado; abertoId: string | undefined; mes: string }) {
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
          {/* 6.256: quantos dias o militar marcou no mês; sem marcação, nada */}
          {!m.externo && m.dias > 0 && `${m.dias} ${m.dias === 1 ? 'dia' : 'dias'}`}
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

function Grupo({ titulo, militares, abertoId, mes }: { titulo: string; militares: MilitarDoVoluntariado[]; abertoId: string | undefined; mes: string }) {
  return (
    <section aria-label={titulo} className="grid gap-1.5">
      <h2 className="text-xs font-medium text-apagado">{titulo}</h2>
      <ul className="grid gap-1">
        {militares.map((m) => (
          <Linha key={m.militarId} m={m} abertoId={abertoId} mes={mes} />
        ))}
      </ul>
    </section>
  );
}

/**
 * A lista à esquerda (6.247; a chave "Só quem marcou" na 6.256): a chave no alto (marcada, a cada abertura), a busca e os militares agrupados por seção, na ordem de `secoes`, com um subtítulo por seção; no
 * fim, o bloco "De fora (só para ver)" com os externos puxados para as escalas. Marcou é ter ao menos um dia marcado no mês (`dias > 0`); a chave filtra a lista inteira, os grupos e o bloco de fora. Com a busca
 * preenchida, ela procura em todos (a chave segue à vista). `mantidos`: quem acabou de ser salvo fica na lista mesmo sem marcação até a próxima leitura, e o militar aberto também (a linha não some debaixo do dedo).
 * Grupo sem ninguém não aparece.
 */
export function ListaDoVoluntariado({ militares, secoes, abertoId, mes, busca, aoBuscar, soQuemMarcou, aoMudarChave, mantidos }: {
  militares: MilitarDoVoluntariado[];
  secoes: SecaoDoVoluntariado[];
  abertoId: string | undefined;
  mes: string;
  busca: string;
  aoBuscar: (t: string) => void;
  soQuemMarcou: boolean;
  aoMudarChave: (ligada: boolean) => void;
  mantidos: Set<string>;
}) {
  // a mesma busca das outras listas: sem acento nem caixa, e a matrícula também sem o hífen (6.225)
  const buscando = busca.trim() !== '';
  const pelaChave = (m: MilitarDoVoluntariado) => !soQuemMarcou || buscando || m.dias > 0 || mantidos.has(m.militarId) || m.militarId === abertoId;
  const visiveis = militares.filter((m) => correspondeABusca(`${m.nomeGuerra} ${m.matricula}`, busca) && pelaChave(m));
  const grupos = secoes.map((s) => ({ s, doGrupo: visiveis.filter((m) => !m.externo && m.secao.unidadeId === s.unidadeId) })).filter((g) => g.doGrupo.length > 0);
  const deFora = visiveis.filter((m) => m.externo);
  const nome = mesPorExtenso(mes);
  return (
    <div className="grid content-start gap-3">
      <label className="flex items-start gap-2 text-sm font-medium">
        <Checkbox checked={soQuemMarcou} onChange={(e) => aoMudarChave(e.target.checked)} className="mt-0.5" />
        Só quem marcou voluntariado em {nome}
      </label>
      <Input aria-label="Buscar por nome ou matrícula" placeholder="Nome ou matrícula" value={busca} onChange={(e) => aoBuscar(e.target.value)} />
      {grupos.map(({ s, doGrupo }) => (
        <Grupo key={s.unidadeId} titulo={s.sigla} militares={doGrupo} abertoId={abertoId} mes={mes} />
      ))}
      {deFora.length > 0 && <Grupo titulo="De fora (só para ver)" militares={deFora} abertoId={abertoId} mes={mes} />}
      {grupos.length === 0 && deFora.length === 0 && (
        <p className="text-sm text-apagado">{soQuemMarcou && !buscando ? `Ninguém marcou voluntariado em ${nome}. Desmarque a chave para ver todos.` : 'Ninguém por aqui.'}</p>
      )}
    </div>
  );
}
