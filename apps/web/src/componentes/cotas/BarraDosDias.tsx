import { Button } from '@/componentes/ui/button';

/**
 * A barra "Salvar os dias" (6.297), presa ao pé do detalhe da cota: só aparece com mudanças nos dias. Diz quantas são e oferece "Descartar" e "Salvar os dias". O erro ao gravar aparece
 * aqui, e o rascunho fica.
 */
export function BarraDosDias({ mudancas, servico, aoDescartar, aoSalvar, salvando, erro }: { mudancas: number; servico: string; aoDescartar: () => void; aoSalvar: () => void; salvando: boolean; erro: string | null }) {
  if (mudancas === 0) return null;
  return (
    <div role="status" aria-label="Mudanças nos dias" className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-b-superficie border-t border-linha bg-superficie px-4 py-3 shadow-por-cima">
      <span className="mr-auto text-corpo">
        <b className="font-semibold">{`${mudancas} ${mudancas === 1 ? 'mudança' : 'mudanças'}`}</b>
        {` nos dias de ${servico}`}
      </span>
      {erro && <p role="alert" className="basis-full text-apoio text-alerta">{erro}</p>}
      <Button type="button" variant="discreto" disabled={salvando} onClick={aoDescartar}>Descartar</Button>
      <Button type="button" disabled={salvando} onClick={aoSalvar}>Salvar os dias</Button>
    </div>
  );
}
