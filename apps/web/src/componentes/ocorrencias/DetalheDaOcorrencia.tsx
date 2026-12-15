// O detalhe da ocorrência (6.210.2): começa pelo que muda (as guarnições com o trilho dos horários, o andamento) e deixa o acionamento para o fim. Cada botão vem do
// "pode" que a API devolve para quem abre a tela.
import { useQuery } from '@tanstack/react-query';
import type { EmpenhoDaOcorrencia, Ocorrencia } from 'contratos';
import { diaDeServico } from 'dominio';
import { Copy, MapPin, MessageCircle, Pencil, Phone, Plus, Route, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { consultaMensagem, usePendentes } from '@/api/ocorrencias';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { atalhosDoTelefone, classeDe, diaCurto, emCurso, faseComHora, faseDoEmpenho, hora, ordemDosBotoes, ROTULO_DO_HORARIO, tituloDe } from './formatos';
import { LinhaDoTempo } from './LinhaDoTempo';
import { IconeDaViatura, SeloDoEstado } from './pecas';
import { SeloNaoEnviado } from './SemSinal';
import { LinhaDoToque } from './Toque';
import { TrilhoDosHorarios } from './TrilhoDosHorarios';
import type { Horarios } from './useHorarios';

export type AcaoDoDetalhe = 'andamento' | 'finalizar' | 'reabrir' | 'editar' | 'empenhar';

/** O endereço que o aplicativo de mapas do aparelho abre, ou null sem local nenhum. */
export function rotaAte(o: Ocorrencia): string | null {
  const destino = o.latitude !== null && o.longitude !== null ? `${o.latitude},${o.longitude}` : o.endereco ? `${o.endereco}, ${o.municipio.nome}, PE` : null;
  return destino && `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`;
}

export function DetalheDaOcorrencia({ ocorrencia: o, horarios, aoAgir, soLeitura, fechar, reabrindo }: {
  ocorrencia: Ocorrencia;
  horarios: Horarios;
  aoAgir: (acao: AcaoDoDetalhe) => void;
  /** A aba "Todas" do chefe: só lê. */
  soLeitura?: boolean;
  /** O botão de fechar, no alto, ao lado do estado. */
  fechar?: ReactNode;
  /** "Reabrir" está gravando (ou acabou de gravar): o botão fica desligado, para o toque duplo não reabrir de novo. */
  reabrindo?: boolean;
}) {
  const aberta = o.estado !== 'finalizada';
  const anulada = o.encerramento?.motivo.contaNoMapa === 'nao_conta';
  const pode = soLeitura ? null : o.pode;
  const rota = rotaAte(o);
  const doDia = diaDeServico(new Date(o.acionadaEm));
  const naoEnviada = usePendentes().ocorrencias.has(o.id);
  return (
    <div className="grid content-start">
      <header className="grid gap-1 border-b border-linha px-4.5 py-3.5">
        <div className="flex min-h-9 items-center gap-2.5">
          <SeloDoEstado estado={o.estado} />
          {naoEnviada && <SeloNaoEnviado />}
          <span className="text-apoio whitespace-nowrap text-apagado">
            acionada {doDia !== o.diaDeServico ? `em ${diaCurto(doDia)} ` : ''}às {hora(o.acionadaEm)}
          </span>
          <span className="ml-auto">{fechar}</span>
        </div>
        <h2 className="font-cond text-titulo leading-7.5 font-semibold text-balance">{tituloDe(o)}</h2>
        <p className="text-apoio text-apagado">{classeDe(o)}</p>
        <p className="mt-1.5 flex gap-2">
          <MapPin aria-hidden className="mt-0.5 size-4.5 shrink-0 text-apagado" strokeWidth={1.8} />
          <span>
            {o.endereco ? `${o.endereco}, ` : 'Sem endereço, '}
            {o.municipio.nome}
            <small className="block text-apoio text-apagado">{o.unidade.sigla}</small>
          </span>
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {aberta && pode?.andamento && <Button onClick={() => aoAgir('andamento')}>Atualizar andamento</Button>}
          {aberta && (pode?.encerramento || pode?.anular) && (
            <Button variant="secundario" onClick={() => aoAgir('finalizar')}>
              Finalizar
            </Button>
          )}
          {!aberta && pode?.reabrir && (
            <Button variant="secundario" disabled={reabrindo} onClick={() => aoAgir('reabrir')}>
              <Undo2 aria-hidden />
              Reabrir
            </Button>
          )}
          {!aberta && pode?.encerramento && (
            <Button variant="discreto" onClick={() => aoAgir('finalizar')}>
              Corrigir encerramento
            </Button>
          )}
          {rota && (
            <Button asChild variant="discreto">
              <a href={rota} target="_blank" rel="noreferrer">
                <Route aria-hidden />
                Traçar rota
              </a>
            </Button>
          )}
          {!anulada && <Mensagem ocorrencia={o} />}
        </div>
      </header>

      <Secao titulo="Guarnições empenhadas" contagem={o.empenhos.length} acao={pode?.empenhar && aberta && (
        <Button variant="discreto" size="sm" className="max-md:h-11" onClick={() => aoAgir('empenhar')}>
          <Plus aria-hidden />
          Empenhar
        </Button>
      )}>
        {o.empenhos.length ? (
          <ul className="grid gap-2.5">
            {o.empenhos.map((e) => (
              <Empenho key={e.id} empenho={e} horarios={horarios} soLeitura={soLeitura} />
            ))}
          </ul>
        ) : (
          <p className="text-apoio text-alerta">
            Nenhuma guarnição empenhada ainda.{' '}
            {pode?.empenhar && aberta && (
              <button type="button" className="font-semibold text-vinho-texto underline underline-offset-3 max-md:min-h-11" onClick={() => aoAgir('empenhar')}>
                Empenhar agora
              </button>
            )}
          </p>
        )}
      </Secao>

      {o.encerramento && <Encerramento ocorrencia={o} />}

      <Secao titulo="Andamento" contagem={o.andamentos.length}>
        {o.andamentos.length ? <LinhaDoTempo andamentos={o.andamentos} dia={o.diaDeServico} /> : <p className="text-apoio text-apagado">Sem registro de andamento. O primeiro passa a ocorrência para "Em andamento".</p>}
      </Secao>

      {/* com as vítimas omitidas a leitura é sem edição: o formulário do acionamento não tem o que mostrar delas */}
      <Secao titulo="Acionamento" acao={pode?.acionamento && !o.vitimasOmitidas && (
        <Button variant="discreto" size="sm" className="max-md:h-11" onClick={() => aoAgir('editar')}>
          <Pencil aria-hidden />
          Editar
        </Button>
      )}>
        <Dados
          itens={[
            ['Relato de quem ligou', o.relato],
            ['Origem do chamado', o.origemDoChamado],
            ['Protocolo externo', o.protocoloExterno],
            ['Vítimas', textoDasVitimas(o)],
            ['Oficial de operações', o.oficialAcionado === null ? null : o.oficialAcionado ? 'Acionado' : 'Não acionado'],
            ['Registrada por', o.registradaPor],
          ]}
        />
      </Secao>
    </div>
  );
}

function textoDasVitimas(o: Ocorrencia): string | null {
  // quem só lê por estar numa guarnição de serviço não recebe as vítimas: dizer que não há seria mentir
  if (o.vitimasOmitidas) return 'Omitido';
  if (o.numeroDeVitimas === null) return o.estadoDasVitimas;
  if (o.numeroDeVitimas === 0) return 'Nenhuma';
  return o.estadoDasVitimas ? `${o.numeroDeVitimas}: ${o.estadoDasVitimas}` : String(o.numeroDeVitimas);
}

function Secao({ titulo, contagem, acao, children }: { titulo: string; contagem?: number; acao?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="grid gap-2 border-b border-linha px-4.5 py-3.5">
      <div className="flex min-h-8 items-center gap-2">
        <h3 className="font-cond text-nome font-semibold">
          {titulo}
          {contagem !== undefined && (
            <>
              {' '}
              <span className="ml-0.5 rounded-full bg-passa px-2 py-px align-middle font-sans text-apoio font-semibold">{contagem}</span>
            </>
          )}
        </h3>
        <span className="ml-auto">{acao}</span>
      </div>
      {children}
    </section>
  );
}

function Dados({ itens }: { itens: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-2">
      {itens.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([r, v]) => (
        <div key={r}>
          <dt className="text-apoio text-apagado">{r}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Encerramento({ ocorrencia: o }: { ocorrencia: Ocorrencia }) {
  const f = o.encerramento!;
  const avcb = f.avcb === null ? null : { sim: 'Sim', nao: 'Não', nao_se_aplica: 'Não se aplica' }[f.avcb];
  const doDia = diaDeServico(new Date(f.encerradaEm));
  return (
    <Secao titulo="Encerramento">
      <Dados
        itens={[
          ['Motivo', f.motivo.nome],
          [f.motivo.contaNoMapa === 'nao_conta' ? 'Anulada às' : 'Encerrada às', `${doDia !== o.diaDeServico ? `${diaCurto(doDia)} ` : ''}${hora(f.encerradaEm)}`],
          [f.motivo.contaNoMapa === 'nao_conta' ? 'Por quê' : 'Resumo final', f.resumoFinal],
          ['Área atingida', f.areaAtingida === null ? null : `${f.areaAtingida.toLocaleString('pt-BR')} ${f.areaUnidade === 'ha' ? 'ha' : 'm²'}`],
          ['Danos materiais', f.danosMateriais],
          ['Causa provável', f.causaProvavel],
          ['Apoio de outras instituições', f.houveApoio === null ? null : f.houveApoio ? (f.apoioQuais ?? 'Sim') : 'Não'],
          ['AVCB', avcb],
          ['Situação do local', f.situacaoDoLocal],
          ['Quem finalizou', f.finalizadaPor],
        ]}
      />
    </Secao>
  );
}

function Empenho({ empenho: e, horarios, soLeitura }: { empenho: EmpenhoDaOcorrencia; horarios: Horarios; soLeitura?: boolean }) {
  const g = e.guarnicao;
  const viatura = g.viatura ?? g.nome;
  const chefe = e.militares.find((m) => m.chefe)?.nome;
  const { fase, desde } = faseDoEmpenho(e);
  const marca = !soLeitura && e.podeMarcar && emCurso(e) && e.proximos.length > 0;
  return (
    <li aria-label={viatura} className="grid gap-2 rounded-superficie border border-linha px-3 py-2.5">
      <div className="flex items-center gap-2">
        <IconeDaViatura tipo={g.tipoViatura} />
        <b className="font-cond text-nome font-semibold">{viatura}</b>
        <span className="min-w-0 truncate text-apoio text-apagado">{[chefe, g.unidadeSigla].filter(Boolean).join(', ')}</span>
        {g.telefoneFuncional && (
          <a href={atalhosDoTelefone(g.telefoneFuncional).ligar} aria-label={`Ligar para a ${viatura}`} className="ml-auto grid size-8 shrink-0 place-items-center rounded-controle hover:bg-passa max-md:size-11">
            <Phone aria-hidden className="size-4" />
          </a>
        )}
      </div>
      <TrilhoDosHorarios empenho={e} />
      {e.desviadaPara && <p className="text-apoio font-medium">Desviada para outra ocorrência: {e.desviadaPara.natureza}.</p>}
      {marca && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-auto text-apoio font-medium">{faseComHora(fase, desde)}</span>
          {ordemDosBotoes(e.proximos).map((h, i) => (
            <Button key={h} variant={i ? 'discreto' : 'secundario'} size="sm" className="max-md:h-11" disabled={horarios.desligado(e.id)} aria-label={`${ROTULO_DO_HORARIO[h]}, ${viatura}`} onClick={() => void horarios.marcar(e.id, h)}>
              {ROTULO_DO_HORARIO[h]}
            </Button>
          ))}
        </div>
      )}
      <LinhaDoToque empenho={e} horarios={horarios} />
    </li>
  );
}

/** WhatsApp e Copiar: o texto vem pronto da API, pelo estado da ocorrência. Buscado ao abrir o detalhe, para o toque abrir o aplicativo sem o navegador barrar a janela. */
function Mensagem({ ocorrencia: o }: { ocorrencia: Ocorrencia }) {
  const avisar = useAviso();
  const texto = useQuery(consultaMensagem(o.id, o.atualizadoEm)).data?.texto;
  if (!texto) return null;
  return (
    <>
      <Button asChild variant="discreto">
        <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">
          <MessageCircle aria-hidden />
          WhatsApp
        </a>
      </Button>
      <Button
        variant="discreto"
        onClick={() =>
          void navigator.clipboard.writeText(texto).then(
            () => avisar({ texto: 'Mensagem copiada.' }),
            () => avisar({ texto: 'Não deu para copiar neste aparelho.', erro: true }),
          )
        }
      >
        <Copy aria-hidden />
        Copiar
      </Button>
    </>
  );
}
