import { CalendarDays, CircleAlert, Copy, Plus } from 'lucide-react';
import { Button } from '@/componentes/ui/button';

/**
 * O mês sem cotas (6.297): quem grava tem as duas saídas, copiar as cotas do mês anterior ou começar do zero; quem só consulta lê quem as lança. `motivo` é a frase de quem não grava.
 */
export function SemCotas({ mes, mesAnterior, motivo, copiando, aoCopiar, aoAdicionar }: { mes: string; mesAnterior: string; motivo?: string; copiando: boolean; aoCopiar: () => void; aoAdicionar: () => void }) {
  return (
    <div data-vazio className="grid justify-items-center gap-2.5 rounded-superficie border border-dashed border-encaixe bg-superficie px-5 py-14 text-center">
      <CalendarDays aria-hidden className="size-8.5 text-apagado" />
      <h2 className="font-cond text-bloco font-semibold">{`Nenhuma cota em ${mes}`}</h2>
      <p className="max-w-[46ch] text-corpo text-apagado">{motivo ?? `Traga as cotas de ${mesAnterior} para conferir e ajustar, ou comece do zero.`}</p>
      {!motivo && (
        <div className="mt-1.5 flex flex-wrap justify-center gap-2">
          <Button type="button" disabled={copiando} onClick={aoCopiar}>
            <Copy aria-hidden />
            {`Copiar cotas de ${mesAnterior}`}
          </Button>
          <Button type="button" variant="secundario" onClick={aoAdicionar}>
            <Plus aria-hidden />
            Adicionar cota
          </Button>
        </div>
      )}
    </div>
  );
}

/** A carga que falhou (6.297): o que houve, com a frase do servidor, e "Tentar de novo". */
export function FalhaDeCarga({ mes, frase, buscando, aoTentar }: { mes: string; frase: string; buscando: boolean; aoTentar: () => void }) {
  return (
    <div role="alert" className="grid justify-items-center gap-2.5 rounded-superficie border border-alerta-fundo bg-superficie px-5 py-14 text-center">
      <CircleAlert aria-hidden className="size-8.5 text-alerta" />
      <h2 className="font-cond text-bloco font-semibold">{`Não deu para carregar as cotas de ${mes}`}</h2>
      <p className="max-w-[46ch] text-corpo text-apagado">{frase}</p>
      <Button type="button" variant="secundario" disabled={buscando} onClick={aoTentar}>Tentar de novo</Button>
    </div>
  );
}
