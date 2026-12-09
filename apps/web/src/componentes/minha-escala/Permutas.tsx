import { useQueryClient } from '@tanstack/react-query';
import { type ItemDaPermuta, MOTIVO_DA_RECUSA_DO_COLEGA, type MinhaPermuta, type Mural, type OfertaNoMural, type RespostaRecebida, type ServicoDoMilitar } from 'contratos';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { aceitarPedido, cancelarPedido, recusarPedido } from '@/api/permutas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { OBSERVACAO_PARA_O_MILITAR } from '@/componentes/permutas/situacao';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import { JanelaOferecer } from './JanelaOferecer';
import { confete, coresDaFesta, cruzar } from './efeitos';
import { MinhaOfertaNoMural, MinhaRespostaNoMural, OfertaDoMural } from './Mural';
import { quando, Secao, Troca } from './Pecas';

type Resposta = 'aceita' | 'recusada';

/** Os dois serviços da permuta, do ponto de vista de quem vê: o que ele deixa e o do outro militar. */
function lados(p: MinhaPermuta): { meu: ItemDaPermuta; dele: ItemDaPermuta } {
  const meu = p.itens.find((i) => i.deixa.militarId === p.euId) ?? p.itens[0];
  return { meu, dele: meu === p.itens[0] ? p.itens[1] : p.itens[0] };
}

/**
 * A aba Permutas (6.140.1 e 6.140.2): o que espera o militar (de qualquer mês), o mural de ofertas que ele pode atender e o que é dele no mês da tela. O que ele acabou de responder ou fechar continua no
 * lugar, dizendo o que aconteceu, até ele sair da aba.
 */
export function Permutas({ mes, permutas, mural }: { mes: string; permutas: MinhaPermuta[]; mural: Mural | undefined }) {
  const [respondidas, setRespondidas] = useState<Map<string, { p: MinhaPermuta; resposta: Resposta }>>(new Map());
  const [oferecidas, setOferecidas] = useState<Map<string, { o: OfertaNoMural; meu: ServicoDoMilitar }>>(new Map());
  const [fechadas, setFechadas] = useState<Map<string, { com: RespostaRecebida; permutaId: string }>>(new Map());
  const [oferecendo, setOferecendo] = useState<OfertaNoMural | null>(null);

  const paraMim = permutas.filter((p) => p.esperaVoce || respondidas.has(p.id));
  const noMural = [...(mural?.ofertas ?? []).filter((o) => !oferecidas.has(o.id)), ...[...oferecidas.values()].map((x) => x.o)];
  const doMes = (x: { servico: { data: string } }) => x.servico.data.startsWith(mes);
  const minhasOfertas = (mural?.minhas ?? []).filter((o) => fechadas.has(o.id) || (o.situacao !== 'fechada' && doMes(o)));
  // a permuta que nasceu de uma escolha feita agora fica de fora enquanto o cartão da oferta diz "Fechada"
  const nascidas = new Set([...fechadas.values()].map((f) => f.permutaId));
  const minhas = permutas.filter((p) => !p.esperaVoce && !respondidas.has(p.id) && !nascidas.has(p.id) && p.itens.some((i) => i.data.startsWith(mes)));
  const respostas = (mural?.respostas ?? []).filter((r) => r.situacao !== 'escolhida' && !oferecidas.has(r.ofertaId) && doMes(r));
  const pendentes = permutas.filter((p) => p.esperaVoce && !respondidas.has(p.id)).length;
  const total = minhasOfertas.length + minhas.length + respostas.length;

  const janela = oferecendo && <JanelaOferecer oferta={oferecendo} aoFechar={() => setOferecendo(null)} aoOferecer={(meu) => setOferecidas((m) => new Map(m).set(oferecendo.id, { o: oferecendo, meu }))} />;
  if (paraMim.length === 0 && noMural.length === 0 && total === 0) {
    return (
      <>
        <div className="me-vazio">
          <b>Nenhuma permuta</b>
          <span>Quando você pedir uma permuta, publicar uma oferta ou alguém pedir a você, aparece aqui. Para começar, abra um serviço na aba Serviços e toque em "Permuta".</span>
        </div>
        {janela}
      </>
    );
  }
  return (
    <>
      <Secao titulo="Esperando você" n={pendentes} pende nada="Nenhum pedido espera o seu aceite.">
        {paraMim.map((p) => {
          const feita = respondidas.get(p.id);
          return <Pedido key={p.id} p={feita?.p ?? p} resposta={feita?.resposta ?? null} aoResponder={(resposta) => setRespondidas((m) => new Map(m).set(p.id, { p, resposta }))} />;
        })}
      </Secao>
      <Secao titulo="Mural" n={noMural.filter((o) => !oferecidas.has(o.id)).length} pende nada="Ninguém publicou oferta que você possa atender.">
        {noMural.map((o) => <OfertaDoMural key={o.id} o={o} oferecido={oferecidas.get(o.id)?.meu ?? null} aoOferecer={() => setOferecendo(o)} />)}
      </Secao>
      <Secao titulo="Suas permutas e ofertas" n={total} nada="Você ainda não pediu nem publicou nada neste mês.">
        {[
          ...minhasOfertas.map((o) => <MinhaOfertaNoMural key={o.id} o={o} fechadaCom={fechadas.get(o.id)?.com ?? null} aoFechar={(com, permuta) => setFechadas((m) => new Map(m).set(o.id, { com, permutaId: permuta.id }))} />),
          ...minhas.map((p) => <Minha key={p.id} p={p} />),
          ...respostas.map((r) => <MinhaRespostaNoMural key={r.id} r={r} />),
        ]}
      </Secao>
      {janela}
    </>
  );
}

