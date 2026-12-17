import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Mes, nomeDoMes, somarMeses, type VoluntariadoDoMilitar } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import type { EuDaApi } from '@/api/eu';
import { consultaMeuVoluntariado, salvarMeuVoluntariado } from '@/api/meu-voluntariado';
import { alterarVoluntariado, consultaVoluntariadoDoMilitar } from '@/api/voluntariado';
import { ProvedorDePendencias } from '@/componentes/AlteracoesPendentes';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Label } from '@/componentes/ui/label';
import { CalendarioDoVoluntariado } from '@/componentes/voluntariado/CalendarioDoVoluntariado';
import { guiaJaFechado, lembrarGuiaFechado } from '@/componentes/voluntariado/GuiaComoMarcar';
import { RegistroDeCorrecoes } from '@/componentes/voluntariado/RegistroDeCorrecoes';
import { VerVoluntariadoDe } from '@/componentes/voluntariado/VerVoluntariadoDe';
import { hoje, mesAtual } from '@/lib/meses';
import { useEhCelular } from '@/lib/useEhCelular';
import { fimDoMesSeguinte } from '@/lib/voluntariado';

export const Route = createFileRoute('/_app/meu-voluntariado')({
  validateSearch: (s: Record<string, unknown>): { mes?: string; de?: string } => ({
    mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined,
    // o militar do "Ver o voluntariado de"; sem ele, o próprio
    de: typeof s.de === 'string' && s.de ? s.de : undefined,
  }),
  component: MeuVoluntariadoDaConta,
});

const AVISO_PJES = 'Você não tem o atributo de voluntário PJES: o que marcar vale para diárias. Para os serviços do tipo PJES, fale com quem cuida do seu cadastro.';

/** A frase do alto enquanto o mês se edita: de hoje até o fim do mês seguinte. */
function fraseDaJanela(): string {
  const de = hoje();
  const ate = fimDoMesSeguinte(de);
  return `Dá para mudar de hoje, ${de.slice(8)}/${de.slice(5, 7)}, até ${Number(ate.slice(8))} de ${nomeDoMes(ate.slice(0, 7))}. Dia que passou não muda.`;
}

const comMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** A frase do alto no voluntariado de outro: se dá para mudar, só para ver, ou o mês que não se edita. */
function fraseDeOutro(dados: VoluntariadoDoMilitar, quem: string, mes: string): string {
  // o mês que não se edita vale para qualquer um, e a razão é o mês (passado, ou depois do seguinte)
  if (mes < mesAtual()) return `${comMaiuscula(nomeDoMes(mes))} já passou: fica só para ver.`;
  if (mes > somarMeses(mesAtual(), 1)) return `${comMaiuscula(nomeDoMes(mes))} ainda não dá para marcar. Abre em 1º de ${nomeDoMes(somarMeses(mes, -1))}.`;
  return dados.podeEditar && dados.editavel ? `Você está no voluntariado de ${quem}. ${fraseDaJanela()}` : `Você está vendo o voluntariado de ${quem}, em ${nomeDoMes(mes)}.`;
}

