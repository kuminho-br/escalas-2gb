import { useQueryClient } from '@tanstack/react-query';
import type { MinhaOferta, MinhaPermuta, MinhaResposta, OfertaNoMural, RespostaRecebida, ServicoDoMilitar } from 'contratos';
import { ArrowLeftRight, Check } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { escolherResposta, retirarOferta } from '@/api/permutas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Button } from '@/componentes/ui/button';
import { diaCurto } from '@/componentes/permutas/situacao';
import { cn } from '@/lib/utils';
import { confete, coresDaFesta, cruzar, pausa, voar } from './efeitos';
import { cor, Ponta, quando, Troca } from './Pecas';

/** A oferta de outro militar no mural. Respondida, fica no lugar com o carimbo "Oferecido" até o militar sair da aba. */
export function OfertaDoMural({ o, oferecido, aoOferecer }: { o: OfertaNoMural; oferecido: ServicoDoMilitar | null; aoOferecer: () => void }) {
  const n = o.meus.length;
  return (
    <article className="me-card" aria-label={`Oferta de ${o.de.nome}`}>
      {oferecido && <span className="me-carimbo" aria-hidden>Oferecido</span>}
      <div className="me-oferta">
        <div className="quem">
          <b>{`${o.de.nome} oferece`}</b>
          <span>{o.motivo}</span>
        </div>
        <Ponta rotulo="O serviço dele" de={o.servico} />
        {!oferecido && (
          <Button type="button" variant="secundario" className="max-sm:h-11" onClick={aoOferecer}>
            <ArrowLeftRight aria-hidden />
            Oferecer um serviço meu
          </Button>
        )}
      </div>
      {oferecido ? (
        <p className="me-feito" role="status">
          <Check aria-hidden />
          {`Você ofereceu ${quando(oferecido)}. ${o.de.nome} escolhe entre as respostas que receber.`}
        </p>
      ) : (
        <p className="me-nota">{`${n === 1 ? 'Um serviço seu pode' : `${n} serviços seus podem`} trocar com este. Se ${o.de.nome} escolher o seu, o pedido vai direto ao gestor.`}</p>
      )}
    </article>
  );
}

const SITUACAO_DA_OFERTA = { aberta: ['Oferta aberta', 'aberta'], retirada: ['Retirada', 'fim'], vencida: ['Vencida', 'fim'], fechada: ['Fechada', 'ok'] } as const;

function semResposta(alcance: number | null): string {
  const some = 'ela some depois do dia do serviço, se você a retirar ou quando fechar o par.';
  if (!alcance) return `Ainda ninguém pode trocar com este serviço; se alguém passar a poder, a oferta chega a ele, e ${some}`;
  return `Ainda ninguém respondeu. A oferta chegou a ${alcance === 1 ? '1 militar que pode' : `${alcance} militares que podem`} trocar; ${some}`;
}

