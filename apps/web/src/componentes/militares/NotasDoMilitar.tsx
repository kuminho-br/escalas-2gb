import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LembreteDaNota, ModuloDaNota, NotaDoMilitar } from 'contratos';
import { Bell, Building2, Check, Info, Plus, StickyNote, User, X } from 'lucide-react';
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

/** Quem a nota lembra, uma pessoa por linha (ao tocar no sino): a pessoa cumpriu ou não; a unidade, quantas pessoas e quantas cumpriram. */
function Pessoas({ lembretes, meuNome }: { lembretes: LembreteDaNota[]; meuNome: string }) {
  return (
    <ul aria-label="Lembra" className="col-span-full mt-2 grid rounded-controle bg-passa px-2 py-0.5">
      {lembretes.map((l) => {
        const feito = l.tipo === 'pessoa' ? l.cumpriu : l.cumpriram >= l.destinatarios;
        const nome = l.tipo === 'pessoa' ? (l.nome === meuNome ? 'Você' : l.nome) : l.rotulo;
        const estado = l.tipo === 'pessoa' ? (l.cumpriu ? `cumpriu${l.cumpridaEm ? ` em ${ddmm(l.cumpridaEm)}` : ''}` : 'não cumpriu') : `${frase(l.destinatarios, 'pessoa', 'pessoas')}, ${l.cumpriram ? frase(l.cumpriram, 'cumpriu', 'cumpriram') : 'nenhuma cumpriu'}`;
        const Icone = feito ? Check : l.tipo === 'pessoa' ? User : Building2;
        return (
          <li key={l.missaoId} className="grid grid-cols-[16px_minmax(0,1fr)] items-start gap-2 border-t border-linha py-[5px] text-apoio first:border-t-0">
            <Icone aria-hidden className={cn('mt-0.5 size-3.5', feito ? 'text-aprovado' : 'text-apagado')} strokeWidth={2} />
            <span className="grid">
              <b className="font-semibold">{nome}</b>
              <em className={cn('leading-4 not-italic', feito ? 'text-aprovado' : 'text-apagado')}>{estado}</em>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Uma nota encerrada (no pé do quadro, recolhida): o texto em cinza e quem encerrou, quando e o que foi feito. */
function Encerrada({ nota: n }: { nota: NotaDoMilitar & { encerrada: NonNullable<NotaDoMilitar['encerrada']> } }) {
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

/**
 * Uma nota aberta num quadrado (item 228, prancha): à vista só o texto (até 4 linhas, com reticências) e, no pé, os avisos que pedem atenção (o prazo vencido, em tom de pendência, e o sino do lembrete com a
 * conta, "0 de 6") e o "Encerrar", à direita. Quem escreveu, quando e o prazo ficam atrás do botão i, no canto de cima (na nota do Pecúlio, também quem encerra). O sino abre a lista de pessoas e o quadrado
 * passa a ocupar dois lugares; o "Encerrar" abre o "O que foi feito" e o quadrado ocupa a largura toda.
 */
function Quadrado({ nota: n, eu, dia, aoMudar }: { nota: NotaDoMilitar; eu: Eu; dia: string; aoMudar: () => void }) {
  const avisar = useAviso();
  const [encerrando, setEncerrando] = useState(false);
  const [lista, setLista] = useState(false);
  const [info, setInfo] = useState(false);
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
  const c = contagem(n.lembretes);
  const todos = c.tot > 0 && c.ok === c.tot;
  const doPeculio = n.modulo === 'peculio';
  const vencido = n.prazo !== null && diasAte(n.prazo, dia) < 0;
  return (
    <article
      aria-label={`Nota de ${n.autor ?? 'alguém que saiu do sistema'}`}
      data-nota={n.id}
      className={cn(
        // o bilhete: o canto dobrado, discreto
        'relative flex min-h-32 min-w-0 flex-col rounded-controle border border-linha bg-superficie py-2.5 pr-2.5 pl-3 text-left after:pointer-events-none after:absolute after:-right-px after:-bottom-px after:size-3 after:rounded-tl-xs after:bg-[linear-gradient(135deg,var(--color-linha)_50%,var(--color-superficie)_50%)] after:content-[""]',
        encerrando && 'col-span-full min-h-0',
        lista && !encerrando && 'col-span-2',
      )}
    >
      {doPeculio && <span className="mb-1.5 -mt-0.5 self-start rounded-xs bg-passa px-1.5 text-apoio leading-4 font-medium text-tinta">Pecúlio</span>}
      {!encerrando && (
        <button
          type="button"
          aria-expanded={info}
          aria-label={info ? 'Esconder os detalhes da nota' : 'Detalhes da nota'}
          title={info ? 'Esconder os detalhes' : 'Quem escreveu, quando e o prazo'}
          onClick={() => setInfo((x) => !x)}
          className="absolute top-[5px] right-[5px] grid size-7 cursor-pointer place-items-center rounded-full text-apagado hover:bg-passa hover:text-tinta aria-expanded:bg-passa aria-expanded:text-tinta"
        >
          {info ? <X aria-hidden className="size-[17px]" strokeWidth={2} /> : <Info aria-hidden className="size-[17px]" strokeWidth={2} />}
        </button>
      )}
      <p className={cn('pr-[22px] font-medium leading-5 [overflow-wrap:anywhere]', !info && !encerrando && 'line-clamp-4')}>{n.texto}</p>
      {info && !encerrando && (
        <dl className="mt-2 grid gap-1 border-t border-linha pt-[7px] text-apoio leading-[18px]">
          <div>
            <dt className="text-apagado leading-[15px]">Escrita por</dt>
            <dd>{autor}, {ddmm(n.criadaEm)}</dd>
          </div>
          <div>
            <dt className="text-apagado leading-[15px]">Prazo</dt>
            <dd><Prazo prazo={n.prazo} dia={dia} /></dd>
          </div>
          {!n.podeEncerrar && (
            <div>
              <dt className="text-apagado leading-[15px]">Encerrar</dt>
              <dd>{doPeculio ? 'só quem cuida do Pecúlio encerra' : 'só quem escala o militar encerra'}</dd>
            </div>
          )}
        </dl>
      )}
      {lista && !encerrando && <Pessoas lembretes={n.lembretes} meuNome={meuNome} />}
      {encerrando ? (
        <div role="group" aria-label="Encerrar a nota" className="mt-2 grid gap-2 rounded-controle bg-passa p-2.5">
          <p className="text-apoio">Encerrar esta nota? Ela vai para as encerradas, e a Missão sai de todos os lembrados.</p>
          <Campo id={`como-${n.id}`} rotulo="O que foi feito" opcional>
            <Textarea id={`como-${n.id}`} autoFocus value={como} maxLength={200} rows={2} className="bg-superficie" onChange={(e) => setComo(e.target.value)} />
          </Campo>
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" size="sm" className="px-2.5 text-apoio" disabled={salvando} onClick={() => void encerrar()}>Encerrar nota</Button>
            <Button type="button" variant="discreto" size="sm" className="px-2.5 text-apoio" disabled={salvando} onClick={() => setEncerrando(false)}>Voltar</Button>
          </div>
          {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}
        </div>
      ) : (
        <footer className="mt-auto flex flex-wrap items-center gap-x-1.5 gap-y-1 pt-2">
          {vencido && <span className="text-apoio font-semibold text-pendencia">venceu {ddmm(n.prazo!)}</span>}
          {c.tot > 0 && (
            <button
              type="button"
              aria-expanded={lista}
              aria-label={`Lembrete: ${c.ok} de ${c.tot} ${c.ok === 1 ? 'cumpriu' : 'cumpriram'}`}
              onClick={() => setLista((x) => !x)}
              className={cn('inline-flex min-h-[22px] cursor-pointer items-center gap-[3px] rounded-sm bg-passa px-1.5 text-apoio leading-none font-medium text-tinta aria-expanded:bg-tinta aria-expanded:text-superficie', todos && 'text-aprovado')}
            >
              <Bell aria-hidden className="size-[13px]" strokeWidth={2} />
              {c.ok} de {c.tot}
            </button>
          )}
          {n.podeEncerrar && (
            <Button type="button" variant="discreto" size="sm" className="ml-auto h-7 px-1.5 text-apoio text-apagado has-[>svg]:px-1.5" aria-label={`Encerrar a nota: ${n.texto}`} onClick={() => setEncerrando(true)}>
              <Check aria-hidden className="size-3.5" strokeWidth={2.2} />
              Encerrar
            </Button>
          )}
        </footer>
      )}
    </article>
  );
}

/**
 * O quadro de notas da ficha (6.130; em quadrados desde a 6.253, item 228): cada nota aberta é um quadrado (três por linha na janela da Grade e na ficha, dois no celular), e o "Escrever nota" é o último quadrado,
 * tracejado (abre a janela, 3B); sem notas, ele fica sozinho com "Nenhuma nota aberta.". As encerradas ficam recolhidas no pé. O militar não vê as notas sobre ele: com 403 da API, o quadro nem aparece. A nota do
 * Pecúlio fica aqui com o selo "Pecúlio" (só a das Escalas dá a marca na Grade e nas listas).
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
    <section id="pf-sec-notas" aria-label="Notas" className="@container grid min-w-0 scroll-mt-3 gap-2.5 rounded-superficie border border-linha bg-superficie px-3 pt-3 pb-1.5">
      <header className="flex min-h-8 items-center">
        <h3 className="flex items-center gap-2 font-cond text-bloco leading-none font-semibold">
          <StickyNote aria-hidden className="size-[18px] text-apagado" strokeWidth={2} />
          Notas
          {abertas.length > 0 && <span className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-full bg-tinta px-1.5 font-sans text-apoio leading-none font-semibold text-superficie">{abertas.length}</span>}
        </h3>
      </header>
      <div className="grid grid-cols-2 items-start gap-2 @min-[34rem]:grid-cols-3">
        {abertas.map((n) => <Quadrado key={n.id} nota={n} eu={eu} dia={dia} aoMudar={aoMudar} />)}
        <button
          type="button"
          aria-label="Escrever nota"
          aria-describedby={abertas.length === 0 ? 'notas-nenhuma' : undefined}
          onClick={() => setEscrevendo(true)}
          className="flex min-h-32 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-controle border-[1.5px] border-dashed border-encaixe px-3 py-2.5 text-center font-medium text-apagado hover:border-tinta hover:bg-passa hover:text-tinta"
        >
          <Plus aria-hidden className="size-5" strokeWidth={2} />
          <span>Escrever nota</span>
          {abertas.length === 0 && <small id="notas-nenhuma" className="text-apoio font-normal">Nenhuma nota aberta.</small>}
        </button>
      </div>
      {encerradas.length > 0 && (
        <details className="border-t border-dashed border-linha pt-2 pb-1">
          <summary className="inline-flex min-h-[30px] cursor-pointer items-center text-apoio font-medium text-apagado hover:text-tinta">Notas encerradas ({encerradas.length})</summary>
          {encerradas.map((n) => <Encerrada key={n.id} nota={n as NotaDoMilitar & { encerrada: NonNullable<NotaDoMilitar['encerrada']> }} />)}
        </details>
      )}
      {escrevendo && <EscreverNota militarId={militarId} nomeDoMilitar={nomeDoMilitar} modulo={modulo} aoFechar={() => setEscrevendo(false)} aoGravar={aoMudar} />}
    </section>
  );
}