/** Responder ou cancelar um pedido: a recusa da API fica no próprio cartão. */
function useResposta() {
  const queryClient = useQueryClient();
  const { salvando, travar } = useTrava();
  const [erro, setErro] = useState<string | null>(null);
  const agir = travar(async (fazer: typeof aceitarPedido, id: string, depois?: (deuCerto: boolean) => void) => {
    setErro(null);
    try {
      await fazer(queryClient, id);
      depois?.(true);
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
      depois?.(false);
    }
  });
  return { salvando, erro, agir };
}

function Pedido({ p, resposta, aoResponder }: { p: MinhaPermuta; resposta: Resposta | null; aoResponder: (r: Resposta) => void }) {
  const [confirmando, setConfirmando] = useState(false);
  const { salvando, erro, agir } = useResposta();
  const { meu, dele } = lados(p);
  const quem = p.pediu?.nome ?? dele.deixa.nome;
  const cartao = useRef<HTMLElement>(null);
  // o aceite se comemora só depois de o servidor dizer que sim
  useEffect(() => {
    if (resposta !== 'aceita') return;
    cruzar(cartao.current);
    const t = setTimeout(() => confete(cartao.current?.querySelector('.me-carimbo'), coresDaFesta(dele.cor)), 180);
    return () => clearTimeout(t);
  }, [resposta, dele.cor]);
  return (
    <article ref={cartao} className={cn('me-card', !resposta && 'pendente', resposta === 'aceita' && 'trocou', resposta === 'recusada' && 'recusou')} aria-label={`Pedido de ${quem}`}>
      {resposta && <span className={cn('me-carimbo', resposta === 'recusada' && 'nao')} aria-hidden>{resposta === 'aceita' ? 'Aceita' : 'Recusada'}</span>}
      <div className="cab">
        <b>{`Pedido de ${quem}`}</b>
        {!resposta && <span className="me-sit pende">Esperando você</span>}
      </div>
      <Troca meu={meu} outra={dele} />
      <p className="me-motivo">
        <span>{`Motivo de ${quem}:`}</span> {p.motivo}
      </p>
      {!resposta && p.avisos.length > 0 && <p className="me-nota">{OBSERVACAO_PARA_O_MILITAR}</p>}
      {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
      {resposta ? (
        <p className={cn('me-feito', resposta === 'recusada' && 'nao')} role="status">
          <Check aria-hidden />
          {resposta === 'aceita' ? 'Você aceitou. O pedido foi ao gestor da unidade.' : `Você recusou. ${quem} foi avisado.`}
        </p>
      ) : confirmando ? (
        <div className="me-confirma" role="group" aria-label="Confirmar o aceite" onKeyDown={(e) => e.key === 'Escape' && setConfirmando(false)}>
          <b>Confirmar o aceite?</b>
          <p>{`Você deixa ${quando(meu)} e assume ${quando(dele)}. Confirmado, o pedido vai ao gestor da unidade, e só ele desfaz.`}</p>
          <div className="me-acoes">
            <Button type="button" variant="secundario" className="max-sm:h-11" autoFocus disabled={salvando} onClick={() => setConfirmando(false)}>Voltar</Button>
            <Button type="button" className="max-sm:h-11" disabled={salvando} onClick={() => void agir(aceitarPedido, p.id, (deu) => (deu ? aoResponder('aceita') : setConfirmando(false)))}>
              <Check aria-hidden />
              Confirmar o aceite
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="me-nota">Aceito, o pedido vai ao gestor da unidade, que autoriza ou recusa.</p>
          <div className="me-acoes">
            <Button type="button" variant="secundario" className="max-sm:h-11" disabled={salvando} onClick={() => void agir(recusarPedido, p.id, (deu) => deu && aoResponder('recusada'))}>Recusar</Button>
            <Button type="button" className="chama max-sm:h-11" disabled={salvando} onClick={() => setConfirmando(true)}>
              <Check aria-hidden />
              Aceitar
            </Button>
          </div>
        </>
      )}
    </article>
  );
}

function situacaoEm(p: MinhaPermuta, euPedi: boolean, outro: string): { texto: string; tom: 'pende' | 'ok' | 'nao' | 'fim' } {
  switch (p.situacao) {
    case 'aguardando_aceite': return { texto: `Aguardando ${outro}`, tom: 'pende' };
    case 'aguardando_aprovacao': return { texto: 'Aguardando o gestor', tom: 'pende' };
    case 'autorizada': return { texto: 'Autorizada', tom: 'ok' };
    case 'recusada': return { texto: 'Recusada', tom: 'nao' };
    case 'desfeita': return { texto: 'Desfeita', tom: 'fim' };
    case 'cancelada': return { texto: euPedi ? 'Cancelada por você' : 'Cancelada por quem pediu', tom: 'fim' };
  }
}

function Minha({ p }: { p: MinhaPermuta }) {
  const { salvando, erro, agir } = useResposta();
  // cancelando: o cartão fica encolhido até a permuta mudar de situação na tela
  const [mudando, setMudando] = useState<MinhaPermuta['situacao'] | null>(null);
  const encolhido = mudando === p.situacao;
  const { meu, dele } = lados(p);
  const outro = dele.deixa.nome;
  const euPedi = p.pediu?.militarId === p.euId;
  const { texto, tom } = situacaoEm(p, euPedi, outro);
  // quem pediu pode desistir enquanto o pedido não é autorizado (6.109)
  const cancelavel = euPedi && (p.situacao === 'aguardando_aceite' || p.situacao === 'aguardando_aprovacao');
  const recusa = p.situacao === 'recusada' && p.motivoDaRecusa;
  return (
    <article className={cn('me-card', encolhido && 'some')} aria-label={`Permuta ${p.numero}`}>
      <div className="cab">
        <b>{`Com ${outro}`}</b>
        <span className="num">{`nº ${p.numero}`}</span>
        <span className={cn('me-sit', tom)}>{texto}</span>
      </div>
      <Troca meu={meu} outra={dele} passada={tom === 'nao' || tom === 'fim'} />
      <p className="me-motivo">
        <span>{euPedi ? 'Seu motivo:' : p.pediu ? `Motivo de ${p.pediu.nome}:` : 'Motivo:'}</span> {p.motivo}
      </p>
      {recusa && <p className="me-nota">{recusa === MOTIVO_DA_RECUSA_DO_COLEGA ? (euPedi ? `${outro} recusou.` : 'Você recusou.') : `Recusada pelo gestor: ${recusa}`}</p>}
      {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
      {cancelavel && (
        <div className="me-acoes">
          <Button type="button" variant="discreto" className="max-sm:h-11" disabled={salvando || encolhido} onClick={() => { setMudando(p.situacao); void agir(cancelarPedido, p.id, (deu) => !deu && setMudando(null)); }}>Cancelar pedido</Button>
        </div>
      )}
    </article>
  );
}