/** A oferta que o militar publicou: as respostas, a escolha com confirmação e o "Retirar oferta". `fechadaCom` guarda a escolha feita agora, até ele sair da aba. */
export function MinhaOfertaNoMural({ o, fechadaCom, aoFechar }: { o: MinhaOferta; fechadaCom: RespostaRecebida | null; aoFechar: (r: RespostaRecebida, permuta: MinhaPermuta) => void }) {
  const queryClient = useQueryClient();
  const { salvando, travar } = useTrava();
  const [marcada, setMarcada] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // enquanto as outras respostas saem, o cartão continua como estava (a tela já releu o mural, mas o carimbo espera a saída)
  const [saindo, setSaindo] = useState<RespostaRecebida[] | null>(null);
  // retirando: o cartão fica encolhido até a oferta mudar de situação na tela
  const [mudando, setMudando] = useState<MinhaOferta['situacao'] | null>(null);
  const fechada = saindo ? null : fechadaCom;
  const encolhido = mudando === o.situacao;
  const cartao = useRef<HTMLElement>(null);
  const voo = useRef<{ de: DOMRect; conteudo: Node; cor: string } | null>(null);
  // a escolhida voa até "Você assume"; lá as pontas cruzam e saem as partículas
  useLayoutEffect(() => {
    const de = voo.current;
    const alvo = cartao.current?.querySelectorAll<HTMLElement>('.me-ponta')[1];
    if (!fechada || !de || !alvo) return;
    voo.current = null;
    let t: ReturnType<typeof setTimeout> | undefined;
    alvo.classList.add('chegando');
    const desistir = voar(de.de, de.conteudo, alvo, () => {
      alvo.classList.remove('chegando');
      cruzar(cartao.current);
      t = setTimeout(() => confete(cartao.current?.querySelector('.me-carimbo'), coresDaFesta(de.cor)), 60);
    });
    return () => {
      desistir();
      clearTimeout(t);
      alvo.classList.remove('chegando');
    };
  }, [fechada]);
  const par = fechada ?? o.escolhida;
  const situacao = fechada ? 'fechada' : saindo ? 'aberta' : o.situacao;
  const [rotulo, tom] = SITUACAO_DA_OFERTA[situacao];
  const respostas = saindo ?? (situacao === 'aberta' ? o.respostas : []);
  const aEscolher = respostas.find((r) => r.id === marcada);
  const agir = travar(async (fazer: () => Promise<void>) => {
    setErro(null);
    try {
      await fazer();
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
      setMarcada(null);
    }
  });

  const confirmar = (r: RespostaRecebida) =>
    agir(async () => {
      const permuta = await escolherResposta(queryClient, o.id, r.id);
      const linha = cartao.current?.querySelector('.me-resp.marcada');
      if (linha?.firstElementChild) voo.current = { de: linha.getBoundingClientRect(), conteudo: linha.firstElementChild.cloneNode(true), cor: r.servico.cor };
      // quem manda na lista já sabe da escolha: o cartão não some quando o mural é relido, e a permuta nova não pisca ao lado
      setSaindo(o.respostas);
      aoFechar(r, permuta);
      await pausa(220);
      setSaindo(null);
    });
  const retirar = () =>
    agir(async () => {
      setMudando(o.situacao);
      try {
        await retirarOferta(queryClient, o.id);
      } catch (e) {
        setMudando(null);
        throw e;
      }
    });

  return (
    <article ref={cartao} className={cn('me-card', encolhido && 'some', fechada && 'trocou')} aria-label={`Sua oferta de ${diaCurto(o.servico.data)}`}>
      {fechada && <span className="me-carimbo" aria-hidden>Fechada</span>}
      <div className="cab">
        <b>Sua oferta no mural</b>
        {!fechada && <span className={cn('me-sit', tom)}>{rotulo}</span>}
      </div>
      <Troca
        meu={o.servico}
        passada={situacao === 'retirada' || situacao === 'vencida'}
        outra={
          situacao === 'fechada' && par ? (
            par.servico
          ) : (
            <div className="me-ponta" style={cor('var(--color-linha)')}>
              <small>{situacao === 'aberta' ? 'Você assume' : 'Você assumiria'}</small>
              <b>{respostas.length ? 'uma das respostas' : 'quem responder'}</b>
            </div>
          )
        }
      />
      <p className="me-motivo">
        <span>Seu motivo:</span> {o.motivo}
      </p>
      {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
      {fechada && (
        <>
          <p className="me-feito" role="status">
            <Check aria-hidden />
            {`Você escolheu ${fechada.militar.nome}. O pedido foi ao gestor da unidade.`}
          </p>
          <p className="me-nota">Os outros militares recebem: "A oferta foi fechada com outro militar."</p>
        </>
      )}
      {situacao === 'aberta' && respostas.length === 0 && <p className="me-nota">{semResposta(o.alcance)}</p>}
      {respostas.length > 0 && (
        <div className="me-respostas">
          <span className="me-nota">{respostas.length === 1 ? '1 militar respondeu. Você escolhe.' : `${respostas.length} militares responderam. Você escolhe um.`}</span>
          {respostas.map((r) => (
            <div key={r.id} className={cn('me-resp', r.id === marcada && 'marcada', saindo && r.id !== marcada && 'sai')} style={cor(r.servico.cor)}>
              <div>
                <b>{r.militar.nome}</b>
                {` · ${quando(r.servico)}`}
                <br />
                <span>{r.servico.vaga ?? 'Guarnição a definir'}</span>
              </div>
              {!aEscolher && (
                <Button type="button" size="sm" className="max-sm:h-11" aria-label={`Escolher ${r.militar.nome}`} onClick={() => setMarcada(r.id)}>
                  Escolher
                </Button>
              )}
            </div>
          ))}
          {aEscolher && (
            <div className="me-confirma" role="group" aria-label="Confirmar a escolha" onKeyDown={(e) => e.key === 'Escape' && setMarcada(null)}>
              <b>{`Fechar a oferta com ${aEscolher.militar.nome}?`}</b>
              <p>{`Você deixa ${quando(o.servico)} e assume ${quando(aEscolher.servico)}. O seu aceite já está dado: o pedido vai direto ao gestor, e os outros militares recebem "A oferta foi fechada com outro militar.".`}</p>
              <div className="me-acoes">
                <Button type="button" variant="secundario" className="max-sm:h-11" autoFocus disabled={salvando} onClick={() => setMarcada(null)}>Voltar</Button>
                <Button type="button" className="max-sm:h-11" disabled={salvando} onClick={() => void confirmar(aEscolher)}>
                  <Check aria-hidden />
                  Confirmar
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
      {situacao === 'aberta' && (
        <div className="me-acoes">
          <Button type="button" variant="discreto" className="max-sm:h-11" disabled={salvando || encolhido} onClick={() => void retirar()}>
            Retirar oferta
          </Button>
        </div>
      )}
    </article>
  );
}

const SITUACAO_DA_RESPOSTA = {
  enviada: { rotulo: 'Resposta enviada', tom: 'pende', nota: null },
  escolhida: { rotulo: 'Escolhida', tom: 'ok', nota: null },
  fechada_com_outro: { rotulo: 'Fechada', tom: 'fim', nota: 'A oferta foi fechada com outro militar.' },
  retirada: { rotulo: 'Retirada', tom: 'fim', nota: 'A oferta foi retirada.' },
  vencida: { rotulo: 'Vencida', tom: 'fim', nota: 'O dia do serviço passou sem a oferta fechar.' },
} as const;

/** Uma resposta que o militar deu. A escolhida não aparece aqui: ela já é uma permuta. */
export function MinhaRespostaNoMural({ r }: { r: MinhaResposta }) {
  const s = SITUACAO_DA_RESPOSTA[r.situacao];
  return (
    <article className="me-card" aria-label={`Resposta a ${r.de.nome}, ${diaCurto(r.servico.data)}`}>
      <div className="cab">
        <b>{`Oferta de ${r.de.nome}`}</b>
        <span className={cn('me-sit', s.tom)}>{s.rotulo}</span>
      </div>
      <Troca meu={r.meu} outra={r.servico} passada />
      <p className="me-motivo">
        <span>{`Motivo de ${r.de.nome}:`}</span> {r.motivo}
      </p>
      <p className="me-nota">{s.nota ?? `${r.de.nome} escolhe entre as respostas que receber. Se escolher a sua, o pedido vai direto ao gestor.`}</p>
    </article>
  );
}
