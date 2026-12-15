import { useQueryClient } from '@tanstack/react-query';
import type { Tema } from 'contratos';
import { Check } from 'lucide-react';
import { useId, useRef } from 'react';
import { mensagemDe, pedir } from '@/api/cliente';
import { consultaEu } from '@/api/eu';
import { useAviso } from '@/componentes/resposta/useAviso';
import { aplicarTema, useTemaDaConta } from '@/lib/tema-da-inicial';

// o "claro" (a tela inicial clara) entra quando estiver pronto
const TEMAS: { valor: Tema; nome: string; descricao: string }[] = [
  { valor: 'padrao', nome: 'Padrão', descricao: 'Início escuro, outras telas claras. Como hoje.' },
  { valor: 'escuro', nome: 'Escuro', descricao: 'Tudo escuro, os módulos também.' },
];

/** O desenho do que muda: o quadro de cima é a tela inicial e o de baixo são as outras telas. As cores são fixas: ele mostra o tema da opção, e não o que está valendo. */
function Miniatura({ tema }: { tema: Tema }) {
  return (
    <span aria-hidden className="mini-do-tema">
      <i className="inicial escura"><u /><u /><u /></i>
      <i className={tema === 'escuro' ? 'interna escura' : 'interna clara'}><u /><u /></i>
    </span>
  );
}

/** "Tema" nas Preferências (6.208, item 195): a escolha é da conta, muda na hora, sem botão de salvar; se a gravação falhar, a tela volta ao tema anterior e avisa. */
export function TemaDaConta() {
  const escolhido = useTemaDaConta();
  const marcado: Tema = escolhido === 'escuro' ? 'escuro' : 'padrao';
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const id = useId();
  const ultimo = useRef(0);
  // uma gravação por vez, na ordem dos cliques: uma resposta atrasada não devolve a conta a uma escolha antiga
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const naConta = useRef<Tema | null>(null);

  /** A tela e a resposta guardada do `/api/eu` andam juntas: a próxima entrada numa tela não desfaz a escolha. */
  const mostrar = (tema: Tema) => {
    aplicarTema(tema);
    queryClient.setQueryData(consultaEu.queryKey, (eu) => (eu ? { ...eu, tema } : eu));
  };

  const escolher = (tema: Tema) => {
    const pedido = (ultimo.current += 1);
    naConta.current ??= queryClient.getQueryData(consultaEu.queryKey)?.tema ?? 'padrao';
    mostrar(tema);
    fila.current = fila.current
      .then(() => pedir<void>('PUT', '/api/eu/preferencias', { tema }))
      .then(() => {
        naConta.current = tema;
      })
      .catch((e: unknown) => {
        // volta ao que a conta tem, a não ser que a pessoa já tenha escolhido outra vez
        if (pedido === ultimo.current) mostrar(naConta.current!);
        avisar({ texto: mensagemDe(e), erro: true });
      });
  };

  return (
    <div className="mb-4 max-w-xl rounded-xl border border-linha bg-superficie p-4">
      <h2 id={id} className="mb-3 font-cond text-lg font-semibold">Tema</h2>
      <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-[repeat(auto-fit,minmax(14rem,1fr))] gap-2.5">
        {TEMAS.map((t) => (
          <label
            key={t.valor}
            className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-superficie border border-encaixe bg-superficie px-3 py-2.5 transition-colors hover:border-tinta hover:bg-passa has-checked:border-tinta has-checked:shadow-[inset_0_0_0_1.5px_var(--color-tinta)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input type="radio" name="tema" className="peer sr-only" aria-label={t.nome} aria-describedby={`${id}-${t.valor}`} checked={marcado === t.valor} onChange={() => escolher(t.valor)} />
            <Miniatura tema={t.valor} />
            <span className="grid min-w-0 gap-0.5">
              <b aria-hidden className="flex items-center gap-2 font-cond text-nome leading-5.5 font-semibold">
                {t.nome}
                {marcado === t.valor && (
                  <span className="grid size-4 place-items-center rounded-full bg-tinta text-superficie">
                    <Check className="size-3" strokeWidth={3.4} />
                  </span>
                )}
              </b>
              <small id={`${id}-${t.valor}`} className="text-apoio leading-4.5 text-apagado">{t.descricao}</small>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-apoio text-apagado">PDF e impressão saem sempre claros. As telas de Destaques são sempre escuras. O tema claro para a tela inicial chega depois.</p>
    </div>
  );
}
