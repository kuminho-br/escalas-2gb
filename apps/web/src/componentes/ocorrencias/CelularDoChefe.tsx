// O celular do chefe da guarnição (6.210.2): o aplicativo abre na ocorrência em que a guarnição dele está empenhada. O que ele mais faz é marcar um horário, muitas vezes
// com uma mão, na viatura: o próximo é um botão só, grande, embaixo, com a hora que vai ser gravada. Três abas: a ocorrência dele, todas (só leitura) e a guarnição.
import type { CatalogosDeOcorrencias, EmpenhoDaOcorrencia, GuarnicaoDoDia, HorarioDaGuarnicao, Ocorrencia, ServicoDeOcorrencias } from 'contratos';
import { ArrowLeft, Bell, CircleCheck, Hospital, List, Route, Users } from 'lucide-react';
import { useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import type { Eu } from '@/api/eu';
import { useFila } from '@/api/fila-sem-sinal';
import { usePendentes, type Acoes } from '@/api/ocorrencias';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import { BaixarGuarnicao } from './BaixarGuarnicao';
import { DetalheDaOcorrencia, rotaAte, type AcaoDoDetalhe } from './DetalheDaOcorrencia';
import { atalhosDoTelefone, ESTADOS, faseComHora, faseDoEmpenho, hora, ordemDosBotoes, ROTULO_DO_HORARIO, tituloDe, useAgora } from './formatos';
import { Formularios, type JanelaAberta } from './Formularios';
import { nomeDaGuarnicao, textoDaBaixa } from './GuarnicoesDoDia';
import { IconeDaViatura, SeloDoEstado } from './pecas';
import { EstadoDoEnvioNoTopo, FaixaSemSinal, SeloNaoEnviado } from './SemSinal';
import { AjudaNaFaixa, Assumir, AvisoDeVelho, nomeDe } from './TelaDeOcorrencias';
import { LinhaDoToque } from './Toque';
import { TrilhoDosHorarios } from './TrilhoDosHorarios';
import { toqueAindaVale, type Horarios } from './useHorarios';
import { chaveDaVolta, useTrava } from './useTrava';

type Aba = 'minha' | 'todas' | 'guarnicao';
const ABAS: { id: Aba; nome: string; Icone: typeof Bell }[] = [
  { id: 'minha', nome: 'Minha', Icone: Bell },
  { id: 'todas', nome: 'Todas', Icone: List },
  { id: 'guarnicao', nome: 'Guarnição', Icone: Users },
];

/** A ocorrência e o empenho de um id de empenho, na lista do serviço. */
function empenhoNaLista(ocorrencias: Ocorrencia[], id: string | null | undefined): { o: Ocorrencia; e: EmpenhoDaOcorrencia } | null {
  for (const o of ocorrencias) {
    const e = o.empenhos.find((x) => x.id === id);
    if (e) return { o, e };
  }
  return null;
}

export function CelularDoChefe({ eu, servico, catalogos, guarnicao, acoes, horarios, selecionada, aoEscolher, velho }: {
  eu: Eu;
  servico: ServicoDeOcorrencias;
  catalogos: CatalogosDeOcorrencias | undefined;
  /** A guarnição de que a pessoa é chefe agora. */
  guarnicao: GuarnicaoDoDia;
  acoes: Acoes;
  horarios: Horarios;
  selecionada?: string;
  aoEscolher: (id: string | undefined) => void;
  velho: string | null;
}) {
  const avisar = useAviso();
  const fila = useFila();
  const trava = useTrava();
  const meu = empenhoNaLista(servico.ocorrencias, guarnicao.empenhoAbertoId);
  // o último toque foi num empenho desta guarnição: depois do "Chegou no zero" o "Desfazer" continua à mão
  const tocado = empenhoNaLista(servico.ocorrencias, horarios.toque?.empenhoId);
  const [aba, setAba] = useState<Aba>(() => (selecionada && selecionada !== meu?.o.id ? 'todas' : 'minha'));
  const [janela, setJanela] = useState<JanelaAberta | null>(null);
  const [baixando, setBaixando] = useState(false);
  const viatura = nomeDaGuarnicao(guarnicao);

  const trocar = (nova: Aba) => {
    setAba(nova);
    if (selecionada) aoEscolher(undefined);
  };
  const voltar = () =>
    void trava.gravar(chaveDaVolta(guarnicao.id), () => acoes.voltou(guarnicao.id)).then(
      (gravou) => gravou && avisar({ texto: `${viatura} voltou ao serviço.` }),
      (e: unknown) => avisar({ texto: mensagemDe(e), erro: true }),
    );
  const voltando = trava.travada(chaveDaVolta(guarnicao.id));
  const agir = (o: Ocorrencia) => (acao: AcaoDoDetalhe) => {
    if (acao === 'andamento' || acao === 'finalizar') setJanela({ tipo: acao, ocorrenciaId: o.id });
  };

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100dvh-3.5rem-var(--faixa))] flex-col">
      <header className="flex items-center gap-2.5 bg-vinho px-3.5 py-2.5 text-white">
        <IconeDaViatura tipo={guarnicao.tipoViatura} />
        <div className="mr-auto min-w-0">
          <h1 className="font-cond text-nome leading-5 font-semibold">{viatura}</h1>
          <p className="text-apoio text-white/80">{nomeDe(eu)}, chefe</p>
        </div>
        <EstadoDoEnvioNoTopo fila={fila} servico={servico} />
        <AjudaNaFaixa />
      </header>
      {(fila.semSinal || fila.itens.length > 0 || velho) && (
        <div className="px-4 pt-3">
          {fila.semSinal || fila.itens.length > 0 ? <FaixaSemSinal fila={fila} servico={servico} /> : <AvisoDeVelho texto={velho!} />}
        </div>
      )}
      <div className="flex-1">
        {aba === 'minha' &&
          (meu ? (
            <Minha o={meu.o} e={meu.e} aoAgir={agir(meu.o)} />
          ) : (
            <SemOcorrencia guarnicao={guarnicao} aoVoltar={voltar} voltando={voltando} aoVerTodas={() => trocar('todas')} />
          ))}
        {aba === 'todas' && <Todas servico={servico} acoes={acoes} horarios={horarios} minha={meu?.o.id} selecionada={selecionada} aoEscolher={aoEscolher} />}
        {aba === 'guarnicao' && <Guarnicao guarnicao={guarnicao} aoBaixar={() => setBaixando(true)} aoVoltar={voltar} voltando={voltando} />}
      </div>

      <div className="sticky bottom-0">
        {aba === 'minha' && meu && meu.e.podeMarcar && meu.e.proximos.length > 0 && <BotoesDosHorarios empenho={meu.e} horarios={horarios} />}
        {aba === 'minha' && !meu && tocado?.e.guarnicao.id === guarnicao.id && (
          <div className="border-t border-linha bg-superficie px-3 py-2 empty:hidden">
            <LinhaDoToque empenho={tocado.e} horarios={horarios} />
          </div>
        )}
        <nav aria-label="Ocorrências no celular" className="grid grid-cols-3 border-t border-linha bg-superficie">
          {ABAS.map(({ id, nome, Icone }) => (
            <button
              key={id}
              type="button"
              aria-current={aba === id ? 'page' : undefined}
              onClick={() => trocar(id)}
              className="grid min-h-14 justify-items-center gap-0.5 py-1.5 text-apoio font-medium text-apagado aria-[current=page]:font-semibold aria-[current=page]:text-vinho-texto aria-[current=page]:shadow-[inset_0_3px_0_var(--color-vinho-texto)]"
            >
              <Icone aria-hidden className="size-4.5" strokeWidth={1.8} />
              {nome}
            </button>
          ))}
        </nav>
      </div>

      <Formularios janela={janela} servico={servico} catalogos={catalogos} quem={nomeDe(eu)} acoes={acoes} aoFechar={() => setJanela(null)} />
      {baixando && <BaixarGuarnicao guarnicao={guarnicao} quem={nomeDe(eu)} acoes={acoes} aoFechar={() => setBaixando(false)} />}
    </div>
  );
}

