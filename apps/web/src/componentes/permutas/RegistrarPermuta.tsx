import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { BlocoDaGrade, LinhaDaGrade, NovaPermuta } from 'contratos';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { conferirPermuta, registrarPermuta } from '@/api/permutas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Label } from '@/componentes/ui/label';
import { Textarea } from '@/componentes/ui/textarea';
import { mesPorExtenso } from 'contratos';

const DIA_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const hora = (h: string) => `${h.slice(0, 2)}h${h.slice(3) === '00' ? '' : h.slice(3)}`;
const nomeDe = (l: LinhaDaGrade) => `${l.posto} ${l.nomeGuerra}`;

type Servico = { alocacaoId: string; data: string; texto: string };

/** Os serviços que o militar pode deixar: os do mês que ainda não estão numa permuta (o do expediente sem escala a API recusa). */
function servicosDe(l: LinhaDaGrade): Servico[] {
  return Object.entries(l.dias)
    .flatMap(([data, blocos]) => blocos.filter((b: BlocoDaGrade) => !b.permuta).map((b) => ({ b, data })))
    .sort((x, y) => x.data.localeCompare(y.data) || x.b.inicio.localeCompare(y.b.inicio))
    .map(({ b, data }) => {
      const [a, m, d] = data.split('-').map(Number) as [number, number, number];
      return { alocacaoId: b.alocacaoId, data, texto: `${DIA_DA_SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]} ${d}, ${hora(b.inicio)}–${hora(b.fim)} · ${b.servico.nome} ${b.letra}` };
    });
}

/**
 * "Registrar permuta" (6.85): pede os dois militares e o serviço que cada um deixa; embaixo mostra quem assume o quê e a conferência das regras (a cada mudança), e o motivo obrigatório.
 * Os botões são os do papel: o gestor vê "Registrar e autorizar" e "Só registrar"; o escalante, "Registrar e enviar ao gestor". Uma recusa na conferência desabilita os botões e a frase aparece.
 */
