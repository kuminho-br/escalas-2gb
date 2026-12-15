import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { EstadoDoQuiz, EuNoQuiz, LetraDoQuiz } from 'contratos';
import { Check, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaEntrada, consultaEstado, responderQuiz } from '@/api/quiz';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import { ComoFuncionamOsPontos } from './ComoFuncionamOsPontos';
import { ALTERNATIVAS, Marca, nomeDaAlternativa } from './letras';
import { nosSegundos, segundos, useRestante } from './useRestante';

/** A sala no celular do militar (6.118): entra sozinho ao abrir, responde com um toque e vê o próprio resultado. O placar da sala fica só na tela projetada. */
export function SalaDoMilitar({ id }: { id: string }) {
  const entrada = useQuery(consultaEntrada(id));
  const sala = useQuery({ ...consultaEstado(id, 'militar'), enabled: !entrada.isPending });
  const e = sala.data;
  const recusa = entrada.error ?? sala.error;
  return (
    <Moldura titulo="Quiz da instrução" leitura contexto={e?.eu && <span className="rounded-controle border border-linha bg-superficie px-2.5 py-1 font-cond text-corpo font-semibold">Equipe {e.eu.equipe}</span>}>
      <div className="mx-auto grid w-full max-w-md gap-4">
        {e?.eu ? (
          <>
            {sala.isError && <p role="alert" className="text-corpo text-alerta">Sem conexão com o servidor. Tentando de novo.</p>}
            <Momento id={id} e={e} eu={e.eu} lidoEm={sala.dataUpdatedAt} />
            <ComoFuncionamOsPontos perguntaNoAr={e.estado === 'pergunta_no_ar' ? (e.cartao?.id ?? null) : null} />
          </>
        ) : recusa || e ? (
          <>
            <p role="alert" className="text-corpo">{recusa ? mensagemDe(recusa) : 'Você não está nesta sala.'}</p>
            <Button asChild variant="secundario" className="justify-self-start"><Link to="/quiz">Voltar ao quiz</Link></Button>
          </>
        ) : (
          <Espera />
        )}
      </div>
    </Moldura>
  );
}

function Momento({ id, e, eu, lidoEm }: { id: string; e: EstadoDoQuiz; eu: EuNoQuiz; lidoEm: number }) {
  if (e.estado === 'sala_aberta') {
    return (
      <Aviso titulo="Você está na sala.">
        <p>{e.baralho}. As perguntas aparecem aqui quando quem conduz liberar.</p>
        <p className="text-apagado">Sua equipe é a da sua guarnição de hoje.</p>
      </Aviso>
    );
  }
  if (e.estado === 'pergunta_no_ar' && e.cartao) return <Pergunta key={e.cartao.id} id={id} e={e} eu={eu} lidoEm={lidoEm} />;
  if (e.estado === 'respostas' && e.cartao) return <Resultado e={e} eu={eu} />;
  if (e.estado === 'placar') {
    return (
      <Aviso titulo="Você está em">
        <p className="font-numero text-entrada leading-none">{`${eu.posicao}º lugar`}</p>
        <p>{`${eu.pontos} pontos. Olhe a tela: a pressão da sua equipe está lá.`}</p>
      </Aviso>
    );
  }
  return (
    <Aviso titulo="Fim do quiz">
      <p className="font-numero text-entrada leading-none">{`${eu.posicao}º lugar`}</p>
      <p>{`Você acertou ${eu.acertos} de ${eu.perguntas}.`}</p>
      <Button asChild variant="secundario" className="mt-2"><Link to="/quiz">Voltar ao quiz</Link></Button>
    </Aviso>
  );
}

