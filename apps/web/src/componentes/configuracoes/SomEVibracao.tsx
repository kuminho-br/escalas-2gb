import { useState } from 'react';
import { Checkbox } from '@/componentes/ui/checkbox';
import { ligarSomEVibracao, sentir, somEVibracaoLigados } from '@/lib/sensacao';

/** "Som e vibração" (6.136): desligado de início, vale para o aparelho. Ao ligar, toca o encaixe, para a pessoa ouvir o que ligou. */
export function SomEVibracao() {
  const [ligado, setLigado] = useState(somEVibracaoLigados);
  const escolher = (v: boolean) => {
    setLigado(v);
    ligarSomEVibracao(v);
    if (v) sentir('encaixe');
  };
  return (
    <div className="mt-4 max-w-xl rounded-xl border border-linha bg-superficie p-4">
      <h2 className="mb-3 font-cond text-lg font-semibold">Som e vibração</h2>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={ligado} onChange={(e) => escolher(e.target.checked)} />
        Som e vibração
      </label>
      <p className="mt-2 text-xs text-apagado">Sons curtos ao soltar um militar na escala e ao abrir um serviço, e a vibração no celular.</p>
      <p className="mt-1 text-xs text-apagado">Vale para este aparelho.</p>
    </div>
  );
}
