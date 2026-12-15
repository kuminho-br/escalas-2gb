import { useQuery } from '@tanstack/react-query';
import { mensagemDe } from '@/api/cliente';
import { consultaArea } from '@/api/ocorrencias-cadastros';
import { QUADRO, Recusa, TITULO_DO_QUADRO, useGravarCadastro } from '@/componentes/ocorrencias/comum';
import { Espera } from '@/componentes/resposta/Espera';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { Checkbox } from '@/componentes/ui/checkbox';
import type { UnidadeDaArvore } from '@/lib/arvore-de-unidades';
import { cn } from '@/lib/utils';

/** "Área de atendimento" (6.210.1): a SB de cada município (sem SB, em destaque) e as SBs que atuam em qualquer lugar. A mudança grava na hora. */
export function AreaDeAtendimento({ unidadeId }: { unidadeId: string }) {
  const dados = useQuery(consultaArea(unidadeId));
  const { gravar, erro, gravando } = useGravarCadastro();
  if (dados.isPending) return <Espera />;
  if (dados.error) return <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>;
  const { municipios, unidades, arvore } = dados.data;
  // as SBs são as que se escolhem; o grupamento e as unidades do meio dão lugar a elas (passagem)
  const todas: UnidadeDaArvore[] = arvore;
  const escolhiveis: UnidadeDaArvore[] = unidades.map((u) => ({ id: u.id, sigla: u.sigla, maeId: arvore.find((x) => x.id === u.id)?.maeId ?? null }));
  const base = `/api/unidades/${unidadeId}/ocorrencias`;

  return (
    <div className="grid gap-4">
      <Recusa texto={erro} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section aria-labelledby="area-municipios" className={QUADRO}>
          <h2 id="area-municipios" className={TITULO_DO_QUADRO}>Municípios</h2>
          <p className="text-apoio text-apagado">Uma SB por município. Quem tem nível de acesso no grupamento, ou a competência Ocorrências, altera.</p>
          <ul>
            {municipios.map((m) => (
              <li key={m.codigoIbge} data-sem-sb={m.unidadeId ? undefined : ''} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-linha py-1">
                <span className={cn('text-corpo', !m.unidadeId && 'font-semibold text-pendencia')}>{m.nome}</span>
                <EscolherUnidade
                  rotulo={`SB que atende ${m.nome}`}
                  className="w-44"
                  disabled={gravando}
                  unidades={escolhiveis}
                  todas={todas}
                  valor={m.unidadeId ?? ''}
                  permiteLimpar
                  textoVazio="Sem SB"
                  aoEscolher={(unidadeId) => void gravar('PUT', `${base}/area/${m.codigoIbge}`, { unidadeId: unidadeId || null })}
                />
              </li>
            ))}
            {municipios.length === 0 && <li className="border-t border-linha py-2 text-apoio text-apagado">Nenhum município carregado ainda.</li>}
          </ul>
          <p className="text-apoio text-apagado">Sem SB, a ocorrência nessa cidade abre com a SB do despachante.</p>
        </section>
        <section aria-labelledby="area-qualquer" className={QUADRO}>
          <h2 id="area-qualquer" className={TITULO_DO_QUADRO}>Atuam em qualquer lugar</h2>
          <p className="text-apoio text-apagado">Aparecem em todas as cidades, junto com a SB do município.</p>
          <ul>
            {unidades.map((u) => (
              <li key={u.id} className="border-t border-linha">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-corpo">
                  <Checkbox checked={u.atuaEmQualquerLugar} disabled={gravando} onChange={(e) => void gravar('PUT', `${base}/em-qualquer-lugar`, { unidadeId: u.id, atua: e.target.checked })} />
                  {u.sigla}
                </label>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