function Pergunta({ id, e, eu, lidoEm }: { id: string; e: EstadoDoQuiz; eu: EuNoQuiz; lidoEm: number }) {
  const queryClient = useQueryClient();
  const cartao = e.cartao!;
  const restante = useRestante(cartao.restanteMs, lidoEm);
  const [escolhida, setEscolhida] = useState<LetraDoQuiz | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const minha = eu.respondida ?? escolhida;
  const pouco = segundos(restante) <= 5;
  const responder = async (letra: LetraDoQuiz) => {
    setEscolhida(letra);
    setErro(null);
    try {
      await responderQuiz(queryClient, id, { cartaoId: cartao.id, alternativa: letra });
    } catch (x) {
      if (foiCancelado(x)) return;
      setEscolhida(null);
      setErro(mensagemDe(x));
    }
  };
  return (
    <div className="grid gap-4">
      <div role="timer" aria-label={nosSegundos(restante)} className="h-2.5 overflow-hidden rounded-full bg-linha">
        <div className={cn('h-full rounded-full transition-[width] duration-300 ease-linear', pouco ? 'bg-alerta' : 'bg-vinho')} style={{ width: `${Math.min(100, (restante / (cartao.tempoSegundos * 1000)) * 100)}%` }} />
      </div>
      <h2 className="font-cond text-bloco leading-snug font-semibold">{cartao.pergunta}</h2>
      <div role="group" aria-label="Alternativas" className="grid gap-2.5">
        {cartao.alternativas.map((a) => (
          <button
            key={a.letra}
            type="button"
            aria-label={nomeDaAlternativa(a.letra, a.texto)}
            aria-pressed={minha === a.letra}
            data-cor={ALTERNATIVAS[a.letra].cor}
            disabled={!!minha || restante === 0}
            onClick={() => void responder(a.letra)}
            style={{ backgroundColor: ALTERNATIVAS[a.letra].cor }}
            className={cn('chanfrado-menor flex min-h-16 items-center gap-4 px-4 py-3 text-left text-nome font-medium text-white disabled:cursor-default', minha && minha !== a.letra && 'opacity-40')}
          >
            <Marca letra={a.letra} className="text-bloco" />
            <span className="min-w-0">{a.texto}</span>
          </button>
        ))}
      </div>
      <p role="status" className="min-h-6 text-center text-corpo text-apagado">
        {minha ? 'Resposta enviada. Espere o tempo acabar.' : restante === 0 ? 'O tempo acabou. Espere o resultado.' : ''}
      </p>
      {erro && <p role="alert" className="text-center text-corpo text-alerta">{erro}</p>}
    </div>
  );
}

function Resultado({ e, eu }: { e: EstadoDoQuiz; eu: EuNoQuiz }) {
  const certa = e.cartao!.alternativas.find((a) => a.letra === e.cartao!.certa);
  if (!eu.ultima) return <Aviso titulo="Você entrou depois desta pergunta."><p>A próxima já conta.</p></Aviso>;
  if (eu.ultima.acertou) {
    return (
      <Aviso selo={<Selo certo />} titulo="Certo!">
        <p className="font-numero text-entrada leading-none">{`+${eu.ultima.pontos}`}</p>
        {eu.sequencia >= 2 && <p className="rounded-controle bg-pendencia-fundo px-3 py-1 font-cond font-semibold text-pendencia">{`${eu.sequencia} seguidas${eu.sequencia % 3 === 0 ? ': linha pressurizada, +200' : ''}`}</p>}
      </Aviso>
    );
  }
  return (
    <Aviso selo={<Selo />} titulo={eu.ultima.respondeu ? 'Não foi desta vez' : 'O tempo acabou'}>
      {certa && <p>A certa era <b>{`${certa.letra}: ${certa.texto}`}</b>.</p>}
    </Aviso>
  );
}

function Selo({ certo }: { certo?: boolean }) {
  const Icone = certo ? Check : X;
  return (
    <span aria-hidden className={cn('grid size-16 place-items-center rounded-full text-white', certo ? 'bg-quiz-certo' : 'bg-alerta')}>
      <Icone className="size-9" strokeWidth={3} />
    </span>
  );
}

function Aviso({ titulo, selo, children }: { titulo: string; selo?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 py-8 text-center text-corpo">
      {selo}
      <h2 className="font-cond text-titulo font-semibold">{titulo}</h2>
      {children}
    </div>
  );
}
