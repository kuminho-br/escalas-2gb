import { pedeMenosMovimento } from '@/lib/transicao-login/regra';

/**
 * O sumário da ficha (mockup aprovado, 6.130, opção 1B): em tela larga (900 px ou mais de largura da ficha), uma coluna fixa à esquerda com um fio em cada seção; abaixo disso, uma fileira de etiquetas que rola no próprio lugar.
 * Cada item leva à seção (`pf-sec-<id>`); `contagem` é o número que acompanha o item (as notas abertas).
 */
export function SumarioDaFicha({ itens }: { itens: { id: string; nome: string; contagem?: number }[] }) {
  const ir = (id: string) => {
    const el = document.getElementById(`pf-sec-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: 'start', behavior: pedeMenosMovimento() ? 'auto' : 'smooth' });
  };
  return (
    <nav aria-label="Seções da ficha" className="grid min-w-0 content-start gap-1.5 @min-[900px]:sticky @min-[900px]:top-3">
      <p className="text-apoio font-semibold text-apagado">Nesta ficha</p>
      <ul className="flex gap-1.5 overflow-x-auto pb-1 @min-[900px]:grid @min-[900px]:gap-0.5 @min-[900px]:overflow-visible @min-[900px]:pb-0">
        {itens.map((i) => (
          <li key={i.id}>
            <a
              href={`#pf-sec-${i.id}`}
              onClick={(e) => { e.preventDefault(); ir(i.id); }}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-linha bg-superficie px-2.5 text-apoio leading-none font-medium whitespace-nowrap text-tinta hover:border-tinta @min-[900px]:flex @min-[900px]:min-h-8.5 @min-[900px]:rounded-none @min-[900px]:border-0 @min-[900px]:border-l-2 @min-[900px]:border-l-linha @min-[900px]:bg-transparent @min-[900px]:text-corpo @min-[900px]:hover:border-l-tinta @min-[900px]:hover:bg-passa"
            >
              {i.nome}
              {i.contagem ? <span className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-tinta px-1.5 text-apoio leading-none font-semibold text-superficie">{i.contagem}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
