// O núcleo do "dar função arrastando" (6.76): pega o militar, acende as vagas onde ele cabe, solta, pergunta a troca e avisa com Desfazer. As telas só dizem quem se pega
// (`PlacaPegavel`) e onde se solta (`AlvoDaVaga`, `AlvoSemFuncao`). O arraste usa Pointer Events, sem biblioteca.
import { useQueryClient } from '@tanstack/react-query';
import type { Movimento } from 'contratos';
import { CircleAlert } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { ErroApi, foiCancelado, mensagemDe } from '@/api/cliente';
import { mover } from '@/api/escala-do-mes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { daFaixaDoPego, deGravado, inverter, motivoDoAlvo, MSG_BLOCO_DIFERENTE, nTurnos, planoDaTroca, type Alvo, type Pegavel } from '@/lib/dar-funcao';
import { sentir } from '@/lib/sensacao';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { cn } from '@/lib/utils';
import { TrocarOsDois } from './TrocarOsDois';
import { horarioDoTurno } from '@/lib/horario';

const SEGURAR_MS = 380;
const MOVER_NO_TOQUE = 8;
const MOVER_NO_MOUSE = 6;

type Faixa = { escalaId: string; data: string; inicio: string; fim: string };
type Destino = { tipo: 'vaga'; alvo: Alvo } | { tipo: 'lista'; faixa: Faixa };
type Modo = 'tocar' | 'arrastar';
/** O efeito do encaixe ou da recusa (6.136, item 155), numa vaga, por menos de meio segundo. */
type Efeito = { tipo: 'encaixe' | 'recusa'; lugar: string };
const DURA_O_EFEITO_MS = 460;
const DURA_O_RECADO_MS = 5000;
/** Quanto tempo o foco espera a placa nova aparecer depois de gravar. */
const DURA_O_FOCO_MS = 8000;
/** A vaga pelo que a identifica: a escala, o dia, a faixa, a guarnição e a função. */
const chaveDoLugar = (a: { escalaId: string; data: string; inicio: string; fim: string; guarnicaoId: string; funcaoId: string }) => `${a.escalaId}|${a.data}|${a.inicio}|${a.fim}|${a.guarnicaoId}|${a.funcaoId}`;

type Contexto = {
  pego: Pegavel | null;
  modo: Modo | null;
  registrar: (chave: string, d: Destino) => () => void;
  pegar: (p: Pegavel) => void;
  cancelar: () => void;
  soltarNaVaga: (a: Alvo) => void;
  soltarNaLista: (f: Faixa) => void;
  comecarGesto: (e: PointerEvent, p: Pegavel) => void;
  /** o clique que vem logo depois de um arraste não é um toque: a placa o ignora */
  clicouDepoisDeArrastar: () => boolean;
  efeito: Efeito | null;
  /** 6.314: o militar foi pego pelo teclado (Enter ou Espaço na placa): as vagas viram paradas do Tab e o foco volta à placa no fim */
  teclado: boolean;
  /** a placa avisa que o próximo `pegar` vem do teclado, e que o clique do teclado acabou (se o clique foi tomado por uma vaga, o aviso não pode sobrar para o mouse) */
  pegarPeloTeclado: () => void;
  fimDoClique: () => void;
  /** o foco que espera a placa nova aparecer (depois de gravar e a tela reler): a placa que monta com esse id o recebe, uma vez */
  focoPendente: () => string | null;
  focoRecebido: () => void;
};
const Ctx = createContext<Contexto | null>(null);
const usar = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('Peça do "dar função" fora do <DarFuncao>.');
  return c;
};

/** Para a tela mostrar a área de soltar quando a lista de quem está sem função está vazia. */
export function useDarFuncao(): { pego: Pegavel | null } {
  const c = useContext(Ctx);
  return { pego: c?.pego ?? null };
}

/** "Precisa de CNH D" → "precisa de CNH D": só a primeira letra desce (a sigla da CNH fica). */
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const mesmoLugar = (p: Pegavel, a: { guarnicaoId: string; funcaoId: string }) => p.de?.guarnicaoId === a.guarnicaoId && p.de?.funcaoId === a.funcaoId;
const daFaixa = daFaixaDoPego;

/**
 * O provedor: guarda quem está pego e cuida do arraste. `aoMudar` relê os dados da tela (a escala mudou enquanto a pessoa mexia).
 */
