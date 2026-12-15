// A classificação em três níveis (6.210.2): natureza, grupo e subgrupo, cada nível abrindo o seguinte, com "Outro" no fim para escrever o que não está na lista.
import type { CatalogosDeOcorrencias, Ocorrencia } from 'contratos';
import { useId } from 'react';
import { Input } from '@/componentes/ui/input';
import { Opcoes } from './Opcoes';

export type Classificacao = { naturezaId: string; grupoId: string; /** o id, 'outro' ou vazio */ subgrupo: string; outro: string };

export const classificacaoDe = (o?: Ocorrencia): Classificacao => ({ naturezaId: o?.natureza.id ?? '', grupoId: o?.grupo?.id ?? '', subgrupo: o?.subgrupo?.id ?? (o?.outro ? 'outro' : ''), outro: o?.outro ?? '' });

/** O que vai para a API: os níveis vazios como nulo; "Outro" vai no texto, sem subgrupo. */
export const paraApi = (c: Classificacao) => ({
  naturezaId: c.naturezaId,
  grupoId: c.grupoId || null,
  subgrupoId: c.subgrupo && c.subgrupo !== 'outro' ? c.subgrupo : null,
  outro: c.subgrupo === 'outro' ? c.outro.trim() || null : null,
});

export function niveisDe(naturezas: CatalogosDeOcorrencias['naturezas'], c: Classificacao) {
  const natureza = naturezas.find((n) => n.id === c.naturezaId);
  const grupo = natureza?.grupos.find((g) => g.id === c.grupoId);
  return { natureza, grupo, subgrupo: grupo?.subgrupos.find((s) => s.id === c.subgrupo) ?? null };
}

export function EscolherClassificacao({ naturezas, valor, aoMudar, obrigatoria }: {
  naturezas: CatalogosDeOcorrencias['naturezas'];
  valor: Classificacao;
  aoMudar: (c: Classificacao) => void;
  /** Ao finalizar como Atendida, os três níveis são obrigatórios. */
  obrigatoria?: boolean;
}) {
  const idDoOutro = useId();
  const { natureza, grupo, subgrupo } = niveisDe(naturezas, valor);
  const depois = !obrigatoria && <span className="font-normal text-apagado"> (pode ficar para depois)</span>;
  const caminho = [natureza?.nome, grupo?.nome, valor.subgrupo === 'outro' ? valor.outro.trim() || 'Outro' : subgrupo?.nome].filter(Boolean).join(' › ');
  return (
    <div className="grid gap-3 rounded-superficie border border-linha bg-passa px-3.5 py-3">
      <Opcoes legenda="Natureza" valor={valor.naturezaId} opcoes={naturezas.map((n) => ({ valor: n.id, rotulo: n.nome }))} aoEscolher={(naturezaId) => aoMudar({ naturezaId, grupoId: '', subgrupo: '', outro: '' })} />
      {!!natureza?.grupos.length && (
        <Opcoes legenda={<>Grupo{depois}</>} valor={valor.grupoId} opcoes={natureza.grupos.map((g) => ({ valor: g.id, rotulo: g.nome }))} aoEscolher={(grupoId) => aoMudar({ ...valor, grupoId, subgrupo: '', outro: '' })} />
      )}
      {grupo && (
        <Opcoes
          legenda={<>Subgrupo{depois}</>}
          valor={valor.subgrupo}
          opcoes={[...grupo.subgrupos.map((s) => ({ valor: s.id, rotulo: s.nome })), { valor: 'outro', rotulo: 'Outro' }]}
          aoEscolher={(s) => aoMudar({ ...valor, subgrupo: s })}
        >
          {valor.subgrupo === 'outro' && (
            <div className="mt-2 grid gap-1.5">
              <label htmlFor={idDoOutro} className="sr-only">
                Outro subgrupo
              </label>
              <Input id={idDoOutro} value={valor.outro} maxLength={200} placeholder="Escreva o que não achou na lista" onChange={(e) => aoMudar({ ...valor, outro: e.target.value })} />
            </div>
          )}
        </Opcoes>
      )}
      {caminho && <p className="font-cond text-corpo font-semibold">{caminho}</p>}
    </div>
  );
}
