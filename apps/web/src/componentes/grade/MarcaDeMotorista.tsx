import { useId } from 'react';
import { cn } from '@/lib/utils';

/** A marca de motorista (6.162): o ícone (o carro de passeio para a CNH B; o carro de bombeiros para C, D ou E), a categoria mais alta e a dica do que ela habilita. */
export type Marca = { icone: 'carro' | 'bombeiro'; categoria: 'B' | 'C' | 'D' | 'E'; dica: string };

/** As categorias que contam, da mais alta para a mais baixa (A não conta: ela não habilita viatura). */
const ORDEM = ['E', 'D', 'C', 'B'] as const;
const HABILITA: Record<Marca['categoria'], string> = { B: 'habilita B', C: 'habilita C e B', D: 'habilita D, C e B', E: 'habilita E, D, C e B' };

/**
 * A marca de quem é do quadro de motoristas e tem alguma categoria B, C, D ou E; nula para o resto (só A, sem CNH, fora do quadro). A categoria mais alta decide; a dica lista as categorias como
 * vieram do cadastro, em maiúsculas.
 */
export function marcaDeMotorista(l: { motorista: boolean; cnh: string[] | null }): Marca | null {
  if (!l.motorista || !l.cnh?.length) return null;
  const cnh = l.cnh.map((c) => c.trim().toUpperCase());
  const categoria = ORDEM.find((c) => cnh.includes(c));
  if (!categoria) return null;
  return { icone: categoria === 'B' ? 'carro' : 'bombeiro', categoria, dica: `Motorista · CNH ${cnh.join(' e ')} (${HABILITA[categoria]})` };
}

// os traçados do mockup aprovado (docs/telas/refatoracao/motorista/motorista.js, constantes CARRO e BOMBEIRO), sem mudar números: viewBox 24 × 24, traço 2, pontas e junções redondas
function Carro() {
  return (
    <>
      <path d="M2 15.5v-2.4a1.6 1.6 0 0 1 1.3-1.6L6.2 11l2.3-3.3A2 2 0 0 1 10.1 7h3.8a2 2 0 0 1 1.6.8L17.8 11l2.9.5A1.6 1.6 0 0 1 22 13.1v2.4" />
      <path d="M6.2 11h11.6" />
      <path d="M2 15.5h2.3M8.8 16h6.4M19.7 15.5H22" />
      <circle cx="6.5" cy="16" r="2.2" />
      <circle cx="17.5" cy="16" r="2.2" />
    </>
  );
}
function Bombeiro() {
  return (
    <>
      <path d="M2 16V9.5h12V6.8a1 1 0 0 1 1-1h3.3L22 9.5V16" />
      <path d="M14 9.5h8" />
      <path d="M3 6.5h10" />
      <path d="M5 4.3v2.2M8 4.3v2.2M11 4.3v2.2" />
      <path d="M16.8 5.8V3.8" />
      <path d="M2 16h2.3M8.8 17h6.4M19.7 16H22" />
      <circle cx="6.5" cy="17" r="2.2" />
      <circle cx="17.5" cy="17" r="2.2" />
    </>
  );
}

/**
 * A marca na placa da Grade: o ícone, no degradê vinho do segmento cheio da barra de saldo (o degradê vai no próprio desenho, com id único, sem depender de um `<defs>` global), e a letra.
 * O degradê é medido no quadro de 24 do desenho (`userSpaceOnUse`), e não em cada traço: medido no traço, a reta horizontal ou vertical (que não tem altura ou largura) não seria desenhada.
 * `cheia`: na tela cheia do celular, a marca encolhe (o estilo está em `estilo.css`, na classe `marca-de-motorista`).
 */
export function MarcaDeMotorista({ linha, cheia, className }: { linha: { motorista: boolean; cnh: string[] | null }; cheia?: boolean; className?: string }) {
  const id = useId();
  const m = marcaDeMotorista(linha);
  if (!m) return null;
  return (
    <span data-marca-de-motorista data-icone={m.icone} data-cheia={cheia ? '' : undefined} role="img" aria-label={m.dica} title={m.dica} className={cn('marca-de-motorista', className)}>
      <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke={`url(#${id})`} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="24">
            <stop offset="0" style={{ stopColor: 'var(--motorista-topo)' }} />
            <stop offset="1" style={{ stopColor: 'var(--motorista-base)' }} />
          </linearGradient>
        </defs>
        {m.icone === 'carro' ? <Carro /> : <Bombeiro />}
      </svg>
      <b>{m.categoria}</b>
    </span>
  );
}
