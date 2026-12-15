import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { EstadoDoQuiz, PosicaoNoPlacar } from 'contratos';
import { Check } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaEstado } from '@/api/quiz';
import { Espera } from '@/componentes/resposta/Espera';
import { cn } from '@/lib/utils';
import { ALTERNATIVAS, Marca, nomeDaAlternativa } from './letras';
import { Manometro } from './Manometro';
import { nosSegundos, segundos, useRestante } from './useRestante';

// A tela projetada (6.118): 16:9, escura, tudo medido na largura do palco para ler do fundo da sala. Cobre a casca do sistema, mas não a faixa do Laboratório.
const APAGADO = 'text-quiz-apagado';

export function TelaProjetada({ id }: { id: string }) {
  const sala = useQuery(consultaEstado(id, 'projetar'));
  const e = sala.data;
  // a casca fica por baixo e é mais alta que a janela no Laboratório: sem isto o projetor mostra a barra de rolagem
  useEffect(() => {
    document.documentElement.classList.add('overflow-hidden');
    return () => document.documentElement.classList.remove('overflow-hidden');
  }, []);
  return (
    <section aria-label="Tela do quiz" className="fixed inset-x-0 top-(--faixa) bottom-0 z-44 grid place-items-center overflow-auto bg-quiz-palco text-quiz-tinta">
      <div className="flex flex-col gap-[2cqw] p-[2.5cqw]" style={{ width: 'min(100vw, calc((100dvh - var(--faixa)) * 16 / 9))', aspectRatio: '16 / 9', containerType: 'inline-size' }}>
        {!e ? (
          <div className="grid flex-1 place-items-center">{sala.isPending ? <Espera /> : <p role="alert" className="text-palco-nome">{mensagemDe(sala.error)}</p>}</div>
        ) : (
          <>
            <header className={cn('flex flex-wrap items-baseline gap-x-[2cqw] text-palco-apoio', APAGADO)}>
              <b className="font-cond text-quiz-tinta">Quiz, {e.baralho}</b>
              {e.numero !== null && <span>{`Pergunta ${e.numero} de ${e.total}`}</span>}
              <span className="ml-auto">{`${e.unidadeSigla}, ${e.data.slice(8, 10)}/${e.data.slice(5, 7)}`}</span>
              <Link to="/quiz" className="underline underline-offset-2 hover:text-quiz-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-limao">Sair da tela</Link>
            </header>
            <Palco e={e} lidoEm={sala.dataUpdatedAt} />
          </>
        )}
      </div>
    </section>
  );
}

function Palco({ e, lidoEm }: { e: EstadoDoQuiz; lidoEm: number }) {
  if (e.estado === 'sala_aberta') return <NaSala e={e} />;
  if (e.estado === 'pergunta_no_ar' && e.cartao) return <NoAr e={e} lidoEm={lidoEm} />;
  if (e.estado === 'respostas' && e.cartao) return <Respostas e={e} />;
  if (e.estado === 'placar') return <Placar e={e} />;
  return <Podio e={e} />;
}

const Titulo = ({ children, menor }: { children: ReactNode; menor?: boolean }) => <h2 className={cn('text-center font-cond font-semibold text-balance', menor ? 'text-palco-subtitulo' : 'text-palco-titulo')}>{children}</h2>;

