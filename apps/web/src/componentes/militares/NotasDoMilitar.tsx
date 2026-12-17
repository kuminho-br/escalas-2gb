import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MSG_SEM_PODER_NAS_ESCALAS, MSG_SEM_PODER_NO_PECULIO, type LembreteDaNota, type ModuloDaNota, type NotaDoMilitar } from 'contratos';
import { Building2, Check, Clock, Plus, StickyNote, User } from 'lucide-react';
import { useState } from 'react';
import type { Eu } from '@/api/eu';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { encerrarNota, consultaNotasDoMilitar } from '@/api/notas';
import { atualizarMissoes } from '@/api/missoes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Campo } from '@/componentes/Campo';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Textarea } from '@/componentes/ui/textarea';
import { hoje } from '@/lib/meses';
import { prazoPorExtenso } from '@/lib/missoes';
import { cn } from '@/lib/utils';
import { EscreverNota } from './EscreverNota';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const frase = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const diasAte = (dia: string, de: string) => Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
const SEM_BM = (postoGrad: string) => postoGrad.replace(/\s*BM$/i, '');

/** A folhinha de calendário do prazo (mockup aprovado, 6.130): o dia e o mês; sem prazo, o traço tracejado. Atrasada, âmbar. */
function Folha({ prazo, atrasada, encerrada }: { prazo: string | null; atrasada: boolean; encerrada: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid w-14 content-start justify-items-center self-start rounded-controle border border-encaixe border-t-[7px] border-t-tinta bg-superficie pt-0.5 pb-1.5 text-center',
        !prazo && 'border-dashed border-t-1 pt-2.5',
        atrasada && 'border-ambar border-t-ambar bg-pendencia-fundo',
        encerrada && 'border-t-encaixe opacity-75',
      )}
    >
      <b className={cn('font-cond text-bloco leading-6 font-bold', !prazo && 'text-apagado', atrasada && 'text-pendencia')}>{prazo ? Number(prazo.slice(8, 10)) : '–'}</b>
      <span className="text-apoio leading-4 text-apagado">{prazo ? MESES[Number(prazo.slice(5, 7)) - 1] : 'sem prazo'}</span>
    </span>
  );
}

/** A linha do prazo: "Prazo: sexta, 11, faltam 5 dias.", "O prazo era sexta, 4." ou "Sem prazo.". */
function linhaDoPrazo(n: NotaDoMilitar, dia: string): string {
  if (!n.prazo) return 'Sem prazo.';
  if (n.encerrada) return `Prazo: ${ddmm(n.prazo)}.`;
  const d = diasAte(n.prazo, dia);
  if (d < 0) return `O prazo era ${prazoPorExtenso(n.prazo, dia)}.`;
  return `Prazo: ${prazoPorExtenso(n.prazo, dia)}${d === 0 ? ', hoje.' : d === 1 ? ', falta 1 dia.' : `, faltam ${d} dias.`}`;
}

