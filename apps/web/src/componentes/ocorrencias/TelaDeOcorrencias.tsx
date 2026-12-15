// A tela das ocorrências (6.210.2): no computador, três colunas por estado com o detalhe ao lado; no celular, abas e o detalhe em tela cheia. Quem está de serviço e não
// despacha vê a mesma tela sem os botões de mudar (o "pode" vem da API), com "Assumir o despacho".
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ServicoDeOcorrencias } from 'contratos';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { useFila } from '@/api/fila-sem-sinal';
import type { Eu } from '@/api/eu';
import { consultaCatalogos, useAcoes, useServicoNaTela, type Acoes } from '@/api/ocorrencias';
import { BotaoDeAjuda } from '@/componentes/ajuda/BotaoDeAjuda';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Vazio } from '@/componentes/resposta/Vazio';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { useEhCelular } from '@/lib/useEhCelular';
import { useEhTelaLarga } from '@/lib/useEhTelaLarga';
import { cn } from '@/lib/utils';
import { CelularDoChefe } from './CelularDoChefe';
import { AbasPorEstado, ColunasPorEstado } from './ColunasPorEstado';
import { DetalheDaOcorrencia, type AcaoDoDetalhe } from './DetalheDaOcorrencia';
import { Formularios, type JanelaAberta } from './Formularios';
import { diaCurto, hora, useAgora } from './formatos';
import { FaixaSemSinal } from './SemSinal';
import { ResumoDasGuarnicoes } from './GuarnicoesDoDia';
import { useHorarios } from './useHorarios';
import { chaveDaReabertura, useTrava } from './useTrava';

export const nomeDe = (eu: Eu) => `${eu.militar.postoGrad} ${eu.militar.nomeGuerra}`;

/**
 * O serviço, com a espera e a falha resolvidas num lugar só. A releitura que falha não apaga o que está na tela: avisa que ficou velho. O que a pessoa fez sem sinal e ainda não foi enviado (a fila, 6.210.5) é
 * deitado sobre a leitura do servidor: a tela mostra o servidor mais o que falta enviar, com `pendentes` para o selo "Não enviado".
 */
export function useServico() {
  const { servico, consulta } = useServicoNaTela();
  const fila = useFila();
  const velho = consulta.isError && consulta.data ? `Não deu para atualizar agora. O que está na tela é de ${hora(new Date(consulta.dataUpdatedAt))}.` : null;
  return { servico, erro: consulta.isError && !consulta.data ? mensagemDe(consulta.error) : null, velho, tentar: () => void consulta.refetch(), fila };
}

export function FalhaDoServico({ erro, tentar }: { erro: string; tentar: () => void }) {
  return (
    <div className="grid justify-items-start gap-2">
      <p role="alert" className="text-alerta">
        {erro}
      </p>
      <Button variant="secundario" onClick={tentar}>
        Tentar de novo
      </Button>
    </div>
  );
}

export const AvisoDeVelho = ({ texto }: { texto: string }) => (
  <p role="status" className="rounded-controle bg-tinta px-3.5 py-2 text-apoio text-superficie">
    {texto}
  </p>
);

