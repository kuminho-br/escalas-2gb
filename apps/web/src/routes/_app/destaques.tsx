import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { consultaMinhaEnquete } from '@/api/enquete';
import { TelaDeVotar } from '@/componentes/enquete/TelaDeVotar';
import { RecadoDaEnquete } from '@/componentes/enquete/TopoDaEnquete';
import { diaEMes } from '@/componentes/enquete/datas';
import { Espera } from '@/componentes/resposta/Espera';
import { useModoLaboratorio } from '@/laboratorio/useModoLaboratorio';
import { usarTemaDaInicial } from '@/lib/tema-da-inicial';

/** A tela de votar nos destaques (6.122): no tema escuro, sem o cabeçalho do sistema. Só no real. */
export const Route = createFileRoute('/_app/destaques')({ component: Destaques });

/** A participação da tropa se atualiza com a tela aberta. */
const A_CADA = 30_000;

function Destaques() {
  usarTemaDaInicial();
  const emLaboratorio = useModoLaboratorio();
  const consulta = useQuery({ ...consultaMinhaEnquete, enabled: !emLaboratorio, refetchInterval: A_CADA });
  const minha = consulta.data;
  const oficial = minha?.papel === 'oficial';
  const navigate = useNavigate();
  useEffect(() => {
    if (oficial) void navigate({ to: '/destaques/acompanhamento', replace: true });
  }, [oficial, navigate]);

  if (!emLaboratorio && consulta.isPending) return <RecadoDaEnquete><Espera /></RecadoDaEnquete>;
  if (consulta.error && !(consulta.error instanceof ErroApi && consulta.error.status === 404) && !minha) return <RecadoDaEnquete><p role="alert">{mensagemDe(consulta.error)}</p></RecadoDaEnquete>;
  if (!minha) return <RecadoDaEnquete><p>Não há votação aberta para você.</p></RecadoDaEnquete>;
  if (oficial) return null;
  if (minha.enquete.encerrada) return <RecadoDaEnquete><p>A votação terminou em {diaEMes(minha.enquete.fechaEm)}.</p></RecadoDaEnquete>;
  return <TelaDeVotar key={minha.enquete.id} minha={minha} />;
}
