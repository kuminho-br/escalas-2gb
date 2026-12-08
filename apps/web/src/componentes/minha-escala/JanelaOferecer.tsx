import { useQueryClient } from '@tanstack/react-query';
import type { OfertaNoMural, ServicoDoMilitar } from 'contratos';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { responderOferta } from '@/api/permutas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Opcoes, quando } from './Pecas';
import { JANELA } from './janela';

/** Responder a uma oferta do mural (6.140.2): o militar escolhe qual serviço dele deixa no lugar. Não pede motivo: vale o de quem publicou. */
export function JanelaOferecer({ oferta, aoFechar, aoOferecer }: { oferta: OfertaNoMural; aoFechar: () => void; aoOferecer: (meu: ServicoDoMilitar) => void }) {
  const queryClient = useQueryClient();
  const { salvando, travar } = useTrava();
  const [escolhida, setEscolhida] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const marcada = oferta.meus.find((s) => s.alocacaoId === escolhida);
  const nome = oferta.de.nome;

  const enviar = travar(async () => {
    setErro(null);
    try {
      await responderOferta(queryClient, oferta.id, escolhida);
      setEnviado(true);
      aoOferecer(marcada!);
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className={JANELA} {...(enviado ? { 'aria-describedby': undefined } : {})}>
        <DialogHeader className="text-left">
          <DialogTitle>{`Oferecer um serviço a ${nome}`}</DialogTitle>
          {!enviado && <DialogDescription>{`Ele deixa ${quando(oferta.servico)}${oferta.servico.vaga ? ` (${oferta.servico.vaga})` : ''}. Escolha qual serviço seu você deixa no lugar.`}</DialogDescription>}
        </DialogHeader>
        {enviado ? (
          <>
            <div className="me-ok" role="status">
              <span className="selo" aria-hidden>
                <Check />
              </span>
              <b>{`Oferta enviada a ${nome}`}</b>
              <p>Ele escolhe entre as respostas que receber. Se escolher a sua, o pedido vai direto ao gestor, sem outro aceite.</p>
            </div>
            <div className="pe">
              <Button type="button" className="max-sm:h-11" autoFocus onClick={aoFechar}>Fechar</Button>
            </div>
          </>
        ) : (
          <>
            <Opcoes nome="Seus serviços que podem trocar" servicos={oferta.meus.map((s) => ({ ...s, quem: 'Você' }))} escolhida={escolhida} aoEscolher={setEscolhida} />
            <p className="me-nota">{`O motivo é o de ${nome}: "${oferta.motivo}"`}</p>
            {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
            <div className="pe">
              <Button type="button" variant="discreto" className="max-sm:h-11" onClick={aoFechar}>Cancelar</Button>
              <Button type="button" className="max-sm:h-11" disabled={!marcada || salvando} ocupado={salvando ? 'Enviando…' : undefined} onClick={() => void enviar()}>Oferecer</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
