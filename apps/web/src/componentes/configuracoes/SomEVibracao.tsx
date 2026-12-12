import { useQueryClient } from '@tanstack/react-query';
import { mensagemDe } from '@/api/cliente';
import { consultaEu } from '@/api/eu';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Checkbox } from '@/componentes/ui/checkbox';
import { guardarNoAparelho, ligarSomEVibracao, sentir, somEVibracaoLigados, useSomEVibracaoLigado } from '@/lib/sensacao';

/**
 * A chave "Som e vibração" (6.136, 6.102.9), a mesma nas Preferências e no rodapé da tela inicial: mudar numa muda na outra. Desligada de início; a escolha é da conta e vale em todo aparelho.
 * Ao ligar, toca o encaixe, para a pessoa ouvir o que ligou. Se a gravação na conta é recusada (ou falta rede), a chave volta para onde estava e o aviso de erro aparece.
 */
export function ChaveSomEVibracao() {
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
  return (
    <label className="flex items-center gap-2 text-sm">
      <Checkbox checked={ligado} onChange={(e) => escolher(e.target.checked)} />
      Som e vibração
    </label>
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
