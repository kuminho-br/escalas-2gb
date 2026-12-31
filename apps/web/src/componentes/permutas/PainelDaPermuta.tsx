import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ROTULO_DA_SITUACAO, type Permuta, type SituacaoDaPermuta } from 'contratos';
import { CircleAlert, FileDown, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ErroApi, foiCancelado, mensagemDe } from '@/api/cliente';
import { alterarPermuta, autorizarPermuta, baixarDocumentoDaPermuta, consultaDoDesfazer, desfazerPermuta, recusarPermuta } from '@/api/permutas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Textarea } from '@/componentes/ui/textarea';
import { cn } from '@/lib/utils';
import { horarioDoTurno } from '@/lib/horario';
import { TOM_DA_SITUACAO } from './situacao';

const DIA_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "sáb 5, 8h às 20h": o dia da semana, o dia e o horário. */
function quando(item: Permuta['itens'][number]): string {
  const [a, m, d] = item.data.split('-').map(Number) as [number, number, number];
  return `${DIA_DA_SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]} ${d}, ${horarioDoTurno(item.inicio, item.fim)}`;
}
/** "26/11 às 10h12" para um instante ISO (o fuso de Recife). */
function instante(iso: string): string {
  const p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const x = (t: string) => p.find((q) => q.type === t)?.value ?? '';
  return `${x('day')}/${x('month')} às ${x('hour')}h${x('minute')}`;
}

/**
 * O painel de uma permuta (6.85): quem deixa e quem assume o quê, o motivo, a situação, quem registrou e quem autorizou, e os avisos. Os botões vêm da situação e do papel:
 * o gestor autoriza, recusa (com o motivo) e desfaz; o escalante vê o painel sem eles, com a frase de quem decide. No computador fica ao lado da Grade; no tablet e no celular, por cima dela.
 * Quem decide e quem escala vêm da lista da unidade (`podeDecidir` e `podeEscalar`, 6.325.1: a gestão e o escalante da unidade da permuta); sem eles, vale o nível de acesso da Grade (`gestor`). A permuta
 * de uma unidade em que quem vê nem escala (a entre seções é da de cima) aparece sem os botões, sem o documento e sem o campo do número SEI (a API recusa os três; o número, se houver, aparece só
 * para ler) e diz de quem é. Quem escala e não decide (o escalante de cima, nas permutas das seções) baixa o documento e grava o número, e vê a frase de sempre.
 */
