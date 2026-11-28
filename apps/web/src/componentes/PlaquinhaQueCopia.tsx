import { Check, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

type Estado = 'parado' | 'copiado' | 'falhou';

/**
 * Uma plaquinha de dado que copia o texto ao ser clicada (6.78): o mesmo visual da `EtiquetaDeDado` neutra, mas é um botão. `rotulo` diz o que é o dado ("matrícula", "telefone",
 * "e-mail") e compõe o nome acessível, "Copiar {rotulo} {texto}". Copiou: mostra "Copiado" por 1,5 s; o navegador recusou: "Não foi possível copiar." pelo mesmo tempo, sem quebrar nada.
 * O texto que muda fica numa região `aria-live`, para o leitor de tela anunciar. Fora de um link: um botão dentro de um link não é permitido.
 */
export function PlaquinhaQueCopia({ icone: Icone, rotulo, children }: { icone: LucideIcon; rotulo: string; children: string }) {
  const [estado, setEstado] = useState<Estado>('parado');
  const relogio = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(relogio.current), []);
  async function copiar() {
    let novo: Estado = 'copiado';
    try {
      await navigator.clipboard.writeText(children);
    } catch {
      // sem permissão, sem `clipboard` (página sem https) ou recusado: a plaquinha só diz que não deu
      novo = 'falhou';
    }
    setEstado(novo);
    clearTimeout(relogio.current);
    relogio.current = setTimeout(() => setEstado('parado'), 1500);
  }
  const parado = estado === 'parado';
  return (
    <span aria-live="polite" className="inline-flex max-w-full min-w-0">
      <button
        type="button"
        onClick={() => void copiar()}
        // parado, o nome é "Copiar matrícula 100123-4"; com o aviso na plaquinha, o nome é o próprio aviso (é o que o leitor de tela anuncia)
        aria-label={parado ? `Copiar ${rotulo} ${children}` : undefined}
        title={parado ? `Copiar ${rotulo}: ${children}` : undefined}
        className={cn(
          'inline-flex h-6 max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-apoio leading-none font-medium transition-colors',
          estado === 'falhou' ? 'border-pendencia/40 bg-pendencia-fundo text-pendencia' : 'border-linha bg-passa text-tinta hover:border-tinta',
        )}
      >
        {estado === 'copiado' ? <Check aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} /> : <Icone aria-hidden className="size-3.5 shrink-0" strokeWidth={1.75} />}
        <span className="truncate">{estado === 'copiado' ? 'Copiado' : estado === 'falhou' ? 'Não foi possível copiar.' : children}</span>
      </button>
    </span>
  );
}
