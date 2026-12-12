import { useQueryClient } from '@tanstack/react-query';
import { mensagemDe } from '@/api/cliente';
import { consultaEu } from '@/api/eu';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Checkbox } from '@/componentes/ui/checkbox';
import { cn } from '@/lib/utils';
import { guardarNoAparelho, ligarSomEVibracao, sentir, somEVibracaoLigados, useSomEVibracaoLigado } from '@/lib/sensacao';

/**
 * A escolha "Som e vibração" (6.136, 6.102.9), a mesma nas Preferências e no rodapé da tela inicial: mudar numa muda na outra (as duas leem o aparelho, que a conta atualiza ao entrar). Desligada de
 * início; a escolha é da conta e vale em todo aparelho. Ao ligar, toca o encaixe, para a pessoa ouvir o que ligou. Se a gravação na conta é recusada (ou falta rede), a chave volta para onde
 * estava e o aviso de erro aparece.
 */
function useChaveSomEVibracao() {
  const ligado = useSomEVibracaoLigado();
  const avisar = useAviso();
  const queryClient = useQueryClient();
  const escolher = (v: boolean) => {
    const anterior = somEVibracaoLigados();
    const gravando = ligarSomEVibracao(v);
    // o som sai já, no gesto da pessoa: o navegador só libera o áudio dentro dele
    if (v) sentir('encaixe');
    gravando
      // a resposta guardada do `/api/eu` passa a dizer o que a conta tem agora (a próxima entrada na tela não desfaz a escolha)
      .then(() => queryClient.setQueryData(consultaEu.queryKey, (eu) => (eu ? { ...eu, somEVibracao: v } : eu)))
      .catch((e: unknown) => {
        guardarNoAparelho(anterior);
        avisar({ texto: mensagemDe(e), erro: true });
      });
  };
  return { ligado, escolher };
}

/** A chave das Preferências: a caixa de marcar e o rótulo. */
export function ChaveSomEVibracao() {
  const { ligado, escolher } = useChaveSomEVibracao();
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={ligado} onChange={(e) => escolher(e.target.checked)} />
      Som e vibração
    </label>
  );
}

/**
 * A chave do rodapé da tela inicial (6.102.9, `.f-chave` da proposta F): o interruptor (o trilho de 38 por 22 px e a bolinha, vinho e branca quando ligado), o rótulo e "ligados" ou "desligados".
 * Um botão `role="switch"`, com 44 px de altura; menos movimento tira só a transição do trilho e da bolinha.
 */
export function ChaveDoRodape() {
  const { ligado, escolher } = useChaveSomEVibracao();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label="Som e vibração"
      onClick={() => escolher(!ligado)}
      className="inline-flex min-h-11 items-center gap-2.5 rounded-xs text-apoio text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-limao"
    >
      <span aria-hidden className={cn('relative h-5.5 w-9.5 flex-none rounded-full ring-1 ring-linha ring-inset motion-safe:transition-colors motion-safe:duration-150', ligado ? 'bg-vinho' : 'bg-casco3')}>
        <i className={cn('absolute top-0.75 left-0.75 size-4 rounded-full motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.3,1.6,0.5,1)]', ligado ? 'translate-x-4 bg-white' : 'bg-apagado')} />
      </span>
      <span aria-hidden>Som e vibração</span>
      <span aria-hidden className={ligado ? 'text-ok' : 'text-apagado'}>{ligado ? 'ligados' : 'desligados'}</span>
    </button>
  );
}

/** "Som e vibração" nas Preferências: a chave e o que ela faz. */
export function SomEVibracao() {
  return (
    <div className="mt-4 max-w-xl rounded-xl border border-linha bg-superficie p-4">
      <h2 className="mb-3 font-cond text-lg font-semibold">Som e vibração</h2>
      <ChaveSomEVibracao />
      <p className="mt-2 text-xs text-apagado">Sons curtos ao soltar um militar na escala e ao abrir um serviço, e a vibração no celular.</p>
      <p className="mt-1 text-xs text-apagado">Vale em todos os aparelhos em que você entrar.</p>
    </div>
  );
}