export function RegistrarPermuta({ mes, linhas, gestor, aoFechar }: { mes: string; linhas: LinhaDaGrade[]; gestor: boolean; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  // um militar com dois períodos no mês tem duas linhas na Grade: aqui é um só, com os serviços dos dois
  const porMilitar = new Map<string, LinhaDaGrade>();
  for (const l of linhas) {
    const antes = porMilitar.get(l.militarId);
    porMilitar.set(l.militarId, antes ? { ...antes, dias: Object.fromEntries([...new Set([...Object.keys(antes.dias), ...Object.keys(l.dias)])].map((d) => [d, [...(antes.dias[d] ?? []), ...(l.dias[d] ?? [])]])) } : l);
  }
  const ordenadas = [...porMilitar.values()].sort((a, b) => nomeDe(a).localeCompare(nomeDe(b), 'pt-BR'));
  const [lado, setLado] = useState<[{ militarId: string; alocacaoId: string }, { militarId: string; alocacaoId: string }]>([{ militarId: '', alocacaoId: '' }, { militarId: '', alocacaoId: '' }]);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const linhaDe = (id: string) => ordenadas.find((l) => l.militarId === id);
  const escolher = (k: 0 | 1, parte: Partial<(typeof lado)[0]>) => setLado((antes) => antes.map((x, i) => (i === k ? { ...x, ...parte } : x)) as typeof lado);
  const pronto = lado[0].alocacaoId !== '' && lado[1].alocacaoId !== '';
  // a conferência a cada mudança dos dois serviços; nunca grava
  const conferencia = useQuery({ queryKey: ['permutas', 'conferir', lado[0].alocacaoId, lado[1].alocacaoId], queryFn: () => conferirPermuta(lado[0].alocacaoId, lado[1].alocacaoId), enabled: pronto, gcTime: 0, staleTime: 0, retry: false });
  const c = conferencia.data;
  const podeGravar = pronto && !!c?.pode && motivo.trim().length >= 3 && !salvando;

  const gravar = travar(async (comoGestor: NovaPermuta['comoGestor']) => {
    setErro(null);
    try {
      const p = await registrarPermuta(queryClient, { alocacaoA: lado[0].alocacaoId, alocacaoB: lado[1].alocacaoId, motivo: motivo.trim(), ...(comoGestor ? { comoGestor } : {}) });
      avisar({ texto: p.situacao === 'autorizada' ? `Permuta nº ${p.numero} autorizada.` : `Permuta nº ${p.numero} registrada.` });
      aoFechar();
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });

  const seletor = (k: 0 | 1, rotulo: string) => {
    const l = linhaDe(lado[k].militarId);
    const servicos = l ? servicosDe(l) : [];
    // o outro lado não repete o militar
    const outro = lado[k === 0 ? 1 : 0].militarId;
    return (
      <div className="grid gap-2">
        <span className="text-sm font-medium text-apagado">{rotulo}</span>
        <Selecao aria-label={rotulo} value={lado[k].militarId} onChange={(e) => escolher(k, { militarId: e.target.value, alocacaoId: '' })}>
          <option value="">Escolha o militar</option>
          {ordenadas.filter((x) => x.militarId !== outro).map((x) => <option key={x.militarId} value={x.militarId}>{nomeDe(x)}</option>)}
        </Selecao>
        <Selecao aria-label={`Serviço que ${k === 0 ? 'o primeiro' : 'o segundo'} deixa`} value={lado[k].alocacaoId} disabled={!l} onChange={(e) => escolher(k, { alocacaoId: e.target.value })}>
          <option value="">{l ? (servicos.length ? 'Serviço que ele deixa' : 'Sem serviço neste mês') : 'Escolha o militar antes'}</option>
          {servicos.map((s) => <option key={s.alocacaoId} value={s.alocacaoId}>Deixa: {s.texto}</option>)}
        </Selecao>
      </div>
    );
  };
  const a = linhaDe(lado[0].militarId);
  const b = linhaDe(lado[1].militarId);
  const sa = a && servicosDe(a).find((s) => s.alocacaoId === lado[0].alocacaoId);
  const sb = b && servicosDe(b).find((s) => s.alocacaoId === lado[1].alocacaoId);

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto overflow-x-hidden max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Registrar permuta</DialogTitle>
          <DialogDescription>{mesPorExtenso(mes)}. Os dois serviços trocam de dono.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {seletor(0, 'Primeiro militar')}
          {seletor(1, 'Segundo militar')}
        </div>
        {pronto && a && b && sa && sb && (
          <p className="text-corpo">
            {nomeDe(a)} assume <b>{sb.texto.split(' · ')[0]}</b>. {nomeDe(b)} assume <b>{sa.texto.split(' · ')[0]}</b>.
          </p>
        )}
        {pronto && (
          <ul aria-label="Conferência" className="grid gap-1.5 text-sm">
            {conferencia.isPending && <li className="text-apagado">Conferindo…</li>}
            {conferencia.error && <li role="alert" className="text-alerta">{mensagemDe(conferencia.error)}</li>}
            {c?.pode && (
              <li className="flex items-start gap-2"><CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-tinta" strokeWidth={1.75} />{c.resumo}</li>
            )}
            {c?.pode && c.avisos.map((av) => (
              <li key={av} className="flex items-start gap-2 text-pendencia"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />{av}</li>
            ))}
            {c && !c.pode && <li role="alert" className="flex items-start gap-2 text-alerta"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />{c.recusa}</li>}
          </ul>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor="motivo-da-permuta">Motivo (obrigatório)</Label>
          <Textarea id="motivo-da-permuta" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} placeholder="Ex.: consulta médica, curso, compromisso de família." />
        </div>
        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="discreto" onClick={aoFechar}>Cancelar</Button>
          {gestor ? (
            <>
              <Button type="button" variant="secundario" disabled={!podeGravar} onClick={() => void gravar('so-registrar')}>Só registrar</Button>
              <Button type="button" disabled={!podeGravar} onClick={() => void gravar('autorizar')}>Registrar e autorizar</Button>
            </>
          ) : (
            <Button type="button" disabled={!podeGravar} onClick={() => void gravar(undefined)}>Registrar e enviar ao gestor</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
