import { createFileRoute } from '@tanstack/react-router';
import { AvisoDeTrava } from '@/componentes/AvisoDeTrava';
import { AcoesDosModelos, ListaDeModelos } from '@/componentes/guarnicoes/ListaDeModelos';
import { Moldura } from '@/componentes/Moldura';

// 6.291 (item 252): a lista dos modelos de guarnição voltou ao menu lateral da Confecção, como cadastro (entre Turnos e Escalas); a ficha é /guarnicoes/:id.
export const Route = createFileRoute('/_app/guarnicoes/')({
  component: ModelosDeGuarnicao,
});

function ModelosDeGuarnicao() {
  const { eu } = Route.useRouteContext();
  return (
    <Moldura titulo="Modelos de guarnição" aviso={<AvisoDeTrava assunto="guarnicoes" unidadeId={eu.unidade.id} />} acaoPrincipal={<AcoesDosModelos unidadeId={eu.unidade.id} />}>
      <div className="flex max-w-xl flex-col overflow-hidden rounded-xl border border-linha bg-superficie">
        <ListaDeModelos unidadeId={eu.unidade.id} />
      </div>
    </Moldura>
  );
}
