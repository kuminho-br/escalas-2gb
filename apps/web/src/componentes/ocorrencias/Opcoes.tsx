// A escolha de um entre poucos, em botões lado a lado (6.210.2). Por baixo são botões de rádio de verdade: o teclado e o leitor de tela são os do navegador.
import { useId, type ReactNode } from 'react';

export function Opcoes({ legenda, opcoes, valor, aoEscolher, children }: {
  legenda: ReactNode;
  opcoes: { valor: string; rotulo: string }[];
  valor: string;
  aoEscolher: (valor: string) => void;
  children?: ReactNode;
}) {
  const nome = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-corpo font-medium">{legenda}</legend>
      <div className="flex flex-wrap gap-1.5">
        {opcoes.map((o) => (
          <label key={o.valor} className="relative">
            <input type="radio" name={nome} value={o.valor} checked={valor === o.valor} onChange={() => aoEscolher(o.valor)} className="peer sr-only" />
            <span className="flex min-h-(--altura-controle) cursor-pointer items-center rounded-controle border border-encaixe bg-superficie px-3 hover:border-tinta peer-checked:border-tinta peer-checked:bg-tinta peer-checked:font-semibold peer-checked:text-superficie peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tinta">
              {o.rotulo}
            </span>
          </label>
        ))}
      </div>
      {children}
    </fieldset>
  );
}

export const SIM_NAO = [
  { valor: 'nao', rotulo: 'Não' },
  { valor: 'sim', rotulo: 'Sim' },
];

/** Um campo com o rótulo em cima e, se houver, a ajuda embaixo. */
export function CampoDoFormulario({ rotulo, para, ajuda, children }: { rotulo: string; para: string; ajuda?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor={para} className="text-corpo font-medium">
        {rotulo}
      </label>
      {children}
      {ajuda && <p className="text-apoio text-apagado">{ajuda}</p>}
    </div>
  );
}
