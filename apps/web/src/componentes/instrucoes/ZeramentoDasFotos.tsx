import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { apagarFotosDoMes, consultaFotosDaUnidade } from '@/api/instrucoes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { nomeDoMes } from '@/lib/instrucoes';

/** O zeramento das fotos (6.204, decisão 16; 6.270): o auxiliar administrativo (e acima) e a SICT apagam as de um mês da unidade (e das de baixo). Sem foto nenhuma, ou para quem a API recusa, o quadro não aparece. */
export function ZeramentoDasFotos({ unidadeId, sigla }: { unidadeId: string; sigla: string }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const meses = useQuery(consultaFotosDaUnidade(unidadeId)).data?.meses ?? [];
  const [mes, setMes] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  if (!meses.length) return null;

  const apagar = travar(async () => {
    if (!mes) return;
    setErro(null);
    try {
      const { apagadas } = await apagarFotosDoMes(queryClient, unidadeId, mes);
      avisar({ texto: `${apagadas} ${apagadas === 1 ? 'foto apagada' : 'fotos apagadas'}.` });
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
    setMes(null);
  });

  return (
    <section aria-labelledby="cron-fotos" className="grid max-w-xl gap-2 rounded-xl border border-linha bg-superficie p-4">
      <h2 id="cron-fotos" className="font-cond text-nome font-semibold">Fotos guardadas</h2>
      <ul className="grid gap-2">
        {meses.map((m) => (
          <li key={m.mes} className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-block text-corpo first-letter:uppercase">{nomeDoMes(m.mes)}: {m.fotos} {m.fotos === 1 ? 'foto' : 'fotos'}</span>
            <Button type="button" variant="secundario" size="sm" className="max-sm:min-h-11" onClick={() => setMes(m.mes)}>Apagar as fotos de {nomeDoMes(m.mes)}</Button>
          </li>
        ))}
      </ul>
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
      {mes && (
        <Dialog open onOpenChange={(aberto) => { if (!aberto) setMes(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Apagar as fotos de {nomeDoMes(mes)} da {sigla}?</DialogTitle>
              <DialogDescription>Os registros continuam valendo. As fotos não voltam.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="discreto" onClick={() => setMes(null)}>Cancelar</Button>
              <Button type="button" variant="perigoso" disabled={salvando} onClick={() => void apagar()}>Apagar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
