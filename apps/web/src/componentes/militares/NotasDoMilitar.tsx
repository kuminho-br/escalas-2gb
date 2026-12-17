import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LembreteDaNota, ModuloDaNota, NotaDoMilitar } from 'contratos';
import { Building2, Check, ChevronDown, Plus, StickyNote, User } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';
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
import { cn } from '@/lib/utils';
import { EscreverNota } from './EscreverNota';

const frase = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const diasAte = (dia: string, de: string) => Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
const SEM_BM = (postoGrad: string) => postoGrad.replace(/\s*BM$/i, '');

/** O prazo em texto (6.248, prancha): "sem prazo", "prazo 20/12, faltam 3 dias" ("hoje", "amanhã") ou "prazo venceu em 15/12" (no tom de pendência). A folhinha do calendário saiu. */
function Prazo({ prazo, dia }: { prazo: string | null; dia: string }) {
  if (!prazo) return <span>sem prazo</span>;
  const d = diasAte(prazo, dia);
  if (d < 0) return <span className="font-semibold text-pendencia">{`prazo venceu em ${ddmm(prazo)}`}</span>;
  return <span>{`prazo ${ddmm(prazo)}${d === 0 ? ', hoje' : d === 1 ? ', amanhã' : `, faltam ${d} dias`}`}</span>;
}

/** O lembrete conta pessoas: a pessoa lembrada conta 1, e a unidade conta as pessoas dela. */
const contagem = (lembretes: LembreteDaNota[]) =>
  lembretes.reduce((c, l) => (l.tipo === 'pessoa' ? { tot: c.tot + 1, ok: c.ok + (l.cumpriu ? 1 : 0) } : { tot: c.tot + l.destinatarios, ok: c.ok + l.cumpriram }), { tot: 0, ok: 0 });