export function DarFuncao({ aoMudar, barraExtra, children }: { aoMudar: () => void; /** um botão a mais na barra "Escolha a vaga para…" (o Efetivo por dia põe "Ver alocações"); recebe quem está pego e como soltá-lo */ barraExtra?: (pego: Pegavel, cancelar: () => void) => ReactNode; children: ReactNode }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [pego, setPego] = useState<Pegavel | null>(null);
  const [modo, setModo] = useState<Modo | null>(null);
  const [pergunta, setPergunta] = useState<{ p: Pegavel; alvo: Alvo & { ocupante: Pegavel } } | null>(null);
  const [efeito, setEfeito] = useState<Efeito | null>(null);
  // 6.314: o teclado. `teclado` (estado) liga as vagas; `tecladoRef` guarda que o fluxo começou no teclado até ele acabar (a pergunta da troca, a gravação); `proximoPeloTeclado` vale para o próximo `pegar`
  const [teclado, setTeclado] = useState(false);
  const tecladoRef = useRef(false);
  const proximoPeloTeclado = useRef(false);
  const focoPendente = useRef<string | null>(null);
  const prazoDoFoco = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focoAoFechar = useRef<string | null>(null);
  /** a pergunta da troca fecha com o foco por conta de quem a abriu (o fluxo veio do teclado) */
  const focoDoDialogo = useRef(false);
  // o motivo da recusa da tela vai num recado próprio: o aviso do sistema tem uma vaga só, e usá-lo apagaria o "Desfazer" do movimento anterior e cobriria a barra do modo tocar
  const [recado, setRecado] = useState<{ texto: string } | null>(null);
  useEffect(() => {
    if (!recado) return;
    const t = setTimeout(() => setRecado(null), DURA_O_RECADO_MS);
    return () => clearTimeout(t);
  }, [recado]);
  const destinos = useRef(new Map<string, Destino>());
  const gesto = useRef<{ p: Pegavel; x: number; y: number; tipo: string; timer: ReturnType<typeof setTimeout> | null; ativo: boolean; fantasma: HTMLElement | null; sob: Element | null; sair: () => void } | null>(null);
  const aposArraste = useRef(false);
  const pegoRef = useRef<Pegavel | null>(null);
  pegoRef.current = pego;
  const perguntaRef = useRef(pergunta);
  perguntaRef.current = pergunta;
  // o modo também fica numa referência: um arraste que começa e solta antes do próximo desenho da tela precisa já valer
  const modoRef = useRef<Modo | null>(null);
  modoRef.current = modo;

  /** Marca a vaga (o quique e o anel, ou o tremor) e toca o som; sem lugar (a lista), só o som. */
  const marcar = useCallback((tipo: Efeito['tipo'], lugar?: string) => {
    sentir(tipo);
    if (lugar) setEfeito({ tipo, lugar });
  }, []);
  useEffect(() => {
    if (!efeito) return;
    const t = setTimeout(() => setEfeito(null), DURA_O_EFEITO_MS);
    return () => clearTimeout(t);
  }, [efeito]);

  const limpar = useCallback(() => {
    setPego(null);
    setModo(null);
    setTeclado(false);
  }, []);

  /** Foca a placa já na tela (a de onde o militar saiu); sem ela, espera a placa nova montar (`focoPendente`). */
  const focarPlaca = useCallback((id: string, esperar = false) => {
    const el = document.querySelector<HTMLElement>(`[data-pegavel][data-aloc="${id.replace(/"/g, '\\"')}"]`);
    if (el && !esperar) {
      el.focus();
      return;
    }
    if (prazoDoFoco.current) clearTimeout(prazoDoFoco.current);
    focoPendente.current = id;
  }, []);
  /** A gravação acabou: a placa nova tem um prazo para aparecer (a espera pelo motivo do passado, antes disso, não conta). */
  const armarPrazoDoFoco = useCallback((id: string) => {
    if (prazoDoFoco.current) clearTimeout(prazoDoFoco.current);
    prazoDoFoco.current = setTimeout(() => {
      if (focoPendente.current === id) focoPendente.current = null;
    }, DURA_O_FOCO_MS);
  }, []);

  const registrar = useCallback((chave: string, d: Destino) => {
    destinos.current.set(chave, d);
    return () => void destinos.current.delete(chave);
  }, []);

  async function executar(movimentos: Movimento[], texto: string, lugar?: string, quemFoca?: string) {
    setRecado(null);
    limpar();
    setPergunta(null);
    // 6.314: pelo teclado, o foco vai para a placa de quem foi pego, na vaga nova assim que a tela reler; se nada se moveu, volta à placa de onde ele saiu
    const pelaTecla = tecladoRef.current && !!quemFoca;
    tecladoRef.current = false;
    if (pelaTecla) {
      focoAoFechar.current = null;
      focoDoDialogo.current = true;
      focarPlaca(quemFoca!, true);
    }
    try {
      await mover(queryClient, { movimentos });
      if (pelaTecla) armarPrazoDoFoco(quemFoca!);
      marcar('encaixe', lugar);
      avisar({ texto, desfazer: () => mover(queryClient, { movimentos: inverter(movimentos) }) });
    } catch (e) {
      if (pelaTecla) {
        focoPendente.current = null;
        if (prazoDoFoco.current) clearTimeout(prazoDoFoco.current);
        setTimeout(() => focarPlaca(quemFoca!), 0);
      }
      // a pessoa desistiu do motivo do passado: nada foi feito
      if (foiCancelado(e)) return;
      // o servidor recusou o que a tela aceitou: a placa fica onde estava (nada mudou) e a vaga treme com o motivo dele
      marcar('recusa', lugar);
      avisar({ texto: mensagemDe(e), erro: true });
      if (e instanceof ErroApi && e.status === 409) aoMudar();
    }
  }

  const soltarNaVaga = (a: Alvo) => {
    const p = pegoRef.current;
    if (!p) return;
    // no próprio lugar: não faz nada (de toque, o militar continua pego; de arraste, é solto)
    if (mesmoLugar(p, a) || a.ocupante?.alocacaoId === p.alocacaoId) {
      if (modoRef.current === 'arrastar') limpar();
      return;
    }
    // não cabe (a regra de sempre): a vaga treme e a tela diz o motivo; nada se move
    const motivo = motivoDoAlvo(p, a);
    if (motivo) {
      marcar('recusa', chaveDoLugar(a));
      setRecado({ texto: motivo.endsWith('.') ? motivo : `${p.nome} não cabe nesta vaga: ${minuscula(motivo)}.` });
      if (modoRef.current === 'arrastar') limpar();
      return;
    }
    if (a.ocupante) {
      setPergunta({ p, alvo: { ...a, ocupante: a.ocupante } });
      limpar();
      return;
    }
    const para = { guarnicaoId: a.guarnicaoId, funcaoId: a.funcaoId };
    // o bloco de quem emenda turnos (6.267) vai inteiro: um movimento por turno, numa operação só; o Desfazer devolve todos
    if (p.alocacoes) {
      void executar(p.alocacoes.map((t) => ({ alocacaoId: t.alocacaoId, de: deGravado(p), para })), `${p.nome} foi para ${a.lugar} nos ${nTurnos(p.alocacoes.length)} turnos.`, chaveDoLugar(a), p.alocacaoId);
      return;
    }
    void executar([{ alocacaoId: p.alocacaoId, de: deGravado(p), para }], `${p.nome} foi para ${a.lugar}.`, chaveDoLugar(a), p.alocacaoId);
  };

  const soltarNaLista = (f: Faixa) => {
    const p = pegoRef.current;
    if (!p) return;
    if (!p.de || !daFaixa(p, f)) {
      if (modoRef.current === 'arrastar') limpar();
      return;
    }
    // o trecho que emenda turnos (6.97): um movimento por alocação, numa operação só; o Desfazer devolve todas
    if (p.alocacoes) {
      void executar(p.alocacoes.map((a) => ({ alocacaoId: a.alocacaoId, de: deGravado(p), para: null })), `${p.nome} saiu de ${p.de.lugar} e continua nos turnos, sem função.`, undefined, p.alocacaoId);
      return;
    }
    void executar([{ alocacaoId: p.alocacaoId, de: deGravado(p), para: null }], `${p.nome} saiu de ${p.de.lugar} e continua no turno, sem função.`, undefined, p.alocacaoId);
  };

  const cancelar = useCallback(() => {
    // 6.314: pelo teclado, cancelar devolve o foco à placa de onde ele saiu (com a pergunta da troca aberta, quem devolve é o fechar do diálogo, depois que ele sai da tela)
    const id = pegoRef.current?.alocacaoId ?? perguntaRef.current?.p.alocacaoId ?? null;
    const pelaTecla = tecladoRef.current && !!id;
    tecladoRef.current = false;
    const comPergunta = perguntaRef.current !== null;
    limpar();
    setPergunta(null);
    if (!pelaTecla) return;
    if (comPergunta) {
      focoAoFechar.current = id;
      focoDoDialogo.current = true;
    } else focarPlaca(id!);
  }, [limpar, focarPlaca]);

  const pegar = useCallback((p: Pegavel) => {
    setRecado(null);
    setPego(p);
    setModo('tocar');
    tecladoRef.current = proximoPeloTeclado.current;
    proximoPeloTeclado.current = false;
    setTeclado(tecladoRef.current);
  }, []);

  // Esc solta quem está pego (a pergunta da troca tem o próprio Esc, no diálogo)
  useEffect(() => {
    if (!pego) return;
    const aoTeclar = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') cancelar();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [pego, cancelar]);

  // 6.314: com o militar pego pelo teclado, o Tab anda só pelas vagas (as que servem e as que não servem), na ordem da tela, dando a volta; só soltar ou cancelar o deixa sair
  useEffect(() => {
    if (!pego || modo !== 'tocar' || !teclado) return;
    const aoTab = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const vagas = [...document.querySelectorAll<HTMLElement>('[data-alvo][data-teclado]')];
      if (vagas.length === 0) return;
      e.preventDefault();
      const ativo = document.activeElement as HTMLElement | null;
      const i = vagas.indexOf(ativo as HTMLElement);
      if (i >= 0) {
        vagas[e.shiftKey ? (i === 0 ? vagas.length - 1 : i - 1) : (i + 1) % vagas.length]!.focus();
        return;
      }
      // o foco está na placa pega (ou noutro lugar da tela): o Tab vai para a vaga que vem depois dela, o Shift+Tab, para a que vem antes; a volta fecha o círculo
      const vemDepois = (v: HTMLElement) => !!ativo && (ativo.compareDocumentPosition(v) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      const alvo = e.shiftKey ? ([...vagas].reverse().find((v) => !vemDepois(v)) ?? vagas.at(-1)!) : (vagas.find(vemDepois) ?? vagas[0]!);
      alvo.focus();
    };
    document.addEventListener('keydown', aoTab, true);
    return () => document.removeEventListener('keydown', aoTab, true);
  }, [pego, modo, teclado]);

  /* ---------- o arraste: mouse e caneta (mover mais de 6 px) e dedo (segurar 380 ms; mexer mais de 8 px antes é rolagem) ---------- */
  // os ouvintes do documento ficam com a identidade fixa (para sair no fim do gesto) e chamam sempre a versão mais nova das ações
  const ultimo = useRef({ soltarNaVaga, soltarNaLista, limpar });
  ultimo.current = { soltarNaVaga, soltarNaLista, limpar };

  const destinoSob = (x: number, y: number): { el: Element; destino: Destino } | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-alvo]');
    const d = el ? destinos.current.get((el as HTMLElement).dataset.alvo!) : undefined;
    return el && d ? { el, destino: d } : null;
  };

  const terminarGesto = useCallback(() => {
    const g = gesto.current;
    if (!g) return;
    if (g.timer) clearTimeout(g.timer);
    g.fantasma?.remove();
    g.sob?.removeAttribute('data-sob');
    g.sair();
    gesto.current = null;
  }, []);

  const comecarGesto = (e: PointerEvent, p: Pegavel) => {
    if (gesto.current) terminarGesto();
    // de onde a placa saiu, para ela voltar voando quando a vaga recusa (6.136)
    const origem = e.currentTarget.getBoundingClientRect();
    const g: NonNullable<typeof gesto.current> = { p, x: e.clientX, y: e.clientY, tipo: e.pointerType, timer: null, ativo: false, fantasma: null, sob: null, sair: () => undefined };
    gesto.current = g;

    const seguir = (x: number, y: number) => {
      if (!g.fantasma) return;
      g.fantasma.style.left = `${x}px`;
      g.fantasma.style.top = `${y}px`;
      const sob = destinoSob(x, y)?.el ?? null;
      if (sob !== g.sob) {
        g.sob?.removeAttribute('data-sob');
        sob?.setAttribute('data-sob', '');
        g.sob = sob;
      }
    };
    const comecar = (x: number, y: number) => {
      if (g.ativo || gesto.current !== g) return;
      g.ativo = true;
      setRecado(null);
      pegoRef.current = g.p;
      modoRef.current = 'arrastar';
      tecladoRef.current = false;
      setTeclado(false);
      setPego(g.p);
      setModo('arrastar');
      // depois de segurar, o toque arrasta o militar e não a página (a placa deixa a rolagem vertical livre até aqui)
      if (g.tipo === 'touch') document.addEventListener('touchmove', travarRolagem, { passive: false });
      const f = document.createElement('div');
      f.className = 'pointer-events-none fixed z-[1000] -translate-x-1/2 -translate-y-1/2 -rotate-1 rounded-controle border border-vinho-texto bg-superficie px-3 py-1.5 font-cond text-nome font-semibold shadow-por-cima';
      f.textContent = g.p.nome;
      document.body.appendChild(f);
      g.fantasma = f;
      seguir(x, y);
    };
    const aoMover = (ev: globalThis.PointerEvent) => {
      if (!g.ativo) {
        const d = Math.hypot(ev.clientX - g.x, ev.clientY - g.y);
        if (g.tipo === 'touch') {
          // mexeu antes de segurar: é rolagem, e não pega o militar
          if (d > MOVER_NO_TOQUE) terminarGesto();
          return;
        }
        if (d <= MOVER_NO_MOUSE) return;
        comecar(ev.clientX, ev.clientY);
      }
      ev.preventDefault();
      seguir(ev.clientX, ev.clientY);
    };
    const aoSoltar = (ev: globalThis.PointerEvent) => {
      const ativo = g.ativo;
      const alvo = ativo ? destinoSob(ev.clientX, ev.clientY) : null;
      const f = g.fantasma;
      const naoServe = alvo?.destino.tipo === 'vaga' && motivoDoAlvo(g.p, alvo.destino.alvo);
      if (f && naoServe && typeof f.animate === 'function' && !pedeMenosMovimento()) {
        g.fantasma = null; // quem a tira é a volta, e não o fim do gesto
        const volta = f.animate(
          [{ left: f.style.left, top: f.style.top }, { left: `${origem.left + origem.width / 2}px`, top: `${origem.top + origem.height / 2}px` }],
          { duration: 300, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
        );
        volta.onfinish = () => f.remove();
        setTimeout(() => f.remove(), 400); // se a animação for cancelada, a placa fantasma não fica na tela
      }
      terminarGesto();
      // foi um clique ou um toque curto: quem cuida é o `click` da placa
      if (!ativo) return;
      aposArraste.current = true;
      setTimeout(() => (aposArraste.current = false), 0);
      if (alvo?.destino.tipo === 'vaga') ultimo.current.soltarNaVaga(alvo.destino.alvo);
      else if (alvo?.destino.tipo === 'lista') ultimo.current.soltarNaLista(alvo.destino.faixa);
      else ultimo.current.limpar();
    };
    const aoCancelar = () => {
      const ativo = g.ativo;
      terminarGesto();
      if (ativo) ultimo.current.limpar();
    };
    const travarRolagem = (ev: TouchEvent) => ev.preventDefault();
    g.sair = () => {
      document.removeEventListener('touchmove', travarRolagem);
      document.removeEventListener('pointermove', aoMover);
      document.removeEventListener('pointerup', aoSoltar);
      document.removeEventListener('pointercancel', aoCancelar);
    };
    if (e.pointerType === 'touch') {
      const { clientX, clientY } = e;
      g.timer = setTimeout(() => comecar(clientX, clientY), SEGURAR_MS);
    }
    document.addEventListener('pointermove', aoMover, { passive: false });
    document.addEventListener('pointerup', aoSoltar);
    document.addEventListener('pointercancel', aoCancelar);
  };

  useEffect(() => () => terminarGesto(), [terminarGesto]);

  const valor: Contexto = {
    pego, modo, registrar, pegar, cancelar, soltarNaVaga, soltarNaLista, comecarGesto,
    clicouDepoisDeArrastar: () => aposArraste.current,
    efeito,
    teclado,
    pegarPeloTeclado: () => (proximoPeloTeclado.current = true),
    fimDoClique: () => (proximoPeloTeclado.current = false),
    focoPendente: () => focoPendente.current,
    focoRecebido: () => (focoPendente.current = null),
  };

  const troca = pergunta ? { plano: planoDaTroca(pergunta.p, pergunta.alvo), outro: pergunta.alvo.ocupante } : null;

  return (
    <Ctx.Provider value={valor}>
      {children}
      {pego && modo === 'tocar' && (
        <div role="status" className="fixed bottom-4 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-x-4 gap-y-2 rounded-controle bg-tinta px-4 py-2 text-corpo text-superficie shadow-por-cima">
          <p className="min-w-0">
            Escolha a vaga para <b>{pego.nome}</b> ({horarioDoTurno(pego.inicio, pego.fim)}). As vagas onde ele cabe estão acesas.
          </p>
          {barraExtra?.(pego, cancelar)}
          <Button type="button" variant="secundario" size="sm" onClick={cancelar}>Cancelar</Button>
          {recado && (
            <p className="flex basis-full items-center gap-2 font-semibold text-pendencia-fundo">
              <CircleAlert aria-hidden className="size-4 flex-none" />
              {recado.texto}
            </p>
          )}
        </div>
      )}
      {recado && !(pego && modo === 'tocar') && (
        <div role="status" className="fixed bottom-20 left-1/2 z-60 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-controle border border-alerta bg-superficie px-4 py-2 text-corpo text-tinta shadow-por-cima">
          <CircleAlert aria-hidden className="size-5 flex-none text-alerta" />
          {recado.texto}
        </div>
      )}
      {pergunta && troca && (
        <TrocarOsDois
          aoCancelar={cancelar}
          aoFechar={() => {
            const id = focoAoFechar.current;
            focoAoFechar.current = null;
            const meu = focoDoDialogo.current;
            focoDoDialogo.current = false;
            if (id) focarPlaca(id);
            return meu;
          }}
          aoTrocar={() =>
            void executar(
              troca.plano.movimentos,
              troca.plano.outroVaiPara ? `${pergunta.p.nome} e ${troca.outro.nome} trocaram de lugar.` : `${pergunta.p.nome} e ${troca.outro.nome} trocaram de lugar; ${troca.outro.nome} ficou sem função.`,
              chaveDoLugar(pergunta.alvo),
              pergunta.p.alocacaoId,
            )
          }
        >
          <p><b>{pergunta.p.nome}</b> vai para {pergunta.alvo.lugar}.</p>
          <p>
            <b>{troca.outro.nome}</b> {troca.plano.outroVaiPara ? `vai para ${troca.plano.outroVaiPara.lugar}.` : 'fica sem função, no mesmo turno.'}
            {troca.plano.motivoDoOutro && pergunta.p.de ? ` Ele não pode ocupar ${pergunta.p.de.lugar} (${minuscula(troca.plano.motivoDoOutro)}).` : ''}
          </p>
        </TrocarOsDois>
      )}
    </Ctx.Provider>
  );
}

/* ---------- a placa que se pega ---------- */

/**
 * Envolve a placa de quem pode ser pego. Mouse e caneta: apertar e mover mais de 6 px arrasta. Toque: segurar 380 ms arrasta (mexer 8 px antes é rolagem). Clique ou toque curto:
 * pega (modo de tocar). Teclado: a placa recebe foco, Enter ou Espaço pega. `parada` é a dica de quem não se pega (a placa fica como está, sem gesto).
 */
export function PlacaPegavel({ pegavel, parada, children, className, style }: { pegavel: Pegavel; parada?: string; children: ReactNode; className?: string; style?: CSSProperties }) {
  const d = usar();
  const el = useRef<HTMLDivElement>(null);
  // 6.314: depois de gravar pelo teclado, a placa do militar (já na vaga nova) recebe o foco quando aparece: ao montar com o id esperado ou, se a tela reaproveita a placa, quando o id dela passa a ser esse; uma vez
  useEffect(() => {
    if (!el.current || d.focoPendente() !== pegavel.alocacaoId) return;
    d.focoRecebido();
    // quem foi para outro lugar enquanto a tela relia (um campo, outra placa) fica onde está: o foco só vem para cá se ele estava perdido ou na vaga de onde saiu
    const ativo = document.activeElement;
    if (ativo && ativo !== document.body && !ativo.closest('[data-alvo]')) return;
    el.current.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pegavel.alocacaoId]);
  if (parada) {
    return (
      <div data-parada title={parada} aria-description={parada} className={className} style={style}>
        {children}
      </div>
    );
  }
  const ehPego = d.pego?.alocacaoId === pegavel.alocacaoId;
  // o menu da placa e os botões dela não começam arraste (a própria placa, `data-placa`, mesmo sendo um botão, é o que se pega)
  const dosBotoes = (e: { target: EventTarget }) => {
    const b = (e.target as HTMLElement).closest('button, a, input, select, textarea, [role=menuitem]');
    return b !== null && !b.hasAttribute('data-placa');
  };
  const aoApertar = (e: PointerEvent) => {
    if (e.button > 0 || dosBotoes(e) || d.modo === 'tocar') return;
    d.comecarGesto(e, pegavel);
  };
  const aoClicar = (e: MouseEvent) => {
    if (d.clicouDepoisDeArrastar() || dosBotoes(e)) return;
    if (ehPego) d.cancelar();
    else d.pegar(pegavel);
  };
  const aoTeclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    d.pegarPeloTeclado();
    e.currentTarget.click();
    d.fimDoClique();
  };
  return (
    <div
      ref={el}
      data-pegavel
      data-aloc={pegavel.alocacaoId}
      data-pego={ehPego ? '' : undefined}
      role="group"
      tabIndex={0}
      aria-label={`${pegavel.nome}, ${pegavel.de ? pegavel.de.lugar : 'sem função'}${pegavel.matricula ? `, matrícula ${pegavel.matricula}` : ''}`}
      aria-description="Enter ou Espaço para pegar e dar função"
      onPointerDown={aoApertar}
      onClick={aoClicar}
      onKeyDown={aoTeclar}
      className={cn('cursor-grab touch-pan-y select-none rounded-controle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta data-[pego]:opacity-40', className)}
      style={style}
    >
      {children}
    </div>
  );
}

