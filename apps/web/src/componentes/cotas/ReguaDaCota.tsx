import type { Cota } from 'contratos';
import { corLegivel } from '@/lib/cores';
import { medidasDaRegua, textosDaRegua } from '@/lib/regua-da-cota';
import { cn } from '@/lib/utils';

/**
 * A régua da cota (6.297): uma barra lê a cota inteira. O comprimento é o disponível no mês; no fim, listrada, a sobra do mês anterior; o cheio, na cor do serviço, são os escalados; o fio
 * tracejado embaixo são as metas dos dias. Ao lado, em palavras, o mesmo ("26 de 156 escalados", a origem e as metas). A barra é uma imagem para o leitor de tela, com o texto inteiro no
 * rótulo: o texto escrito fica escondido dele, para não ser lido duas vezes. A cor é a do serviço ajustada para contraste, a mesma das células da Grade (6.227).
 * `semTexto`: o detalhe da cota repete os números por conta própria.
 */
export function ReguaDaCota({ cota, grande = false, semTexto = false }: { cota: Cota; grande?: boolean; semTexto?: boolean }) {
  const m = medidasDaRegua(cota);
  const t = textosDaRegua(m);
  const passou = m.escalados > m.disponivel;
  const vazia = m.disponivel === 0;
  const cor = corLegivel(cota.cor).fundo;
  const pct = (v: number) => (m.disponivel > 0 ? Math.min(100, (v / m.disponivel) * 100) : 0);
  const rotulo = [t.escalados, t.origem, t.metas].filter(Boolean).join(', ') + (passou ? ', passou da cota' : '');
  const inicio = /^(\d+)(.*)$/s.exec(t.escalados);
  return (
    <div className="grid">
      <div role="img" aria-label={rotulo} className={cn('relative mt-1 mb-2 rounded-full', grande ? 'h-5' : 'h-3')}>
        <span
          className="absolute inset-0 rounded-full bg-linha"
          style={vazia ? { backgroundImage: 'repeating-linear-gradient(135deg, var(--color-linha) 0 4px, var(--color-passa) 4px 8px)' } : undefined}
        />
        {!vazia && m.sobra > 0 && (
          <span
            data-regua-sobra
            className="absolute top-0 bottom-0 rounded-r-full"
            style={{
              left: `${pct(m.doMes)}%`,
              width: `${pct(m.sobra)}%`,
              backgroundImage: `repeating-linear-gradient(135deg, color-mix(in srgb, ${cor} 38%, var(--color-superficie)) 0 4px, var(--color-linha) 4px 8px)`,
            }}
          />
        )}
        {!vazia && (
          <span
            data-regua-cheio
            className={cn('absolute top-0 bottom-0 left-0', pct(m.escalados) >= 100 ? 'rounded-full' : 'rounded-l-full', passou && 'bg-alerta')}
            style={{ width: `${pct(m.escalados)}%`, backgroundColor: passou ? undefined : cor }}
          />
        )}
        {!vazia && m.diasComMeta > 0 && (
          <span
            data-regua-metas
            className={cn('absolute left-0 rounded-full opacity-60', grande ? '-bottom-2 h-1' : '-bottom-1.5 h-0.5')}
            style={{ width: `${pct(m.somaDasMetas)}%`, backgroundImage: 'repeating-linear-gradient(90deg, var(--color-tinta) 0 7px, transparent 7px 10px)' }}
          />
        )}
      </div>
      {!semTexto && (
        <p data-regua-texto aria-hidden className={cn('flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-apoio', passou ? 'text-alerta' : 'text-apagado')}>
          <span>
            {inicio ? <b className={cn('font-cond text-nome font-semibold', passou ? 'text-alerta' : 'text-tinta')}>{inicio[1]}</b> : null}
            {inicio ? inicio[2] : t.escalados}
          </span>
          {t.origem && <span className="text-tinta">{t.origem}</span>}
          {t.metas && <span className="ml-auto">{t.metas}</span>}
        </p>
      )}
    </div>
  );
}
