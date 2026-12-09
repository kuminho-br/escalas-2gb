import { useEffect, useRef, useState } from 'react';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { cn } from '@/lib/utils';

/** A frase da cota por extenso (leitor de tela e dica): "2 de 6 saldos no mês". */
const porExtenso = (feitos: number, total: number) => `${feitos} de ${total} saldos no mês`;
/** Passou do total: com total 0, qualquer saldo já passa. Passar não trava nada, só pinta de âmbar. */
const acima = (feitos: number, total: number) => feitos > total;

/** A frase da barra: acima da cota ela diz quantos saldos passaram ("8 de 6 saldos no mês (2 acima da cota)"). */
const fraseDaBarra = (feitos: number, total: number) => (acima(feitos, total) ? `${porExtenso(feitos, total)} (${feitos - total} acima da cota)` : porExtenso(feitos, total));

/** A barra de seis segmentos mede 55 px (6 × 7,5 + 5 × 2): a cota maior que 6 afina os segmentos e mantém essa medida. */
const LARGURA_DA_BARRA = 55;
const COTA_DA_MEDIDA_CHEIA = 6;
const LARGURA_DO_SEGMENTO = 7.5;
/** A fresta é de 2 px até a cota 10 e de 1 px acima dela (com 2 px, a cota 20 daria segmentos de menos de 1 px). */
const fresta = (total: number) => (total > 10 ? 1 : 2);
/** Mais saldos acima da cota que isto ficam só na dica: a coluna da placa é fixa, e a barra não pode empurrá-la. */
const MAXIMO_ACIMA_A_VISTA = 4;

type Tipo = 'cheio' | 'vazio' | 'acima';

/** Os segmentos à vista: um por saldo da cota (cheio ou vazio) e, depois deles, um âmbar por saldo acima da cota (até 4). */
function segmentosDe(feitos: number, total: number): Tipo[] {
  const daCota = Array.from({ length: Math.max(0, total) }, (_, i): Tipo => (i < feitos ? 'cheio' : 'vazio'));
  const acimaDaCota = Array.from({ length: Math.min(MAXIMO_ACIMA_A_VISTA, Math.max(0, feitos - total)) }, (): Tipo => 'acima');
  return [...daCota, ...acimaDaCota];
}

/**
 * A cota de saldo do Adm à vista (6.144, estilo B do mockup aprovado): uma barra de segmentos em lâminas inclinadas, um por saldo da cota; enche com o vinho do sistema conforme os saldos
 * do mês são alocados. O que passa da cota entra em âmbar depois do último segmento e a barra cresce para a direita, sem travar nada. O segmento que acabou de entrar dá um clarão
 * (desligado para quem pede menos movimento). É uma imagem para o leitor de tela: "{n} de {total} saldos no mês", com "(k acima da cota)" quando passa.
 */
export function CotaDeSaldo({ feitos, total, className }: { feitos: number; total: number; className?: string }) {
  const segmentos = segmentosDe(feitos, total);
  const largura = total > COTA_DA_MEDIDA_CHEIA ? (LARGURA_DA_BARRA - (total - 1) * fresta(total)) / total : LARGURA_DO_SEGMENTO;
  // o clarão: o segmento cheio que entrou quando o valor sobe com o componente já montado (na montagem e quando o valor desce, não há clarão)
  const anterior = useRef(feitos);
  const [novo, setNovo] = useState<number | null>(null);
  useEffect(() => {
    if (feitos > anterior.current && !pedeMenosMovimento()) setNovo(Math.min(feitos, segmentos.length) - 1);
    else if (feitos < anterior.current) setNovo(null);
    anterior.current = feitos;
    // só a mudança do valor conta; os segmentos saem dele e da cota
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feitos]);
  const frase = fraseDaBarra(feitos, total);
  return (
    <span
      role="img"
      aria-label={frase}
      title={frase}
      data-cota-de-saldo
      data-estado={acima(feitos, total) ? 'acima' : 'dentro'}
      style={{ gap: `${fresta(total)}px` }}
      className={cn('cota-de-saldo shrink-0 self-center', className)}
    >
      {segmentos.map((tipo, i) => (
        <span key={i} data-segmento={tipo} data-novo={i === novo ? '' : undefined} style={{ width: `${largura}px` }} onAnimationEnd={i === novo ? () => setNovo(null) : undefined} />
      ))}
    </span>
  );
}

/** O número da cota ao lado da etiqueta do Saldo ("2/6"); âmbar acima do total ("7/6"). `noSelo`: dentro do selo do serviço da placa (6.125), em negrito e na cor da tinta (acima do total continua âmbar). */
export function NumeroDaCota({ feitos, total, className, noSelo }: { feitos: number; total: number; className?: string; noSelo?: boolean }) {
  return (
    <span title={porExtenso(feitos, total)} className={cn('text-apoio font-medium', acima(feitos, total) ? 'text-pendencia' : noSelo ? 'text-tinta' : 'text-apagado', noSelo && 'leading-none font-bold', className)}>
      {feitos}/{total}
    </span>
  );
}