/** Quem a nota lembra, um a um, com a situação de cada um: a pessoa cumpriu ou não; a unidade, quantas pessoas e quantas cumpriram. */
function Lembrados({ lembretes, meuNome, dia }: { lembretes: LembreteDaNota[]; meuNome: string; dia: string }) {
  if (!lembretes.length) return <p className="text-apoio text-apagado">Só na ficha: não lembra ninguém.</p>;
  return (
    <ul aria-label="Lembra" className="flex flex-wrap gap-1.5">
      {lembretes.map((l) => {
        const feito = l.tipo === 'pessoa' ? l.cumpriu : l.cumpriram >= l.destinatarios;
        const nome = l.tipo === 'pessoa' ? (l.nome === meuNome ? 'Você' : l.nome) : l.rotulo;
        const estado =
          l.tipo === 'pessoa'
            ? l.cumpriu ? `cumpriu ${l.cumpridaEm === dia ? 'hoje' : l.cumpridaEm ? `em ${ddmm(l.cumpridaEm)}` : ''}`.trim() : 'ainda não cumpriu'
            : `${frase(l.destinatarios, 'pessoa', 'pessoas')}, ${l.cumpriram ? frase(l.cumpriram, 'cumpriu', 'cumpriram') : 'nenhuma cumpriu'}`;
        const Icone = feito ? Check : l.tipo === 'pessoa' ? User : Building2;
        return (
          <li key={l.missaoId} className={cn('inline-flex min-h-6.5 items-center gap-1.5 rounded-full border border-linha bg-superficie py-0.5 pr-2.5 pl-2 text-apoio', feito && 'border-transparent bg-aprovado-fundo text-aprovado')}>
            <Icone aria-hidden className={cn('size-3.5 shrink-0', feito ? 'text-aprovado' : 'text-apagado')} strokeWidth={2} />
            <span>
              <b className="font-semibold">{nome}</b> <small className={cn('text-apoio', feito ? 'text-aprovado' : 'text-apagado')}>{estado}</small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Uma nota: a folhinha do prazo à esquerda, o recado à direita (quem escreveu, quando, o prazo, quem lembra) e as ações de quem pode encerrar. */
function Nota({ nota: n, eu, dia, aoMudar }: { nota: NotaDoMilitar; eu: Eu; dia: string; aoMudar: () => void }) {
  const avisar = useAviso();
  const [encerrando, setEncerrando] = useState(false);
  const [como, setComo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const meuNome = `${SEM_BM(eu.militar.postoGrad)} ${eu.militar.nomeGuerra}`;
  const atrasada = !n.encerrada && n.prazo !== null && n.prazo < dia;
  const autor = n.autorId === eu.usuario.id ? 'você' : (n.autor ?? 'alguém que saiu do sistema');
  const meta = `Escrita por ${autor} ${n.modulo === 'escalas' ? 'nas Escalas' : 'no Pecúlio'} em ${ddmm(n.criadaEm)}. ${linhaDoPrazo(n, dia)}`;
  const encerrar = travar(async () => {
    setErro(null);
    try {
      await encerrarNota(n.id, { como: como.trim() || null });
      avisar({ texto: n.lembretes.length ? 'Nota encerrada. A Missão saiu de todos os lembrados.' : 'Nota encerrada.' });
      setEncerrando(false);
    } catch (e) {
      setErro(mensagemDe(e));
    }
    aoMudar();
  });
  return (
    <article
      aria-label={`Nota de ${n.autor ?? 'alguém que saiu do sistema'}`}
      data-nota={n.id}
      className={cn(
        'grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] gap-3 rounded-controle border border-linha bg-superficie py-3 pr-3.5 pl-3',
        atrasada && 'border-ambar/50 bg-pendencia-fundo/30 shadow-[inset_3px_0_0_var(--color-ambar)]',
        n.encerrada && 'bg-fechada',
      )}
    >
      <Folha prazo={n.prazo} atrasada={atrasada} encerrada={Boolean(n.encerrada)} />
      <div className="grid min-w-0 justify-items-start gap-2">
        <p className={cn('text-corpo font-medium [overflow-wrap:anywhere]', n.encerrada && 'font-normal text-apagado')}>{n.texto}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-apoio text-apagado">
          {meta}
          {atrasada && (
            <span className="inline-flex min-h-6 items-center gap-1.25 rounded-controle bg-pendencia-fundo px-2 py-0.5 font-medium text-pendencia">
              <Clock aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
              Atrasada
            </span>
          )}
        </p>
        <Lembrados lembretes={n.lembretes} meuNome={meuNome} dia={dia} />
        {n.encerrada && (
          <p className="flex items-start gap-1.5 text-apoio text-aprovado">
            <Check aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} />
            <span>Encerrada por {n.encerrada.por ?? 'alguém que saiu do sistema'} em {ddmm(n.encerrada.em)}{n.encerrada.como ? `: ${n.encerrada.como}` : '.'}</span>
          </p>
        )}
        {!n.encerrada &&
          (encerrando ? (
            <div role="group" aria-label="Encerrar a nota" className="grid w-full gap-1.5 rounded-controle bg-passa p-2.5">
              <p className="text-apoio">Encerrar esta nota? Ela vai para as encerradas, e a Missão sai de todos os lembrados.</p>
              <Campo id={`como-${n.id}`} rotulo="O que foi feito" opcional>
                <Textarea id={`como-${n.id}`} value={como} maxLength={200} rows={2} className="bg-superficie" onChange={(e) => setComo(e.target.value)} />
              </Campo>
              <div className="flex flex-wrap gap-1.5">
                <Button type="button" size="sm" className="px-2.5 text-apoio" disabled={salvando} onClick={() => void encerrar()}>Encerrar nota</Button>
                <Button type="button" variant="discreto" size="sm" className="px-2.5 text-apoio" disabled={salvando} onClick={() => setEncerrando(false)}>Voltar</Button>
              </div>
              {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}
            </div>
          ) : n.podeEncerrar ? (
            <Button type="button" variant="secundario" size="sm" className="px-2.5 text-apoio" aria-label={`Encerrar a nota: ${n.texto}`} onClick={() => setEncerrando(true)}>
              <Check aria-hidden className="size-3.5" strokeWidth={2} />
              Encerrar
            </Button>
          ) : (
            <p className="text-apoio text-apagado">{n.modulo === 'escalas' ? MSG_SEM_PODER_NAS_ESCALAS : MSG_SEM_PODER_NO_PECULIO}</p>
          ))}
      </div>
    </article>
  );
}

/**
 * O quadro de notas da ficha (mockup aprovado, 6.130, opção 2A: uma faixa no alto): as notas abertas de cada módulo numa lista só, cada uma com a folhinha do prazo; "Escrever nota" abre a janela (3B); as encerradas ficam
 * recolhidas no pé. O militar não vê as notas sobre ele: com 403 da API, o quadro nem aparece.
 */
export function NotasDoMilitar({ militarId, nomeDoMilitar, modulo, eu }: { militarId: string; nomeDoMilitar: string; /** o módulo em que a ficha foi aberta: a nota nova é escrita nele */ modulo: ModuloDaNota; eu: Eu }) {
  const queryClient = useQueryClient();
  const notas = useQuery(consultaNotasDoMilitar(militarId));
  const [escrevendo, setEscrevendo] = useState(false);
  const dia = hoje();
  if (notas.error instanceof ErroApi && notas.error.status === 403) return null;
  if (notas.isPending) return null;
  // as notas são um apoio: se não carregam, a ficha segue, e o quadro diz que não deu
  if (notas.error) return <p className="text-apoio text-apagado">Não deu para carregar as notas. Recarregue a página.</p>;
  const abertas = notas.data.filter((n) => !n.encerrada);
  const encerradas = notas.data.filter((n) => n.encerrada);
  const aoMudar = () => {
    void queryClient.invalidateQueries({ queryKey: ['notas-do-militar', militarId] });
    // a bolinha da Grade e das listas (6.237) acompanha a nota escrita ou encerrada, sem recarregar a página
    void queryClient.invalidateQueries({ queryKey: ['notas-marcas'] });
    void atualizarMissoes(queryClient);
  };
  return (
    <section
      id="pf-sec-notas"
      aria-label="Notas"
      className={cn('grid min-w-0 scroll-mt-3 gap-3 rounded-superficie border border-linha bg-superficie px-4 pt-3.5 pb-4 shadow-[inset_0_4px_0_var(--color-tinta)]', abertas.length === 0 && 'gap-1.5 pt-2.5 pb-3')}
    >
      <header className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="mr-auto flex items-center gap-2 font-cond text-bloco font-semibold">
          <StickyNote aria-hidden className="size-4.5 text-apagado" strokeWidth={2} />
          Notas
          {abertas.length > 0 && <span className="inline-grid h-5.5 min-w-5.5 place-items-center rounded-full bg-tinta px-1.5 font-sans text-apoio leading-none font-semibold text-superficie">{abertas.length}</span>}
        </h3>
        <Button type="button" variant="secundario" size="sm" className="px-2.5 text-apoio" onClick={() => setEscrevendo(true)}>
          <Plus aria-hidden className="size-3.5" strokeWidth={2} />
          Escrever nota
        </Button>
      </header>
      {abertas.length > 0 ? (
        <div className="grid items-start gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
          {abertas.map((n) => <Nota key={n.id} nota={n} eu={eu} dia={dia} aoMudar={aoMudar} />)}
        </div>
      ) : (
        <p className="text-apoio text-apagado">Nenhuma nota aberta. Escreva uma quando houver algo a cobrar ou a lembrar sobre este militar.</p>
      )}
      {encerradas.length > 0 && (
        <details className="border-t border-dashed border-linha pt-2.5">
          <summary className="inline-flex min-h-8 cursor-pointer items-center text-apoio font-medium text-apagado hover:text-tinta">Notas encerradas ({encerradas.length})</summary>
          <div className="mt-2 grid items-start gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
            {encerradas.map((n) => <Nota key={n.id} nota={n} eu={eu} dia={dia} aoMudar={aoMudar} />)}
          </div>
        </details>
      )}
      {escrevendo && <EscreverNota militarId={militarId} nomeDoMilitar={nomeDoMilitar} modulo={modulo} aoFechar={() => setEscrevendo(false)} aoGravar={aoMudar} />}
    </section>
  );
}
