import { Link, type LinkProps } from '@tanstack/react-router';
import type { LucideIcon } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import type { TamanhoDaCarta } from '@/lib/cartas-da-inicial';
import { entrar, podeAnimar, retratarCartas, type CartaAnimada } from '@/lib/entrada-no-modulo';
import { COM_PESO, COM_PESO_LEVE } from '@/lib/com-peso';
import { sentir } from '@/lib/sensacao';
import { cn } from '@/lib/utils';

type Props = {
  /** a chave da carta nas animações de entrar e voltar (6.102.2); sem ela, a carta não anima */
  chave?: CartaAnimada;
  nome: string;
  situacao: string;
  Icone: LucideIcon;
  foto: 'quartel' | null;
  /** o ponto da foto que fica à mostra (`object-position`) */
  corte?: string;
  /** uma arte própria no lugar do fundo sem foto (as listras do Laboratório) */
  arte?: string;
  tamanho: TamanhoDaCarta;
  /** os acessos da pessoa nos últimos 30 dias (6.102.2), na dica; sem eles, sem dica */
  acessos?: number;
  suaFuncao?: boolean;
  marca?: ReactNode;
  /** o contorno aceso: há o que fazer hoje neste módulo (o adjunto de dia nas Instruções, 6.88) */
  destaque?: boolean;
  para?: LinkProps['to'];
  aoClicar?: () => void;
};

const dicaDosAcessos = (n: number) => (n === 0 ? 'Nenhum acesso seu nos últimos 30 dias' : n === 1 ? '1 acesso seu nos últimos 30 dias' : `${n} acessos seus nos últimos 30 dias`);

/**
 * Uma carta do mosaico da tela inicial (6.102.1): de cantos chanfrados, com a foto do quartel sob uma camada vinho ou o ícone grande em marca d'água.
 * O chanfro (`clip-path`) cortaria o contorno do foco: o anel é por dentro. Sem rota e sem clique, a carta não é link e fica tracejada.
 */
export function CartaDoModulo({ chave, nome, situacao, Icone, foto, corte, arte, tamanho, acessos, suaFuncao, marca, destaque, para, aoClicar }: Props) {
  const dica = acessos === undefined ? undefined : dicaDosAcessos(acessos);
  const corpo = (
    <>
      <span aria-hidden className={cn('chanfrado absolute inset-0 isolate overflow-hidden bg-casco2', arte)}>
        {foto ? (
          <>
            <img src="/quartel.jpg" alt="" className="size-full object-cover" style={{ objectPosition: corte }} />
            <span className="veu-vinho absolute inset-0" />
          </>
        ) : (
          <>
            <span className={cn('absolute inset-0', arte ? 'bg-linear-to-b from-black/20 to-black/80 to-75%' : 'fundo-sem-foto')} />
            <Icone className="absolute -right-3 -bottom-4 size-28 text-white/10" />
          </>
        )}
        <span className="brilho-da-carta absolute inset-y-0 -left-3/5 w-2/5 group-hover:left-[120%] group-focus-visible:left-[120%] motion-safe:transition-[left] motion-safe:duration-500" />
      </span>
      {/* o nome vem antes na leitura (é por ele que a carta se chama); na tela, o ícone e as marcas ficam em cima (flex-col-reverse) */}
      {/* abaixo de md a carta tem 104 px: o recuo e o ícone encolhem para o nome em duas linhas caber */}
      <span className={cn('relative flex h-full min-w-0 flex-col-reverse justify-between gap-0.5 p-2.5 md:gap-1 md:p-3', tamanho === 'grande' && 'md:p-4')}>
        <span className="grid min-w-0 gap-0.5">
          {/* o leading depois do tamanho: ao juntar as classes, o tamanho posto depois leva a entrelinha dele */}
          <b className={cn('line-clamp-2 font-cond font-semibold', tamanho === 'grande' ? 'text-bloco' : 'text-nome', 'leading-5')}>{nome}</b>
          <small className={cn('line-clamp-1 text-apoio md:line-clamp-2', foto ? 'text-white/85' : 'text-apagado')}>{situacao}</small>
        </span>
        <span className="flex items-start gap-2">
          <Icone aria-hidden className="size-5 flex-none md:size-6" />
          {suaFuncao && <small className="rounded-xs bg-black/45 px-1.5 text-apoio font-medium whitespace-nowrap text-white">Sua função</small>}
          {marca && <span className="ml-auto flex-none">{marca}</span>}
        </span>
      </span>
      {destaque && <span aria-hidden data-destaque className="anel-chanfrado pointer-events-none absolute inset-0 bg-alerta" />}
      <span aria-hidden data-anel-interno className="anel-chanfrado pointer-events-none absolute inset-0 hidden bg-limao group-focus-visible:block" />
    </>
  );
  if (!para && !aoClicar) return <div title={dica} className="relative block size-full min-w-0 rounded-controle border border-dashed border-encaixe text-apagado">{corpo}</div>;
  const classe = cn(COM_PESO, COM_PESO_LEVE, 'carta-com-contorno group relative block size-full min-w-0 text-left text-white focus-visible:outline-hidden motion-safe:hover:-translate-y-0.5');
  if (!para) return <button type="button" title={dica} onClick={aoClicar} className={cn(classe, 'cursor-pointer')}>{corpo}</button>;
  // só o clique simples (e o Enter): com Ctrl, ⌘, Shift, Alt ou o botão do meio, o navegador age como sempre. A navegação não espera a animação
  const aoEntrar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!chave || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // o som é de entrar no módulo, e não da animação: quem pede menos movimento ouve do mesmo jeito (6.102.9; só a chave decide)
    sentir('entrar');
    if (!podeAnimar()) return;
    entrar({ carta: chave, nome, arte: { foto, corte, Icone }, origem: e.currentTarget.getBoundingClientRect(), retratos: retratarCartas() });
  };
  return <Link to={para} onClick={aoEntrar} title={dica} data-acao={destaque ? '' : undefined} className={classe}>{corpo}</Link>;
}
