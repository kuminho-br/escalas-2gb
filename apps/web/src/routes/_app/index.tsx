import { useQuery } from '@tanstack/react-query';
import { MessageSquareText } from 'lucide-react';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { Eu } from '@/api/eu';
import { consultaAvisos } from '@/api/avisos';
import { consultaProximosServicos } from '@/api/visualizacao';
import { JanelaDoAviso, type ModoDaJanela } from '@/componentes/inicio/JanelaDoAviso';
import { AltoDaInicial } from '@/componentes/inicio/AltoDaInicial';
import { ProximosServicos } from '@/componentes/inicio/ProximosServicos';
import { AtalhoDeInstrucoes } from '@/componentes/instrucoes/AtalhoDeInstrucoes';
import { CartaoLaboratorio } from '@/laboratorio/CartaoLaboratorio';
import { FerramentasEmTeste } from '@/laboratorio/FerramentasEmTeste';
import { ehAdministrador } from '@/api/eu';
import { useModoLaboratorio } from '@/laboratorio/useModoLaboratorio';
import { MODULOS, type Modulo } from '@/lib/modulos';
import { buscaDaGrade, temBuscaDaGrade, type BuscaDaGrade } from '@/lib/busca-da-grade';
import { usarTemaDaInicial } from '@/lib/tema-da-inicial';
import { useTransicao } from '@/lib/transicao-login/armazem';

type Busca = BuscaDaGrade & { aviso?: 'outro-papel' | 'laboratorio-encerrado' };

export const Route = createFileRoute('/_app/')({
  // a Grade geral era a página inicial: os favoritos antigos (/?mes=…) continuam levando a ela, agora em /grade
  validateSearch: (s: Record<string, unknown>): Busca => ({ ...buscaDaGrade(s), aviso: s.aviso === 'outro-papel' || s.aviso === 'laboratorio-encerrado' ? s.aviso : undefined }),
  beforeLoad: ({ search }) => {
    const { aviso: _aviso, ...grade } = search;
    if (temBuscaDaGrade(grade)) throw redirect({ to: '/grade', search: grade });
  },
  component: Inicio,
});

