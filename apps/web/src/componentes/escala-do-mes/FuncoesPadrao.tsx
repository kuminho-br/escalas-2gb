import { useQuery, useQueryClient } from '@tanstack/react-query';
import { mesPorExtenso, nomeDoMes, somarMeses, type PadroesDoMes } from 'contratos';
import { cnhHabilitadas } from 'dominio';
import { ChevronDown, Info, Lightbulb } from 'lucide-react';
import { useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaFuncoesPadrao, gravarFuncoesPadrao } from '@/api/escala-do-mes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { cn } from '@/lib/utils';

type Militar = PadroesDoMes['equipes'][number]['militares'][number];
/** O padrão de um militar na tela: `g` e `f` vazios são "sem padrão". Guarnição sem função conta como sem padrão (não vai na lista). */
type Escolha = { g: string; f: string };
const SEM: Escolha = { g: '', f: '' };
const igual = (a: Escolha, b: Escolha) => a.g === b.g && a.f === b.f;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Serve à função que pede CNH: quem está no quadro de motoristas e tem a categoria (a hierarquia do CTB, fixa no código). */
const temACnh = (m: Militar, pede: string) => m.motorista && cnhHabilitadas(m.cnh).includes(pede);

/** O rótulo da guarnição na lista: "Incêndio (ABT)", e ", só turno A" quando ela só existe numa das faixas. */
const rotuloDaGuarnicao = (g: PadroesDoMes['guarnicoes'][number]) => `${g.nome}${g.sigla ? ` (${g.sigla})` : ''}${g.turnos.length === 1 ? `, só turno ${g.turnos[0]}` : ''}`;

