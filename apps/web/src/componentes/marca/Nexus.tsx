import { useId, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';

// A marca Nexus (9.3): o símbolo (o mosquetão com o cabo) e o nome, desenhados em SVG em linha a partir do símbolo aprovado (docs/telas/refatoracao/marca-nexus/simbolos.js, quadro de 100 × 100).
// O corpo da letra (que mede o símbolo, o nome e a descrição em "em") vale `tamanho / 1,12`, ou o que a tela pedir em `--marca-fonte`. As cores são tokens do tema, por fundo. Abaixo de 40 px o cabo é liso; de 40 px para cima ele leva os riscos (decisão 1).
const CABO = 'M20 96 V52 a20 20 0 0 1 40 0 V96';
const MOSQUETAO = 'M40 24 V58 a20 20 0 0 0 40 0 L73 24 a16.5 16.5 0 0 0 -33 0 Z';
/** O cabo passa pela frente em cima e por trás embaixo: cada peça ganha um vão onde a outra passa. */
const VAO_NO_CABO = 'M40 58 a20 20 0 0 0 40 0';
const VAO_NO_MOSQUETAO = 'M20 52 a20 20 0 0 1 40 0';
const FENDA = 'M70.6 57.4 L88.4 53.8';
const RISCOS = 'M16.7 93.3L23.3 88.7M16.7 87.7L23.3 83.1M16.7 82.1L23.3 77.5M16.7 76.5L23.3 71.9M16.7 70.9L23.3 66.3M16.7 65.3L23.3 60.7M16.7 59.7L23.3 55.1M16.7 54.1L23.43 49.92M17.06 47.94L24.65 45.42M19.07 41.76L27.07 41.43M22.72 36.38L30.49 38.27M27.71 32.21L34.65 36.18M33.66 29.58L39.24 35.32M40.1 28.7L43.88 35.76M46.53 29.63L48.21 37.46M52.46 32.31L51.91 40.3M57.42 36.52L54.68 44.04M61.01 41.94L56.31 48.41M62.98 48.14L56.7 53.27M63.3 54.27L56.7 58.87M63.3 59.87L56.7 64.47M63.3 89.45L56.7 94.05';
const AREA = { maskUnits: 'userSpaceOnUse', x: -5, y: -5, width: 110, height: 110 } as const;

/** Os três fundos aprovados e o "tema", que segue o tema da tela: [cabo, mosquetão, nome]. */
const FUNDOS = {
  claro: ['marca-cabo-claro', 'marca-corpo-claro', 'marca-nome-claro'],
  vinho: ['marca-vinho', 'marca-vinho', 'marca-vinho'],
  escuro: ['marca-escuro-cabo', 'marca-escuro-corpo', 'marca-escuro-nome'],
  tema: ['marca-cabo', 'marca-corpo', 'marca-nome'],
} as const;
export type FundoDaMarca = keyof typeof FUNDOS;

/**
 * O símbolo e, com `mostrarNome`, o nome NEXUS ao lado (Barlow Semi Condensed 700, com espaço entre as letras de 0,028 em). `tamanho` é a altura do símbolo, em px. Com `descricao`, a frase vai embaixo do nome
 * (a tela de entrar; `classeDaDescricao` ajusta a quebra dela). Sem o nome ao lado, o símbolo tem o texto alternativo "Nexus".
 */
export function MarcaNexus({ fundo = 'tema', mostrarNome = false, tamanho = 32, descricao, classeDaDescricao, className }: { fundo?: FundoDaMarca; mostrarNome?: boolean; tamanho?: number; descricao?: string; classeDaDescricao?: string; className?: string }) {
  const id = useId().replace(/:/g, '');
  const [cabo, corpo, nome] = FUNDOS[fundo];
  const riscado = tamanho >= 40;
  // a letra de referência da marca: o símbolo tem 1,12 vez o corpo da letra
  const estilo = { '--a': `var(--color-${cabo})`, '--b': `var(--color-${corpo})`, '--n': `var(--color-${nome})`, fontSize: `var(--marca-fonte, ${tamanho / 1.12}px)` } as CSSProperties;
  const desenho = (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 100 100"
      className="shrink-0"
      style={{ width: '1.12em', height: '1.12em' }}
      {...(mostrarNome ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'Nexus' })}
    >
      <defs>
        <mask id={`${id}-cabo`} {...AREA}>
          <rect x={-5} y={-5} width={110} height={110} fill="white" />
          {riscado && <path data-riscos fill="none" stroke="black" strokeWidth={2} d={RISCOS} />}
          <path fill="none" stroke="black" strokeWidth={19} d={VAO_NO_CABO} />
        </mask>
        <mask id={`${id}-mosquetao`} {...AREA}>
          <rect x={-5} y={-5} width={110} height={110} fill="white" />
          <path fill="none" stroke="black" strokeWidth={2} d={FENDA} />
          <path fill="none" stroke="black" strokeWidth={19} d={VAO_NO_MOSQUETAO} />
        </mask>
      </defs>
      <path mask={`url(#${id}-cabo)`} fill="none" stroke="var(--a)" strokeWidth={12.5} strokeLinejoin="round" d={CABO} />
      <path mask={`url(#${id}-mosquetao)`} fill="none" stroke="var(--b)" strokeWidth={12.5} strokeLinejoin="round" d={MOSQUETAO} />
      <rect fill="var(--b)" x={-9.5} y={-13} width={19} height={26} rx={3.5} transform="translate(76.4 39) rotate(-11.6)" />
    </svg>
  );
  const letras = (
    <span className="font-cond font-bold" style={{ fontFamily: '"Barlow Semi Condensed Marca", var(--font-cond)', fontSize: '0.84em', lineHeight: 1, letterSpacing: '0.028em', marginRight: '-0.028em', color: 'var(--n)' }}>NEXUS</span>
  );
  return (
    <span data-testid="marca-nexus" className={cn('inline-flex items-center', className)} style={{ ...estilo, gap: '0.26em', lineHeight: 1 }}>
      {desenho}
      {mostrarNome && (descricao ? (
        <span className="grid" style={{ gap: '0.16em' }}>
          {letras}
          <span className={cn('font-medium', classeDaDescricao ?? 'whitespace-nowrap')} style={{ fontSize: '0.3em', lineHeight: 1.1, letterSpacing: '0.01em', color: 'color-mix(in srgb, var(--n) 86%, transparent)' }}>{descricao}</span>
        </span>
      ) : letras)}
    </span>
  );
}
