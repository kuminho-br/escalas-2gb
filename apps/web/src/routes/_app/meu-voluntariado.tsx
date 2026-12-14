import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Mes, nomeDoMes } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaMeuVoluntariado, salvarMeuVoluntariado } from '@/api/meu-voluntariado';
import { ProvedorDePendencias } from '@/componentes/AlteracoesPendentes';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Label } from '@/componentes/ui/label';
import { CalendarioDoVoluntariado } from '@/componentes/voluntariado/CalendarioDoVoluntariado';
import { guiaJaFechado, lembrarGuiaFechado } from '@/componentes/voluntariado/GuiaComoMarcar';
import { hoje, mesAtual } from '@/lib/meses';
import { fimDoMesSeguinte } from '@/lib/voluntariado';

export const Route = createFileRoute('/_app/meu-voluntariado')({
  validateSearch: (s: Record<string, unknown>): { mes?: string } => ({ mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined }),
  component: MeuVoluntariadoDaConta,
});

const AVISO_PJES = 'Você não tem o atributo de voluntário PJES: o que marcar vale para diárias. Para os serviços do tipo PJES, fale com quem cuida do seu cadastro.';

/** A frase do alto enquanto o mês se edita: de hoje até o fim do mês seguinte. */
function fraseDaJanela(): string {
  const de = hoje();
  const ate = fimDoMesSeguinte(de);
  return `Dá para mudar de hoje, ${de.slice(8)}/${de.slice(5, 7)}, até ${Number(ate.slice(8))} de ${nomeDoMes(ate.slice(0, 7))}. Dia que passou não muda.`;
}

/** O militar marca o próprio voluntariado: o mesmo calendário do escalante, sobre o mês da própria conta. Abre no mês de hoje. */
function MeuVoluntariadoDaConta() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const mes = busca.mes ?? mesAtual();
  const dados = useQuery(consultaMeuVoluntariado(mes));
  const [salvo, setSalvo] = useState<string | null>(null);
  const [guiaAberto, setGuiaAberto] = useState(() => !guiaJaFechado());

  return (
    <ProvedorDePendencias>
      <Moldura titulo="Meu voluntariado">
        <div className="grid gap-1.5">
          <Label htmlFor="mv-mes">Mês</Label>
          <CampoDeMes
            id="mv-mes"
            valor={mes}
            aoMudar={(m) => {
              setSalvo(null);
              void navigate({ search: { mes: m } });
            }}
          />
        </div>
        {dados.isPending && <Espera />}
        {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
        {dados.data && (
          <div className="grid gap-3">
            <p className="max-w-xl text-sm text-apagado">{dados.data.editavel ? `Marque os dias e horários em que você aceita tirar serviço extra. ${fraseDaJanela()}` : dados.data.motivo}</p>
            <CalendarioDoVoluntariado
              key={mes}
              proprio
              militar={{ posto: eu.militar.postoGrad, nomeGuerra: eu.militar.nomeGuerra, equipe: null, jornada: 'pronto', voluntarioPjes: dados.data.voluntarioPjes }}
              avisoDoCabecalho={
                <>
                  <span>{`${dados.data.lotacao}.`}</span>
                  {!dados.data.voluntarioPjes && <span>{` ${AVISO_PJES}`}</span>}
                </>
              }
              mes={mes}
              dados={dados.data}
              guiaAberto={guiaAberto}
              aoAbrirGuia={() => setGuiaAberto(true)}
              aoFecharGuia={() => {
                setGuiaAberto(false);
                lembrarGuiaFechado();
              }}
              aoSalvar={async (dias, soltarPendencia) => {
                setSalvo(null);
                await salvarMeuVoluntariado(queryClient, mes, dias);
                soltarPendencia();
                setSalvo(`Voluntariado de ${nomeDoMes(mes)} salvo: ${dias.length} ${dias.length === 1 ? 'dia mudado' : 'dias mudados'}.`);
              }}
            />
            {salvo && <p role="status" className="text-sm text-apagado">{salvo}</p>}
          </div>
        )}
      </Moldura>
    </ProvedorDePendencias>
  );
}