/* ---------- onde se solta ---------- */

let contador = 0;
const useChave = () => useRef(`alvo-${++contador}`).current;

/**
 * Uma vaga onde se solta. Com alguém pego: onde ele cabe fica acesa ("Soltar aqui" na vazia, "Trocar" na ocupada), onde não cabe fica apagada, com o motivo na dica, e não aceita soltar.
 * Com alguém pego, o clique solta (a vaga vazia não abre o "Escolher militar").
 */
export function AlvoDaVaga({ alvo, children, className, style }: { alvo: Alvo; children: ReactNode; className?: string; style?: CSSProperties }) {
  const d = usar();
  const chave = useChave();
  const { registrar } = d;
  useEffect(() => registrar(chave, { tipo: 'vaga', alvo }), [registrar, chave, alvo]);
  const p = d.pego;
  const motivo = p ? motivoDoAlvo(p, alvo) : null;
  const origem = !!p && (mesmoLugar(p, alvo) || alvo.ocupante?.alocacaoId === p.alocacaoId);
  const estado = !p ? undefined : origem ? 'origem' : motivo ? 'nao' : alvo.ocupante ? 'troca' : 'cabe';
  // 6.314: com o militar pego pelo teclado, a vaga é uma parada do Tab (menos a de onde ele saiu) que diz o que acontece e solta com Enter ou Espaço
  const paraTeclado = !!p && d.modo === 'tocar' && d.teclado && estado !== 'origem';
  const onde = alvo.funcao && alvo.guarnicao ? `${alvo.funcao}, ${alvo.guarnicao}` : alvo.lugar;
  const nomeNoTeclado = estado === 'nao' ? `Não cabe: ${motivo}` : estado === 'troca' ? `Trocar com ${alvo.ocupante?.nome}: ${onde}` : `Soltar aqui: ${onde}`;
  const aoTeclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!paraTeclado || e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    d.soltarNaVaga(alvo);
  };
  // com alguém pego, o clique na vaga solta: a captura segura o clique antes do botão "Escolher militar" de dentro. Na ocupada que não serve, o clique segue para a placa (troca quem está pego)
  const aoClicarNaCaptura = (e: MouseEvent) => {
    if (!p || estado === 'origem' || d.clicouDepoisDeArrastar()) return;
    // na ocupada que não serve o clique segue para a placa; a do bloco diferente (6.267) é a que treme e diz por quê
    if (estado === 'nao' && alvo.ocupante && motivo !== MSG_BLOCO_DIFERENTE) return;
    e.stopPropagation();
    e.preventDefault();
    // na vaga que recusa, `soltarNaVaga` faz a vaga tremer e diz por quê (nada se move e a pessoa continua com o militar pego)
    d.soltarNaVaga(alvo);
  };
  const efeito = d.efeito?.lugar === chaveDoLugar(alvo) ? d.efeito.tipo : undefined;
  return (
    <div
      data-alvo={chave}
      data-estado={estado}
      data-efeito={efeito}
      title={estado === 'nao' ? (motivo ?? undefined) : undefined}
      aria-description={estado === 'nao' && !paraTeclado ? (motivo ?? undefined) : undefined}
      role={paraTeclado ? 'button' : undefined}
      aria-label={paraTeclado ? nomeNoTeclado : undefined}
      tabIndex={paraTeclado ? -1 : undefined}
      data-teclado={paraTeclado ? '' : undefined}
      onKeyDown={aoTeclar}
      onClickCapture={aoClicarNaCaptura}
      style={style}
      className={cn(
        'relative rounded-controle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-tinta focus-visible:data-[estado=troca]:outline-solid focus-visible:data-[estado=troca]:outline-tinta',
        'data-[estado=nao]:cursor-not-allowed data-[estado=nao]:opacity-40 data-[estado=nao]:focus-visible:opacity-100',
        'data-[estado=cabe]:ring-2 data-[estado=cabe]:ring-vinho-texto data-[estado=troca]:outline-2 data-[estado=troca]:outline-offset-1 data-[estado=troca]:outline-dashed data-[estado=troca]:outline-vinho-texto',
        'data-[sob]:ring-4 data-[sob]:ring-vinho-texto/35',
        className,
      )}
    >
      {children}
      {estado === 'cabe' && !alvo.ocupante && (
        <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center rounded-controle bg-vinho text-apoio font-semibold text-white">Soltar aqui</span>
      )}
      {estado === 'troca' && (
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-1 -translate-y-1/2 rounded-md bg-vinho px-1.5 text-apoio font-semibold text-white">Trocar</span>
      )}
    </div>
  );
}