/**
 * "Funções padrão" (6.182): a guarnição e a função em que a pré-escala põe cada militar do Pronto nos turnos A e B do mês. Uma janela por cima da Escala do mês (modal, como "Gerar pré-escala", mais larga; no
 * celular ocupa a tela). As equipes são painéis que abrem e fecham, na ordem do ciclo, e dentro de cada uma os militares vêm do mais antigo ao mais moderno. Tudo se salva de uma vez, pela barra do pé; fechar
 * com mudanças pergunta antes. Num mês sem padrões gravados, a janela abre com os do mês anterior ("Copiado de dezembro"): só vale quando a pessoa salva.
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
  const inicial = new Map<string, Escolha>(militares.map((m) => [m.militarId, m.padrao ? { g: m.padrao.guarnicaoId, f: m.padrao.funcaoId } : SEM]));
  const [escolhas, setEscolhas] = useState<Map<string, Escolha>>(() => new Map(inicial));
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const guarnicaoDe = new Map(dados.guarnicoes.map((g) => [g.guarnicaoId, g]));
  const escolha = (m: Militar) => escolhas.get(m.militarId) ?? SEM;
  const funcaoEscolhida = (m: Militar) => guarnicaoDe.get(escolha(m).g)?.funcoes.find((f) => f.funcaoId === escolha(m).f);
  const mudou = (m: Militar) => !igual(escolha(m), inicial.get(m.militarId) ?? SEM);
  const mudancas = militares.filter(mudou).length;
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
  const tentarFechar = () => (mudancas > 0 ? setSaindo(true) : aoFechar());
  const salvar = travar(async () => {
    setErro(null);
    try {
      const padroes = militares.flatMap((m) => (escolha(m).g && escolha(m).f ? [{ militarId: m.militarId, guarnicaoId: escolha(m).g, funcaoId: escolha(m).f }] : []));
      await gravarFuncoesPadrao(queryClient, escalaId, unidadeId, mes, padroes);
      avisar({ texto: `Padrões de ${nomeDoMesNovo} salvos.` });
      aoFechar();
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  return (
    <Dialog open onOpenChange={(v) => !v && tentarFechar()}>
      <DialogContent className="max-h-[88dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-[58.75rem] max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none">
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
                    <div aria-hidden className="hidden grid-cols-[minmax(11.875rem,1.1fr)_minmax(12.5rem,1.15fr)_minmax(11.25rem,1fr)] gap-x-3 border-b border-linha px-3.5 py-1.5 text-apoio font-semibold text-apagado md:grid">
                      <span>Militar</span>
                      <span>Guarnição</span>
                      <span>Função</span>
                    </div>
                    {e.militares.map((m) => {
                      const c = escolha(m);
                      const g = guarnicaoDe.get(c.g);
                      const f = funcaoEscolhida(m);
                      const quem = `${m.posto} ${m.nomeGuerra}`;
                      const faltaCnh = f?.cnhExigida && !temACnh(m, f.cnhExigida) ? f.cnhExigida : null;
                      return (
                        <div key={m.militarId} className={cn('grid grid-cols-2 items-center gap-x-3 gap-y-1.5 border-t border-linha px-3 py-2.5 first:border-t-0 md:grid-cols-[minmax(11.875rem,1.1fr)_minmax(12.5rem,1.15fr)_minmax(11.25rem,1fr)] md:px-3.5 md:py-2', mudou(m) && 'bg-pendencia-fundo/55')}>
                          <div className="col-span-2 grid min-w-0 md:col-span-1">
                            <b className="truncate font-cond text-nome font-semibold"><small className="mr-1.5 font-sans text-corpo font-medium text-apagado">{m.posto}</small>{m.nomeGuerra}</b>
                            <span className="text-apoio text-apagado">
                              {m.matricula} · {m.cnh.length ? `CNH ${m.cnh.join(' ')}` : 'sem CNH'}
                              {m.afastamento && <> · <span className="font-medium text-pendencia">{m.afastamento}</span></>}
                            </span>
                          </div>
                          <Selecao aria-label={`Guarnição padrão de ${quem}`} value={c.g} onChange={(ev) => trocar(m, { g: ev.target.value, f: '' })} className={cn(!c.g && 'text-apagado')}>
                            <option value="">Sem padrão</option>
                            {dados.guarnicoes.map((x) => <option key={x.guarnicaoId} value={x.guarnicaoId}>{rotuloDaGuarnicao(x)}</option>)}
                          </Selecao>
                          <div className="grid min-w-0 gap-1">
                            <Selecao aria-label={`Função padrão de ${quem}`} value={c.f} disabled={!g} onChange={(ev) => trocar(m, { g: c.g, f: ev.target.value })} className={cn(g && !c.f && 'text-apagado')}>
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
                            ) : !c.g && m.avisoGuarnicao ? (
                              <span className="text-apoio text-pendencia">{m.avisoGuarnicao}</span>
                            ) : null}
                          </div>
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
            {saindo ? `Sair sem salvar? ${mudancas === 1 ? 'A mudança se perde.' : `As ${mudancas} mudanças se perdem.`}` : mudancas === 0 ? 'Nenhuma mudança' : mudancas === 1 ? '1 mudança sem salvar' : `${mudancas} mudanças sem salvar`}
          </p>
          {saindo ? (
            <span className="flex flex-wrap gap-2 sm:ml-auto">
              <Button type="button" variant="secundario" onClick={() => setSaindo(false)}>Continuar editando</Button>
              <Button type="button" variant="perigoso-cheio" onClick={aoFechar}>Sair sem salvar</Button>
            </span>
          ) : (
            <span className="flex flex-wrap gap-2 sm:ml-auto">
              <Button type="button" variant="secundario" disabled={mudancas === 0 || salvando} onClick={() => setEscolhas(new Map(inicial))}>Descartar</Button>
              <Button type="button" disabled={mudancas === 0 || salvando} onClick={() => void salvar()}>Salvar padrões</Button>
            </span>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Lê as escolhas de um mapa como função (para a contagem das pendências). */
const escolha_de = (m: Map<string, Escolha>) => (x: Militar) => m.get(x.militarId) ?? SEM;

/** Os motivos de a equipe abrir sozinha: quem está sem padrão (sem guarnição, ou com guarnição e sem função) e os padrões que pedem uma CNH que o militar não tem. */
function pendenciasDe(militares: Militar[], escolha: (m: Militar) => Escolha, guarnicoes: Map<string, PadroesDoMes['guarnicoes'][number]>): string[] {
  const sem = militares.filter((m) => !(escolha(m).g && escolha(m).f)).length;
  const cnh = militares.filter((m) => {
    const exigida = guarnicoes.get(escolha(m).g)?.funcoes.find((f) => f.funcaoId === escolha(m).f)?.cnhExigida;
    return exigida ? !temACnh(m, exigida) : false;
  }).length;
  return [...(sem ? [sem === 1 ? '1 sem padrão' : `${sem} sem padrão`] : []), ...(cnh ? [cnh === 1 ? '1 aviso de CNH' : `${cnh} avisos de CNH`] : [])];
}
