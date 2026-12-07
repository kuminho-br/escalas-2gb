import type { FichaMilitar } from 'contratos';
import { useState } from 'react';

/** Cadastro incompleto, em âmbar (vermelho fica para erro); com muitos repetidos, "Ver quais" mostra os nomes. */
export function AvisoDeCadastro({ ficha }: { ficha: FichaMilitar }) {
  const [aberto, setAberto] = useState(false);
  const muitos = ficha.antiguidadeRepetidaCom.length > 3;
  return (
    <div className="mt-2 rounded-md bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">
      <p>
        Cadastro incompleto: {ficha.pendencias.join('; ')}.
        {muitos && (
          <>
            {' '}
            <button type="button" aria-expanded={aberto} onClick={() => setAberto(!aberto)} className="font-medium underline underline-offset-2">
              Ver quais
            </button>
          </>
        )}
      </p>
      {muitos && aberto && <p className="mt-1">{ficha.antiguidadeRepetidaCom.join(', ')}.</p>}
    </div>
  );
}
