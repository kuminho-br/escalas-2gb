import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MAXIMO_DE_ACUMULOS, mesPorExtenso, nomeDoMes, somarMeses, type PadroesDoMes } from 'contratos';
import { ChevronDown, Info, Lightbulb, Plus, X } from 'lucide-react';
import { Fragment, useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaFuncoesPadrao, gravarFuncoesPadrao } from '@/api/escala-do-mes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { cn } from '@/lib/utils';
import { temACnh, vagasDescobertas, type LinhaDoPadrao, type VagaDescoberta } from '@/lib/vagas-descobertas';

type Militar = PadroesDoMes['equipes'][number]['militares'][number];
/** O padrão de um militar na tela: `g` e `f` vazios são "sem padrão". Guarnição sem função conta como sem padrão (não vai na lista), e o acúmulo sem função também não. */
type Escolha = LinhaDoPadrao;
const SEM: Escolha = { g: '', f: '', acumulos: [], r: '' };
const completos = (a: Escolha) => a.acumulos.filter((x) => x.g && x.f);
const igual = (a: Escolha, b: Escolha) => a.g === b.g && a.f === b.f && (a.r ?? '') === (b.r ?? '') && JSON.stringify(completos(a)) === JSON.stringify(completos(b));
const doPadrao = (p: Militar['padrao']): Escolha => (p ? { g: p.guarnicaoId, f: p.funcaoId, acumulos: p.acumulos.map((a) => ({ g: a.guarnicaoId, f: a.funcaoId })), r: p.reservaId ?? '' } : SEM);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const COLUNAS = 'grid grid-cols-2 items-start gap-x-3 gap-y-1.5 md:grid-cols-[minmax(11.875rem,1.1fr)_minmax(12.5rem,1.15fr)_minmax(11.25rem,1fr)_2.75rem] lg:grid-cols-[minmax(10rem,1.1fr)_minmax(11rem,1.1fr)_minmax(9.5rem,1fr)_minmax(9.5rem,1fr)_2.75rem]';
const BOTAO_DO_ACUMULO = 'inline-flex size-11 shrink-0 items-center justify-center rounded-controle border border-linha bg-superficie text-tinta hover:bg-passa disabled:pointer-events-none disabled:text-apagado disabled:opacity-50 max-md:col-start-2 max-md:row-start-1 max-md:justify-self-end md:col-start-4 md:row-start-1 md:size-9 lg:col-start-5';

/** O rótulo da guarnição na lista: "Incêndio (ABT)", e ", só turno A" quando ela só existe numa das faixas. */
const rotuloDaGuarnicao = (g: PadroesDoMes['guarnicoes'][number]) => `${g.nome}${g.sigla ? ` (${g.sigla})` : ''}${g.turnos.length === 1 ? `, só turno ${g.turnos[0]}` : ''}`;

/**
 * "Funções padrão" (6.182): a guarnição e a função em que a pré-escala põe cada militar do Pronto nos turnos A e B do mês. Uma janela por cima da Escala do mês (modal, como "Gerar pré-escala", mais larga; no
 * celular ocupa a tela). As equipes são painéis que abrem e fecham, na ordem do ciclo, e dentro de cada uma os militares vêm do mais antigo ao mais moderno. Tudo se salva de uma vez, pela barra do pé; fechar
 * com mudanças pergunta antes. Num mês sem padrões gravados, a janela abre com os do mês anterior ("Copiado de dezembro"): só vale quando a pessoa salva.
 * 6.192: o "+" no fim da linha acrescenta as funções que o militar acumula, e o alto de cada equipe mostra as vagas do mínimo sem ninguém, com quem pode cobrir cada uma.
 * 6.193: a lista "Reserva" diz quem da equipe assume a vaga principal nos dias em que o titular está afastado.
 */