/**
 * A lista de quem está sem função de uma escala e faixa: com alguém pego que veio de uma vaga dessa faixa, ela acende e aceita soltar ("Solte aqui para tirar a função. Ele continua no turno.").
 */
export function AlvoSemFuncao({ escalaId, data, inicio, fim, children, className }: Faixa & { children: ReactNode; className?: string }) {
  const d = usar();
  const chave = useChave();
  const { registrar } = d;
  useEffect(() => registrar(chave, { tipo: 'lista', faixa: { escalaId, data, inicio, fim } }), [registrar, chave, escalaId, data, inicio, fim]);
  const p = d.pego;
  const ativo = !!p?.de && daFaixa(p, { escalaId, data, inicio, fim });
  // 6.314: pego pelo teclado, a lista também é uma parada do Tab (é o único jeito de tirar a função sem tirar do turno)
  const paraTeclado = ativo && d.modo === 'tocar' && d.teclado;
  const aoTeclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!paraTeclado || e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    d.soltarNaLista({ escalaId, data, inicio, fim });
  };
  const aoClicarNaCaptura = (e: MouseEvent) => {
    if (!ativo || d.clicouDepoisDeArrastar()) return;
    e.stopPropagation();
    d.soltarNaLista({ escalaId, data, inicio, fim });
  };
  return (
    <div
      data-alvo={chave}
      data-estado={ativo ? 'cabe' : undefined}
      role={paraTeclado ? 'button' : undefined}
      aria-label={paraTeclado ? 'Soltar aqui: sem função, continua no turno' : undefined}
      tabIndex={paraTeclado ? -1 : undefined}
      data-teclado={paraTeclado ? '' : undefined}
      onKeyDown={aoTeclar}
      onClickCapture={aoClicarNaCaptura}
      className={cn('rounded-controle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-tinta data-[estado=cabe]:outline-2 data-[estado=cabe]:-outline-offset-2 data-[estado=cabe]:outline-dashed data-[estado=cabe]:outline-vinho-texto data-[estado=cabe]:bg-vinho-texto/6 data-[sob]:bg-vinho-texto/14', className)}
    >
      {children}
      {ativo && <p className="px-2 py-1 text-apoio font-medium text-vinho-texto">{p?.alocacoes ? `Solte aqui para tirar a função dos ${nTurnos(p.alocacoes.length)} turnos. Ele continua nos turnos.` : 'Solte aqui para tirar a função. Ele continua no turno.'}</p>}
    </div>
  );
}
