import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NoDaArvore } from 'contratos';
import { consultaItensDoEse, marcarUnidadeNoEse } from '@/api/ese';
import { CampoDoEse } from '@/componentes/ese/CampoDoEse';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { opcoesDoTipo } from '@/lib/ese';

/** O tipo da unidade que carrega cada campo do ESE: a OME é do Grupamento e o Ponto-base é da Seção. */
export const TIPO_COM_OME = 'grupamento';
export const TIPO_COM_PONTO_BASE = 'secao';
export const unidadeTemEquivalenciaNoEse = (no: NoDaArvore) => no.tipo.codigo === TIPO_COM_OME || no.tipo.codigo === TIPO_COM_PONTO_BASE;

function acharNo(no: NoDaArvore, id: string): NoDaArvore | undefined {
  if (no.id === id) return no;
  for (const f of no.filhas) {
    const achado = acharNo(f, id);
    if (achado) return achado;
  }
  return undefined;
}

/**
 * A equivalência da unidade no ESE (6.264.1), numa janela como a do endereço: "OME (ESE)" só na unidade de tipo Grupamento e "Ponto-base (ESE)" só na Seção. Grava ao escolher. O menu só a oferece a quem altera a
 * unidade (nível de gestão nela ou acima). O nó é lido da árvore a cada desenho, para a janela mostrar o que ficou gravado.
 */
export function EseDaUnidade({ no, arvore, aoFechar }: { no: NoDaArvore; arvore: NoDaArvore; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const itens = useQuery(consultaItensDoEse);
  const atual = acharNo(arvore, no.id) ?? no;
  const ehGrupamento = atual.tipo.codigo === TIPO_COM_OME;
  const aoGravar = () => void queryClient.invalidateQueries({ queryKey: ['estrutura'] });
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>ESE de {atual.sigla}</DialogTitle>
          <DialogDescription>
            {ehGrupamento ? 'A OME deste grupamento no ESE. Sem escolha, a escala dele não vai ao ESE.' : 'O ponto-base desta seção no ESE. Sem escolha, a escala dela não vai ao ESE.'}
          </DialogDescription>
        </DialogHeader>
        {ehGrupamento ? (
          <CampoDoEse
            id="ese-ome"
            rotulo="OME (ESE)"
            valor={atual.eseOmeId ?? null}
            opcoes={itens.data && opcoesDoTipo(itens.data, 'ome', atual.eseOmeId ?? null)}
            aoEscolher={async (itemId) => {
              await marcarUnidadeNoEse(atual.id, { omeId: itemId });
              aoGravar();
            }}
          />
        ) : (
          <CampoDoEse
            id="ese-ponto-base"
            rotulo="Ponto-base (ESE)"
            valor={atual.esePontoBaseId ?? null}
            opcoes={itens.data && opcoesDoTipo(itens.data, 'ponto_base', atual.esePontoBaseId ?? null)}
            aoEscolher={async (itemId) => {
              await marcarUnidadeNoEse(atual.id, { pontoBaseId: itemId });
              aoGravar();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
