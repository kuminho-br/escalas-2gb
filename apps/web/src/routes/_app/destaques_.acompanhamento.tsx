import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { mensagemDe } from '@/api/cliente';
import { consultaMinhaEnquete } from '@/api/enquete';
import { Acompanhamento } from '@/componentes/enquete/Acompanhamento';
import { RecadoDaEnquete } from '@/componentes/enquete/TopoDaEnquete';
import { Espera } from '@/componentes/resposta/Espera';
import { useModoLaboratorio } from '@/laboratorio/useModoLaboratorio';
import { usarTemaDaInicial } from '@/lib/tema-da-inicial';

/** O acompanhamento da votação, dos oficiais (6.122): no tema escuro, sem o cabeçalho do sistema. Quem não é oficial vê o recado da API. Só no real. */
export const Route = createFileRoute('/_app/destaques_/acompanhamento')({ component: AcompanhamentoDosDestaques });

function AcompanhamentoDosDestaques() {
  usarTemaDaInicial();
  const emLaboratorio = useModoLaboratorio();
  const consulta = useQuery({ ...consultaMinhaEnquete, enabled: !emLaboratorio, refetchInterval: 30_000 });
  if (!emLaboratorio && consulta.isPending) return <RecadoDaEnquete><Espera /></RecadoDaEnquete>;
  if (consulta.data) return <Acompanhamento minha={consulta.data} />;
  if (consulta.error) return <RecadoDaEnquete><p role="alert">{mensagemDe(consulta.error)}</p></RecadoDaEnquete>;
  return <RecadoDaEnquete><p>Não há votação aberta para você.</p></RecadoDaEnquete>;
}
