import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Permuta } from 'contratos';
import { Check, ClipboardCopy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { consultaDocumentoSei } from '@/api/permutas';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';

type Estado = 'parado' | 'copiado' | 'falhou';

/** Por que o documento sai sem o nome e o cargo de quem autoriza: autorizada e sem quem assina; ainda não autorizada (nas 24 h, falta uma das duas ou as duas); ou só uma permuta, ainda não autorizada. */
const FRASE_SEM_ASSINATURA = (autorizada: boolean, duas: boolean | undefined): string =>
  autorizada
    ? 'O documento sai sem o nome e o cargo de quem autoriza: complete no SEI.'
    : `${duas ? 'Antes de autorizadas as duas' : 'Antes de autorizada'}, o documento sai sem o nome e o cargo de quem autoriza: complete no SEI.`;

/**
 * A janela "Documento para o SEI" (6.327): a prévia do documento da permuta no formato do formulário do SEI, num papel branco (nos dois temas, como a folha), e o botão que copia o texto formatado, para
 * colar no editor do SEI com Ctrl+V. A prévia é o HTML que a API monta (já escapado) e é a única fonte: o site não monta texto nenhum, e o que se copia é o que se vê. Se o navegador não deixa copiar
 * (sem `ClipboardItem`, página sem https ou pedido recusado), a janela diz e deixa a prévia selecionada para o Ctrl+C. Duas permutas em turnos seguidos (as 24 h) saem num documento só, e a janela avisa quais
 * são; ela também diz o número SEI, quando há, e que o documento ainda sai sem o nome e o cargo de quem autoriza, enquanto a permuta não foi autorizada (9.4).
 */
export function DocumentoParaOSei({ permuta, aoFechar }: { permuta: Permuta; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const documento = useQuery(consultaDocumentoSei(permuta.id));
  const erro = documento.error;
  const d = documento.data;
  const previa = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<Estado>('parado');
  useEffect(() => {
    // 409: a permuta mudou de situação (outro gestor recusou ou desfez); as permutas são lidas de novo, para a situação e os botões acompanharem
    if (erro instanceof ErroApi && erro.status === 409) void queryClient.invalidateQueries({ queryKey: ['permutas'] });
  }, [erro, queryClient]);

  /** Deixa o texto da prévia selecionado, para a pessoa copiar com Ctrl+C. */
  const selecionar = () => {
    const alvo = previa.current;
    const selecao = window.getSelection();
    if (!alvo || !selecao) return;
    // o foco primeiro: em alguns navegadores focar depois desfaz a seleção
    alvo.focus();
    const faixa = window.document.createRange();
    faixa.selectNodeContents(alvo);
    selecao.removeAllRanges();
    selecao.addRange(faixa);
  };
  /** Copia o HTML e o texto puro, dentro do clique (o navegador só deixa assim). */
  const copiar = async () => {
    if (!d) return;
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('sem suporte');
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([d.html], { type: 'text/html' }), 'text/plain': new Blob([d.texto], { type: 'text/plain' }) })]);
      setEstado('copiado');
    } catch {
      selecionar();
      setEstado('falhou');
    }
  };

  const juntou = d && d.permutas.length > 1;
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto overflow-x-hidden max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none sm:max-w-3xl"
      >
        <DialogHeader>
          <DialogTitle>Documento para o SEI</DialogTitle>
          <DialogDescription>{juntou ? `Um documento só para as permutas ${d.permutas.map((p) => `nº\u00A0${p.numero}`).join(' e ')} (turnos seguidos).` : `Permuta nº\u00A0${permuta.numero}.`}</DialogDescription>
          {d?.numeroSei && <p className="text-sm text-apagado">Número SEI: {d.numeroSei}.</p>}
          {d && !d.assinado && <p className="text-sm text-apagado">{FRASE_SEM_ASSINATURA(d.autorizada, juntou)}</p>}
        </DialogHeader>
        {erro ? (
          <p role="alert" className="text-sm text-alerta">{mensagemDe(erro)}</p>
        ) : d ? (
          <div
            ref={previa}
            role="region"
            aria-label="Prévia do documento"
            tabIndex={0}
            className="max-h-[45dvh] overflow-auto rounded-md border border-linha bg-white p-5 text-black shadow-sm select-text max-sm:p-3 sm:max-h-[55dvh]"
            // o HTML é o da API, que escapa todo texto do cadastro e do motivo
            dangerouslySetInnerHTML={{ __html: d.html }}
          />
        ) : (
          <Espera linhas={6} />
        )}
        {estado === 'copiado' && <p role="status" className="flex items-center gap-1.5 text-sm text-aprovado"><Check aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />Copiado. Cole no SEI com Ctrl+V.</p>}
        {estado === 'falhou' && <p role="alert" className="text-sm text-alerta">Não deu para copiar. Selecione o texto e use Ctrl+C.</p>}
        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="discreto" className="max-sm:h-11" onClick={aoFechar}>Fechar</Button>
          <Button type="button" className="max-sm:h-11" disabled={!d} onClick={() => void copiar()}>
            <ClipboardCopy aria-hidden />
            Copiar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
