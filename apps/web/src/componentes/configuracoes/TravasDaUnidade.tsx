import { GRUPO_DO_ASSUNTO, NOME_DO_ASSUNTO_DA_CONFIGURACAO, type AssuntoDaConfiguracao, type TravaDoAssunto } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { useMudarTrava, useTravas } from '@/api/travas';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Espera } from '@/componentes/resposta/Espera';

const BLOCOS: { titulo: string; grupos: ('A' | 'C_desce' | 'C_nao_desce')[] }[] = [
  { titulo: 'Desce para as unidades de baixo', grupos: ['A', 'C_desce'] },
  { titulo: 'Cada unidade lança o seu', grupos: ['C_nao_desce'] },
];

/**
 * A aba Travas das Configurações (6.98.2): para cada assunto da configuração, o interruptor "Travar para as unidades de baixo". Travado, o assunto não muda embaixo. Quem pode travar vem da
 * API (`podeTravar`); o assunto já travado de cima mostra por quem, com o interruptor desligado e parado.
 */
export function TravasDaUnidade({ unidadeId }: { unidadeId: string }) {
  const travas = useTravas(unidadeId);
  const { travar, destravar } = useMudarTrava(unidadeId);
  const [erro, setErro] = useState<string | null>(null);

  async function mudar(t: TravaDoAssunto, ligar: boolean) {
    setErro(null);
    try {
      await (ligar ? travar : destravar).mutateAsync(t.assunto);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  if (travas.isPending) return <Espera className="py-6" />;
  if (travas.error) return <p role="alert" className="py-6 text-alerta">{mensagemDe(travas.error)}</p>;
  const doAssunto = (a: AssuntoDaConfiguracao) => travas.data.find((t) => t.assunto === a)!;
  return (
    <div className="grid max-w-2xl gap-4">
      <p className="text-corpo text-apagado">A trava impede as unidades de baixo de mudar o assunto. O que é do mês (Grade, escalas lançadas, efetivo) nunca trava.</p>
      {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
      {BLOCOS.map(({ titulo, grupos }) => (
        <section key={titulo} aria-label={titulo} className="rounded-xl border border-linha bg-superficie">
          <h3 className="border-b border-linha px-4 py-2.5 font-cond text-lg font-semibold">{titulo}</h3>
          <ul className="divide-y divide-linha">
            {(Object.keys(NOME_DO_ASSUNTO_DA_CONFIGURACAO) as AssuntoDaConfiguracao[]).filter((a) => grupos.includes(GRUPO_DO_ASSUNTO[a])).map((a) => {
              const t = doAssunto(a);
              const deCima = t.travadoPor;
              return (
                <li key={a} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                  <span className="font-medium">{NOME_DO_ASSUNTO_DA_CONFIGURACAO[a]}</span>
                  {deCima && <span className="rounded bg-pendencia-fundo px-1.5 text-apoio text-pendencia">{`Travado por ${deCima.rotulo}`}</span>}
                  <label className="ml-auto flex items-center gap-2 text-corpo">
                    <Checkbox
                      aria-label={`Travar ${NOME_DO_ASSUNTO_DA_CONFIGURACAO[a]} para as unidades de baixo`}
                      checked={t.travaPropria}
                      disabled={!t.podeTravar || deCima !== null || travar.isPending || destravar.isPending}
                      onChange={(e) => void mudar(t, e.target.checked)}
                    />
                    Travar para as unidades de baixo
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
