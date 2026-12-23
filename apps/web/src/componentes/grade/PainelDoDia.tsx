import { useQuery, useQueryClient } from '@tanstack/react-query';
import { textoFaixa, type FalhaDoDia, type NovasAlocacoesDoDia, type ServicoNoDia } from 'contratos';
import { ArrowRight, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ErroApi, foiCancelado, mensagemDe } from '@/api/cliente';
import { lancarNoDia, removerAlocacao } from '@/api/escala-do-mes';
import { consultaPainelDoDia } from '@/api/grade';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { useSoConsulta } from '@/componentes/FaixaSoConsulta';
import { Button } from '@/componentes/ui/button';
import { estiloDaCor } from '@/lib/cores';
import { listaComE } from '@/lib/escala';
import { periodoDoAfastamento } from '@/lib/afastamento-na-grade';
import { dataPorExtenso } from '@/lib/meses';
import { NOME_JORNADA } from '@/lib/militares';
import { AdicionarServico, type ResultadoDoEscalar } from './AdicionarServico';
import { TrocarServico } from './TrocarServico';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';

/**
 * O painel do dia de um militar na Grade geral: como ele está naquele dia (afastamento, horários marcados, serviços, choques) e o que dá para
 * fazer: adicionar um serviço onde ele pode entrar e remover. No computador fica ao lado da grade; no celular ocupa a tela.
 */