/** O militar marca o próprio voluntariado, ou vê (e, se puder, edita) o de outro pelo "Ver o voluntariado de": o mesmo calendário da Confecção. Abre no mês de hoje. */
function MeuVoluntariadoDaConta() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const mes = busca.mes ?? mesAtual();
  const [salvo, setSalvo] = useState<string | null>(null);
  // no celular a frase de "salvo" vai para a barra de baixo do calendário (6.243, item 221); no computador fica depois dele
  const celular = useEhCelular();
  const [guiaAberto, setGuiaAberto] = useState(() => !guiaJaFechado());
  const guia = {
    guiaAberto,
    aoAbrirGuia: () => setGuiaAberto(true),
    aoFecharGuia: () => {
      setGuiaAberto(false);
      lembrarGuiaFechado();
    },
  };
  const trocar = (search: { mes: string; de?: string }) => {
    setSalvo(null);
    void navigate({ search });
  };
  // a primeira mudança seguinte tira o aviso de "salvo"
  const antesDeSalvar = () => setSalvo(null);
  const aoSalvo = (dias: number) => setSalvo(`Voluntariado de ${nomeDoMes(mes)} salvo: ${dias} ${dias === 1 ? 'dia mudado' : 'dias mudados'}.`);
  const outro = useQuery({ ...consultaVoluntariadoDoMilitar(busca.de ?? '', mes), enabled: Boolean(busca.de) });
  const quem = busca.de && outro.data ? `${outro.data.militar.posto} ${outro.data.militar.nomeGuerra}` : null;

  return (
    <ProvedorDePendencias>
      <Moldura titulo="Meu voluntariado">
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
          <div className="grid gap-1.5">
            <Label htmlFor="mv-mes">Mês</Label>
            <CampoDeMes id="mv-mes" valor={mes} aoMudar={(m) => trocar({ mes: m, de: busca.de })} />
          </div>
          <VerVoluntariadoDe
            escolhido={busca.de ? (quem ?? '…') : null}
            // escolher a si mesmo é voltar ao próprio
            aoEscolher={(m) => trocar({ mes, de: m.matricula === eu.militar.matricula ? undefined : m.militarId })}
            aoVoltar={() => trocar({ mes })}
          />
        </div>
        {busca.de ? (
          <>
            {outro.isPending && <Espera />}
            {outro.error && <p role="alert" className="text-alerta">{mensagemDe(outro.error)}</p>}
            {outro.data && quem && <DeOutro key={`${busca.de}|${mes}`} militarId={busca.de} quem={quem} mes={mes} dados={outro.data} guia={guia} antesDeSalvar={antesDeSalvar} aoSalvo={aoSalvo} salvo={salvo} />}
          </>
        ) : (
          <DoProprio key={mes} eu={eu} mes={mes} guia={guia} antesDeSalvar={antesDeSalvar} aoSalvo={aoSalvo} salvo={salvo} />
        )}
        {salvo && !celular && <p role="status" className="text-sm text-apagado">{salvo}</p>}
      </Moldura>
    </ProvedorDePendencias>
  );
}

type Guia = { guiaAberto: boolean; aoAbrirGuia: () => void; aoFecharGuia: () => void };
type Gravacao = { guia: Guia; antesDeSalvar: () => void; aoSalvo: (dias: number) => void; salvo: string | null };

function DoProprio({ eu, mes, guia, antesDeSalvar, aoSalvo, salvo }: Gravacao & { eu: EuDaApi; mes: string }) {
  const queryClient = useQueryClient();
  const dados = useQuery(consultaMeuVoluntariado(mes));
  return (
    <>
      {dados.isPending && <Espera />}
      {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
      {dados.data && (
        <div className="grid gap-3">
          <p className="max-w-xl text-sm text-apagado">{dados.data.editavel ? `Marque os dias e horários em que você aceita tirar serviço extra. ${fraseDaJanela()}` : dados.data.motivo}</p>
          <CalendarioDoVoluntariado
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
            {...guia}
            avisoDeSalvo={salvo}
            aoAlterar={antesDeSalvar}
            aoSalvar={async (dias, soltarPendencia) => {
              antesDeSalvar();
              await salvarMeuVoluntariado(queryClient, mes, dias);
              soltarPendencia();
              aoSalvo(dias.length);
            }}
          />
          <RegistroDeCorrecoes militarId={dados.data.militarId} mes={mes} quem={null} />
        </div>
      )}
    </>
  );
}

function DeOutro({ militarId, quem, mes, dados, guia, antesDeSalvar, aoSalvo, salvo }: Gravacao & { militarId: string; quem: string; mes: string; dados: VoluntariadoDoMilitar }) {
  const queryClient = useQueryClient();
  const confirmar = useConfirmar();
  return (
    <div className="grid gap-3">
      <p className="max-w-xl text-sm text-apagado">{fraseDeOutro(dados, quem, mes)}</p>
      <CalendarioDoVoluntariado
        militar={{ posto: dados.militar.posto, nomeGuerra: dados.militar.nomeGuerra, equipe: null, jornada: 'pronto', voluntarioPjes: true }}
        avisoDoCabecalho={`${dados.militar.lotacao}.`}
        mes={mes}
        dados={dados}
        {...guia}
        avisoDeSalvo={salvo}
        aoAlterar={antesDeSalvar}
        aoSalvar={async (dias, soltarPendencia) => {
          // mudar o voluntariado de outro fica registrado: a confirmação vem antes; cancelar deixa a marcação na tela
          if (!(await confirmar({ titulo: `Alterar o voluntariado de ${quem}?`, texto: 'A sua alteração fica no registro, com o seu nome.', verbo: 'Alterar' }))) return;
          antesDeSalvar();
          await alterarVoluntariado(queryClient, militarId, mes, dias);
          soltarPendencia();
          aoSalvo(dias.length);
        }}
      />
      <RegistroDeCorrecoes militarId={militarId} mes={mes} quem={quem} />
    </div>
  );
}