/** "Assumir o despacho", para quem está de serviço e não despacha. Pede confirmação: assumir vale até as 08h e passa a registrar e empenhar em nome da pessoa. */
export function Assumir({ servico, acoes }: { servico: ServicoDeOcorrencias; acoes: Acoes }) {
  const avisar = useAviso();
  const [confirmando, setConfirmando] = useState(false);
  const trava = useTrava();
  const [erro, setErro] = useState<string | null>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  if (!servico.eu.podeAssumir) return null;
  const assumindo = trava.travada('assumir');
  const minha = servico.guarnicoes.find((g) => g.podeBaixar);
  // a trava por ref: o toque duplo grava uma vez só; se falhar, a janela fica aberta com a frase do erro dentro dela
  const assumir = async () => {
    setErro(null);
    try {
      if (await trava.gravar('assumir', () => acoes.assumir())) {
        avisar({ texto: 'Você assumiu o despacho até as 08h.' });
        setConfirmando(false);
      }
    } catch (e) {
      setErro(mensagemDe(e));
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-superficie border border-linha bg-superficie py-2 pr-2 pl-3.5 text-apoio text-tinta">
      <span>Você está de serviço{minha ? ` na ${minha.viatura ?? minha.nome}` : ''} e não está despachando.</span>
      <Button
        variant="secundario"
        onClick={() => {
          setErro(null);
          setConfirmando(true);
        }}
      >
        Assumir o despacho
      </Button>
      {confirmando && (
        <Dialog open onOpenChange={(aberta) => !aberta && !assumindo && setConfirmando(false)}>
          <DialogContent
            className="sm:max-w-md"
            // o foco abre no botão que não faz nada: assumir é uma decisão, e o Enter solto não a toma
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              cancelar.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>Assumir o despacho até as 08h?</DialogTitle>
              <DialogDescription>Você passa a registrar e empenhar ocorrências do grupamento até o fim deste serviço.</DialogDescription>
            </DialogHeader>
            {erro && (
              <p role="alert" className="rounded-controle bg-alerta-fundo px-3 py-2 text-apoio font-medium text-alerta">
                {erro}
              </p>
            )}
            <DialogFooter className="gap-2 sm:justify-start">
              <Button type="button" ocupado={assumindo ? 'Assumindo…' : undefined} onClick={() => void assumir()}>
                Assumir
              </Button>
              <Button ref={cancelar} type="button" variant="discreto" disabled={assumindo} onClick={() => setConfirmando(false)}>
                Cancelar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

const quemDespacha = (eu: Eu, por: ServicoDeOcorrencias['eu']['por']) =>
  por === 'assumido' ? 'Você assumiu o despacho até as 08h' : `Despachando: ${nomeDe(eu)}, ${por === 'habilitado' ? 'habilitado' : 'pela escala'}`;

export function TelaDeOcorrencias({ eu, selecionada, aoEscolher }: { eu: Eu; selecionada?: string; aoEscolher: (id: string | undefined) => void }) {
  const { servico, erro, velho, tentar, fila } = useServico();
  const catalogos = useQuery(consultaCatalogos()).data;
  const acoes = useAcoes();
  const avisar = useAviso();
  const horarios = useHorarios(acoes);
  const trava = useTrava();
  const agora = useAgora();
  const celular = useEhCelular();
  const larga = useEhTelaLarga(1280);
  const [sb, setSb] = useState<string | null>(null);
  const [janela, setJanela] = useState<JanelaAberta | null>(null);

  if (!servico) {
    return (
      <Moldura titulo="Ocorrências">{erro ? <FalhaDoServico erro={erro} tentar={tentar} /> : <Espera altura={420} />}</Moldura>
    );
  }

  // sem sinal (ou com o que falta enviar) a faixa dá o recado, e o aviso de tela velha, que diria o mesmo de outro jeito, cede o lugar
  const sinal = fila.semSinal || fila.itens.length > 0 ? <FaixaSemSinal fila={fila} servico={servico} /> : null;
  const { despacha, por } = servico.eu;
  // quem não despacha e pode baixar uma guarnição é o chefe dela (a API só dá isso a quem despacha e ao chefe de serviço)
  const minha = despacha ? undefined : servico.guarnicoes.find((g) => g.podeBaixar);
  if (celular && minha) {
    return <CelularDoChefe eu={eu} servico={servico} catalogos={catalogos} guarnicao={minha} acoes={acoes} horarios={horarios} selecionada={selecionada} aoEscolher={aoEscolher} velho={velho} />;
  }
  const nadaParaVer = !despacha && !servico.eu.podeAssumir && !servico.ocorrencias.length;
  const lista = !sb || celular ? servico.ocorrencias : servico.ocorrencias.filter((o) => o.unidade.id === sb);
  const escolhida = servico.ocorrencias.find((o) => o.id === selecionada);
  const agir = (acao: AcaoDoDetalhe) => {
    if (!escolhida) return;
    if (acao !== 'reabrir') return setJanela({ tipo: acao === 'empenhar' ? 'empenho' : acao, ocorrenciaId: escolhida.id });
    void trava.gravar(chaveDaReabertura(escolhida.id), () => acoes.reabrir(escolhida.id)).then(
      (gravou) => gravou && avisar({ texto: 'Ocorrência reaberta. Ela volta para "Em andamento".' }),
      (e: unknown) => avisar({ texto: mensagemDe(e), erro: true }),
    );
  };
  const detalhe = (fechar?: React.ReactNode) => escolhida && <DetalheDaOcorrencia key={escolhida.id} ocorrencia={escolhida} horarios={horarios} aoAgir={agir} fechar={fechar} reabrindo={trava.travada(chaveDaReabertura(escolhida.id))} />;
  const janelas = (
    <Formularios
      janela={janela}
      servico={servico}
      catalogos={catalogos}
      quem={nomeDe(eu)}
      acoes={acoes}
      aoFechar={() => setJanela(null)}
      aoRegistrar={(id) => {
        aoEscolher(id);
        setJanela({ tipo: 'empenho', ocorrenciaId: id });
      }}
    />
  );
  const nova = despacha && (
    <Button
      onClick={() => setJanela({ tipo: 'nova' })}
      size={celular ? 'lg' : 'default'}
      className={cn(celular && 'h-14 w-full rounded-superficie font-cond text-bloco font-bold')}
    >
      <Plus aria-hidden />
      Nova ocorrência
    </Button>
  );

  if (celular) {
    return (
      <div className="-mx-4 -my-6 flex min-h-[calc(100dvh-3.5rem-var(--faixa))] flex-col">
        <header className="flex items-center gap-2 bg-vinho px-3.5 py-2.5 text-white">
          <div className="mr-auto min-w-0">
            <h1 className="font-cond text-nome leading-5 font-semibold">Ocorrências</h1>
            <p className="text-apoio text-white/80">{despacha ? (por === 'assumido' ? quemDespacha(eu, por) : `${nomeDe(eu)}, despachando`) : nomeDe(eu)}</p>
          </div>
          <AjudaNaFaixa />
        </header>
        {(velho || sinal || servico.eu.podeAssumir) && (
          <div className="grid gap-2 px-4 pt-3">
            {sinal ?? (velho && <AvisoDeVelho texto={velho} />)}
            <Assumir servico={servico} acoes={acoes} />
          </div>
        )}
        <div className="flex-1">
          {nadaParaVer ? (
            <div className="px-4">
              <NadaParaVer />
            </div>
          ) : (
            <AbasPorEstado ocorrencias={lista} selecionada={selecionada} aoEscolher={aoEscolher} />
          )}
        </div>
        {nova && <div className="sticky bottom-0 border-t border-linha bg-superficie px-3 py-2.5">{nova}</div>}
        {escolhida && (
          <TelaCheia aoFechar={() => aoEscolher(undefined)}>
            <button type="button" className="flex min-h-12 shrink-0 items-center gap-2 border-b border-linha bg-passa px-4 text-corpo font-semibold" onClick={() => aoEscolher(undefined)}>
              <ArrowLeft aria-hidden className="size-4.5" />
              Ocorrências
            </button>
            <div className="min-h-0 flex-1 overflow-y-auto">{detalhe()}</div>
          </TelaCheia>
        )}
        {janelas}
      </div>
    );
  }

  const abertas = (unidadeId: string | null) => servico.ocorrencias.filter((o) => o.estado !== 'finalizada' && (!unidadeId || o.unidade.id === unidadeId)).length;
  const sbs: { id: string | null; sigla: string }[] = [{ id: null, sigla: 'Todas' }, ...(catalogos?.unidades ?? [])];
  return (
    <Moldura
      titulo="Ocorrências"
      ajuda="ocorrencias"
      subtitulo={`Dia de serviço de ${diaCurto(servico.dia)}, das 08h às 08h. Agora são ${hora(agora)}.`}
      contexto={
        <>
          {despacha && <span className="text-apoio text-apagado">{quemDespacha(eu, por)}</span>}
          <Assumir servico={servico} acoes={acoes} />
        </>
      }
      acaoPrincipal={nova || undefined}
      aviso={sinal ?? (velho ? <AvisoDeVelho texto={velho} /> : undefined)}
      filtros={
        nadaParaVer ? undefined : (
          <>
            <div role="group" aria-label="SB" className="flex flex-wrap gap-1">
              {sbs.map((s) => (
                <button
                  key={s.sigla}
                  type="button"
                  aria-pressed={sb === s.id}
                  onClick={() => setSb(s.id)}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-controle px-2.5 text-apoio font-medium hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-superficie pointer-coarse:min-h-11"
                >
                  {s.sigla}
                  {abertas(s.id) > 0 && (
                    <>
                      {' '}
                      <span className="min-w-4.5 rounded-full bg-passa px-1.5 py-px text-center font-semibold text-tinta">{abertas(s.id)}</span>
                    </>
                  )}
                </button>
              ))}
            </div>
            <div className="ml-auto">
              <ResumoDasGuarnicoes guarnicoes={servico.guarnicoes}>
                <Link to="/ocorrencias/guarnicoes" className="ml-2.5 text-tinta underline underline-offset-3">
                  Ver o painel
                </Link>
              </ResumoDasGuarnicoes>
            </div>
          </>
        )
      }
    >
      {nadaParaVer ? (
        <NadaParaVer />
      ) : (
        <div className={cn('grid items-start gap-3.5', escolhida && larga && 'grid-cols-[minmax(0,1fr)_28.25rem]')}>
          <ColunasPorEstado ocorrencias={lista} selecionada={selecionada} aoEscolher={aoEscolher} />
          {escolhida && larga && (
            <aside aria-label="Detalhe da ocorrência" className="sticky top-32 max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-superficie border border-linha bg-superficie">
              {detalhe(
                <Button variant="discreto" size="icon" aria-label="Fechar o detalhe" onClick={() => aoEscolher(undefined)}>
                  <X aria-hidden />
                </Button>,
              )}
            </aside>
          )}
        </div>
      )}
      {escolhida && !larga && (
        <Dialog open onOpenChange={(aberta) => !aberta && aoEscolher(undefined)}>
          <DialogContent showCloseButton={false} className="top-0 right-0 left-auto flex h-dvh max-h-dvh w-full max-w-120 translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none p-0 sm:max-w-120">
            <DialogTitle className="sr-only">Detalhe da ocorrência</DialogTitle>
            <DialogDescription className="sr-only">As guarnições, o andamento e o acionamento.</DialogDescription>
            {detalhe(
              <Button variant="discreto" size="icon" aria-label="Fechar o detalhe" onClick={() => aoEscolher(undefined)}>
                <X aria-hidden />
              </Button>,
            )}
          </DialogContent>
        </Dialog>
      )}
      {janelas}
    </Moldura>
  );
}

/** O "?" sobre a faixa vinho do celular. */
export const AjudaNaFaixa = () => (
  <span className="shrink-0 [&_button]:border-white/60 [&_button]:text-white">
    <BotaoDeAjuda chave="ocorrencias" />
  </span>
);

export const NadaParaVer = () => <Vazio titulo="Nenhuma ocorrência para você ver agora." frase="Elas aparecem para quem está despachando, para a guarnição empenhada e para quem tem nível de acesso." />;

/** A tela cheia do celular (o detalhe): uma janela, para o foco ficar dentro e o Esc voltar. */
export function TelaCheia({ aoFechar, children }: { aoFechar: () => void; children: React.ReactNode }) {
  return (
    <Dialog open onOpenChange={(aberta) => !aberta && aoFechar()}>
      <DialogContent showCloseButton={false} className="top-0 left-0 flex h-dvh max-h-dvh w-full max-w-full translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:max-w-full">
        <DialogTitle className="sr-only">Detalhe da ocorrência</DialogTitle>
        <DialogDescription className="sr-only">As guarnições, o andamento e o acionamento.</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
