import type { CotaRestante } from 'contratos';
import { estiloDaCor } from '@/lib/cores';
import { cn } from '@/lib/utils';

/** "JES: restam 26 de 40"; passando da cota, "JES: 2 acima da cota de 40". */
export function textoDaCota(c: CotaRestante): string {
  const resta = c.quantidade - c.usadas;
  return resta >= 0 ? `${c.servico}: restam ${resta} de ${c.quantidade}` : `${c.servico}: ${-resta} acima da cota de ${c.quantidade}`;
}

/**
 * As cotas do mês que ainda sobram, por serviço (a barreira de suporte do chefe). Sem cotas, nada aparece. Desde a 6.287 (item 248) cada cota é uma etiqueta do tamanho das outras do sistema (a altura
 * de `min-h-6`, o raio de `rounded-sm` do selo do serviço da placa), com o mesmo vão nos dois eixos; a cor e o texto de contraste seguem o cadastro (`estiloDaCor`). A cota estourada leva o anel de aviso,
 * com uma folga entre ele e a etiqueta.
 */
export function CotasRestantes({ cotas }: { cotas: CotaRestante[] }) {
  if (cotas.length === 0) return null;
  return (
    <ul aria-label="Cotas restantes" className="flex flex-wrap items-center gap-2 text-sm">
      {cotas.map((c) => (
        <li key={c.servicoId} className={cn('inline-flex min-h-6 items-center rounded-sm px-2 leading-none font-medium', c.usadas > c.quantidade && 'ring-2 ring-pendencia ring-offset-1 ring-offset-fundo')} style={estiloDaCor(c.cor)}>
          {textoDaCota(c)}
        </li>
      ))}
    </ul>
  );
}