export function PainelDoDia({ unidadeId, daGrade, militarId, data, aoFechar, aoPermutar }: { /** a unidade da linha: é nela que o militar é escalado */ unidadeId: string; /** a unidade da Grade, quando a linha é de uma de baixo (6.111) */ daGrade?: string; militarId: string; data: string; aoFechar: () => void; /** "Permutar" no cartão do serviço (6.85.1): liga a escolha da permuta com este serviço como o que sai; sem ela (quem não escala permutas), o botão não existe */ aoPermutar?: (s: ServicoNoDia) => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  // numa unidade só de consulta o painel mostra o dia e nada mais: sem trocar, remover nem adicionar
  const soConsulta = useSoConsulta();
  const painel = useQuery(consultaPainelDoDia(unidadeId, data.slice(0, 7), militarId, data, daGrade));
  const [adicionando, setAdicionando] = useState(false);
  const [trocando, setTrocando] = useState<{ alocacaoId: string; acumulaCom: string[] } | null>(null);
  const raiz = useRef<HTMLElement>(null);
  // ao abrir, o foco vai para o painel (quem usa o teclado não precisa passar pelas células que sobram); Esc fecha
  useEffect(() => raiz.current?.focus(), []);
  const teclar = (e: KeyboardEvent<HTMLElement>) => {
    // o que vem de um diálogo (portal) não é do painel: Esc fecha só o diálogo
    if (e.key === 'Escape' && !e.defaultPrevented && e.currentTarget.contains(e.target as Node)) aoFechar();
  };
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const p = painel.data;

  // 6.261: o "Escalar" de uma aba lança todas as alocações escolhidas de uma vez, ou nenhuma: a lista do que falhou volta para a aba, com as escolhas como estavam
  const escalarVarias = async (itens: NovasAlocacoesDoDia['itens']): Promise<ResultadoDoEscalar> => {
    setErro(null);
    let resultado: ResultadoDoEscalar = { ok: false, erro: '' };
    await travar(async () => {
      try {
        const aviso = p?.afastamento ? { mesmoAfastado: true } : {};
        // o serviço da Grade de cima (6.121) lança na unidade dele: cada item leva a sua `unidadeId`; a porta da linha é a da unidade dela
        const r = await lancarNoDia(queryClient, unidadeId, data.slice(0, 7), militarId, data, { itens, ...aviso }, daGrade);
        // 6.298 (item 262): deu certo, o bloco do Adicionar fecha e uma confirmação diz quantos foram lançados; para lançar outro, abre-se de novo pelo botão
        const lancados = itens.length === 1 ? '1 serviço lançado.' : `${itens.length} serviços lançados.`;
        setAdicionando(false);
        // o aviso de quem é mais antigo que o adjunto de dia (6.163): a alocação foi feita, e a tela avisa em atenção; o aviso do sistema é um só por vez, então a confirmação vai junto, na frente
        if (r.aviso) avisar({ texto: `${lancados} ${r.aviso}`, atencao: true });
        else avisar({ texto: lancados });
        resultado = { ok: true };
      } catch (e) {
        const falhas = e instanceof ErroApi && e.status === 409 ? (e.corpo as { falhas?: FalhaDoDia[] } | undefined)?.falhas : undefined;
        resultado = { ok: false, erro: foiCancelado(e) ? '' : mensagemDe(e), ...(falhas ? { falhas } : {}) };
      }
    })();
    return resultado;
  };
  const remover = travar(async (alocacaoId: string) => {
    setErro(null);
    try {
      await removerAlocacao(queryClient, alocacaoId);
    } catch (e) {
      setErro(foiCancelado(e) ? null : mensagemDe(e));
    }
  });

  const nome = p ? `${p.militar.posto} ${p.militar.nomeGuerra}` : null;
  return (
    <aside
      ref={raiz}
      tabIndex={-1}
      onKeyDown={teclar}
      aria-label={nome ? `Dia de ${nome}` : 'Dia do militar'}
      className="outline-none max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-40 max-md:max-h-[64dvh] max-md:overflow-hidden max-md:rounded-t-2xl max-md:border-t max-md:border-linha max-md:bg-superficie max-md:shadow-2xl md:max-lg:fixed md:max-lg:inset-0 md:max-lg:top-[var(--faixa)] md:max-lg:z-40 md:max-lg:overflow-y-auto md:max-lg:bg-fundo md:max-lg:p-3 lg:sticky lg:top-4 lg:self-start"
    >
      {/* no celular o painel é uma folha que sobe de baixo (até 64% da altura): a alça mostra que é uma folha, e o corpo rola dentro dela */}
      <span aria-hidden className="mx-auto mt-2 mb-1 block h-1 w-10 rounded-full bg-linha md:hidden" />
      <div data-corpo-da-folha className="divide-y divide-linha rounded-xl border border-linha bg-superficie max-md:max-h-[calc(64dvh-1.25rem)] max-md:overflow-y-auto max-md:rounded-none max-md:border-0">
        <header className="flex items-start gap-3 p-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-cond text-2xl leading-tight font-semibold">{nome ?? <Espera linhas={1} className="w-48" />}</h2>
            {p && (
              <>
                <p className="mt-1 text-sm text-apagado">
                  Matrícula {p.militar.matricula}, {p.militar.equipe ? `equipe ${p.militar.equipe}, ` : ''}jornada {NOME_JORNADA[p.militar.jornada]}
                </p>
                {p.unidadeDeOrigem && <p className="text-sm text-apagado">Unidade de origem: {p.unidadeDeOrigem}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.militar.cnh.length > 0 && <span className="rounded border border-linha px-1.5 text-xs">CNH {[...p.militar.cnh].sort().at(-1)}</span>}
                  <span className="rounded border border-linha px-1.5 text-xs">{p.militar.voluntarioPjes ? 'Voluntário PJES' : 'Não é voluntário PJES'}</span>
                </div>
              </>
            )}
          </div>
          <Button type="button" variant="discreto" size="icon" aria-label="Fechar" className="max-md:h-11 max-md:w-11" onClick={aoFechar}>
            <X aria-hidden />
          </Button>
        </header>

        {painel.error && <p role="alert" className="p-4 text-sm text-alerta">{mensagemDe(painel.error)}</p>}
        {p && (
          <>
            <section className="grid gap-1.5 p-4 text-sm">
              <p className="font-medium">{dataPorExtenso(data)}</p>
              {p.afastamento && (
                <p className="rounded-md bg-pendencia-fundo px-2.5 py-1.5 font-medium text-pendencia">
                  Afastado: {p.afastamento.tipo}, de {periodoDoAfastamento(p.afastamento.inicio, p.afastamento.fim)}
                </p>
              )}
              {/* fora do vínculo sem horários, o voluntariado nem vem (6.95): o painel não diz que ele "não marcou" */}
              {(p.disponibilidade.length > 0 || !p.semLancar) && (
                <p className="text-apagado">
                  {p.disponibilidade.length ? `Marcou ${listaComE(p.disponibilidade.map((d) => textoFaixa(d.inicio, d.fim)))} no voluntariado.` : 'Não marcou voluntariado neste dia.'}
                </p>
              )}
              {p.choques.map((c) => <p key={c} className="text-alerta">{c}</p>)}
            </section>

            <section className="grid gap-3 p-4 max-md:flex max-md:flex-col">
              {p.servicos.length === 0 ? (
                <p className="text-sm text-apagado">Sem serviço neste dia.</p>
              ) : (
                <ul className="grid gap-3">
                  {p.servicos.map((s) => (
                    <li key={s.alocacaoId} aria-label={`${s.servico.nome} ${s.letra}, ${textoFaixa(s.inicio, s.fim)}`} className="grid gap-1 rounded-lg border border-linha p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span aria-hidden className="rounded px-1.5 font-cond text-sm font-semibold whitespace-nowrap" style={estiloDaCor(s.servico.cor)}>
                          {s.servico.nome} {s.letra}
                        </span>
                        <span aria-hidden className="text-sm">{textoFaixa(s.inicio, s.fim)}</span>
                        {!soConsulta && !s.deOutraUnidade && (
                          <span className="ml-auto flex gap-1.5 max-md:basis-full max-md:justify-end">
                            {aoPermutar && s.escalaId !== null && !s.permuta && s.acumulaCom.length === 0 && (
                              <Button type="button" variant="secundario" size="sm" className="max-md:h-11" disabled={salvando} onClick={() => aoPermutar(s)}>
                                Permutar
                              </Button>
                            )}
                            {/* 6.106: a troca é das escalas; no serviço sem escala (o Expediente inclusive) tira-se por "Remover" e lança-se o outro */}
                            {s.escalaId !== null && (
                              <Button type="button" variant="secundario" size="sm" className="max-md:h-11" disabled={salvando} onClick={() => setTrocando({ alocacaoId: s.alocacaoId, acumulaCom: s.acumulaCom })}>
                                Trocar
                              </Button>
                            )}
                            <Button type="button" variant="secundario" size="sm" className="max-md:h-11" disabled={salvando} onClick={() => void remover(s.alocacaoId)}>
                              Remover
                            </Button>
                          </span>
                        )}
                      </div>
                      {s.deOutraUnidade ? (
                        <p className="text-sm font-medium text-apagado">{`Escalado em outra unidade (${s.deOutraUnidade.unidadeSigla})${s.deOutraUnidade.emRascunho ? ', em rascunho' : ''}`}</p>
                      ) : (
                        <p className="text-sm">{s.escalaId === null ? 'Sem escala' : `${s.escala} · ${s.guarnicao ? `${s.guarnicao}, ${s.funcao}` : 'sem guarnição'}`}</p>
                      )}
                      {/* a permuta autorizada (6.85.1): quem saiu, riscado; o novo (o militar do painel); e o número */}
                      {s.permuta && (
                        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
                          <span className="sr-only">Saiu:</span>
                          <s className="text-apagado">{s.permuta.deixou.posto} {s.permuta.deixou.nomeGuerra}</s>
                          <ArrowRight aria-hidden className="size-3.5 text-apagado" />
                          <span className="sr-only">Assumiu:</span>
                          <b className="font-semibold">{nome}</b>
                          <span className="rounded-full border border-linha px-2 text-apoio text-apagado">Permuta nº {s.permuta.numero}</span>
                        </p>
                      )}
                      {s.acumulaCom.length > 0 && <p className="text-xs text-apagado">Acumula {listaComE(s.acumulaCom)}.</p>}
                      {/* o aviso do "Remover" que fica aqui é o do acúmulo; a frase da pré-escala só existe na Escala do mês (6.74) */}
                      {!soConsulta && s.acumulaCom.length > 0 && <p className="text-xs text-apagado">Sai também de: {listaComE(s.acumulaCom)}.</p>}
                    </li>
                  ))}
                </ul>
              )}
              {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
              {/* fora do vínculo (6.95): no lugar do botão, o motivo; o que já está no dia continua com as ações dele */}
              {!soConsulta && p.semLancar && <p className="text-sm text-apagado">{p.semLancar}</p>}
              {!soConsulta && !p.semLancar && (
                <>
                  {/* no celular o botão fica fixo no pé da folha (depois de tudo, mesmo com a lista de serviços aberta) */}
                  <div className="max-md:sticky max-md:bottom-0 max-md:order-last max-md:-mx-4 max-md:-mb-4 max-md:border-t max-md:border-linha max-md:bg-superficie max-md:p-3">
                    <Button type="button" variant={adicionando ? 'discreto' : 'secundario'} className="max-md:h-11 max-md:w-full" aria-expanded={adicionando} onClick={() => setAdicionando((v) => !v)}>
                      Adicionar serviço neste dia
                    </Button>
                  </div>
                  {adicionando && <AdicionarServico opcoes={p.opcoes} militar={nome ?? ''} afastadoDe={p.afastamento?.tipo ?? null} salvando={salvando} aoEscalar={escalarVarias} />}
                </>
              )}
            </section>
          </>
        )}
      </div>
      {trocando && <TrocarServico alocacaoId={trocando.alocacaoId} acumulaCom={trocando.acumulaCom} nomeAtual={p?.militar.nomeGuerra ?? ''} data={data} aoFechar={() => setTrocando(null)} />}
    </aside>
  );
}