function Minha({ o, e, aoAgir }: { o: Ocorrencia; e: EmpenhoDaOcorrencia; aoAgir: (acao: AcaoDoDetalhe) => void }) {
  const [relato, setRelato] = useState(false);
  const rota = rotaAte(o);
  const viatura = e.guarnicao.viatura ?? e.guarnicao.nome;
  const naoEnviada = usePendentes().ocorrencias.has(o.id);
  const aberta = o.estado !== 'finalizada';
  const vitimas = o.numeroDeVitimas ? `Vítimas: ${o.numeroDeVitimas}${o.estadoDasVitimas ? `, ${o.estadoDasVitimas.charAt(0).toLowerCase()}${o.estadoDasVitimas.slice(1)}` : ''}.` : '';
  return (
    <div className="grid content-start gap-2.5 px-4 py-3.5">
      <div className="flex items-center gap-2.5 text-apoio text-apagado">
        <SeloDoEstado estado={o.estado} />
        {naoEnviada && <SeloNaoEnviado />}
        <span>acionada às {hora(o.acionadaEm)}</span>
      </div>
      <h2 className="font-cond text-titulo leading-7.5 font-semibold text-balance">{tituloDe(o)}</h2>
      <p className="text-apagado">
        {o.endereco ? `${o.endereco}, ` : 'Sem endereço, '}
        {o.municipio.nome}
      </p>
      <div className={cn('grid gap-2', rota ? 'grid-cols-2' : 'grid-cols-1')}>
        {rota && (
          <Button asChild variant="secundario" className="h-11">
            <a href={rota} target="_blank" rel="noreferrer">
              <Route aria-hidden />
              Traçar rota
            </a>
          </Button>
        )}
        <Button variant="secundario" className="h-11" aria-expanded={relato} onClick={() => setRelato(!relato)}>
          {relato ? 'Esconder o relato' : 'Ver o relato'}
        </Button>
      </div>
      {relato && <p className="rounded-controle border border-linha bg-superficie px-3 py-2.5">{[o.relato, vitimas].filter(Boolean).join(' ') || 'Sem relato.'}</p>}
      <h3 className="mt-1.5 font-cond text-nome font-semibold">Horários da {viatura}</h3>
      <TrilhoDosHorarios empenho={e} emPe />
      {!aberta ? (
        o.encerramento && <p className="text-apoio text-apagado">Ocorrência finalizada às {hora(o.encerramento.encerradaEm)}. Continue marcando os horários até chegar no zero.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {o.pode.andamento && (
            <Button variant="secundario" className="h-11" onClick={() => aoAgir('andamento')}>
              Atualizar andamento
            </Button>
          )}
          {(o.pode.encerramento || o.pode.anular) && (
            <Button variant="secundario" className="h-11" onClick={() => aoAgir('finalizar')}>
              Finalizar
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Preso embaixo, ao alcance do polegar: a fase de agora (ou o toque, com "Desfazer") e o próximo horário num botão de 76 px; a segunda opção, o hospital, menor. */
function BotoesDosHorarios({ empenho: e, horarios }: { empenho: EmpenhoDaOcorrencia; horarios: Horarios }) {
  const agora = useAgora();
  const { fase, desde } = faseDoEmpenho(e);
  const linha = faseComHora(fase, desde);
  const [primeiro, ...outros] = ordemDosBotoes(e.proximos) as [HorarioDaGuarnicao, ...HorarioDaGuarnicao[]];
  return (
    <div className="grid gap-2 border-t border-linha bg-superficie px-3 pt-2.5 pb-3 shadow-por-cima">
      {!toqueAindaVale(e, horarios.toque) && (
        <p className="text-apoio text-apagado">
          {linha.charAt(0).toUpperCase()}
          {linha.slice(1)}.
        </p>
      )}
      <LinhaDoToque empenho={e} horarios={horarios} />
      <button
        type="button"
        data-botao="grande"
        disabled={horarios.desligado(e.id)}
        onClick={() => void horarios.marcar(e.id, primeiro)}
        className="flex min-h-19 w-full items-center justify-between gap-3 rounded-superficie bg-vinho px-5 text-white shadow-apoiada active:bg-vinho-escuro disabled:opacity-60 motion-safe:active:translate-y-0.5"
      >
        <b className="text-left font-cond text-titulo leading-none font-bold">{ROTULO_DO_HORARIO[primeiro]}</b>{' '}
        <span className="font-cond text-bloco leading-none font-semibold tabular-nums opacity-85">{hora(agora)}</span>
      </button>
      {outros.map((h) => (
        <button
          key={h}
          type="button"
          data-botao="segundo"
          disabled={horarios.desligado(e.id)}
          onClick={() => void horarios.marcar(e.id, h)}
          className="flex min-h-13 w-full items-center justify-center gap-2 rounded-superficie border border-encaixe bg-superficie disabled:opacity-60"
        >
          <Hospital aria-hidden className="size-4.5" />
          <b className="font-cond text-nome leading-none font-semibold">{ROTULO_DO_HORARIO[h]}</b>
        </button>
      ))}
    </div>
  );
}

function SemOcorrencia({ guarnicao: g, aoVoltar, voltando, aoVerTodas }: { guarnicao: GuarnicaoDoDia; aoVoltar: () => void; voltando: boolean; aoVerTodas: () => void }) {
  const viatura = nomeDaGuarnicao(g);
  const s = g.situacao;
  return (
    <div className="grid justify-items-center gap-2.5 px-7 py-12 text-center">
      {s.tipo === 'disponivel' && <CircleCheck aria-hidden className="size-13 text-aprovado" strokeWidth={1.4} />}
      <h2 className="font-cond text-bloco font-semibold">
        {viatura} {g.baixa ? 'baixada' : s.tipo === 'empenhada' ? 'empenhada' : s.tipo === 'indisponivel' ? 'indisponível' : 'disponível'}
      </h2>
      <p className="text-apagado">
        {g.baixa
          ? textoDaBaixa(g.baixa)
          : s.tipo === 'empenhada'
            ? `${s.natureza}, ${faseComHora(s.fase, s.desde)}. A ocorrência não está na lista deste serviço: fale com o despachante.`
            : s.tipo === 'indisponivel'
              ? s.motivo
              : `Nenhuma ocorrência para a sua guarnição agora. Quando o despachante empenhar a ${viatura}, a ocorrência abre aqui.`}
      </p>
      {g.baixa && (
        <Button className="h-11" disabled={voltando} onClick={aoVoltar}>
          Voltou ao serviço
        </Button>
      )}
      <Button variant="secundario" className="h-11" onClick={aoVerTodas}>
        Ver as ocorrências do serviço
      </Button>
    </div>
  );
}

function Todas({ servico, acoes, horarios, minha, selecionada, aoEscolher }: {
  servico: ServicoDeOcorrencias;
  acoes: Acoes;
  horarios: Horarios;
  minha?: string;
  selecionada?: string;
  aoEscolher: (id: string | undefined) => void;
}) {
  const titulo = useId();
  const vendo = servico.ocorrencias.find((o) => o.id === selecionada);
  if (vendo) {
    return (
      <div className="bg-superficie">
        <button type="button" className="flex min-h-12 w-full items-center gap-2 border-b border-linha bg-passa px-4 font-semibold" onClick={() => aoEscolher(undefined)}>
          <ArrowLeft aria-hidden className="size-4.5" />
          Todas as ocorrências
        </button>
        <DetalheDaOcorrencia ocorrencia={vendo} horarios={horarios} aoAgir={() => {}} soLeitura />
      </div>
    );
  }
  const abertas = servico.ocorrencias.filter((o) => o.estado !== 'finalizada');
  return (
    <div className="grid content-start gap-2.5 px-4 py-3.5">
      <Assumir servico={servico} acoes={acoes} />
      <h2 id={titulo} className="font-cond text-titulo leading-7.5 font-semibold">
        Ocorrências do serviço
      </h2>
      <p className="text-apoio text-apagado">Aqui é só para ler. Os horários e o andamento da sua guarnição ficam na aba Minha.</p>
      {abertas.length ? (
        <ul aria-labelledby={titulo} className="grid gap-2">
          {abertas.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => aoEscolher(o.id)} className="relative grid w-full justify-items-start gap-0.5 overflow-hidden rounded-superficie border border-linha bg-superficie py-2.5 pr-3 pl-4 text-left">
                <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.25', ESTADOS[o.estado].fio)} />
                <SeloDoEstado estado={o.estado} pequeno />
                <b className="font-cond text-nome leading-5.5 font-semibold">{tituloDe(o)}</b>
                <span className="text-apoio text-apagado">
                  {hora(o.acionadaEm)}, {o.municipio.nome}
                </span>
                {o.id === minha && <span className="text-apoio font-semibold text-vinho-texto">Sua guarnição</span>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-apoio text-apagado">Nenhuma ocorrência aberta.</p>
      )}
    </div>
  );
}

function Guarnicao({ guarnicao: g, aoBaixar, aoVoltar, voltando }: { guarnicao: GuarnicaoDoDia; aoBaixar: () => void; aoVoltar: () => void; voltando: boolean }) {
  const viatura = nomeDaGuarnicao(g);
  const empenhada = g.situacao.tipo === 'empenhada';
  return (
    <div className="grid content-start gap-2.5 px-4 py-3.5">
      <h2 className="font-cond text-titulo leading-7.5 font-semibold">{viatura}</h2>
      <p className="text-apoio text-apagado">{g.unidadeSigla}. Quem está escalado agora, pela escala.</p>
      {g.escalados.length ? (
        <ul aria-label="Quem está na guarnição" className="grid divide-y divide-linha rounded-superficie border border-linha bg-superficie">
          {g.escalados.map((m) => (
            <li key={m.militarId} className="flex justify-between gap-2.5 px-3 py-2.5">
              <span className="text-apagado">{m.funcao}</span> <b className="font-cond font-semibold">{m.nome}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-apoio text-apagado">Ninguém escalado agora.</p>
      )}
      {g.telefoneFuncional && (
        <p className="text-apoio">
          Telefone funcional:{' '}
          <a href={atalhosDoTelefone(g.telefoneFuncional).ligar} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-3">
            {g.telefoneFuncional}
          </a>
        </p>
      )}
      {g.baixa ? (
        <div className="grid gap-1.5 rounded-superficie bg-pendencia-fundo p-3 text-pendencia">
          <b>Baixada</b>
          <span>{textoDaBaixa(g.baixa)}</span>
          <Button className="h-11" disabled={voltando} onClick={aoVoltar}>
            Voltou ao serviço
          </Button>
        </div>
      ) : (
        <>
          <Button variant="secundario" className="h-11 w-full" disabled={empenhada} onClick={aoBaixar}>
            Baixar a guarnição
          </Button>
          {empenhada && <p className="text-apoio text-apagado">Não dá para baixar com a guarnição empenhada.</p>}
        </>
      )}
    </div>
  );
}
