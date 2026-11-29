import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { MeuServico } from 'contratos';
import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaOpcoesDoPedido, pedirPermuta } from '@/api/permutas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Label } from '@/componentes/ui/label';
import { Textarea } from '@/componentes/ui/textarea';
import { cn } from '@/lib/utils';
import { diaCurto, diaPorExtenso, horarioCurto } from './situacao';

const PASSOS = ['Seu serviço', 'Colega', 'Motivo'];

/**
 * "Pedir permuta" (6.86): o militar escolhe o colega e um serviço dele que pode trocar com o seu, e escreve o motivo. As opções vêm da API já conferidas: só aparece o que pode trocar (os parâmetros da
 * unidade, quem já está noutra permuta e as regras de alocação). Com o aceite ligado o pedido espera o colega; sem ele, vai ao gestor.
 */
export function PedirPermuta({ servico, aoFechar }: { servico: MeuServico; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const [colegaId, setColegaId] = useState('');
  const [escolhida, setEscolhida] = useState('');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const colegas = useQuery(consultaOpcoesDoPedido(servico.alocacaoId, null));
  const doColega = useQuery({ ...consultaOpcoesDoPedido(servico.alocacaoId, colegaId), enabled: colegaId !== '' });
  const colega = colegas.data?.colegas.find((c) => c.militarId === colegaId);
  const servicos = doColega.data?.servicos ?? [];
  const pronto = escolhida !== '' && motivo.trim().length >= 3 && !salvando;
  // em que passo a pessoa está: o serviço dela já veio escolhido; falta o colega, depois o motivo
  const passo = !colegaId || !escolhida ? 1 : 2;

  const escolherColega = (id: string) => {
    setColegaId(id);
    setEscolhida('');
    setErro(null);
  };
  const enviar = travar(async () => {
    setErro(null);
    try {
      await pedirPermuta(queryClient, { minhaAlocacao: servico.alocacaoId, alocacaoDoColega: escolhida, motivo: motivo.trim() });
      avisar({ texto: `Pedido enviado a ${colega?.nome ?? 'seu colega'}.` });
      aoFechar();
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto overflow-x-hidden max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Pedir permuta</DialogTitle>
          <DialogDescription>
            Você deixa: {diaPorExtenso(servico.data)}, {horarioCurto(servico.inicio, servico.fim)} ({servico.servico})
          </DialogDescription>
        </DialogHeader>

        <ol aria-label="Passos do pedido" className="flex flex-wrap gap-x-4 gap-y-1 text-apoio">
          {PASSOS.map((nome, i) => {
            const feito = i < passo;
            const atual = i === passo;
            return (
              <li key={nome} aria-current={atual ? 'step' : undefined} className={cn('flex items-center gap-1.5', feito ? 'text-tinta' : atual ? 'font-medium text-tinta' : 'text-apagado')}>
                <span aria-hidden className={cn('grid size-5 place-items-center rounded-full border text-apoio leading-none', feito ? 'border-tinta bg-tinta text-superficie' : atual ? 'border-tinta' : 'border-linha')}>{i + 1}</span>
                {nome}
              </li>
            );
          })}
        </ol>

        <div className="grid gap-1.5">
          {colegas.data && colegas.data.colegas.length > 0 ? <Label htmlFor="pedido-colega">Colega</Label> : <span className="text-sm leading-none font-medium">Colega</span>}
          {colegas.isPending && <p className="text-apagado">Procurando quem pode trocar…</p>}
          {colegas.error && <p role="alert" className="text-alerta">{mensagemDe(colegas.error)}</p>}
          {colegas.data && colegas.data.colegas.length === 0 && <p className="text-apagado">Ninguém tem, neste mês, um serviço que possa trocar com este.</p>}
          {colegas.data && colegas.data.colegas.length > 0 && (
            <Selecao id="pedido-colega" value={colegaId} onChange={(e) => escolherColega(e.target.value)}>
              <option value="">Escolha o colega</option>
              {colegas.data.colegas.map((c) => <option key={c.militarId} value={c.militarId}>{c.nome}</option>)}
            </Selecao>
          )}
        </div>

        {colegaId && (
          <div className="grid gap-2">
            <span className="text-corpo text-apagado">Serviços dele que podem trocar com o seu:</span>
            {doColega.isPending && <p className="text-apagado">Conferindo…</p>}
            {doColega.error && <p role="alert" className="text-alerta">{mensagemDe(doColega.error)}</p>}
            {doColega.data && servicos.length === 0 && <p className="text-apagado">Nenhum serviço de {colega?.nome ?? 'este colega'} pode trocar com o seu.</p>}
            {servicos.length > 0 && (
              <ul aria-label="Serviços dele que podem trocar" className="grid gap-2">
                {servicos.map((s) => {
                  const marcado = s.alocacaoId === escolhida;
                  return (
                    <li key={s.alocacaoId}>
                      <button
                        type="button"
                        aria-pressed={marcado}
                        onClick={() => setEscolhida(marcado ? '' : s.alocacaoId)}
                        className={cn('flex min-h-11 w-full items-center gap-3 rounded-controle border px-3 py-2 text-left transition-colors', marcado ? 'border-tinta bg-passa' : 'border-encaixe hover:border-tinta')}
                      >
                        <span className="grid w-12 shrink-0 text-center leading-tight">
                          <b className="font-cond text-xl">{Number(s.data.slice(8))}</b>
                          <small className="text-apoio text-apagado">{diaCurto(s.data).split(' ')[0]}</small>
                        </span>
                        <span className="grid min-w-0 flex-1 text-corpo">
                          <span>{s.servico}, {horarioCurto(s.inicio, s.fim)}</span>
                          {s.vaga && <small className="text-apoio text-apagado">{s.vaga}</small>}
                        </span>
                        <span className="rounded-full border border-linha px-2 text-apoio text-apagado"><span className="sr-only">Turno </span>{s.letra}</span>
                      </button>
                      {marcado && s.avisos.length > 0 && (
                        <ul aria-label="Avisos" className="mt-1.5 grid gap-1">
                          {s.avisos.map((a) => (
                            <li key={a} className="flex items-start gap-2 rounded-md bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">
                              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
                              <span>{a}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        <div className="grid gap-1.5">
          <Label htmlFor="pedido-motivo">Motivo (obrigatório)</Label>
          <Textarea id="pedido-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} placeholder="Ex.: consulta médica, curso, compromisso de família." />
        </div>

        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="discreto" className="max-sm:min-h-11" onClick={aoFechar}>Cancelar</Button>
          <Button type="button" className="max-sm:min-h-11" disabled={!pronto} onClick={() => void enviar()}>{colega ? `Enviar pedido a ${colega.nome}` : 'Enviar pedido'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
