import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NoDaArvore } from 'contratos';
import { consultaItensDoEse, marcarUnidadeNoEse } from '@/api/ese';
import { CampoDoEse } from '@/componentes/ese/CampoDoEse';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { opcoesDoTipo } from '@/lib/ese';

function acharNo(no: NoDaArvore, id: string): NoDaArvore | undefined {
  if (no.id === id) return no;
  for (const f of no.filhas) {
    const achado = acharNo(f, id);
    if (achado) return achado;
  }
  return undefined;
}

/**
 * A equivalência da unidade no ESE (6.264.1), numa janela como a do endereço: "OME (ESE)" e "Ponto-base (ESE)", em qualquer unidade (nenhuma regra do sistema prende o tipo da unidade; a exportação usa a
 * OME da unidade de cima mais próxima que a tiver e o Ponto-base da própria seção). Grava ao escolher. O menu só a oferece a quem altera a unidade (nível de gestão nela ou acima). O nó é lido da
 * árvore a cada desenho, para a janela mostrar o que ficou gravado.
 */
export function EseDaUnidade({ no, arvore, aoFechar }: { no: NoDaArvore; arvore: NoDaArvore; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const itens = useQuery(consultaItensDoEse);
  const atual = acharNo(arvore, no.id) ?? no;
  const aoGravar = () => void queryClient.invalidateQueries({ queryKey: ['estrutura'] });
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>ESE de {atual.sigla}</DialogTitle>
          <DialogDescription>A OME e o ponto-base desta unidade no ESE. Sem escolha, não vão ao ESE.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <CampoDoEse
            id="ese-ome"
            rotulo="OME (ESE)"
            valor={atual.eseOmeId ?? null}
            opcoes={itens.data && opcoesDoTipo(itens.data, 'ome', atual.eseOmeId ?? null)}
            ajuda="A escala usa a OME da unidade de cima mais próxima que a tiver."
            aoEscolher={async (itemId) => {
              await marcarUnidadeNoEse(atual.id, { omeId: itemId });
              aoGravar();
            }}
          />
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
        </div>
      </DialogContent>
    </Dialog>
  );
}
