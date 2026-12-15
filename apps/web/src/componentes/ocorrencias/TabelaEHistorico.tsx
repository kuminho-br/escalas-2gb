// A Tabela e o Histórico (6.210.4, RN-161): uma tela só, trocada pelo dia de serviço. O dia que corre é a "Tabela"; um dia anterior é o "Histórico", com a faixa de quem ainda corrige. Uma linha por
// ocorrência, da mais recente para a mais antiga, com o filtro por estado e por SB; a anulada fica na lista, riscada e em cinza. Clicar na linha abre o detalhe da tela das ocorrências.
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { FiltroDeEstado, Ocorrencia, ServicoDeOcorrencias } from 'contratos';
import { X } from 'lucide-react';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import type { Eu } from '@/api/eu';
import { consultaCatalogos, useAcoes } from '@/api/ocorrencias';
import { consultaTabela } from '@/api/ocorrencias-consultas';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/componentes/ui/dialog';
import { useEhCelular } from '@/lib/useEhCelular';
import { cn } from '@/lib/utils';
import { DetalheDaOcorrencia, type AcaoDoDetalhe } from './DetalheDaOcorrencia';
import { Formularios, type JanelaAberta } from './Formularios';
import { areaInformada, diaCompleto, hora, somarDiasDeServico, tituloDe } from './formatos';
import { SeloDaAnulada, SeloDoEstado } from './pecas';
import { SeletorDeDia, useHojeDeServico } from './SeletorDeDia';
import { FalhaDoServico, nomeDe } from './TelaDeOcorrencias';
import { useHorarios } from './useHorarios';
import { chaveDaReabertura, useTrava } from './useTrava';

export type BuscaDaTabela = { dia?: string; estado?: FiltroDeEstado; sb?: string; ocorrencia?: string };

const ESTADOS_DO_FILTRO: [FiltroDeEstado | 'todas', string][] = [['todas', 'Todas'], ['acionada', 'Acionadas'], ['em_andamento', 'Em andamento'], ['finalizada', 'Finalizadas'], ['anulada', 'Anuladas']];
export const MSG_DIA_ENCERRADO = 'Quem despacha e a guarnição empenhada corrigem a finalizada até as 08h seguintes à finalização; depois, só quem tem nível de acesso ou a competência Ocorrências.';

const ehAnulada = (o: Ocorrencia) => o.encerramento?.motivo.contaNoMapa === 'nao_conta';

function Linha({ o, aberta, aoAbrir }: { o: Ocorrencia; aberta: boolean; aoAbrir: () => void }) {
  const anulada = ehAnulada(o);
  const guarnicoes = o.empenhos.map((e) => e.guarnicao.viatura ?? e.guarnicao.nome);
  return (
    <tr className={cn('cursor-pointer border-t border-linha align-top hover:bg-passa', aberta && 'bg-passa', anulada && 'text-apagado')} onClick={aoAbrir}>
      <td className="px-3 py-2.5 whitespace-nowrap">
        <b className="font-cond text-nome leading-5.5 font-bold">{hora(o.acionadaEm)}</b>
        <small className="block text-apoio font-normal text-apagado">{o.turnoDoMapa === 1 ? '1º turno' : '2º turno'}</small>
      </td>
      <td className="px-3 py-2.5">{anulada ? <SeloDaAnulada pequeno /> : <SeloDoEstado estado={o.estado} pequeno />}</td>
      <td className="px-3 py-2.5">
        <button
          type="button"
          aria-label={`${tituloDe(o)}, ${hora(o.acionadaEm)}`}
          aria-pressed={aberta}
          onClick={(e) => {
            e.stopPropagation();
            aoAbrir();
          }}
          className={cn('block max-w-full min-h-6 text-left font-semibold underline-offset-3 hover:underline pointer-coarse:min-h-11', anulada && 'font-medium line-through')}
        >
          {tituloDe(o)}
        </button>
        <small className="block text-apoio text-apagado">{[o.natureza.nome, o.grupo?.nome].filter(Boolean).join(' › ')}</small>
      </td>
      <td className="px-3 py-2.5">
        {o.municipio.nome}
        <small className="block text-apoio text-apagado">{o.unidade.sigla}</small>
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap">{guarnicoes.length ? guarnicoes.join(', ') : <span className="text-apagado">Nenhuma</span>}</td>
      <td className="px-3 py-2.5">
        {o.encerramento ? (
          <>
            {o.encerramento.motivo.nome}
            {o.encerramento.areaAtingida !== null && o.encerramento.areaUnidade && <small className="block text-apoio text-apagado">{areaInformada({ valor: o.encerramento.areaAtingida, unidade: o.encerramento.areaUnidade })} atingidos</small>}
          </>
        ) : (
          <span className="text-apagado">Aberta</span>
        )}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap">{o.registradaPor}</td>
    </tr>
  );
}