export function PainelDaPermuta({ permuta, gestor, aoFechar }: { permuta: Permuta; gestor: boolean; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [desfazendo, setDesfazendo] = useState(false);
  const raiz = useRef<HTMLElement>(null);
  useEffect(() => {
    raiz.current?.focus();
    setDesfazendo(false);
  }, [permuta.id]);
  const teclar = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && !e.defaultPrevented && e.currentTarget.contains(e.target as Node)) aoFechar();
  };

  const agir = travar(async (fazer: () => Promise<Permuta>, aviso: (p: Permuta) => string) => {
    setErro(null);
    try {
      avisar({ texto: aviso(await fazer()) });
      setRecusando(false);
      setMotivo('');
      setDesfazendo(false);
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });
  /** "Exportar .docx" (6.87, desde o registro na 6.109): baixa o termo; o erro da API (a permuta mudou de situação) fica no painel. */
  const exportar = travar(async () => {
    setErro(null);
    try {
      await baixarDocumentoDaPermuta(permuta.id, permuta.numero);
    } catch (e) {
      // 409: a permuta mudou de situação (outro gestor recusou ou desfez); o painel lê de novo, para a situação e os botões acompanharem
      if (e instanceof ErroApi && e.status === 409) void queryClient.invalidateQueries({ queryKey: ['permutas'] });
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });
  const pendente = permuta.situacao === 'aguardando_aprovacao';
  const autorizada = permuta.situacao === 'autorizada';
  const decide = permuta.podeDecidir ?? gestor;
  // o documento e o número SEI são de quem escala na unidade da permuta; sem o campo (outra leitura), vale como antes
  const escala = permuta.podeEscalar ?? true;

  return (
    <aside
      ref={raiz}
      tabIndex={-1}
      onKeyDown={teclar}
      aria-label={`Permuta ${permuta.numero}`}
      className="outline-none max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:max-h-[64dvh] max-lg:overflow-hidden max-lg:rounded-t-2xl max-lg:border-t max-lg:border-linha max-lg:bg-superficie max-lg:shadow-2xl lg:sticky lg:top-4 lg:self-start"
    >
      <span aria-hidden className="mx-auto mt-2 mb-1 block h-1 w-10 rounded-full bg-linha lg:hidden" />
      <div className="grid gap-4 rounded-xl border border-linha bg-superficie p-4 max-lg:max-h-[calc(64dvh-1.25rem)] max-lg:overflow-y-auto max-lg:rounded-none max-lg:border-0">
        <header className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-cond text-2xl leading-tight font-semibold">Permuta nº {permuta.numero}</h2>
            <span className={cn('mt-1 inline-block rounded-full px-2 py-0.5 text-apoio font-medium', TOM_DA_SITUACAO[permuta.situacao])}>{ROTULO_DA_SITUACAO[permuta.situacao]}</span>
          </div>
          <Button type="button" variant="discreto" size="icon" aria-label="Fechar o painel da permuta" className="max-md:h-11 max-md:w-11" onClick={aoFechar}>
            <X aria-hidden />
          </Button>
        </header>

        <ul className="grid gap-3">
          {permuta.itens.map((i, k) => (
            <li key={k} className="grid gap-0.5 text-corpo">
              <b className="font-cond text-nome">{i.deixa.nome}</b>
              <span className="text-apagado">Deixa <em className="text-tinta not-italic">{quando(i)}{i.servico ? `, ${i.servico}` : ''}</em></span>
              <span className="text-apagado">Assume <em className="text-tinta not-italic">{quando(permuta.itens[1 - k]!)}, {permuta.itens[1 - k]!.servico}{permuta.itens[1 - k]!.vaga ? `, ${permuta.itens[1 - k]!.vaga}` : ''}</em></span>
            </li>
          ))}
        </ul>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-corpo">
          <dt className="text-apagado">Motivo</dt>
          <dd>{permuta.motivo}</dd>
          <dt className="text-apagado">Registrou</dt>
          <dd>{permuta.registradaPor}, {instante(permuta.registradaEm)}</dd>
          {autorizada && permuta.decididaPor && (<><dt className="text-apagado">Autorizou</dt><dd>{permuta.decididaPor}, {permuta.decididaEm ? instante(permuta.decididaEm) : ''}</dd></>)}
          {permuta.situacao === 'recusada' && permuta.decididaPor && (<><dt className="text-apagado">Recusou</dt><dd>{permuta.decididaPor}, {permuta.motivoDaRecusa}</dd></>)}
          {permuta.situacao === 'cancelada' && permuta.decididaPor && (<><dt className="text-apagado">Cancelou</dt><dd>{permuta.decididaPor}, {permuta.decididaEm ? instante(permuta.decididaEm) : ''}</dd></>)}
          {permuta.situacao === 'desfeita' && permuta.decididaPor && (<><dt className="text-apagado">Desfez</dt><dd>{permuta.decididaPor}, {permuta.decididaEm ? instante(permuta.decididaEm) : ''}</dd></>)}
        </dl>

        {escala ? (
          <NumeroSei key={`${permuta.id}|${permuta.numeroSei ?? ''}`} permuta={permuta} />
        ) : (
          permuta.numeroSei && <p className="text-corpo"><span className="text-apagado">Número SEI </span>{permuta.numeroSei}</p>
        )}

        {permuta.avisos.length > 0 && permuta.situacao !== 'recusada' && permuta.situacao !== 'desfeita' && permuta.situacao !== 'cancelada' && (
          <ul aria-label="Avisos" className="grid gap-1.5">
            {permuta.avisos.map((a) => (
              <li key={a} className="flex items-start gap-2 rounded-md bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        )}

        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}

        {desfazendo && autorizada ? (
          <Desfazendo id={permuta.id} salvando={salvando} aoConfirmar={() => void agir(() => desfazerPermuta(queryClient, permuta.id), (p) => `Permuta nº ${p.numero} desfeita.`)} aoVoltar={() => setDesfazendo(false)} />
        ) : recusando ? (
          <div className="grid gap-2">
            <Label htmlFor="motivo-da-recusa">Motivo da recusa (obrigatório)</Label>
            <Textarea id="motivo-da-recusa" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="perigoso" disabled={salvando || motivo.trim().length < 3} onClick={() => void agir(() => recusarPermuta(queryClient, permuta.id, motivo.trim()), (p) => `Permuta nº ${p.numero} recusada.`)}>Recusar</Button>
              <Button type="button" variant="discreto" onClick={() => setRecusando(false)}>Cancelar</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {decide && pendente && (
              <>
                <Button type="button" disabled={salvando} onClick={() => void agir(() => autorizarPermuta(queryClient, permuta.id), (p) => `Permuta nº ${p.numero} autorizada.`)}>Autorizar</Button>
                <Button type="button" variant="perigoso" disabled={salvando} onClick={() => setRecusando(true)}>Recusar</Button>
              </>
            )}
            {decide && permuta.situacao === 'aguardando_aceite' && (
              <Button type="button" variant="perigoso" disabled={salvando} onClick={() => setRecusando(true)}>Recusar</Button>
            )}
            {escala && (pendente || autorizada) && (
              <Button type="button" variant="secundario" disabled={salvando} onClick={() => void exportar()}>
                <FileDown aria-hidden />
                Exportar .docx
              </Button>
            )}
            {decide && autorizada && (
              <Button type="button" variant="secundario" disabled={salvando} onClick={() => setDesfazendo(true)}>Desfazer</Button>
            )}
            {!decide && (pendente || autorizada) && (
              <p className="basis-full text-sm text-apagado">{escala ? 'Quem autoriza ou desfaz é o gestor da unidade.' : `É do ${permuta.unidade.sigla}: só a gestão dele autoriza ou desfaz.`}</p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}


/** O "Desfazer" (6.109): confere antes o que impede cada um de voltar; quando não dá, a frase fica no lugar do botão de confirmar. */
function Desfazendo({ id, salvando, aoConfirmar, aoVoltar }: { id: string; salvando: boolean; aoConfirmar: () => void; aoVoltar: () => void }) {
  const conferencia = useQuery(consultaDoDesfazer(id));
  const c = conferencia.data;
  return (
    <div className="grid gap-2">
      {conferencia.isPending && <p role="status" className="text-sm text-apagado">Conferindo…</p>}
      {conferencia.error && <p role="alert" className="text-sm text-alerta">{mensagemDe(conferencia.error)}</p>}
      {c?.pode && <p className="text-corpo">Cada militar volta ao serviço e à função de antes.</p>}
      {c && !c.pode && <p role="alert" className="text-sm text-alerta">{c.motivo}</p>}
      <div className="flex flex-wrap gap-2">
        {c?.pode && <Button type="button" variant="perigoso" disabled={salvando} onClick={aoConfirmar}>Desfazer a permuta</Button>}
        <Button type="button" variant="discreto" onClick={aoVoltar}>Voltar</Button>
      </div>
    </div>
  );
}

/** O número SEI do documento (6.109): opcional e editável depois, porque muita permuta é lançada antes de o documento existir. */
function NumeroSei({ permuta }: { permuta: Permuta }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const [numero, setNumero] = useState(permuta.numeroSei ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const mudou = numero.trim() !== (permuta.numeroSei ?? '');
  const salvar = travar(async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    try {
      await alterarPermuta(queryClient, permuta.id, { numeroSei: numero.trim() || null });
      avisar({ texto: 'Número SEI salvo.' });
    } catch (x) {
      if (!foiCancelado(x)) setErro(mensagemDe(x));
    }
  });
  return (
    <form onSubmit={(e) => void salvar(e)} className="grid gap-1.5">
      <Label htmlFor="numero-sei">Número SEI do documento</Label>
      <div className="flex flex-wrap gap-2">
        <Input id="numero-sei" className="min-w-0 flex-1 basis-48" value={numero} maxLength={60} placeholder="Quando houver" onChange={(e) => setNumero(e.target.value)} />
        {mudou && <Button type="submit" variant="secundario" disabled={salvando}>Salvar o número</Button>}
      </div>
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
    </form>
  );
}