/** A tela inicial (6.102.1): no tema escuro, a foto com a saudação e os avisos ao lado, os próximos serviços, os módulos e o rodapé. */
function Inicio() {
  const { eu } = Route.useRouteContext();
  const { aviso: avisoDoEndereco } = Route.useSearch();
  const navigate = useNavigate();
  // o aviso aparece uma vez: depois de mostrado sai do endereço, e recarregar a página não o mostra de novo
  const [aviso, setAviso] = useState(avisoDoEndereco);
  useEffect(() => {
    if (!avisoDoEndereco) return;
    setAviso(avisoDoEndereco);
    void navigate({ to: '/', search: (s: Record<string, unknown>) => ({ ...s, aviso: undefined }) as never, replace: true });
  }, [avisoDoEndereco, navigate]);
  const agora = new Date();
  // os próximos serviços (6.55): se a API não responde (404 de conta que não é de militar, ou erro), a área inteira some, sem mensagem
  const proximos = useQuery(consultaProximosServicos()).data?.servicos;
  // os avisos (6.56): idem; sem resposta, o painel não aparece
  const dosAvisos = useQuery(consultaAvisos()).data;
  const avisos = Array.isArray(dosAvisos?.avisos) ? dosAvisos : undefined;
  // a janela de publicar, editar e retirar mora aqui, fora do painel
  const [janelaDoAviso, setJanelaDoAviso] = useState<ModoDaJanela | null>(null);
  const [publicado, setPublicado] = useState<string | null>(null);
  const emLaboratorio = useModoLaboratorio();
  usarTemaDaInicial();
  // a chegada pela animação do login: a cena pousa na foto; a saudação entra no pouso e recebe o foco, e os cartões sobem durante o afastamento
  const { fase, cartoes } = useTransicao();
  const chegadaDaSaudacao = fase === 'pousou' ? 'entrando' : fase === 'parada' ? undefined : 'escondida';
  const chegadaDosCartoes = fase === 'parada' ? undefined : cartoes ? 'entrando' : 'escondida';
  return (
    <div className="-mt-3">
      <AltoDaInicial eu={eu} agora={agora} avisos={avisos} painelDosAvisos={{ aoAbrirJanela: setJanelaDoAviso, mostrar: publicado }} chegadaDaSaudacao={chegadaDaSaudacao} chegadaDosCartoes={chegadaDosCartoes} busca={null} />
      {aviso === 'laboratorio-encerrado' && (
        <p role="status" className="mt-4 rounded-controle bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">O Laboratório foi encerrado.</p>
      )}
      {aviso === 'outro-papel' && (
        <p role="status" className="mt-4 rounded-controle bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">Essa área é de outro nível de acesso.</p>
      )}
      {proximos && (
        <div data-chegada={chegadaDosCartoes} className="cartao-da-chegada pt-5">
          <ProximosServicos servicos={proximos} agora={agora} />
        </div>
      )}
      {/* dentro do Laboratório (6.90), duas colunas a partir de md: os módulos à esquerda e as ferramentas em teste à direita, numa coluna mais larga; no celular, uma coluna só, com as
          ferramentas embaixo. Fora do Laboratório, o contêiner não tem grade e a tela é a de sempre */}
      <div data-colunas-do-laboratorio={emLaboratorio ? '' : undefined} className={emLaboratorio ? 'grid items-start md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-x-8' : 'contents'}>
      {/* os módulos, um atalho por módulo que a pessoa pode usar: o nome e uma linha do que está acontecendo nele */}
      <nav aria-label="Módulos" className="pt-5 pb-8 md:pt-6 md:pb-10">
        <ul className={emLaboratorio ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-2 gap-2 md:grid-cols-3'}>
          {MODULOS.filter((m) => m.ve(eu)).map((m, i) => (
            <li key={m.id} data-chegada={chegadaDosCartoes} style={chegadaDosCartoes ? { animationDelay: `${i * 135}ms` } : undefined} className="cartao-da-chegada flex min-w-0">
              <Atalho modulo={m} eu={eu} agora={agora} />
            </li>
          ))}
          {/* o Laboratório (6.59): para todo militar com conta; dentro dele o cartão não aparece (já está lá) */}
          {!emLaboratorio && (
            <li data-chegada={chegadaDosCartoes} style={chegadaDosCartoes ? { animationDelay: `${MODULOS.filter((m) => m.ve(eu)).length * 135}ms` } : undefined} className="cartao-da-chegada flex min-w-0">
              <CartaoLaboratorio className={`${classeDoAtalho} border-linha bg-superficie text-tinta transition-colors hover:border-encaixe hover:bg-passa motion-reduce:transition-none`} />
            </li>
          )}
          {/* o administrador lê o que as pessoas acharam das ferramentas em teste (6.60): é do real, fora do Laboratório */}
          {!emLaboratorio && ehAdministrador(eu) && (
            <li className="flex min-w-0">
              <Link to="/laboratorio/retornos" className={`${classeDoAtalho} border-linha bg-superficie text-tinta transition-colors hover:border-encaixe hover:bg-passa motion-reduce:transition-none [&>svg]:text-laboratorio`}>
                <MessageSquareText aria-hidden className="row-span-2 size-[22px] justify-self-center" />
                <b className="font-cond text-nome leading-5 font-semibold">Retornos do Laboratório</b>
                <small className="text-apoio leading-[18px] text-apagado md:truncate">O que acharam das ferramentas em teste.</small>
              </Link>
            </li>
          )}
        </ul>
      </nav>
      {/* dentro do Laboratório: as ferramentas em teste, com o que testar e o botão do retorno (6.60) */}
      {emLaboratorio && <div className="md:pt-6"><FerramentasEmTeste /></div>}
      </div>
      {/* a janela de publicar, editar e retirar um aviso (6.56): uma só, fora do painel */}
      {janelaDoAviso && (
        <JanelaDoAviso
          eu={eu}
          modo={janelaDoAviso}
          aoFechar={() => setJanelaDoAviso(null)}
          aoConcluir={(feito) => {
            // quem publica passa a ver o próprio aviso; ao retirar, o foco vai para o painel (o botão "Retirar" saiu da tela)
            if (feito.tipo === 'publicar') setPublicado(feito.aviso.id);
            if (feito.tipo === 'retirar') setTimeout(() => document.querySelector<HTMLElement>('[data-painel-de-avisos]')?.focus(), 0);
          }}
        />
      )}
    </div>
  );
}

const classeDoAtalho = 'grid w-full grid-cols-[28px_minmax(0,1fr)] items-center gap-x-2 rounded-controle border px-2.5 py-2 md:min-h-16 md:grid-cols-[36px_minmax(0,1fr)] md:gap-x-3 md:px-3.5 md:py-2.5';

/** Um atalho: o ícone, o nome do módulo e a linha de situação. O módulo que ainda não existe não é link: fica tracejado, e a situação diz quando chega. */
function Atalho({ modulo, eu, agora }: { modulo: Modulo; eu: Eu; agora: Date }) {
  // o cartão das Instruções (6.88) lê do servidor o que há de novo para a pessoa: tem a marca âmbar e, para o adjunto, o contorno vinho
  if (modulo.id === 'instrucoes') return <AtalhoDeInstrucoes className={`${classeDoAtalho} border-linha bg-superficie text-tinta transition-colors hover:border-encaixe hover:bg-passa motion-reduce:transition-none`} />;
  const rota = modulo.rotaDe?.(eu) ?? modulo.rota;
  const Icone = modulo.icone;
  const corpo = (
    <>
      <Icone aria-hidden className="row-span-2 size-[22px] justify-self-center" />
      <b className="font-cond text-nome leading-5 font-semibold">{modulo.nome}</b>
      <small className="text-apoio leading-[18px] text-apagado md:truncate">{modulo.situacao(eu, agora)}</small>
    </>
  );
  if (!rota) return <div className={`${classeDoAtalho} border-dashed border-encaixe text-apagado`}>{corpo}</div>;
  return (
    <Link to={rota} className={`${classeDoAtalho} border-linha bg-superficie text-tinta transition-colors hover:border-encaixe hover:bg-passa motion-reduce:transition-none [&>svg]:text-vinho`}>
      {corpo}
    </Link>
  );
}
