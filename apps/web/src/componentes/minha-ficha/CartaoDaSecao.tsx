import { Lock, Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';

/**
 * O quadro de uma seção da Minha ficha (mockup aprovado, 6.127): o título à esquerda e, à direita, o que a seção permite (`lateral`: "Editar", "Só consulta" ou "Editando"). A seção só para consulta tem o fundo mais claro;
 * a seção aberta para edição ganha o contorno escuro e o fio vinho à esquerda. `compacto` é para a seção curta (a Senha).
 */
export function CartaoDaSecao({ titulo, lateral, consulta = false, editando = false, compacto = false, children }: { titulo: string; lateral?: ReactNode; consulta?: boolean; editando?: boolean; compacto?: boolean; children?: ReactNode }) {
  return (
    <section
      aria-label={titulo}
      data-secao-editando={editando ? '' : undefined}
      className={cn('grid min-w-0 gap-3 rounded-superficie border border-linha bg-superficie px-4.5 pt-4 pb-4.5', consulta && 'bg-fechada', editando && 'border-tinta shadow-secao-aberta', compacto && 'py-3')}
    >
      <header className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="mr-auto font-cond text-bloco font-semibold">{titulo}</h3>
        {lateral}
      </header>
      {children}
    </section>
  );
}

/** "Só consulta": a marca da seção que a pessoa não pede (a unidade não liberou) ou que vem de outro lugar. `texto` troca a frase. */
export function SoConsulta({ texto = 'Só consulta' }: { texto?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-apoio text-apagado">
      <Lock aria-hidden className="size-3.5" strokeWidth={2} />
      {texto}
    </span>
  );
}

/** "Editando": a marca da seção aberta para edição. */
export function MarcaEditando() {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-controle bg-tinta px-2 text-apoio leading-none font-medium text-superficie">
      <Pencil aria-hidden className="size-3.25" strokeWidth={2} />
      Editando
    </span>
  );
}

/** O botão "Editar" de uma seção: fica apagado enquanto outra seção está aberta (só uma por vez). */
export function BotaoEditar({ secao, bloqueado, aoClicar, descritoPor }: { secao: string; bloqueado: boolean; aoClicar: () => void; descritoPor?: string }) {
  return (
    <Button
      type="button"
      variant="secundario"
      size="sm"
      data-editar={secao}
      disabled={bloqueado}
      title={bloqueado ? 'Termine a seção que está editando' : undefined}
      aria-describedby={descritoPor}
      onClick={aoClicar}
      className="px-2.5 text-apoio"
    >
      <Pencil aria-hidden className="size-3.5" strokeWidth={2} />
      Editar
    </Button>
  );
}