/** Quem a nota lembra, uma pessoa por linha (ao tocar no lembrete): a pessoa cumpriu ou não; a unidade, quantas pessoas e quantas cumpriram. */
function Pessoas({ lembretes, meuNome }: { lembretes: LembreteDaNota[]; meuNome: string }) {
  return (
    <ul aria-label="Lembra" className="col-span-full mt-1 grid rounded-controle bg-passa px-2.5 py-1">
      {lembretes.map((l) => {
        const feito = l.tipo === 'pessoa' ? l.cumpriu : l.cumpriram >= l.destinatarios;
        const nome = l.tipo === 'pessoa' ? (l.nome === meuNome ? 'Você' : l.nome) : l.rotulo;
        const estado = l.tipo === 'pessoa' ? (l.cumpriu ? `cumpriu${l.cumpridaEm ? ` em ${ddmm(l.cumpridaEm)}` : ''}` : 'não cumpriu') : `${frase(l.destinatarios, 'pessoa', 'pessoas')}, ${l.cumpriram ? frase(l.cumpriram, 'cumpriu', 'cumpriram') : 'nenhuma cumpriu'}`;
        const Icone = feito ? Check : l.tipo === 'pessoa' ? User : Building2;
        return (
          <li key={l.missaoId} className="grid min-h-[30px] grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-2 border-t border-linha text-apoio first:border-t-0">
            <Icone aria-hidden className={cn('size-3.5', feito ? 'text-aprovado' : 'text-apagado')} strokeWidth={2} />
            <span><b className="font-semibold">{nome}</b></span>
            <em className={cn('not-italic', feito ? 'text-aprovado' : 'text-apagado')}>{estado}</em>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Uma nota em duas linhas (6.248, prancha): na primeira, o texto e o "Encerrar" pequeno à direita; na segunda, em cinza, o selo do Pecúlio (se for dele), quem escreveu e quando, o prazo, o lembrete
 * ("Lembrete: 0 de 6 cumpriram", que abre a lista de pessoas ao tocar) e, para quem não encerra, quem encerra. O encerrar continua na própria nota, com "O que foi feito" opcional.
 */
function Nota({ nota: n, eu, dia, aoMudar }: { nota: NotaDoMilitar; eu: Eu; dia: string; aoMudar: () => void }) {
  const avisar = useAviso();
  const [encerrando, setEncerrando] = useState(false);
  const [lista, setLista] = useState(false);
  const [como, setComo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const meuNome = `${SEM_BM(eu.militar.postoGrad)} ${eu.militar.nomeGuerra}`;
  const autor = n.autorId === eu.usuario.id ? 'você' : (n.autor ?? 'alguém que saiu do sistema');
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
  if (n.encerrada) {
    return (
      <article aria-label={`Nota de ${n.autor ?? 'alguém que saiu do sistema'}`} data-nota={n.id} className="grid gap-[3px] border-t border-linha py-2.5">
        <p className="leading-[21px] font-normal text-apagado [overflow-wrap:anywhere]">{n.texto}</p>
        <p className="flex items-start gap-1.5 text-apoio leading-[19px] text-aprovado">
          <Check aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} />
          <span>Encerrada por {n.encerrada.por ?? 'alguém que saiu do sistema'} em {ddmm(n.encerrada.em)}{n.encerrada.como ? `: ${n.encerrada.como}` : '.'}</span>
        </p>
      </article>
    );
  }
  const c = contagem(n.lembretes);
  const todos = c.tot > 0 && c.ok === c.tot;
  const doPeculio = n.modulo === 'peculio';
  const partes: ReactNode[] = [
    <span key="quem">
      {doPeculio && <span className="mr-1 rounded-xs bg-passa px-[5px] font-medium text-tinta">Pecúlio</span>}
      {autor}, {ddmm(n.criadaEm)}
    </span>,
    <Prazo key="prazo" prazo={n.prazo} dia={dia} />,
  ];
  if (c.tot > 0) {
    partes.push(
      <span key="lembrete">
        <button
          type="button"
          aria-expanded={lista}
          onClick={() => setLista((x) => !x)}
          className={cn('inline-flex cursor-pointer items-center gap-[3px] font-medium text-tinta underline decoration-encaixe underline-offset-[3px]', todos && 'text-aprovado decoration-current')}
        >
          {`Lembrete: ${c.ok} de ${c.tot} ${c.ok === 1 ? 'cumpriu' : 'cumpriram'}`}
          <ChevronDown aria-hidden className={cn('size-[13px] transition-transform motion-reduce:transition-none', lista && 'rotate-180')} strokeWidth={2.2} />
        </button>
      </span>,
    );
  }
  if (!n.podeEncerrar) partes.push(<span key="poder">{doPeculio ? 'só quem cuida do Pecúlio encerra' : 'só quem escala o militar encerra'}</span>);
  return (
    <article aria-label={`Nota de ${n.autor ?? 'alguém que saiu do sistema'}`} data-nota={n.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 gap-y-[3px] border-t border-linha py-2.5">
      <p className="col-start-1 leading-[21px] font-medium [overflow-wrap:anywhere]">{n.texto}</p>
      {n.podeEncerrar && !encerrando && (
        <Button type="button" variant="discreto" size="sm" className="col-start-2 row-start-1 -mt-1 self-start px-2.5 text-apoio text-apagado" aria-label={`Encerrar a nota: ${n.texto}`} onClick={() => setEncerrando(true)}>
          <Check aria-hidden className="size-3.5" strokeWidth={2} />
          Encerrar
        </Button>
      )}
      <p className="col-span-full flex flex-wrap items-center text-apoio leading-[19px] text-apagado [&>span]:whitespace-nowrap">
        {partes.map((p, i) => (
          <Fragment key={i}>
            {i > 0 && <span aria-hidden className="mx-[7px] text-encaixe">·</span>}
            {p}
          </Fragment>
        ))}
      </p>
      {lista && <Pessoas lembretes={n.lembretes} meuNome={meuNome} />}
      {encerrando && (
        <div role="group" aria-label="Encerrar a nota" className="col-span-full mt-1.5 grid gap-2 rounded-controle bg-passa p-2.5">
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
      )}
    </article>
  );
}

/**
 * O quadro de notas da ficha (6.130, prancha da 6.248): uma faixa no alto com as notas abertas de cada módulo numa lista só, cada uma em duas linhas; "Escrever nota" abre a janela (3B); as encerradas ficam
 * recolhidas no pé. O militar não vê as notas sobre ele: com 403 da API, o quadro nem aparece. A nota do Pecúlio fica aqui com o selo "Pecúlio" (só a das Escalas dá a marca na Grade e nas listas).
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
    // a etiqueta da Grade e das listas (6.237, 6.248) acompanha a nota escrita ou encerrada, sem recarregar a página
    void queryClient.invalidateQueries({ queryKey: ['notas-marcas'] });
    void atualizarMissoes(queryClient);
  };
  return (
    <section
      id="pf-sec-notas"
      aria-label="Notas"
      className="grid min-w-0 scroll-mt-3 gap-1 rounded-superficie border border-linha bg-superficie px-3.5 pt-3 pb-1.5 shadow-[inset_0_4px_0_var(--color-tinta)]"
    >
      <header className="flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-2">
        <h3 className="mr-auto flex items-center gap-2 font-cond text-bloco leading-none font-semibold">
          <StickyNote aria-hidden className="size-[18px] text-apagado" strokeWidth={2} />
          Notas
          {abertas.length > 0 && <span className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-full bg-tinta px-1.5 font-sans text-apoio leading-none font-semibold text-superficie">{abertas.length}</span>}
        </h3>
        <Button type="button" variant="secundario" size="sm" className="px-2.5 text-apoio" onClick={() => setEscrevendo(true)}>
          <Plus aria-hidden className="size-3.5" strokeWidth={2} />
          Escrever nota
        </Button>
      </header>
      {abertas.length > 0 ? (
        abertas.map((n) => <Nota key={n.id} nota={n} eu={eu} dia={dia} aoMudar={aoMudar} />)
      ) : (
        <p className="pb-2 text-apoio text-apagado">Nenhuma nota aberta. Escreva uma quando houver algo a cobrar ou a lembrar sobre este militar.</p>
      )}
      {encerradas.length > 0 && (
        <details className="border-t border-dashed border-linha pt-2 pb-1">
          <summary className="inline-flex min-h-[30px] cursor-pointer items-center text-apoio font-medium text-apagado hover:text-tinta">Notas encerradas ({encerradas.length})</summary>
          {encerradas.map((n) => <Nota key={n.id} nota={n} eu={eu} dia={dia} aoMudar={aoMudar} />)}
        </details>
      )}
      {escrevendo && <EscreverNota militarId={militarId} nomeDoMilitar={nomeDoMilitar} modulo={modulo} aoFechar={() => setEscrevendo(false)} aoGravar={aoMudar} />}
    </section>
  );
}
