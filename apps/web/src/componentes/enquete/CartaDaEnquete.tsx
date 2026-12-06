import { Link } from '@tanstack/react-router';
import type { MinhaEnquete } from 'contratos';
import { useEffect, useRef } from 'react';
import type { EstadoDaCartaDaEnquete } from '@/api/enquete';
import { IconeDaEnquete } from '@/componentes/enquete/IconeDaEnquete';
import { iniciarFogo } from '@/componentes/enquete/fogo';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { cn } from '@/lib/utils';

function frase(estado: EstadoDaCartaDaEnquete, { participacao: { votaram, total }, enquete }: NonNullable<MinhaEnquete>): string {
  const faltam = total - votaram;
  if (estado === 'pendente') return `Escolha os seus. ${faltam === 1 ? 'Falta 1 voto' : `Faltam ${faltam} votos`}.`;
  const quantos = `${votaram} de ${total} ${votaram === 1 ? 'votou' : 'votaram'}.`;
  if (estado === 'votado') return `Voto registrado. ${quantos}`;
  return `${enquete.encerrada ? 'Veja o resultado' : 'Acompanhe a votação'}: ${quantos}`;
}

/**
 * A carta da enquete no mosaico (6.122, mockup `porCartao`): antes do voto, grande e pegando fogo de leve, com o losango "Voto pendente"; depois, pequena, com o brasão aceso e a barra da tropa; para
 * o oficial, larga, levando ao acompanhamento. Com menos movimento, sem chamas: o contorno em brasa fica. O oficial que acaba de votar (`recem`, 6.126) vê a barra encher do zero até a participação de
 * agora e o ícone acender, no lugar do brasão do QBMG (`of-recem`); com menos movimento a carta já aparece pronta.
 */
export function CartaDaEnquete({ minha, estado, recem }: { minha: NonNullable<MinhaEnquete>; estado: EstadoDaCartaDaEnquete; recem: boolean }) {
  const calmo = pedeMenosMovimento();
  const queima = estado === 'pendente' && !calmo;
  const carta = useRef<HTMLAnchorElement>(null);
  const fora = useRef<HTMLCanvasElement>(null);
  const dentro = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!queima) return;
    return iniciarFogo(carta.current!, fora.current!, dentro.current!);
  }, [queima]);
  const { votaram, total } = minha.participacao;
  return (
    <Link
      ref={carta}
      to={estado === 'oficial' ? '/destaques/acompanhamento' : '/destaques'}
      className={cn('carta-com-contorno enq-tile group relative block size-full min-w-0 text-left text-white focus-visible:outline-hidden motion-safe:hover:-translate-y-0.5', estado, estado === 'pendente' && calmo && 'calmo', recem && estado === 'votado' && 'recem', recem && estado === 'oficial' && !calmo && 'of-recem')}
    >
      {queima && <canvas ref={fora} aria-hidden className="fogo-fora" />}
      <span className="arte chanfrado">
        {queima && <canvas ref={dentro} aria-hidden className="fogo-dentro" />}
        {estado === 'votado' ? <img className="br" src="/brasao-2gb.png" alt="" /> : <IconeDaEnquete className="ic" />}
        {estado === 'pendente' && <span className="tag">Voto obrigatório</span>}
        <b>Destaques do 2º GB</b>
        <small>{frase(estado, minha)}</small>
        {estado !== 'pendente' && (
          <span aria-hidden className="enq-barra">
            <i style={{ width: `${total ? (votaram / total) * 100 : 0}%` }} />
          </span>
        )}
        <span aria-hidden className="brilho-da-carta absolute inset-y-0 -left-3/5 w-2/5 group-hover:left-[120%] group-focus-visible:left-[120%] motion-safe:transition-[left] motion-safe:duration-500" />
      </span>
      {estado === 'pendente' && <span role="img" aria-label="Voto pendente" className="n">!</span>}
      <span aria-hidden data-anel-interno className="anel-chanfrado pointer-events-none absolute inset-0 hidden bg-limao group-focus-visible:block" />
    </Link>
  );
}
