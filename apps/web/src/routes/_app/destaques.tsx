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
  // o oficial acompanha a votação em vez de votar, a não ser que tenha acabado de votar (a opção "Os oficiais também votam", 6.123): o voto dele muda o papel para 'oficial' no mesmo instante, e a
  // tela final (6.126) é a que pergunta se ele quer ver a votação. Encerrada a votação, ele vai ao resultado.
  const oficial = minha?.papel === 'oficial';
  const vaiAcompanhar = oficial && (minha.meuVoto === null || minha.enquete.encerrada);
  const navigate = useNavigate();
  useEffect(() => {
    if (vaiAcompanhar) void navigate({ to: '/destaques/acompanhamento', replace: true });
  }, [vaiAcompanhar, navigate]);

  if (!emLaboratorio && consulta.isPending) return <RecadoDaEnquete><Espera /></RecadoDaEnquete>;
  if (consulta.error && !(consulta.error instanceof ErroApi && consulta.error.status === 404) && !minha) return <RecadoDaEnquete><p role="alert">{mensagemDe(consulta.error)}</p></RecadoDaEnquete>;
  if (!minha) return <RecadoDaEnquete><p>Não há votação aberta para você.</p></RecadoDaEnquete>;
  if (vaiAcompanhar) return null;
  if (minha.enquete.encerrada) return <RecadoDaEnquete><p>A votação terminou em {diaEMes(minha.enquete.fechaEm)}.</p></RecadoDaEnquete>;
  return <TelaDeVotar key={minha.enquete.id} minha={minha} />;
}
