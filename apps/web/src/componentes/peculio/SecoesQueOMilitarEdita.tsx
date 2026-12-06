import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NOME_DA_SECAO, type SecaoDoPedido, type SecaoEditavelNaUnidade } from 'contratos';
import { mensagemDe } from '@/api/cliente';
import { consultaSecoesEditaveis, marcarSecaoEditavel } from '@/api/pedidos-da-ficha';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Espera } from '@/componentes/resposta/Espera';

const ORIGEM = (s: SecaoEditavelNaUnidade) => (s.origem === 'propria' ? 'definido nesta unidade' : s.origem === 'herdada' ? `definido em ${s.deUnidade}` : 'padrão do sistema');

/**
 * "Seções que o militar edita" (6.116): marcar e desmarcar seção por seção, para a unidade de trabalho e as de baixo. A regra da unidade mais próxima vale; cada seção diz de onde vem a que está valendo.
 */
export function SecoesQueOMilitarEdita({ unidadeId, sigla }: { unidadeId: string; sigla: string }) {
  const queryClient = useQueryClient();
  const secoes = useQuery(consultaSecoesEditaveis(unidadeId));
  const marcar = useMutation({
    mutationFn: ({ secao, editavel }: { secao: SecaoDoPedido; editavel: boolean }) => marcarSecaoEditavel(unidadeId, secao, editavel),
    onSuccess: (nova) => queryClient.setQueryData(consultaSecoesEditaveis(unidadeId).queryKey, nova),
  });
  return (
    <section aria-labelledby="secoes-que-o-militar-edita" className="grid gap-3 rounded-lg border border-linha bg-superficie p-4">
      <div className="grid gap-1">
        <h2 id="secoes-que-o-militar-edita" className="font-cond text-lg font-semibold">Seções que o militar edita</h2>
        <p className="text-sm text-apagado">{`Vale para os militares de ${sigla} e das unidades de baixo, a não ser que uma delas escolha outras. O militar pede a atualização e você aprova ou recusa.`}</p>
      </div>
      {secoes.isPending && <Espera linhas={2} />}
      {secoes.error && <p role="alert" className="text-sm text-alerta">{mensagemDe(secoes.error)}</p>}
      {secoes.data && (
        <ul className="grid gap-2">
          {secoes.data.map((s) => (
            <li key={s.secao}>
              <label className="flex flex-wrap items-center gap-x-2 text-corpo">
                <Checkbox checked={s.editavel} disabled={marcar.isPending} onChange={(e) => marcar.mutate({ secao: s.secao, editavel: e.target.checked })} />
                {NOME_DA_SECAO[s.secao]}
                <span className="text-sm text-apagado">{ORIGEM(s)}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {marcar.error && <p role="alert" className="text-sm text-alerta">{mensagemDe(marcar.error)}</p>}
    </section>
  );
}
