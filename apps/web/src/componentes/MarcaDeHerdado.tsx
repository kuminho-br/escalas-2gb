import { CornerDownRight } from 'lucide-react';

/** A marca do cadastro que vem de uma unidade de cima (6.98.5), com o mesmo desenho da marca das equipes. */
export function MarcaDeHerdado({ sigla }: { sigla: string }) {
  return (
    <span className="rounded bg-passa px-1.5 text-apoio text-apagado">
      <span aria-hidden>{`de ${sigla}`}</span>
      <span className="sr-only">{`cadastrado em ${sigla}; só a unidade dona muda`}</span>
    </span>
  );
}

/** O aviso no alto da ficha herdada (6.98.5): diz de quem é o cadastro. Na ficha própria (sem sigla), não mostra nada. */
export function AvisoDeHerdado({ sigla }: { sigla: string | null | undefined }) {
  if (!sigla) return null;
  return (
    <p role="status" className="mt-2 flex items-center gap-2 rounded-md bg-passa px-3 py-2 text-corpo text-tinta">
      <CornerDownRight aria-hidden className="size-4 shrink-0 text-apagado" />
      {`Cadastrado em ${sigla}. Só quem cuida de ${sigla} muda.`}
    </p>
  );
}

const CHIP = 'rounded bg-passa px-1.5 text-apoio text-apagado';

/** As marcas de um cadastro nas listas: de quem vem, de quem é a adaptação (6.98.6) e se a trava de cima o deixa guardado. */
export function MarcasDoCadastro({ item }: { item: { herdadoDe?: string | null; adaptacao?: { de: string } | null; guardadoPor?: string | null; mudouEmCima?: boolean } }) {
  return (
    <>
      {item.herdadoDe && <MarcaDeHerdado sigla={item.herdadoDe} />}
      {item.adaptacao && <span className={CHIP}>{`adaptado de ${item.adaptacao.de}`}</span>}
      {item.mudouEmCima && <span className="rounded bg-pendencia-fundo px-1.5 text-apoio text-pendencia">mudou em cima</span>}
      {item.guardadoPor && (
        <span className="rounded bg-pendencia-fundo px-1.5 text-apoio text-pendencia">
          <span aria-hidden>guardado</span>
          <span className="sr-only">{`guardado: ${item.guardadoPor} travou o cadastro; enquanto a trava estiver, este não vale`}</span>
        </span>
      )}
    </>
  );
}