function NaSala({ e }: { e: EstadoDoQuiz }) {
  const equipes = e.equipes.map((q) => q.nome);
  return (
    <>
      <Titulo>Em instantes, a primeira pergunta.</Titulo>
      <p className={cn('text-center text-palco-corpo', APAGADO)}>{`${e.jogadores} na sala`}</p>
      <div className="grid flex-1 content-start justify-center gap-[2cqw]" style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.min(equipes.length, 5))}, minmax(0, 17cqw))` }}>
        {equipes.map((nome) => (
          <div key={nome} className="grid content-start gap-[0.8cqw] border-t-[0.3cqw] border-vinho-texto pt-[0.8cqw]">
            <h3 className="font-cond text-palco-nome font-semibold">{nome}</h3>
            <ul aria-label={nome} className="grid gap-[0.3cqw] text-palco-corpo">
              {e.sala.filter((p) => p.equipe === nome).map((p) => <li key={p.nome}>{p.nome}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}

function NoAr({ e, lidoEm }: { e: EstadoDoQuiz; lidoEm: number }) {
  const cartao = e.cartao!;
  const restante = useRestante(cartao.restanteMs, lidoEm);
  const volta = 2 * Math.PI * 44;
  const pouco = segundos(restante) <= 5;
  return (
    <>
      <Titulo>{cartao.pergunta}</Titulo>
      <div className="flex flex-1 items-center justify-center gap-[3cqw]">
        <div role="timer" aria-label={nosSegundos(restante)} className="relative grid w-[11cqw] place-items-center">
          <svg viewBox="0 0 100 100" aria-hidden className="w-full -rotate-90">
            <circle cx="50" cy="50" r="44" fill="none" className="stroke-quiz-painel" strokeWidth="9" />
            <circle cx="50" cy="50" r="44" fill="none" className={pouco ? 'stroke-alerta' : 'stroke-brasa'} strokeWidth="9" strokeDasharray={volta} strokeDashoffset={volta * (1 - Math.min(1, restante / (cartao.tempoSegundos * 1000)))} style={{ transition: 'stroke-dashoffset 0.3s linear' }} />
          </svg>
          <b className="absolute font-numero text-palco-numero">{segundos(restante)}</b>
        </div>
        <p className="text-palco-alternativa">{`${e.responderam} de ${e.jogadores} responderam`}</p>
      </div>
      <ul aria-label="Alternativas" className="grid grid-cols-2 gap-[1.2cqw]">
        {cartao.alternativas.map((a) => (
          <li key={a.letra} aria-label={nomeDaAlternativa(a.letra, a.texto)} className="flex min-h-[8cqw] items-center gap-[1.6cqw] px-[2cqw] py-[1cqw] text-palco-alternativa font-medium text-white" style={{ backgroundColor: ALTERNATIVAS[a.letra].cor }}>
            <Marca letra={a.letra} className="text-palco-subtitulo" />
            <span className="min-w-0">{a.texto}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Respostas({ e }: { e: EstadoDoQuiz }) {
  const cartao = e.cartao!;
  const divisao = e.divisao!;
  const maior = Math.max(1, ...cartao.alternativas.map((a) => divisao[a.letra]));
  return (
    <>
      <Titulo>{cartao.pergunta}</Titulo>
      <p className="text-center text-palco-alternativa">{`${divisao[cartao.certa!]} de ${e.jogadores} acertaram`}</p>
      <ul aria-label="Alternativas" className="grid flex-1 content-center gap-[1.2cqw]">
        {cartao.alternativas.map((a) => {
          const certa = a.letra === cartao.certa;
          const n = divisao[a.letra];
          return (
            <li key={a.letra} aria-label={`${nomeDaAlternativa(a.letra, a.texto)}. ${n} ${n === 1 ? 'resposta' : 'respostas'}.${certa ? ' A certa.' : ''}`} className={cn('grid grid-cols-[30cqw_minmax(0,1fr)_6cqw] items-center gap-[1.5cqw]', !certa && 'opacity-40')}>
              <span className="flex min-h-[6cqw] items-center gap-[1.2cqw] px-[1.5cqw] text-palco-corpo font-medium text-white" style={{ backgroundColor: ALTERNATIVAS[a.letra].cor }}>
                <Marca letra={a.letra} className="text-palco-alternativa" />
                <span className="min-w-0 flex-1">{a.texto}</span>
                {certa && <Check aria-hidden className="size-[3cqw] shrink-0" strokeWidth={3.5} />}
              </span>
              <span aria-hidden className="h-[3.4cqw] bg-quiz-painel">
                <span className="block h-full transition-[width] duration-700" style={{ width: `${(n / maior) * 100}%`, backgroundColor: certa ? 'var(--color-quiz-tinta)' : 'var(--color-quiz-barra)' }} />
              </span>
              <b className="text-right font-numero text-palco-numero">{n}</b>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Placar({ e }: { e: EstadoDoQuiz }) {
  const largura = `min(19cqw, ${Math.floor(88 / Math.max(1, e.equipes.length))}cqw)`;
  return (
    <>
      <Titulo menor>A pressão de cada guarnição</Titulo>
      <div className="flex flex-1 items-center justify-center gap-[2cqw]">
        {e.equipes.map((q) => (
          <div key={q.nome} style={{ width: largura }}>
            <Manometro nome={q.nome} pressao={q.pressao} teto={e.teto} jogadores={q.jogadores} />
          </div>
        ))}
      </div>
      <ol aria-label="Os cinco primeiros" className="grid grid-cols-5 gap-[1cqw]">
        {e.placar.map((p) => (
          <li key={p.posicao} className="grid content-start bg-quiz-painel px-[1cqw] py-[0.8cqw] text-palco-apoio">
            <span className={APAGADO}>{p.posicao}º</span>
            <b className="truncate font-cond text-palco-nome font-semibold">{p.nome}</b>
            <span className="font-numero text-palco-subtitulo">{p.pontos}</span>
            {p.emLinha && <span className="text-palco-mini text-brasa">linha pressurizada</span>}
          </li>
        ))}
      </ol>
    </>
  );
}

/** A altura do degrau e o lugar dele na fileira: o primeiro no meio, o segundo à esquerda. */
const DEGRAUS: Record<number, string> = { 1: 'order-2 [--degrau:14cqw]', 2: 'order-1 [--degrau:10cqw]', 3: 'order-3 [--degrau:7cqw]' };

function Podio({ e }: { e: EstadoDoQuiz }) {
  const vencedora = e.equipes.reduce<(typeof e.equipes)[number] | null>((m, q) => (!m || q.pressao > m.pressao ? q : m), null);
  if (!e.podio.length || !vencedora) {
    return (
      <div className="grid flex-1 place-content-center gap-[1cqw]">
        <Titulo>Fim do quiz.</Titulo>
        <p className={cn('text-center text-palco-corpo', APAGADO)}>Ninguém entrou na sala.</p>
      </div>
    );
  }
  return (
    <>
      <Titulo>{`Linha mais pressurizada: ${vencedora.nome}.`}</Titulo>
      <ol aria-label="Pódio" className="flex flex-1 items-end justify-center gap-[1.5cqw]">
        {e.podio.map((p: PosicaoNoPlacar) => (
          <li key={p.posicao} aria-label={`${p.posicao}º lugar: ${p.nome}, ${p.pontos} pontos`} className={cn('grid w-[20cqw] justify-items-center gap-[0.4cqw] text-center', DEGRAUS[p.posicao])}>
            <b className="font-cond text-palco-alternativa font-semibold">{p.nome}</b>
            <span className={cn('text-palco-apoio', APAGADO)}>{p.pontos} pontos</span>
            <span aria-hidden className={cn('grid h-(--degrau) w-full place-items-center font-numero text-palco-degrau font-bold', p.posicao === 1 ? 'bg-vinho text-white' : 'bg-quiz-painel')}>{p.posicao}</span>
          </li>
        ))}
      </ol>
    </>
  );
}
