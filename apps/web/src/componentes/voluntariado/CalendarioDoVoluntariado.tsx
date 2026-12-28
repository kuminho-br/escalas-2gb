import { nomeDoMes, somarMeses, type DiaDoVoluntariado, type MilitarDoVoluntariado, type ServicoNoVoluntariado, type VoluntariadoDoMilitar } from 'contratos';
import type { ReactNode } from 'react';
import { diaDaSemana, diasDoMes, unirFaixas, type Faixa } from 'dominio';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Eye, Info, Lock, Pencil } from 'lucide-react';
import { flushSync } from 'react-dom';
import { mensagemDe } from '@/api/cliente';
import { usePendencia, useTrava } from '@/componentes/AlteracoesPendentes';
import { QuadradoDaCor } from '@/componentes/QuadradoDaCor';
import { Button } from '@/componentes/ui/button';
import {
  copiarDoMes, cortesDosBlocos, diasMudados, dividirMarcas, estadoDoBloco, faixasForaDosBlocos, faixasSoNosServicos, fimDeSemana, horaDe, juntar, marcarBloco, marcasDoServidor, mesclarComOServidor, servicosDoBloco,
  pinturaDoBloco, rascunhosDoBloco, semOsBlocosCinzas, situacaoDoBloco, TEXTO_DO_RASCUNHO, textoDoRodape, tirarBloco, type Estado, type Marcas, type SituacaoDoBloco,
} from '@/lib/voluntariado';
import { CLASSE_DO_FIO, estiloDaMarca, estiloDoFio } from '@/lib/cores';
import { hoje } from '@/lib/meses';
import { rolouDemais, TOQUE_LONGO_MS } from '@/lib/toque-longo';
import { cn } from '@/lib/utils';
import { useEhCelular } from '@/lib/useEhCelular';
import { CLASSE_DA_TECLA, GuiaComoMarcar } from './GuiaComoMarcar';
import { OutroHorario } from './OutroHorario';
import { horarioDoTurno } from '@/lib/horario';
import { textoMinutos } from '@/lib/turnos';

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const hh = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}h`;
const minutosDe = (hora: string): number => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
const fmt = (f: { inicio: string; fim: string }) => horarioDoTurno(f.inicio, f.fim);
/** O listrado da marcação do escalante (6.262): o vinho em diagonal, o mesmo da amostra da legenda. */
const LISTRADO = 'bg-[repeating-linear-gradient(135deg,var(--color-vinho)_0_4px,var(--color-superficie)_4px_8px)]';
/** Junta ao nome ou à dica do bloco o que se diz de quem marcou: depois de um "dois-pontos" já posto, com ponto e vírgula. */
const juntarDica = (texto: string, extra: string) => (extra ? `${texto}${texto.includes(':') ? ';' : ':'} ${extra}` : texto);

/** O recado do bloco que não se marca (6.186.1): o próprio militar e quem edita o de outro leem coisas diferentes. */
function recadoDe(situacao: 'ocupado' | 'travado', servico: ServicoNoVoluntariado, proprio: boolean): string {
  if (situacao === 'travado') return proprio ? `Você está escalado em ${servico.rotulo}: a marca fica enquanto o serviço existir.` : `Escalado em ${servico.rotulo}: tire o serviço antes.`;
  return `${proprio ? 'Você já está escalado' : 'Ele já está escalado'}: ${servico.rotulo}. Este horário não se marca.`;
}

/**
 * O mês do militar em blocos: cada dia tem uma faixa com os blocos do dia (tirados dos serviços que pedem voluntariado), em largura
 * proporcional à duração. Clicar no bloco marca só ele; no número, marca o dia inteiro; arrastar pelos blocos aplica a ação do primeiro.
 * 6.186.1 (sem coleta): só se mexe nos dias da janela (`dados.editavel`, de hoje ao fim do mês seguinte). O serviço em que o militar está escalado ocupa o bloco que toca (cinza, não se marca) e, se
 * considera o voluntariado, trava a marca que houver (cadeado). "Salvar" manda só os dias que mudaram. Que serviço é, diz a cor da faixa (com a legenda no alto), a dica do bloco e o toque nele (6.207).
 */
export function CalendarioDoVoluntariado({
  militar,
  mes,
  dados,
  aoSalvar,
  aoAlterar,
  focarAoAbrir = false,
  aoAbrir,
  guiaAberto = true,
  aoAbrirGuia,
  aoFecharGuia,
  soLeitura = false,
  proprio = false,
  avisoDoCabecalho,
  naFicha = false,
  avisoDeSalvo = null,
}: {
  /** quem se marca; na tela do próprio militar só o nome e o posto importam */
  militar: Pick<MilitarDoVoluntariado, 'posto' | 'nomeGuerra' | 'equipe' | 'jornada' | 'voluntarioPjes'>;
  mes: string;
  dados: VoluntariadoDoMilitar;
  /** grava os dias que mudaram (na Confecção, sem mudança, uma lista vazia só passa ao próximo); `soltarPendencia` tira o aviso de alteração pendente antes de navegar */
  aoSalvar: (dias: DiaDoVoluntariado[], soltarPendencia: () => void) => Promise<void>;
  /** A frase de "salvo" da tela (6.243, item 221): no celular ela aparece na barra de baixo, no lugar de "Alterações não salvas", até a próxima mudança; no computador a tela a põe depois do calendário. */
  avisoDeSalvo?: string | null;
  /** o mês passou a ter mudança por salvar: a tela tira o aviso de "salvo" */
  aoAlterar?: () => void;
  focarAoAbrir?: boolean;
  aoAbrir?: () => void;
  /** o guia "Como marcar" é da tela (não do militar): fechado, não volta ao passar para o próximo */
  guiaAberto?: boolean;
  aoAbrirGuia?: () => void;
  aoFecharGuia?: () => void;
  /** Unidade só de consulta: o mês se vê e não se marca (sem guia, atalhos, "Limpar" nem "Salvar"). */
  soLeitura?: boolean;
  /** O militar no próprio mês: muda o que o recado e o atalho das folgas dizem. */
  proprio?: boolean;
  /** O texto sob o nome, no lugar do da equipe (Meu voluntariado diz a unidade e o aviso do voluntário PJES). */
  avisoDoCabecalho?: ReactNode;
  /** Dentro da ficha do militar (6.115): sem o cabeçalho com o nome dele nem a moldura de cartão, que a seção da ficha já tem. */
  naFicha?: boolean;
}) {
  const blocos = dados.blocos.map((b) => ({ inicio: minutosDe(b.inicio), fim: minutosDe(b.fim) === 0 ? 1440 : minutosDe(b.fim) }));
  // o mês em duas camadas: os blocos inteiros (os cliques) e os outros horários (o painel do dia); `efetivas` é o mês inteiro, o que se vê e o que se envia
  const doServidor = dividirMarcas(marcasDoServidor(dados.faixas), blocos);
  const [par, setPar] = useState<Par>(doServidor);
  const efetivas = juntar(par.marcas, par.extras);
  const noServidor = juntar(doServidor.marcas, doServidor.extras);
  const marcacoes = dados.marcacoes ?? [];
  // o mês como o servidor tem: o que difere dele é o que ainda não foi salvo, e só esses dias vão no `PATCH`
  const [salvo, setSalvo] = useState<Marcas>(() => juntar(doServidor.marcas, doServidor.extras));
  const mudados = diasMudados(salvo, efetivas);
  const sujo = mudados.length > 0;
  const [recado, setRecado] = useState<string | null>(null);
  // o recado de um bloco só para ver, marcado pelo escalante (o toque no celular, 6.262), leva a bolinha de aviso e não o cadeado
  const [recadoDeMarca, setRecadoDeMarca] = useState(false);
  const [piscando, setPiscando] = useState<string | null>(null);
  const servicos = dados.servicos ?? [];
  // 6.276: os serviços de escalas em rascunho só se desenham (o fio tracejado): esta lista NUNCA vai para as contas de marcar, ocupar, travar, limpar, copiar, mesclar nem para as horas
  // só os que de fato desenham o fio (um serviço que vale no mesmo bloco manda no desenho): as legendas não explicam o que não aparece
  const rascunhos = (dados.servicosEmRascunho ?? []).filter((r) => blocos.some((b) => rascunhosDoBloco([r], servicos, r.data, b).length > 0));
  // a legenda: um quadradinho por serviço do mês (não por dia nem por turno), o do rascunho também, sem repetir o mesmo nome e cor
  const legenda = [...new Map([...servicos, ...rascunhos].map((x) => [`${x.servico}|${x.cor}`, x])).values()].sort((a, b) => a.servico.localeCompare(b.servico, 'pt-BR'));
  const hojeData = hoje();
  // a janela do mês: só nela se mexe; sem ela (mês passado, depois do seguinte, ou quem só consulta), o mês é só para ver
  const editavelNoDia = (d: string) => !soLeitura && dados.podeEditar && dados.editavel != null && d >= dados.editavel.de && d <= dados.editavel.ate;
  // os dias com um "outro horário" que ainda tem erro: enquanto houver, o mês não se salva
  const [comErroNoDia, setComErroNoDia] = useState<Set<string>>(new Set());
  // a versão dos painéis: Limpar, Copiar e a sincronização com o servidor refazem os painéis do zero (o rascunho que ficou nele não volta)
  const [versao, setVersao] = useState(0);
  const reiniciarPaineis = () => {
    setComErroNoDia(new Set());
    setVersao((v) => v + 1);
  };
  usePendencia('voluntariado', sujo);
  useEffect(() => {
    if (sujo) aoAlterar?.();
    // só quando passa a ter mudança
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sujo]);
  // o servidor trouxe outro conteúdo (gravação, volta à janela, recusa): sem mudança por salvar, o mês vem dele; com mudança, os dois se juntam (ver `mesclarComOServidor`)
  const doServidorAgora = JSON.stringify([dados.faixas, servicos, dados.editavel]);
  const [visto, setVisto] = useState(doServidorAgora);
  const [mesclas, setMesclas] = useState(0);
  if (doServidorAgora !== visto) {
    const servidor = juntar(doServidor.marcas, doServidor.extras);
    setVisto(doServidorAgora);
    setPar(sujo ? dividirMarcas(mesclarComOServidor(efetivas, salvo, servidor, blocos, servicos, editavelNoDia), blocos) : doServidor);
    setSalvo(servidor);
    setMesclas((n) => n + 1);
    reiniciarPaineis();
  }
  const vezDoServidor = useRef(mesclas);
  vezDoServidor.current = mesclas;
  const { salvando, travar } = useTrava();
  const [erro, setErro] = useState<string | null>(null);

  const gravar = travar(async () => {
    setErro(null);
    if (comErroNoDia.size > 0) {
      setErro('Corrija os horários com erro antes de salvar.');
      return;
    }
    // sem mudança não há o que salvar (o botão fica desligado, e o Enter não grava)
    if (mudados.length === 0) return;
    setRecado(null);
    const vez = vezDoServidor.current;
    try {
      // se o mês do servidor já chegou enquanto gravava, a base é ele: não se volta à de antes
      await aoSalvar(mudados, () => flushSync(() => vezDoServidor.current === vez && setSalvo(efetivas)));
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  // arrastar pelos blocos: a ação (marcar ou desmarcar) é a do primeiro bloco e vale até soltar
  const arrasto = useRef<'marcar' | 'desmarcar' | null>(null);
  // tipo do último ponteiro apertado: o toque marca no clique (sem rolagem), não no apertar
  const ponteiro = useRef<string>('mouse');
  // 6.289: o toque longo (500 ms) mostra quem marcou, sem marcar nem desmarcar; mexer o dedo mais de 8 px antes é rolagem e o desarma. `segurou` vale do disparo até o clique que o navegador manda ao soltar
  const toqueLongo = useRef<{ timer: number; id: number; de: { x: number; y: number } } | null>(null);
  const segurou = useRef(false);
  const desarmarToqueLongo = () => {
    if (!toqueLongo.current) return;
    window.clearTimeout(toqueLongo.current.timer);
    toqueLongo.current = null;
  };
  // o temporizador não sobrevive à tela
  useEffect(() => desarmarToqueLongo, []);
  const grade = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const soltar = () => (arrasto.current = null);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    return () => {
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
    };
  }, []);
  const dias = diasDoMes(mes);
  const algumEditavel = dias.some(editavelNoDia);
  const amostraDe = (considera: boolean) => {
    const cor = servicos.find((x) => x.consideraVoluntariado === considera)?.cor;
    return (cor ? { '--serv': estiloDaMarca(cor).backgroundColor } : {}) as CSSProperties;
  };
  const servicosDoDia = (d: string) => servicos.filter((x) => x.data === d);
  const livresNoDia = (d: string) => blocos.filter((b) => servicosDoBloco(servicos, d, b).length === 0);
  /** Troca os dias editáveis do mês pelo que `novo` disser (só os blocos sem serviço mudam: o que está no bloco ocupado ou travado fica). */
  const trocarDias = (novo: (d: string, atual: Faixa[]) => Faixa[]) => {
    setRecado(null);
    setPar((p) => {
      const juntas = juntar(p.marcas, p.extras);
      const tudo: Marcas = new Map(juntas);
      for (const d of dias.filter(editavelNoDia)) tudo.set(d, novo(d, juntas.get(d) ?? []));
      return dividirMarcas(tudo, blocos);
    });
    reiniciarPaineis();
  };
  const marcarLivres = (alvos: string[]) => trocarDias((d, atual) => (alvos.includes(d) ? unirFaixas([...atual, ...livresNoDia(d)]) : atual));
  const limpar = () => trocarDias((d, atual) => faixasSoNosServicos(atual, blocos, d, servicos));
  const copiarDoAnterior = () => {
    const anteriores = copiarDoMes(dados.doMesAnterior, mes);
    trocarDias((d, atual) => {
      let doMesDeAntes = new Map([[d, anteriores.get(d) ?? []]]) as Marcas;
      for (const b of blocos) if (servicosDoBloco(servicos, d, b).length > 0) doMesDeAntes = tirarBloco(doMesDeAntes, d, b);
      return unirFaixas([...faixasSoNosServicos(atual, blocos, d, servicos), ...(doMesDeAntes.get(d) ?? [])]);
    });
  };
  const avisarMarca = (d: string, k: number, texto: string) => {
    setRecadoDeMarca(true);
    setRecado(`${texto[0]!.toUpperCase()}${texto.slice(1)}.`);
    setPiscando(`${d}|${k}`);
  };
  const avisarBloco = (d: string, k: number, situacao: 'ocupado' | 'travado', servico: ServicoNoVoluntariado) => {
    setRecadoDeMarca(false);
    setRecado(recadoDe(situacao, servico, proprio));
    setPiscando(`${d}|${k}`);
  };
  const irPara = (dia: string) => grade.current?.querySelector<HTMLElement>(`[data-dia="${dia}"]`)?.focus();
  useEffect(() => {
    if (!focarAoAbrir) return;
    irPara(dias[0]!);
    aoAbrir?.();
    // só ao montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const aoTeclar = (e: React.KeyboardEvent, dia: string) => {
    const passo = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
    if (passo === undefined) return;
    e.preventDefault();
    const destino = dias[dias.indexOf(dia) + passo];
    if (destino) irPara(destino);
  };
  const anterior = somarMeses(mes, -1);
  const brancos = diaDaSemana(dias[0]!);
  const equipe = militar.jornada === 'adm' ? 'ADM.' : militar.equipe ? `Equipe ${militar.equipe}.` : 'Sem equipe.';
  const aviso = militar.voluntarioPjes ? '' : ' Não é voluntário PJES: os horários valem só para diárias.';
  const cortes = cortesDosBlocos(blocos);
  const avisoDoBloco = recado && (
    <p role="status" aria-label="Aviso do calendário" className="flex items-start gap-2 rounded-controle bg-pendencia-fundo px-2.5 py-2 text-apoio font-medium text-pendencia">
      {recadoDeMarca ? <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" /> : <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />}
      <span>{recado}</span>
    </p>
  );
  const rotuloDoBloco = (dia: number, b: Faixa) => `Dia ${dia}, ${textoMinutos(b.inicio)} às ${textoMinutos(b.fim, true)}`;
  // celular: um dia por linha, só toque (o arrasto não vale: deslizar o dedo rola a página)
  const celular = useEhCelular();

  return (
    <section className={cn('grid content-start gap-3.5', !naFicha && 'rounded-xl border border-linha bg-superficie p-4')}>
      {!naFicha && (
        <header className="grid gap-1">
          <h2 className="font-cond text-2xl leading-tight font-semibold">{`${militar.posto} ${militar.nomeGuerra}`}</h2>
          <p className="text-apoio text-apagado">{avisoDoCabecalho ?? `${equipe}${aviso}`}</p>
          {algumEditavel && <button type="button" onClick={() => aoAbrirGuia?.()} className="justify-self-start rounded text-apoio text-vinho-texto underline underline-offset-2">Como marcar</button>}
        </header>
      )}

      {/* 6.186.1: por que se pode (ou não) editar o voluntariado de outro */}
      {dados.motivoDaEdicao && (
        <p className={cn('flex items-start gap-2 rounded-controle bg-passa px-2.5 py-2 text-apoio', dados.podeEditar ? 'text-tinta' : 'text-apagado')}>
          {dados.podeEditar ? <Pencil aria-hidden className="mt-0.5 size-3.5 shrink-0 text-apagado" /> : <Eye aria-hidden className="mt-0.5 size-3.5 shrink-0 text-apagado" />}
          <span>{dados.motivoDaEdicao}</span>
        </p>
      )}

      {guiaAberto && algumEditavel && <GuiaComoMarcar blocos={blocos} celular={celular} aoFechar={() => aoFecharGuia?.()} />}

      {legenda.length > 0 && (
        <ul aria-label="Serviços do mês" className="flex flex-wrap gap-x-4 gap-y-1 text-apoio">
          {legenda.map((x) => (
            <li key={`${x.servico}|${x.cor}`} className="inline-flex items-center gap-1.5">
              <QuadradoDaCor cor={x.cor} ajustada />
              {x.servico}
            </li>
          ))}
        </ul>
      )}

      {/* só no celular: a régua dos cortes, parada no topo da rolagem, com as mesmas colunas e bordas das linhas dos dias (no computador, o horário aparece ao passar o mouse e no guia) */}
      {celular && (
        <div aria-hidden className="sticky top-[calc(var(--faixa)+3.5rem)] z-10 grid gap-1 bg-superficie">
          <div className="grid grid-cols-[3.5rem_1fr_2.75rem] gap-x-2 rounded-md border border-transparent p-1.5">
            <span />
            <div data-rotulos-dos-cortes className="relative h-4 border border-transparent text-xs text-apagado">
              {cortes.map((c, i) => {
                // as pontas ficam na borda da faixa (o último corte é a meia-noite do dia seguinte: "00h"); os do meio, centrados no corte
                const ultimo = i === cortes.length - 1;
                return (
                  <span key={c} className={cn('absolute', i > 0 && !ultimo && '-translate-x-1/2')} style={ultimo ? { right: 0 } : { left: `${(c / 1440) * 100}%` }}>{hh(c % 1440)}</span>
                );
              })}
            </div>
            <span />
          </div>
        </div>
      )}

      <div ref={grade} role="group" aria-label="Calendário do voluntariado" data-disposicao={celular ? 'linhas' : 'calendario'} onKeyDown={!algumEditavel ? undefined : (e) => { if (e.key === 'Enter' && (e.target as HTMLElement).closest('[data-dia],[data-estado]')) { e.preventDefault(); void gravar(); } }} className={cn(celular ? 'grid gap-2' : 'grid grid-cols-7 gap-2')}>
        {!celular && SEMANA.map((s) => <span key={s} aria-hidden className="text-center text-xs text-apagado">{s}</span>)}
        {!celular && Array.from({ length: brancos }, (_, i) => <span key={`b${i}`} aria-hidden />)}
        {dias.map((d) => {
          const n = Number(d.slice(8));
          const fds = [0, 6].includes(diaDaSemana(d));
          const editavel = editavelNoDia(d);
          const passado = d < hojeData;
          const situacoes = blocos.map((b) => situacaoDoBloco(d, b, efetivas, servicos));
          const livres = livresNoDia(d);
          const ocupadoInteiro = livres.length === 0;
          const cheioNosLivres = livres.length > 0 && livres.every((b) => estadoDoBloco(efetivas, d, b) === 'cheio');
          const algum = situacoes.some((x) => x.situacao === 'marcado' || x.situacao === 'travado');
          const numero = (
            <>
              {n}
              {celular && <span data-diasemana className="ml-1 text-xs font-normal text-apagado">{SEMANA[diaDaSemana(d)]}</span>}
              {d === hojeData && !celular && <span className="ml-1 text-xs font-semibold text-vinho-texto @max-[7rem]:sr-only">hoje</span>}
            </>
          );
          return (
            <div
              key={d}
              data-linha-do-dia={d}
              className={cn(
                celular ? 'grid grid-cols-[3.5rem_1fr_2.75rem] items-center gap-x-2 gap-y-1 rounded-md border p-1.5' : '@container grid content-start gap-1.5 rounded-md border p-1.5',
                fds && 'bg-realce/[0.03]',
                algum ? 'border-tinta' : 'border-linha',
                passado && 'opacity-50',
                d === hojeData && 'shadow-[inset_0_3px_0_var(--color-vinho-texto)]',
              )}
            >
              {/* o número do dia e, do lado oposto, o botão "Outro horário" (no celular a linha tem três colunas: número, blocos, botão) */}
              <div className={cn(celular ? 'contents' : 'flex items-center justify-between gap-1')}>
                {!editavel ? (
                  <span data-dia={d} className={cn('justify-self-start font-cond text-base font-semibold', celular ? 'col-start-1 row-start-1 flex h-10 items-center' : 'flex min-h-7 min-w-8 items-center px-1')}>
                    {numero}
                  </span>
                ) : (
                  <button
                    type="button"
                    data-dia={d}
                    // todo ocupado não há o que marcar (6.191): a tecla fica, para o teclado andar pelo mês, e não faz nada
                    aria-label={ocupadoInteiro ? `Dia ${n}: ocupado` : `Dia ${n}: ${cheioNosLivres ? 'desmarcar' : 'marcar'} o dia inteiro`}
                    title={ocupadoInteiro ? 'Ocupado' : `${cheioNosLivres ? 'Desmarcar' : 'Marcar'} o dia inteiro`}
                    aria-disabled={ocupadoInteiro ? true : undefined}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      ponteiro.current = e.pointerType;
                      arrasto.current = null;
                      if (e.pointerType !== 'mouse') return;
                      const acao = cheioNosLivres ? 'desmarcar' : 'marcar';
                      arrasto.current = acao;
                      setRecado(null);
                      setPar((p) => marcarOuTirar(p, d, livres, acao));
                    }}
                    onPointerEnter={(ev) => {
                      const acao = arrasto.current;
                      if (acao && ev.pointerType === 'mouse') setPar((p) => marcarOuTirar(p, d, livres, acao));
                    }}
                    // o clique do mouse já foi tratado ao apertar; o do toque, do teclado e dos leitores de tela marca aqui
                    onClick={(e) => (e.detail === 0 || ponteiro.current !== 'mouse') && (setRecado(null), setPar((p) => marcarOuTirar(p, d, livres, cheioNosLivres ? 'desmarcar' : 'marcar')))}
                    onKeyDown={(e) => aoTeclar(e, d)}
                    className={cn(
                      // uma tecla: igual em qualquer estado do dia; ao apertar "afunda"
                      CLASSE_DA_TECLA,
                      'inline-flex items-center justify-self-start',
                      ocupadoInteiro ? 'cursor-not-allowed text-apagado' : 'hover:border-apagado hover:bg-accent active:translate-y-px active:shadow-none',
                      celular ? 'col-start-1 row-start-1 h-10' : 'min-h-7 min-w-8',
                    )}
                  >
                    {numero}
                  </button>
                )}
                <div className={cn(celular && 'col-start-3 row-start-1')}>
                  <OutroHorario
                    key={`${d}|${versao}`}
                    dia={n}
                    celular={celular}
                    soLeitura={!editavel}
                    faixas={par.extras.get(d) ?? []}
                    servicos={servicosDoDia(d)}
                    conflito={(f) => {
                      const s = servicosDoBloco(servicos, d, f)[0];
                      return s ? recadoDe('ocupado', s, proprio) : null;
                    }}
                    aoMudar={(outras, comErro) => {
                      setRecado(null);
                      setPar((p) => {
                        const extras = new Map(p.extras);
                        if (outras.length) extras.set(d, outras);
                        else extras.delete(d);
                        return { ...p, extras };
                      });
                      setComErroNoDia((s) => {
                        const novo = new Set(s);
                        if (comErro) novo.add(d);
                        else novo.delete(d);
                        return novo;
                      });
                    }}
                  />
                </div>
              </div>
              <div className={cn('flex h-7 rounded border border-linha', celular && 'col-start-2 row-start-1')} style={{ touchAction: 'manipulation' }}>
                {blocos.map((b, k) => {
                  const { situacao, servico } = situacoes[k]!;
                  const e = estadoDoBloco(efetivas, d, b);
                  const horario = `${textoMinutos(b.inicio)} às ${textoMinutos(b.fim, true)}`;
                  // todos os serviços que tocam o bloco vão na dica e no recado (o nome acessível fica com o que explica a situação)
                  const rotulos = servicosDoBloco(servicos, d, b).map((x) => x.rotulo).join(' e ');
                  // 6.262: só o pedaço marcado se pinta, cada um com o desenho de quem marcou; o do escalante diz na dica e no nome quem foi e quando
                  const pintura = situacao === 'ocupado' ? [] : pinturaDoBloco(efetivas, noServidor, marcacoes, d, b, proprio);
                  const doEscalante = [...new Set(pintura.flatMap((p) => (p.texto ? [p.texto] : [])))].join('; ');
                  // 6.276: o serviço em rascunho só aparece num bloco marcado ou livre (o que vale ocupa ou trava e leva o desenho dele); a dica e o nome o dizem, e o fio tracejado o marca
                  const doRascunho = situacao === 'marcado' || situacao === 'livre' ? rascunhosDoBloco(rascunhos, servicos, d, b) : [];
                  const emRascunho = doRascunho.length > 0 ? `${TEXTO_DO_RASCUNHO} ${doRascunho.map((x) => x.rotulo).join(' e ')}` : '';
                  const dica = juntarDica(juntarDica(situacao === 'travado' ? `Escalado em ${rotulos}` : situacao === 'ocupado' ? rotulos : horario, emRascunho), doEscalante);
                  const nomeSemMarca = `${rotuloDoBloco(n, b)}${situacao === 'ocupado' ? `: ocupado, ${servico!.rotulo}` : situacao === 'travado' ? `: marcado e travado, ${servico!.rotulo}` : ''}`;
                  const nome = juntarDica(juntarDica(nomeSemMarca, emRascunho), doEscalante);
                  const fio = doRascunho.length > 0 && <span aria-hidden data-rascunho className={cn('pointer-events-none absolute inset-x-0 bottom-px', CLASSE_DO_FIO)} style={estiloDoFio(doRascunho[0]!.cor)} />;
                  const tinta = pintura.length > 0 && (
                    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ borderRadius: 'inherit' }}>
                      {pintura.map((p) => (
                        <span key={`${p.inicio}-${p.fim}-${p.por}`} data-pintura={p.por} className={cn('absolute inset-y-0', p.por === 'militar' ? 'bg-vinho' : LISTRADO)} style={{ left: `${((p.inicio - b.inicio) / (b.fim - b.inicio)) * 100}%`, width: `${((p.fim - p.inicio) / (b.fim - b.inicio)) * 100}%` }} />
                      ))}
                    </span>
                  );
                  const comum = cn(
                    'min-w-0 border-r border-linha first:rounded-l last:rounded-r last:border-r-0',
                    situacao === 'ocupado' && 'bg-ocupado after:absolute after:inset-x-0 after:bottom-0 after:h-1.5 after:bg-[var(--serv)]',
                    situacao === 'travado' && 'bg-superficie after:absolute after:inset-x-0 after:bottom-0 after:h-1.5 after:bg-[var(--serv)]',
                    (situacao === 'marcado' || situacao === 'livre') && 'bg-superficie',
                    'relative',
                    piscando === `${d}|${k}` && 'pisca-bloco',
                  );
                  const estilo = { flex: b.fim - b.inicio, ...(servico ? { '--serv': estiloDaMarca(servico.cor).backgroundColor } : {}) } as CSSProperties;
                  // o fundo vinho do cadeado o mantém à vista sobre o branco do bloco só em parte marcado e sobre as listras do escalante (6.262)
                  const cadeado = situacao === 'travado' && (
                    <span aria-hidden data-cadeado className="absolute top-[calc(50%-3px)] left-1/2 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-vinho">
                      <Lock className="size-3 text-white" />
                    </span>
                  );
                  // só para ver, mas com serviço: o toque diz qual é (no celular não há dica ao passar o dedo)
                  if (!editavel && (situacao === 'ocupado' || situacao === 'travado')) {
                    return (
                      // o Enter aqui mostra o serviço (o clique do botão), e não salva o mês como o resto do calendário
                      <button key={k} type="button" aria-label={nome} title={dica} data-estado={e} style={estilo} className={cn(comum, 'focus-visible:z-10')} onClick={() => avisarBloco(d, k, situacao, { ...servico!, rotulo: rotulos })} onKeyDown={(ev) => ev.key === 'Enter' && ev.stopPropagation()} onAnimationEnd={() => setPiscando(null)}>
                        {tinta}
                        {cadeado}
                      </button>
                    );
                  }
                  if (!editavel) {
                    // só para ver: o mesmo desenho do bloco, sem botão; o estado vai no nome (a cor sozinha não diz nada ao leitor de tela)
                    const estado = e === 'cheio' ? ': marcado' : e === 'parcial' ? ': marcado em parte' : ': não marcado';
                    const rotuloDoEstado = juntarDica(juntarDica(`${nomeSemMarca}${estado}`, emRascunho), doEscalante);
                    // marcado pelo escalante ou com serviço em rascunho: o toque (no celular não há dica ao passar o dedo) diz quem marcou e quando, e que o serviço ainda pode mudar
                    if (doEscalante || emRascunho) {
                      return (
                        <button key={k} type="button" aria-label={rotuloDoEstado} title={dica} data-estado={e} style={estilo} className={cn(comum, 'focus-visible:z-10')} onClick={() => avisarMarca(d, k, [emRascunho, doEscalante && `${doEscalante[0]!.toUpperCase()}${doEscalante.slice(1)}`].filter(Boolean).join('. '))} onKeyDown={(ev) => ev.key === 'Enter' && ev.stopPropagation()} onAnimationEnd={() => setPiscando(null)}>
                          {tinta}
                          {fio}
                        </button>
                      );
                    }
                    return (
                      <div key={k} role="img" aria-label={rotuloDoEstado} title={dica} data-estado={e} style={estilo} className={comum}>
                        {tinta}
                      </div>
                    );
                  }
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-label={nome}
                      aria-disabled={situacao === 'ocupado' || situacao === 'travado' ? true : undefined}
                      aria-pressed={situacao === 'travado' ? true : situacao === 'ocupado' ? undefined : e === 'cheio' ? true : e === 'parcial' ? 'mixed' : false}
                      title={dica}
                      data-estado={e}
                      onAnimationEnd={() => setPiscando(null)}
                      onPointerDown={(ev) => {
                        if (ev.button !== 0) return;
                        ponteiro.current = ev.pointerType;
                        arrasto.current = null;
                        segurou.current = false;
                        // um segundo dedo (a pinça) não é toque longo: desarma o que estava armado e não arma outro
                        const jaArmado = toqueLongo.current !== null && toqueLongo.current.id !== ev.pointerId;
                        desarmarToqueLongo();
                        // 6.289: no toque, segurar o dedo diz quem marcou (o bloco sem frase também não marca ao ser segurado); o ocupado e o travado seguem como eram (o clique mostra o serviço)
                        if (ev.pointerType === 'touch' && !jaArmado && situacao !== 'ocupado' && situacao !== 'travado') {
                          toqueLongo.current = {
                            id: ev.pointerId,
                            de: { x: ev.clientX, y: ev.clientY },
                            timer: window.setTimeout(() => {
                              toqueLongo.current = null;
                              segurou.current = true;
                              if (doEscalante) avisarMarca(d, k, doEscalante);
                            }, TOQUE_LONGO_MS),
                          };
                        }
                        // no toque, a marcação vem no clique (se o dedo rolar a página, nada é marcado)
                        if (ev.pointerType !== 'mouse' || situacao === 'ocupado' || situacao === 'travado') return;
                        const acao: 'marcar' | 'desmarcar' = e === 'cheio' ? 'desmarcar' : 'marcar';
                        arrasto.current = acao;
                        setRecado(null);
                        setPar((p) => alternarSe(p, d, b, acao));
                      }}
                      onPointerEnter={(ev) => {
                        const acao = arrasto.current;
                        if (acao && ev.pointerType === 'mouse' && situacao !== 'ocupado' && situacao !== 'travado') setPar((p) => alternarSe(p, d, b, acao));
                      }}
                      onPointerMove={(ev) => {
                        const t = toqueLongo.current;
                        if (t && ev.pointerId === t.id && rolouDemais(t.de, { x: ev.clientX, y: ev.clientY })) desarmarToqueLongo();
                      }}
                      onPointerUp={() => {
                        desarmarToqueLongo();
                        // soltar o dedo apaga a frase do toque longo; o clique que vem em seguida é engolido abaixo
                        if (segurou.current) setRecado(null);
                      }}
                      onPointerCancel={() => {
                        desarmarToqueLongo();
                        if (segurou.current) setRecado(null);
                        segurou.current = false;
                      }}
                      // o menu do navegador do toque longo (Android) não abre por cima do bloco que está sendo segurado
                      onContextMenu={(ev) => {
                        if (ponteiro.current === 'touch' && (segurou.current || toqueLongo.current)) ev.preventDefault();
                      }}
                      onClick={(ev) => {
                        // o clique que o navegador manda ao soltar o toque longo não marca nem desmarca; o navegador que não o manda (a tela de toque do Windows, o long-tap do Android) deixa `segurou`
                        // preso, e o clique do teclado (`detail` 0: Enter, Espaço) que vem depois marca como sempre
                        if (segurou.current) {
                          segurou.current = false;
                          if (ev.detail !== 0) return;
                        }
                        if (situacao === 'ocupado' || situacao === 'travado') return avisarBloco(d, k, situacao, { ...servico!, rotulo: rotulos });
                        if (ev.detail === 0 || ponteiro.current !== 'mouse') {
                          setRecado(null);
                          setPar((p) => alternarSe(p, d, b, 'alternar'));
                        }
                      }}
                      onKeyDown={(ev) => aoTeclar(ev, d)}
                      style={estilo}
                      className={cn('group select-none [-webkit-touch-callout:none]', comum, situacao === 'ocupado' || situacao === 'travado' ? 'cursor-not-allowed focus-visible:z-10' : 'hover:brightness-95 focus-visible:z-10')}
                    >
                      {tinta}
                      {fio}
                      {cadeado}
                      {situacao !== 'ocupado' && situacao !== 'travado' && (
                        <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 hidden -translate-x-1/2 rounded bg-tinta px-1.5 py-0.5 text-xs whitespace-nowrap text-superficie group-hover:block group-focus-visible:block">
                          {juntarDica(juntarDica(horario, emRascunho), doEscalante)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {faixasForaDosBlocos(efetivas, d, cortes).length > 0 && (
                <p data-outras className={cn('flex flex-wrap gap-x-2 text-xs leading-4 text-apagado', celular && 'col-span-2 col-start-2 row-start-2')}>
                  {faixasForaDosBlocos(efetivas, d, cortes).map((f) => <span key={f.inicio}>{`${textoMinutos(f.inicio)} às ${textoMinutos(f.fim, true)}`}</span>)}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* a legenda; o fio das duas últimas amostras leva a cor cadastrada de um serviço do mês */}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-apoio text-apagado">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3.5 w-5.5 rounded-xs bg-vinho" />Marcado</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn('h-3.5 w-5.5 rounded-xs', LISTRADO)} />Marcado pelo escalante</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden style={amostraDe(false)} className="relative h-3.5 w-5.5 overflow-hidden rounded-xs bg-ocupado after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-[var(--serv)]" />Ocupado por um serviço</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden style={amostraDe(true)} className="relative grid h-3.5 w-5.5 place-items-center overflow-hidden rounded-xs bg-vinho after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-[var(--serv)]"><Lock className="size-2.5 text-white" /></span>Marcado e travado pelo serviço</span>
        {rascunhos.length > 0 && <span className="inline-flex items-center gap-1.5"><span aria-hidden className="relative h-3.5 w-5.5 rounded-xs bg-superficie"><span data-amostra-do-rascunho className={cn('absolute inset-x-0 bottom-px', CLASSE_DO_FIO)} style={estiloDoFio(rascunhos[0]!.cor)} /></span>Em rascunho (ainda pode mudar)</span>}
      </p>
      {!celular && avisoDoBloco}

      {algumEditavel && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="secundario" onClick={() => marcarLivres(fimDeSemana(mes))}>Todos os sábados e domingos</Button>
          {dados.folgas && (proprio || militar.equipe || dados.motivoDaEdicao) && (
            <Button type="button" size="sm" variant="secundario" onClick={() => marcarLivres(dados.folgas!.filter((d) => !servicos.some((x) => x.data === d)))}>
              {proprio ? 'Dias de folga da minha equipe' : militar.equipe ? `Dias de folga da equipe ${militar.equipe}` : 'Dias de folga da equipe dele'}
            </Button>
          )}
          <Button type="button" size="sm" variant="secundario" disabled={dados.doMesAnterior.length === 0} onClick={copiarDoAnterior}>
            {`Copiar de ${nomeDoMes(anterior)}`}
          </Button>
        </div>
      )}
      {/* no celular o resumo e o Salvar ficam numa barra fixa embaixo: o botão não fica depois das 31 linhas */}
      <div data-barra-de-salvar className={cn('grid gap-2', celular && 'sticky bottom-0 z-10 -mx-4 -mb-4 border-t border-linha bg-superficie px-4 py-3')}>
        {/* no celular o recado vai na barra fixa: depois das 31 linhas ele ficaria fora da tela */}
        {celular && avisoDoBloco}
        <p className="text-apoio break-words text-apagado">{textoDoRodape(semOsBlocosCinzas(efetivas, blocos, servicos))}</p>
        {algumEditavel && (
          <>
            {!celular && <p className="text-xs text-apagado">Atalhos de teclado: setas movem, espaço marca, Enter salva.</p>}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secundario" onClick={limpar} disabled={salvando}>Limpar</Button>
              <Button type="button" onClick={() => void gravar()} disabled={salvando || !sujo}>Salvar</Button>
              {sujo ? (
                <span role="status" aria-label="Alterações" className="text-xs text-pendencia">
                  {`Alterações não salvas: ${mudados.length} ${mudados.length === 1 ? 'dia' : 'dias'}`}
                </span>
              ) : celular && avisoDeSalvo ? (
                <span role="status" aria-label="Salvo" className="text-xs text-apagado">{avisoDeSalvo}</span>
              ) : null}
            </div>
            {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}
          </>
        )}
      </div>
    </section>
  );
}

/** As duas camadas do mês: os blocos inteiros e os outros horários (ver `dividirMarcas`). */
type Par = { marcas: Marcas; extras: Marcas };

/** Marca ou desmarca o dia inteiro (o número): todos os blocos com a mesma ação. */
function marcarOuTirar(p: Par, dia: string, blocos: Faixa[], acao: 'marcar' | 'desmarcar'): Par {
  let atual = p;
  for (const b of blocos) atual = alternarSe(atual, dia, b, acao);
  return atual;
}

/**
 * Aplica uma ação a um bloco: marcar, desmarcar ou alternar (cheio tira, o resto marca), sem inverter o que já está como a ação pede. Quem decide é o mês inteiro (blocos e outros
 * horários juntos); desmarcar tira o pedaço do bloco das duas camadas.
 */
function alternarSe(p: Par, dia: string, b: Faixa, acao: 'marcar' | 'desmarcar' | 'alternar'): Par {
  const estado: Estado = estadoDoBloco(juntar(p.marcas, p.extras), dia, b);
  const marcar = acao === 'alternar' ? estado !== 'cheio' : acao === 'marcar';
  if (marcar) return estado === 'cheio' ? p : { ...p, marcas: marcarBloco(p.marcas, dia, b) };
  return estado === 'vazio' ? p : { marcas: tirarBloco(p.marcas, dia, b), extras: tirarBloco(p.extras, dia, b) };
}
