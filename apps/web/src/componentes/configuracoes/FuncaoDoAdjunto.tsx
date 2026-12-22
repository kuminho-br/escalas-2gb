import { useQuery, useQueryClient } from '@tanstack/react-query';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaFuncaoDoAdjunto, escolherFuncaoDoAdjunto } from '@/api/funcao-do-adjunto';
import { consultaFuncoes } from '@/api/guarnicoes';
import { AreaTravada } from '@/componentes/AreaTravada';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';

/**
 * "Função do adjunto de dia" (6.284, antes nas Instruções): escolhida entre as funções das guarnições da unidade e das de cima; sem escolha, vale a da unidade de cima. A pré-escala põe quem é
 * escalado nela como adjunto de dia, e a Grade avisa quando se escala à mão uma praça mais antiga. Fica sob a trava das Regras.
 */
export function FuncaoDoAdjunto({ unidadeId }: { unidadeId: string }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const funcoes = useQuery(consultaFuncoes(unidadeId));
  const config = useQuery(consultaFuncaoDoAdjunto(unidadeId));
  const escolher = async (id: string) => {
    try {
      await escolherFuncaoDoAdjunto(queryClient, unidadeId, id || null);
      avisar({ texto: 'Função do adjunto de dia salva.' });
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  };
  const c = config.data;
  return (
    <AreaTravada assunto="regras" unidadeId={unidadeId}>
      <div className="grid max-w-xl gap-1.5 rounded-xl border border-linha bg-superficie p-4">
        <label htmlFor="funcao-adjunto" className="text-corpo font-medium">Função do adjunto de dia</label>
        <Selecao id="funcao-adjunto" value={c?.propria ?? ''} disabled={!c || !funcoes.data} onChange={(e) => void escolher(e.target.value)}>
          <option value="">{c?.daUnidade && !c.propria ? `Usar a de cima (${c.daUnidade.sigla})` : 'Nenhuma escolhida'}</option>
          {(funcoes.data ?? []).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </Selecao>
        <p className="text-apoio text-apagado">
          Quem é escalado nessa função é o adjunto de dia.
          {c && !c.propria && c.daUnidade && c.funcaoAdjuntoId ? ` Hoje vale a escolhida em ${c.daUnidade.sigla}.` : ''}
        </p>
      </div>
    </AreaTravada>
  );
}