export function TabelaEHistorico({ eu, busca, aoMudar, padrao = 'hoje' }: { eu: Eu; busca: BuscaDaTabela; aoMudar: (b: BuscaDaTabela) => void; padrao?: 'hoje' | 'ontem' }) {
  const hoje = useHojeDeServico();
  const dia = busca.dia ?? (padrao === 'ontem' ? somarDiasDeServico(hoje, -1) : hoje);
  const consulta = useQuery(consultaTabela(dia, hoje, { estado: busca.estado, sb: busca.sb }));
  const catalogos = useQuery(consultaCatalogos()).data;
  const acoes = useAcoes();
  const horarios = useHorarios(acoes);
  const trava = useTrava();
  const avisar = useAviso();
  const navegar = useNavigate();
  const celular = useEhCelular();
  const [janela, setJanela] = useState<JanelaAberta | null>(null);
  const tabela = consulta.data;
  const historico = dia < hoje;

  const escolhida = tabela?.ocorrencias.find((o) => o.id === busca.ocorrencia);
  const fechar = () => aoMudar({ ...busca, dia, ocorrencia: undefined });
  const agir = (acao: AcaoDoDetalhe) => {
    if (!escolhida) return;
    // empenhar guarnição é da tela das ocorrências, onde está o painel das guarnições
    if (acao === 'empenhar') return void navegar({ to: '/ocorrencias', search: { ocorrencia: escolhida.id } });
    if (acao !== 'reabrir') return setJanela({ tipo: acao, ocorrenciaId: escolhida.id });
    void trava.gravar(chaveDaReabertura(escolhida.id), () => acoes.reabrir(escolhida.id)).then(
      (gravou) => gravou && avisar({ texto: 'Ocorrência reaberta. Ela volta para "Em andamento".' }),
      (e: unknown) => avisar({ texto: mensagemDe(e), erro: true }),
    );
  };
  // os formulários leem as ocorrências e as guarnições do serviço: aqui só as da tabela (o empenho se faz na tela das ocorrências)
  const doServico: ServicoDeOcorrencias | null = !tabela ? null : { dia, ocorrencias: tabela.ocorrencias, guarnicoes: [], versao: '', eu: { despacha: false, por: null, podeAssumir: false, unidadeSugeridaId: null } };

  const filtros = (
    <>
      <div role="group" aria-label="Estado" className="flex flex-wrap gap-1">
        {ESTADOS_DO_FILTRO.filter(([k]) => k === 'todas' || k === busca.estado || (tabela?.contagens[k] ?? 0) > 0).map(([k, nome]) => (
          <button
            key={k}
            type="button"
            aria-pressed={(busca.estado ?? 'todas') === k}
            onClick={() => aoMudar({ ...busca, dia, estado: k === 'todas' ? undefined : k, ocorrencia: undefined })}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-controle px-2.5 text-apoio font-medium hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-superficie pointer-coarse:min-h-11"
          >
            {nome}{' '}
            <span className="min-w-4.5 rounded-full bg-passa px-1.5 py-px text-center font-semibold text-tinta">{tabela?.contagens[k] ?? 0}</span>
          </button>
        ))}
      </div>
      {catalogos && (
        <label className="ml-auto flex items-center gap-2 text-apoio font-medium">
          SB
          <EscolherUnidade
            rotulo="SB"
            unidades={catalogos.unidades.map((u) => ({ id: u.id, sigla: u.sigla, maeId: catalogos.arvore.find((x) => x.id === u.id)?.maeId ?? null }))}
            todas={catalogos.arvore}
            valor={busca.sb ?? ''}
            permiteLimpar
            textoVazio="Todas"
            aoEscolher={(id) => aoMudar({ ...busca, dia, sb: id || undefined, ocorrencia: undefined })}
          />
        </label>
      )}
    </>
  );

  return (
    <Moldura
      titulo={historico ? 'Histórico' : 'Tabela'}
      ajuda="ocorrencias"
      subtitulo={`Dia de serviço de ${diaCompleto(dia)}, das 08h de ${diaCompleto(dia).slice(0, 5)} às 08h de ${diaCompleto(somarDiasDeServico(dia, 1)).slice(0, 5)}.`}
      contexto={<SeletorDeDia dia={dia} aoEscolher={(d) => aoMudar({ ...busca, dia: d, estado: undefined, ocorrencia: undefined })} />}
      filtros={celular ? undefined : filtros}
    >
      {celular && <div className="flex flex-wrap items-center gap-2">{filtros}</div>}
      {historico && (
        <p role="note" className="rounded-controle border border-linha bg-passa px-3 py-2 text-apoio">
          {MSG_DIA_ENCERRADO}
        </p>
      )}
      {!tabela ? (
        consulta.isError ? <FalhaDoServico erro={mensagemDe(consulta.error)} tentar={() => void consulta.refetch()} /> : <Espera altura={320} />
      ) : (
        <div className="relative overflow-x-auto rounded-xl border border-linha bg-superficie">
          <table className="w-full min-w-190 border-collapse text-corpo">
            <caption className="sr-only">Ocorrências do dia de serviço de {diaCompleto(dia)}</caption>
            <thead>
              <tr className="text-left text-apoio text-apagado">
                {['Acionada', 'Estado', 'Ocorrência', 'Cidade', 'Guarnições', 'Encerramento', 'Despachante'].map((t) => (
                  <th key={t} scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tabela.ocorrencias.length ? (
                tabela.ocorrencias.map((o) => <Linha key={o.id} o={o} aberta={o.id === busca.ocorrencia} aoAbrir={() => aoMudar({ ...busca, dia, ocorrencia: o.id })} />)
              ) : (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-apagado">
                    {tabela.contagens.todas ? 'Nenhuma ocorrência com esse filtro.' : 'Nenhuma ocorrência neste dia de serviço.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {escolhida && (
        <Dialog open onOpenChange={(aberta) => !aberta && fechar()}>
          <DialogContent showCloseButton={false} className="top-0 right-0 left-auto flex h-dvh max-h-dvh w-full max-w-120 translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none p-0 sm:max-w-120">
            <DialogTitle className="sr-only">Detalhe da ocorrência</DialogTitle>
            <DialogDescription className="sr-only">As guarnições, o andamento e o acionamento.</DialogDescription>
            <DetalheDaOcorrencia
              key={escolhida.id}
              ocorrencia={escolhida}
              horarios={horarios}
              aoAgir={agir}
              reabrindo={trava.travada(chaveDaReabertura(escolhida.id))}
              fechar={
                <Button variant="discreto" size="icon" aria-label="Fechar o detalhe" onClick={fechar}>
                  <X aria-hidden />
                </Button>
              }
            />
          </DialogContent>
        </Dialog>
      )}
      {doServico && <Formularios janela={janela} servico={doServico} catalogos={catalogos} quem={nomeDe(eu)} acoes={acoes} aoFechar={() => setJanela(null)} />}
    </Moldura>
  );
}
