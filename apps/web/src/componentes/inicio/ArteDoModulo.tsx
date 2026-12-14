import type { ReactNode } from 'react';
import type { ModuloComBloco } from 'contratos';

/** O desenho de cada módulo, no traço dos ícones, na cor do tom dele (6.183): `viewBox` 200 x 140, portado de `ARTE` do mockup `inicio-v5.js`. */
const DESENHOS: Record<ModuloComBloco, ReactNode> = {
  escalas: (
    <>
      <rect x="40" y="22" width="150" height="112" rx="8" />
      <path d="M40 48h150M70 12v20M160 12v20" />
      {[0, 1, 2, 3, 4].flatMap((c) =>
        [0, 1, 2].map((l) => <rect key={`${c}-${l}`} x={50 + c * 28} y={58 + l * 24} width="20" height="16" rx="3" fill={(c + l) % 3 === 0 ? 'currentColor' : 'none'} fillOpacity=".45" />),
      )}
    </>
  ),
  peculio: (
    <>
      <rect x="70" y="34" width="118" height="78" rx="8" transform="rotate(-8 129 73)" />
      <rect x="52" y="46" width="118" height="78" rx="8" />
      <circle cx="86" cy="80" r="14" />
      <path d="M66 112a20 20 0 0 1 40 0M118 72h36M118 88h28M118 102h20" />
    </>
  ),
  estrutura: (
    <>
      <rect x="100" y="10" width="44" height="28" rx="5" />
      <path d="M122 38v18M60 56h124M60 56v14M122 56v14M184 56v14" />
      <rect x="40" y="70" width="40" height="26" rx="5" />
      <rect x="102" y="70" width="40" height="26" rx="5" />
      <rect x="164" y="70" width="40" height="26" rx="5" />
      <path d="M60 96v14M46 110h28M122 96v14M110 110h24" />
    </>
  ),
  visualizacao: (
    <>
      <path d="M30 76s32-46 84-46 84 46 84 46-32 46-84 46-84-46-84-46z" />
      <circle cx="114" cy="76" r="26" />
      <circle cx="114" cy="76" r="9" fill="currentColor" fillOpacity=".45" />
    </>
  ),
  'meu-voluntariado': (
    <>
      <rect x="44" y="26" width="140" height="104" rx="8" />
      <path d="M44 52h140" />
      {[[66, 74], [104, 74], [142, 74], [66, 104], [104, 104]].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="11" fill={i < 3 ? 'currentColor' : 'none'} fillOpacity=".4" />
          {i < 3 && <path d={`m${x! - 5} ${y}l4 4 7-8`} />}
        </g>
      ))}
    </>
  ),
  'minha-ficha': (
    <>
      <rect x="48" y="22" width="140" height="104" rx="10" />
      <circle cx="92" cy="66" r="18" />
      <path d="M64 110a28 28 0 0 1 56 0M134 54h38M134 72h38M134 90h26" />
      <path d="M48 40h140" strokeDasharray="4 6" />
    </>
  ),
  instrucoes: (
    <>
      <path d="M40 30c20-6 44-6 64 6v92c-20-12-44-12-64-6zM168 30c-20-6-44-6-64 6v92c20-12 44-12 64-6z" />
      <path d="M52 52h34M52 68h34M122 52h34M122 68h28" />
      <path d="M150 120c20 0 34 8 40 18" strokeDasharray="2 7" />
    </>
  ),
  quiz: (
    <>
      <circle cx="118" cy="70" r="50" />
      <path d="M100 56a18 18 0 0 1 35 6c0 12-17 15-17 27M118 104h.1" />
      <circle cx="48" cy="34" r="10" />
      <circle cx="180" cy="122" r="8" />
    </>
  ),
  configuracoes: (
    <>
      <circle cx="98" cy="72" r="22" />
      <path d="M98 26v14M98 104v14M52 72h14M130 72h14M65 39l10 10M121 95l10 10M65 105l10-10M121 49l10-10" />
      <circle cx="168" cy="38" r="12" />
      <path d="M168 16v6M168 54v6M146 38h6M184 38h6" />
    </>
  ),
  laboratorio: (
    <>
      <path d="M96 14h40M104 14v40l-40 66a8 8 0 0 0 7 12h90a8 8 0 0 0 7-12l-40-66V14" />
      <path d="M78 96h76" />
      <path d="M70 110l14-14M90 124l28-28M114 124l28-28M138 124l20-20" opacity=".7" />
    </>
  ),
};

/** A arte do módulo, no canto de baixo à direita do bloco (o tom e o tamanho vêm do CSS do bloco, `.v5-carta`). */
export function ArteDoModulo({ modulo }: { modulo: ModuloComBloco }) {
  return (
    <svg aria-hidden viewBox="0 0 200 140" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="arte-do-modulo">
      {DESENHOS[modulo]}
    </svg>
  );
}
