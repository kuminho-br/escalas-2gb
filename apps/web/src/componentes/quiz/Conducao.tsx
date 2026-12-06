import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { EstadoDoQuiz } from 'contratos';
import { Check, MonitorPlay } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { avancarSala, consultaEstado } from '@/api/quiz';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import { tituloDaFase } from './fases';
import { ALTERNATIVAS, Marca, nomeDaAlternativa } from './letras';
import { segundos, useRestante } from './useRestante';

/** Quanto esperar depois do tempo (a folga da API para a resposta em trânsito) e depois da última resposta, antes de fechar sozinho. */
const DEPOIS_DO_TEMPO = 1200;
const DEPOIS_DE_TODOS = 800;

/** A tela de quem conduz (6.118), pensada para o celular: onde a sala está, quem respondeu e o próximo passo. */
export function Conducao({ id }: { id: string }) {
  const sala = useQuery(consultaEstado(id, 'conduzir'));
  if (sala.data) return <Conduzindo id={id} e={sala.data} lidoEm={sala.dataUpdatedAt} />;
  return (
    <Moldura titulo="Conduzir o quiz" leitura>
      {sala.isPending ? <Espera /> : <p role="alert" className="text-alerta">{mensagemDe(sala.error)}</p>}
    </Moldura>
  );
}

function Conduzindo({ id, e, lidoEm }: { id: string; e: EstadoDoQuiz; lidoEm: number }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const { salvando, travar } = useTrava();
  const restante = useRestante(e.cartao?.restanteMs ?? 0, lidoEm);
  const noAr = e.estado === 'pergunta_no_ar';
  const avancar = travar(async (encerrar?: boolean) => {
    try {
      await avancarSala(queryClient, id, { de: e.estado, cartaoId: e.cartao?.id ?? null, ...(encerrar ? { encerrar } : {}) });
    } catch (erro) {
      if (!foiCancelado(erro)) avisar({ texto: mensagemDe(erro), erro: true });
    }
  });

  // a pergunta fecha sozinha quando todos respondem ou o tempo acaba (uma vez por pergunta); o botão continua para fechar antes
  const todos = noAr && e.jogadores > 0 && e.responderam >= e.jogadores;
  const acabou = noAr && restante === 0;
  const fechada = useRef<string | null>(null);
  const fechar = useRef(avancar);
  fechar.current = avancar;
  const cartaoId = e.cartao?.id;
  useEffect(() => {
    if (!cartaoId || !(todos || acabou) || fechada.current === cartaoId) return;
    const t = setTimeout(() => {
      fechada.current = cartaoId;
      void fechar.current();
    }, todos ? DEPOIS_DE_TODOS : DEPOIS_DO_TEMPO);
    return () => clearTimeout(t);
  }, [cartaoId, todos, acabou]);

  const encerrar = async () => {
    const texto = e.estado === 'sala_aberta' ? 'A sala fecha sem perguntas.' : 'A pergunta no ar fecha e o pódio aparece.';
    if (await confirmar({ titulo: 'Encerrar o quiz?', texto, verbo: 'Encerrar' })) await avancar(true);
  };
  const principal = { sala_aberta: 'Liberar o questionário', pergunta_no_ar: 'Mostrar as respostas agora', respostas: 'Mostrar o placar', placar: (e.numero ?? 0) < e.total ? 'Próxima pergunta' : 'Mostrar o pódio', podio: 'Encerrar a sala', encerrada: null }[e.estado];

  return (
    <Moldura titulo="Conduzir o quiz" subtitulo={`${e.baralho}, ${e.total} ${e.total === 1 ? 'pergunta' : 'perguntas'}`} leitura>
      <div className="mx-auto grid w-full max-w-md gap-4">
        <section aria-labelledby="fase" className="grid gap-3 rounded-superficie border border-linha bg-superficie p-4">
          <h2 id="fase" className="font-cond text-bloco font-semibold">{tituloDaFase(e)}</h2>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            <Numero nome="Na sala" valor={String(e.jogadores)} />
            {noAr && <Numero nome="Responderam" valor={`${e.responderam} de ${e.jogadores}`} />}
            {noAr && <Numero nome="Tempo" valor={`${segundos(restante)} s`} alerta={segundos(restante) <= 5} />}
          </dl>
          {e.estado === 'sala_aberta' && (
            <>
              {e.sala.length > 0 && (
                <ul aria-label="Quem está na sala" className="flex flex-wrap gap-1.5">
                  {e.sala.map((p) => <li key={p.nome} className="rounded-controle bg-passa px-2 py-0.5 text-apoio">{p.nome}</li>)}
                </ul>
              )}
              <p className="text-corpo text-apagado">Quem está de serviço no horário entra pelo celular, no Quiz da instrução.</p>
            </>
          )}
          {e.cartao && (
            <div className="grid gap-2 border-t border-linha pt-3">
              <p className="text-nome font-medium">{e.cartao.pergunta}</p>
              <ul aria-label="Alternativas" className="grid gap-1">
                {e.cartao.alternativas.map((a) => {
                  const certa = e.cartao!.certa === a.letra;
                  return (
                    <li key={a.letra} aria-label={`${nomeDaAlternativa(a.letra, a.texto)}${e.divisao ? `. ${e.divisao[a.letra]} respostas.` : ''}${certa ? ' A certa.' : ''}`} className={cn('flex items-center gap-3 rounded-controle border border-linha px-2.5 py-1.5 text-corpo', e.cartao!.certa && !certa && 'opacity-55')}>
                      <span style={{ color: ALTERNATIVAS[a.letra].cor }}><Marca letra={a.letra} className="text-nome" /></span>
                      <span className="min-w-0 flex-1">{a.texto}</span>
                      {certa && <Check aria-hidden className="size-5 shrink-0" />}
                      {e.divisao && <b className="font-numero text-nome">{e.divisao[a.letra]}</b>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {e.podio.length > 0 && (
            <ol className="grid gap-1 border-t border-linha pt-3 text-corpo">
              {e.podio.map((p) => <li key={p.posicao}>{p.posicao}º {p.nome}, {p.pontos} pontos</li>)}
            </ol>
          )}
        </section>
        <div className="grid gap-2">
          {principal && (
            <Button type="button" className="h-14 text-nome" disabled={salvando} onClick={() => void avancar()}>
              {principal}
            </Button>
          )}
          {e.estado !== 'encerrada' && (
            <Button asChild variant="secundario" className="h-11">
              {/* `opener`: a aba nova leva o modo Laboratório desta (ele vive na aba) */}
              <a href={`/quiz/projetar/${id}`} target="_blank" rel="opener">
                <MonitorPlay aria-hidden />
                Abrir a tela projetada
              </a>
            </Button>
          )}
          {e.estado !== 'encerrada' && e.estado !== 'podio' && (
            <Button type="button" variant="discreto" disabled={salvando} onClick={() => void encerrar()}>Encerrar agora</Button>
          )}
          {e.estado === 'encerrada' && (
            <Button asChild variant="secundario"><Link to="/quiz">Voltar ao quiz</Link></Button>
          )}
        </div>
      </div>
    </Moldura>
  );
}

function Numero({ nome, valor, alerta }: { nome: string; valor: string; alerta?: boolean }) {
  return (
    <div className="grid">
      <dt className="text-apoio text-apagado">{nome}</dt>
      <dd className={cn('font-numero text-placa', alerta && 'text-alerta')}>{valor}</dd>
    </div>
  );
}