export function FuncoesPadrao({ escalaId, unidadeId, mes, nomeDaEscala, aoFechar }: { escalaId: string; unidadeId: string; mes: string; nomeDaEscala: string; aoFechar: () => void }) {
  const dados = useQuery(consultaFuncoesPadrao(escalaId, unidadeId, mes));
  if (!dados.data) {
    return (
      <Dialog open onOpenChange={(v) => !v && aoFechar()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Funções padrão</DialogTitle>
            <DialogDescription className="sr-only">A guarnição e a função em que a pré-escala põe cada militar do Pronto.</DialogDescription>
          </DialogHeader>
          {dados.isPending && <Espera />}
          {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
        </DialogContent>
      </Dialog>
    );
  }
  return <Janela dados={dados.data} escalaId={escalaId} unidadeId={unidadeId} mes={mes} nomeDaEscala={nomeDaEscala} aoFechar={aoFechar} />;
}

function Janela({ dados, escalaId, unidadeId, mes, nomeDaEscala, aoFechar }: { dados: PadroesDoMes; escalaId: string; unidadeId: string; mes: string; nomeDaEscala: string; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const id = useId();
  const militares = dados.equipes.flatMap((e) => e.militares);
  const inicial = new Map<string, Escolha>(militares.map((m) => [m.militarId, doPadrao(m.padrao)]));
  const [escolhas, setEscolhas] = useState<Map<string, Escolha>>(() => new Map(inicial));
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const guarnicaoDe = new Map(dados.guarnicoes.map((g) => [g.guarnicaoId, g]));
  const escolha = (m: Militar) => escolhas.get(m.militarId) ?? SEM;
  const funcaoEscolhida = (m: Militar) => guarnicaoDe.get(escolha(m).g)?.funcoes.find((f) => f.funcaoId === escolha(m).f);
  const mudou = (m: Militar) => !igual(escolha(m), inicial.get(m.militarId) ?? SEM);
  const mudancas = militares.filter(mudou).length;
  // 6.197: o que saiu sozinho também se grava, mesmo sem mudança da pessoa
  const saidas = militares.reduce((n, m) => n + m.acumulosQueSairam.length, 0);
  const nomeDoMesNovo = nomeDoMes(mes);

  // a equipe abre sozinha quando tem algo a ver: alguém sem padrão ou um padrão que pede uma CNH que o militar não tem (lido uma vez, ao abrir)
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set(dados.equipes.filter((e) => pendenciasDe(e.militares, (m) => inicial.get(m.militarId) ?? SEM, guarnicaoDe).length > 0).map((e) => e.equipeId)));

  /** Por que a função não serve a este militar: "pede CNH D", "cheia, 1 de 1" (os da mesma equipe com aquele padrão contra o máximo), ou nada. */
  const motivoDaFuncao = (m: Militar, equipeId: string, guarnicaoId: string, f: PadroesDoMes['guarnicoes'][number]['funcoes'][number]): string | null => {
    if (f.cnhExigida && !temACnh(m, f.cnhExigida)) return `pede CNH ${f.cnhExigida}`;
    const doutros = dados.equipes.find((e) => e.equipeId === equipeId)!.militares.filter((o) => o.militarId !== m.militarId && escolha(o).g === guarnicaoId && escolha(o).f === f.funcaoId).length;
    return f.maximo !== null && doutros >= f.maximo ? `cheia, ${doutros} de ${f.maximo}` : null;
  };

  const trocar = (m: Militar, novo: Escolha) => setEscolhas((antes) => new Map(antes).set(m.militarId, novo));
  // "sem padrão" leva os acúmulos junto; a vaga que passa a ser a principal deixa de ser acúmulo
  const trocarPrincipal = (m: Militar, g: string, f: string) => trocar(m, g ? { g, f, acumulos: escolha(m).acumulos.filter((a) => !(a.g === g && a.f === f)), r: f === dados.funcaoDoAdjuntoId ? '' : escolha(m).r } : SEM);
  const trocarAcumulo = (m: Militar, i: number, novo: { g: string; f: string } | null) =>
    trocar(m, { ...escolha(m), acumulos: novo ? escolha(m).acumulos.map((a, j) => (j === i ? novo : a)) : escolha(m).acumulos.filter((_, j) => j !== i) });

  // a função do adjunto de dia não se acumula: não é oferecida, nem a guarnição que só tem ela
  const acumulaveis = (g: PadroesDoMes['guarnicoes'][number]) => g.funcoes.filter((f) => f.funcaoId !== dados.funcaoDoAdjuntoId);

  /** Por que o acúmulo não serve: "já é dele", "pede CNH D" ou "cheia, 1 de 1" (aqui contam os da equipe que a têm como principal ou acumulada). */
  const motivoDoAcumulo = (m: Militar, equipeId: string, i: number, guarnicaoId: string, f: PadroesDoMes['guarnicoes'][number]['funcoes'][number]): string | null => {
    const e = escolha(m);
    const mesma = (a: { g: string; f: string }) => a.g === guarnicaoId && a.f === f.funcaoId;
    if (mesma(e) || e.acumulos.some((a, j) => j !== i && mesma(a))) return 'já é dele';
    if (!temACnh(m, f.cnhExigida)) return `pede CNH ${f.cnhExigida}`;
    const doutros = dados.equipes.find((x) => x.equipeId === equipeId)!.militares.filter((o) => o.militarId !== m.militarId && (mesma(escolha(o)) || escolha(o).acumulos.some(mesma))).length;
    return f.maximo !== null && doutros >= f.maximo ? `cheia, ${doutros} de ${f.maximo}` : null;
  };
  const tentarFechar = () => (mudancas > 0 ? setSaindo(true) : aoFechar());
  const salvar = travar(async () => {
    setErro(null);
    try {
      const padroes = militares.flatMap((m) => {
        const e = escolha(m);
        return e.g && e.f ? [{ militarId: m.militarId, guarnicaoId: e.g, funcaoId: e.f, acumulos: completos(e).map((a) => ({ guarnicaoId: a.g, funcaoId: a.f })), reservaId: e.r || null }] : [];
      });
      await gravarFuncoesPadrao(queryClient, escalaId, unidadeId, mes, padroes);
      avisar({ texto: `Padrões de ${nomeDoMesNovo} salvos.` });
      aoFechar();
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  return (
    <Dialog open onOpenChange={(v) => !v && tentarFechar()}>
      <DialogContent className="max-h-[88dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-[58.75rem] lg:max-w-[min(70rem,calc(100%-2rem))] max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none">
        <DialogHeader className="border-b border-linha px-4 pt-4 pr-12 pb-3 sm:px-6 sm:pt-5">
          <DialogTitle className="font-cond text-bloco font-semibold">Funções padrão</DialogTitle>
          <DialogDescription>
            {nomeDaEscala}, {mesPorExtenso(mes)}. A pré-escala põe cada militar nesta guarnição e nesta função nos turnos A e B do Pronto.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto bg-fundo px-3 pt-1 pb-4 sm:px-6 sm:pb-5">
          {dados.origem !== 'gravado' && (
            <p role="status" className="mt-3.5 mb-1 flex items-start gap-2 rounded-controle border border-linha bg-superficie px-3 py-2.5 text-apoio">
              <Info aria-hidden className="mt-px size-4 shrink-0 text-apagado" />
              {dados.origem === 'copiado' ? (
                <span>
                  <b className="font-semibold">Copiado de {nomeDoMes(dados.copiadoDe ?? somarMeses(mes, -1))}.</b> O que você mudar aqui vale só para {nomeDoMesNovo} e para esta escala.
                </span>
              ) : (
                <span>
                  <b className="font-semibold">Primeiro mês com funções padrão.</b> Todos começam sem padrão, fora o adjunto de dia sugerido em cada equipe.
                </span>
              )}
            </p>
          )}

          {dados.equipes.map((e) => {
            const aberta = abertas.has(e.equipeId);
            const painel = `${id}-${e.equipeId}`;
            const pendencias = pendenciasDe(e.militares, escolha_de(escolhas), guarnicaoDe);
            const comFuncao = e.militares.filter((m) => escolha(m).g && escolha(m).f).length;
            return (
              <section key={e.equipeId} className="mt-3 overflow-hidden rounded-superficie border border-linha bg-superficie">
                <h4>
                  <button
                    type="button"
                    aria-expanded={aberta}
                    aria-controls={aberta ? painel : undefined}
                    onClick={() => setAbertas((antes) => { const novo = new Set(antes); if (novo.has(e.equipeId)) novo.delete(e.equipeId); else novo.add(e.equipeId); return novo; })}
                    className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 bg-passa px-3.5 py-2.5 text-left hover:bg-linha/60"
                  >
                    <ChevronDown aria-hidden className={cn('size-4 shrink-0 self-center text-apagado transition-transform', !aberta && '-rotate-90')} />
                    <b className="font-cond text-bloco font-semibold">{e.nome}</b>{' '}
                    <span className="text-apoio text-apagado">{plural(e.militares.length, 'militar', 'militares')}, {comFuncao} com função padrão</span>
                    {pendencias.map((p) => <span key={p}>{' '}<span className="rounded-full bg-pendencia-fundo px-2 text-apoio font-medium text-pendencia">{p}</span></span>)}
                  </button>
                </h4>
                {aberta && (
                  <div id={painel} className="border-t border-linha">
                    <VagasDaEquipe equipe={e.nome} vagas={vagasDescobertas(e.militares, dados.guarnicoes, escolhas)} />
                    <div aria-hidden className="hidden grid-cols-[minmax(11.875rem,1.1fr)_minmax(12.5rem,1.15fr)_minmax(11.25rem,1fr)_2.75rem] gap-x-3 border-b border-linha px-3.5 py-1.5 text-apoio font-semibold text-apagado md:grid lg:grid-cols-[minmax(10rem,1.1fr)_minmax(11rem,1.1fr)_minmax(9.5rem,1fr)_minmax(9.5rem,1fr)_2.75rem]">
                      <span>Militar</span>
                      <span>Guarnição</span>
                      <span>Função</span>
                      <span className="hidden lg:block">Reserva</span>
                    </div>
                    {e.militares.map((m) => {
                      const c = escolha(m);
                      const g = guarnicaoDe.get(c.g);
                      const f = funcaoEscolhida(m);
                      const quem = `${m.posto} ${m.nomeGuerra}`;
                      const faltaCnh = f && !temACnh(m, f.cnhExigida) ? f.cnhExigida : null;
                      // 6.193: a vaga do adjunto de dia não tem reserva; e a reserva sem a CNH da vaga não a cobre
                      const doAdjunto = !!c.g && c.f === dados.funcaoDoAdjuntoId;
                      const reserva = e.militares.find((o) => o.militarId === c.r);
                      const reservaSemCnh = reserva && f && !temACnh(reserva, f.cnhExigida) ? f.cnhExigida : null;
                      return (
                        <div key={m.militarId} className={cn('grid gap-1.5 border-t border-linha px-3 py-2.5 first:border-t-0 md:px-3.5 md:py-2', mudou(m) && 'bg-pendencia-fundo/55')}>
                          <div className={COLUNAS}>
                            <div className="col-span-2 col-start-1 row-start-1 grid min-w-0 pr-14 md:col-span-1 md:pr-0">
                              <b className="truncate font-cond text-nome font-semibold"><small className="mr-1.5 font-sans text-corpo font-medium text-apagado">{m.posto}</small>{m.nomeGuerra}</b>
                              <span className="text-apoio text-apagado">
                                {m.matricula} · {m.cnh.length ? `CNH ${m.cnh.join(' ')}` : 'sem CNH'}
                                {m.afastamento && <> · <span className="font-medium text-pendencia">{m.afastamento}</span></>}
                              </span>
                            </div>
                            <Selecao aria-label={`Guarnição padrão de ${quem}`} value={c.g} onChange={(ev) => trocarPrincipal(m, ev.target.value, '')} className={cn(!c.g && 'text-apagado')}>
                              <option value="">Sem padrão</option>
                              {dados.guarnicoes.map((x) => <option key={x.guarnicaoId} value={x.guarnicaoId}>{rotuloDaGuarnicao(x)}</option>)}
                            </Selecao>
                            <div className="grid min-w-0 gap-1">
                              <Selecao aria-label={`Função padrão de ${quem}`} value={c.f} disabled={!g} onChange={(ev) => trocarPrincipal(m, c.g, ev.target.value)} className={cn(g && !c.f && 'text-apagado')}>
                                {!g ? (
                                  <option value="">Sem função</option>
                                ) : (
                                  <>
                                    <option value="">Escolha a função</option>
                                    {g.funcoes.map((x) => {
                                      const motivo = x.funcaoId === c.f ? null : motivoDaFuncao(m, e.equipeId, g.guarnicaoId, x);
                                      return <option key={x.funcaoId} value={x.funcaoId} disabled={motivo !== null}>{x.funcao}{motivo ? ` (${motivo})` : ''}</option>;
                                    })}
                                  </>
                                )}
                              </Selecao>
                              {faltaCnh ? (
                                <span className="text-apoio text-pendencia">Pede CNH {faltaCnh}; no cadastro {m.cnh.length ? (m.motorista ? `ele tem ${m.cnh.join(', ')}` : 'ele tem a CNH, mas não está no quadro de motoristas') : 'ele não tem CNH'}. Entra sem função até você trocar.</span>
                              ) : m.sugestao && !mudou(m) ? (
                                <span className="inline-flex items-center gap-1 justify-self-start rounded-full border border-linha bg-passa px-1.5 text-apoio text-apagado"><Lightbulb aria-hidden className="size-3.5" />Sugestão: o mais antigo</span>
                              ) : g && !c.f ? (
                                <span className="text-apoio text-pendencia">Escolha a função, ou ele fica sem padrão.</span>
                              ) : m.avisoGuarnicao && (m.padrao || !c.g) ? (
                                <span className="text-apoio text-pendencia">{m.avisoGuarnicao}</span>
                              ) : null}
                            </div>
                            {/* no celular e no tablet, a reserva vai numa linha própria, com o nome dela em cima */}
                            <div className="col-span-2 grid min-w-0 gap-1 md:col-span-1 md:col-start-2 md:row-start-2 lg:col-start-4 lg:row-start-1">
                              <span aria-hidden className="text-apoio text-apagado lg:hidden">Reserva</span>
                              <Selecao aria-label={`Reserva de ${quem}`} value={doAdjunto ? '' : (c.r ?? '')} disabled={!c.g || !c.f || doAdjunto} onChange={(ev) => trocar(m, { ...c, r: ev.target.value })} className={cn(!c.r && 'text-apagado')}>
                                <option value="">Sem reserva</option>
                                {e.militares.filter((o) => o.militarId !== m.militarId).map((o) => <option key={o.militarId} value={o.militarId}>{o.posto} {o.nomeGuerra}</option>)}
                              </Selecao>
                              {doAdjunto ? (
                                <span className="text-apoio text-apagado">O adjunto sai pela antiguidade, sem reserva.</span>
                              ) : reservaSemCnh ? (
                                <span className="text-apoio text-pendencia">Sem a CNH {reservaSemCnh}: não cobre esta vaga.</span>
                              ) : null}
                            </div>
                            <button type="button" aria-label={`Acumular outra função para ${quem}`} title="Acumular outra função" disabled={!c.g || !c.f || c.acumulos.length >= MAXIMO_DE_ACUMULOS} onClick={() => trocar(m, { ...c, acumulos: [...c.acumulos, { g: '', f: '' }] })} className={BOTAO_DO_ACUMULO}>
                              <Plus aria-hidden className="size-4" />
                            </button>
                          </div>
                          {c.acumulos.map((a, i) => {
                            const ga = guarnicaoDe.get(a.g);
                            const fa = ga?.funcoes.find((x) => x.funcaoId === a.f);
                            return (
                              <div key={i} className={COLUNAS}>
                                <span className="col-start-1 row-start-1 self-center text-apoio text-apagado md:self-start md:justify-self-end md:pt-2">Acumula</span>
                                <Selecao aria-label={`Guarnição do acúmulo ${i + 1} de ${quem}`} value={a.g} onChange={(ev) => trocarAcumulo(m, i, { g: ev.target.value, f: '' })} className={cn(!a.g && 'text-apagado')}>
                                  <option value="">Escolha</option>
                                  {dados.guarnicoes.filter((x) => acumulaveis(x).length > 0).map((x) => <option key={x.guarnicaoId} value={x.guarnicaoId}>{rotuloDaGuarnicao(x)}</option>)}
                                </Selecao>
                                <div className="grid min-w-0 gap-1">
                                  <Selecao aria-label={`Função do acúmulo ${i + 1} de ${quem}`} value={a.f} disabled={!ga} onChange={(ev) => trocarAcumulo(m, i, { g: a.g, f: ev.target.value })} className={cn(!a.f && 'text-apagado')}>
                                    <option value="">{ga ? 'Escolha a função' : 'Sem função'}</option>
                                    {ga && acumulaveis(ga).map((x) => {
                                      const motivo = x.funcaoId === a.f ? null : motivoDoAcumulo(m, e.equipeId, i, ga.guarnicaoId, x);
                                      return <option key={x.funcaoId} value={x.funcaoId} disabled={motivo !== null}>{x.funcao}{motivo ? ` (${motivo})` : ''}</option>;
                                    })}
                                  </Selecao>
                                  {!a.f ? (
                                    <span className="text-apoio text-pendencia">Escolha a função, ou o acúmulo não é salvo.</span>
                                  ) : fa && !temACnh(m, fa.cnhExigida) ? (
                                    <span className="text-apoio text-pendencia">Pede CNH {fa.cnhExigida}, que ele não tem para esta vaga. Fica sem o acúmulo até você trocar.</span>
                                  ) : null}
                                </div>
                                <button type="button" aria-label={ga && fa ? `Tirar o acúmulo ${fa.funcao}, ${ga.nome}` : 'Tirar o acúmulo ainda sem função'} title="Tirar o acúmulo" onClick={() => trocarAcumulo(m, i, null)} className={BOTAO_DO_ACUMULO}>
                                  <X aria-hidden className="size-4" />
                                </button>
                              </div>
                            );
                          })}
                          {/* 6.192 (decisão de 14/12): o acúmulo trava a permuta e a troca, e a janela avisa onde ele é posto */}
                          {c.acumulos.length > 0 && <p className="text-apoio text-apagado md:text-right">Com acúmulo, a permuta e a troca pedem que o acúmulo saia antes.</p>}
                          {m.acumulosQueSairam.map((a) => <p key={a} className="text-apoio text-pendencia md:text-right">O acúmulo {a} não vale mais e saiu ao salvar.</p>)}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {erro && <p role="alert" className="border-t border-linha bg-superficie px-6 py-2 text-apoio text-alerta">{erro}</p>}
        <DialogFooter className={cn('flex-row flex-wrap items-center gap-x-3 gap-y-2 border-t border-linha px-3 py-3 sm:justify-start sm:px-6', saindo ? 'bg-alerta-fundo' : 'bg-superficie')}>
          {/* uma região só, que muda de texto: a troca para "Sair sem salvar?" é anunciada ao leitor de tela */}
          <p role="status" className="font-medium">
            {saindo ? `Sair sem salvar? ${mudancas === 1 ? 'A mudança se perde.' : `As ${mudancas} mudanças se perdem.`}` : mudancas === 0 ? (saidas === 0 ? 'Nenhuma mudança' : `Nenhuma mudança sua. ${saidas === 1 ? '1 acúmulo sai' : `${saidas} acúmulos saem`} ao salvar.`) : mudancas === 1 ? '1 mudança sem salvar' : `${mudancas} mudanças sem salvar`}
          </p>
          {saindo ? (
            <span className="flex flex-wrap gap-2 sm:ml-auto">
              <Button type="button" variant="secundario" onClick={() => setSaindo(false)}>Continuar editando</Button>
              <Button type="button" variant="perigoso-cheio" onClick={aoFechar}>Sair sem salvar</Button>
            </span>
          ) : (
            <span className="flex flex-wrap gap-2 sm:ml-auto">
              <Button type="button" variant="secundario" disabled={mudancas === 0 || salvando} onClick={() => setEscolhas(new Map(inicial))}>Descartar</Button>
              <Button type="button" disabled={(mudancas === 0 && saidas === 0) || salvando} onClick={() => void salvar()}>Salvar padrões</Button>
            </span>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** O alto da equipe: as vagas do mínimo sem ninguém, pelo que está na janela (6.192). Tocar numa vaga abre, colada nela, a lista de quem da equipe pode cobri-la (só leitura). */
function VagasDaEquipe({ equipe, vagas }: { equipe: string; vagas: VagaDescoberta[] }) {
  const id = useId();
  const [aberta, setAberta] = useState<string | null>(null);
  const chave = (v: VagaDescoberta) => `${v.guarnicaoId}|${v.funcaoId}`;
  const vaga = vagas.find((v) => chave(v) === aberta);
  return (
    <div role="group" aria-label={`Vagas descobertas da ${equipe}`} className="border-b border-linha px-3 py-1.5 text-apoio md:px-3.5">
      {vagas.length === 0 ? (
        <p className="py-0.5 text-apagado">Todas as vagas do mínimo têm alguém.</p>
      ) : (
        <p className="leading-8">
          <b className="font-semibold text-pendencia">Faltam:</b>{' '}
          {vagas.map((v, i) => (
            <Fragment key={chave(v)}>
              {i > 0 && ', '}
              <button type="button" aria-expanded={aberta === chave(v)} aria-controls={aberta === chave(v) ? id : undefined} onClick={() => setAberta(aberta === chave(v) ? null : chave(v))} className={cn('rounded-controle py-1 font-medium text-tinta underline underline-offset-3 hover:bg-passa', aberta === chave(v) && 'bg-pendencia-fundo')}>
                {v.faltam > 1 ? `${v.rotulo} (${v.faltam})` : v.rotulo}
              </button>
            </Fragment>
          ))}
        </p>
      )}
      {vaga && (
        <div id={id} className="mb-1 rounded-controle border border-linha bg-passa px-3 py-2">
          <h5 id={`${id}-titulo`} className="font-semibold">Podem cobrir {vaga.funcao}, {vaga.guarnicao}</h5>
          {vaga.podem.length ? (
            <ul aria-labelledby={`${id}-titulo`} className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
              {vaga.podem.map((nome, i) => <li key={i}>{nome}</li>)}
            </ul>
          ) : (
            <p className="text-apagado">Ninguém da equipe pode cobrir esta vaga.</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Lê as escolhas de um mapa como função (para a contagem das pendências). */
const escolha_de = (m: Map<string, Escolha>) => (x: Militar) => m.get(x.militarId) ?? SEM;

/** Os motivos de a equipe abrir sozinha: quem está sem padrão (sem guarnição, ou com guarnição e sem função) e os padrões que pedem uma CNH que o militar não tem. */
function pendenciasDe(militares: Militar[], escolha: (m: Militar) => Escolha, guarnicoes: Map<string, PadroesDoMes['guarnicoes'][number]>): string[] {
  const sem = militares.filter((m) => !(escolha(m).g && escolha(m).f)).length;
  const cnh = militares.filter((m) => {
    const e = escolha(m);
    return [e, ...e.acumulos].some((v) => !temACnh(m, guarnicoes.get(v.g)?.funcoes.find((f) => f.funcaoId === v.f)?.cnhExigida ?? null));
  }).length;
  return [...(sem ? [sem === 1 ? '1 sem padrão' : `${sem} sem padrão`] : []), ...(cnh ? [cnh === 1 ? '1 aviso de CNH' : `${cnh} avisos de CNH`] : [])];
}
