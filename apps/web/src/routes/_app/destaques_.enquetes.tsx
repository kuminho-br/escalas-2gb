import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { ehAdministrador } from '@/api/eu';
import { CadastroDeEnquete } from '@/componentes/enquete/CadastroDeEnquete';
import { Moldura } from '@/componentes/Moldura';
import { PainelComMenu } from '@/componentes/PainelComMenu';
import { TabsContent } from '@/componentes/ui/tabs';
import { ABAS_GERAIS, BLOCO_DO_SISTEMA, secoesDasConfiguracoes } from '@/lib/configuracoes';

/** O cadastro das enquetes (6.122): uma seção das configurações gerais, só do administrador, com o endereço próprio. */
export const Route = createFileRoute('/_app/destaques_/enquetes')({
  beforeLoad: ({ context }) => {
    if (!ehAdministrador(context.eu)) throw redirect({ to: '/', search: { aviso: 'outro-papel' } });
  },
  component: Enquetes,
});

function Enquetes() {
  const { eu } = Route.useRouteContext();
  const navigate = useNavigate();
  return (
    <Moldura titulo="Configurações">
      {/* as Enquetes saíram do menu das Configurações (6.183), mas esta página mostra a seção marcada: sem a opção, a lista do celular mostraria outra seção como escolhida */}
      <PainelComMenu secoes={[...secoesDasConfiguracoes(eu), { valor: 'enquetes', nome: 'Enquetes', bloco: BLOCO_DO_SISTEMA }]} valor="enquetes" rotulo="Seção das configurações" aoEscolher={(v) => { if (v !== 'enquetes') void navigate({ to: '/configuracoes', search: { aba: ABAS_GERAIS.find((a) => a === v) } }); }}>
        <TabsContent value="enquetes">
          <CadastroDeEnquete eu={eu} />
        </TabsContent>
      </PainelComMenu>
    </Moldura>
  );
}
