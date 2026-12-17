import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { FlaskConical } from 'lucide-react';
import { useEffect, useState } from 'react';
import { authCliente } from '@/auth-cliente';
import { podeDescartar } from '@/componentes/AlteracoesPendentes';
import { buscarPerfilEmUso, consultaFerramentas, consultaPerfisDeTeste, encerrarSessaoNoLaboratorio } from '@/api/laboratorio';
import { Selecao } from '@/componentes/Selecao';
import { EscolherPerfil } from './EscolherPerfil';
import { nomeDoNivelDeTeste } from '@/lib/papeis';
import { DeixarRetorno } from './DeixarRetorno';
import { contaDoLaboratorio, entrarNoModo } from './modo';
import { useModuloEmTeste } from './useModoDoModulo';
import { trocarDeMundo } from './trocar-de-mundo';
import { useTrocarDePerfil } from './trocar-de-perfil';

/** Os seletores da faixa: pequenos, com o foco em branco (o contorno escuro do site some no roxo) e por dentro do controle (a faixa de uma linha corta o que passa dela). */
const SELETOR = 'h-8 px-2 text-apoio text-tinta focus-visible:-outline-offset-2 focus-visible:outline-white';

/** O aviso que a tela inicial mostra quando a sessão no Laboratório acabou (expirou, ou foi encerrada em outra aba). */
export const AVISO_LABORATORIO_ENCERRADO = 'laboratorio-encerrado';

/**
 * A faixa do Laboratório (6.59): fixa no alto de toda tela do modo, com cor e listras só dela. Diz onde a pessoa está e deixa trocar de perfil ou sair. O perfil é escolhido por dois seletores (6.137):
 * o nível de acesso e o usuário daquele nível, cada um com a sigla da unidade; trocar o nível escolhe o primeiro usuário dele, e trocar o usuário troca o perfil na hora. No celular e na tela
 * média a faixa tem três linhas (o aviso, os dois seletores lado a lado, e "Deixar retorno" e "Sair do Laboratório"); de 1024 px em diante é uma linha só. Confere a sessão ao abrir e a cada volta à aba: se ela acabou (outra aba saiu ou trocou), o modo desliga e a pessoa volta ao real com um aviso.
 * No modo de um módulo em desenvolvimento (6.244.2) a faixa é mais enxuta: diz "Em desenvolvimento: dados de teste" e tem "Trocar de perfil" (a mesma escolha do Laboratório, sem sair do módulo) e "Voltar ao sistema"
 * (volta à conta de verdade e à tela inicial; a lembrança do perfil fica para a próxima vez).
 */
export function Faixa() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [saindo, setSaindo] = useState(false);
  const [retornando, setRetornando] = useState(false);
  const [trocandoDePerfil, setTrocandoDePerfil] = useState(false);
  const modulo = useModuloEmTeste();
  const emTeste = (useQuery({ ...consultaFerramentas(), enabled: !modulo }).data ?? []).filter((x) => x.situacao === 'em_teste');
  const emUso = useQuery({ queryKey: ['laboratorio', 'em-uso'], queryFn: buscarPerfilEmUso, refetchOnWindowFocus: true, retry: false, staleTime: 0 });
  const perfis = useQuery({ ...consultaPerfisDeTeste(), enabled: !!emUso.data }).data ?? [];
  const { trocar, trocando, erro } = useTrocarDePerfil();
  const atual = emUso.data;
  // os níveis que têm perfil de teste (do mais alto ao militar comum, como a API os manda) e os usuários do nível de agora; enquanto a lista não chega, o perfil em uso basta para as duas caixas
  const niveis = atual ? [...new Set([...perfis.map((x) => x.nivel), atual.nivel])] : [];
  const usuarios = atual ? (perfis.some((x) => x.perfilId === atual.perfilId) ? perfis.filter((x) => x.nivel === atual.nivel) : [atual]) : [];

  // a conta real da sessão (o login nunca é do Laboratório): conferida ao abrir e a cada volta à aba
  const conta = useQuery({ queryKey: ['laboratorio', 'conta'], queryFn: async () => (await authCliente.getSession()).data?.user.id ?? null, refetchOnWindowFocus: true, retry: false, staleTime: 0 });
  // a aba ficou no Laboratório de uma conta e outra entrou noutra aba (6.188): as pesquisas de uma não podem cair na lista da outra, e o "Sair" daqui apagaria as da conta errada
  const trocouDeConta = Boolean(conta.data && contaDoLaboratorio() && contaDoLaboratorio() !== conta.data);
  useEffect(() => {
    // aba que já estava no Laboratório antes de a conta ser guardada: guarda a da sessão
    if (conta.data && !contaDoLaboratorio()) entrarNoModo(conta.data);
  }, [conta.data]);
  const moduloDoEffect = modulo !== null;
  useEffect(() => {
    // `null` é a resposta "não há sessão no Laboratório"; erro ou carregando não desligam nada
    if (emUso.data !== null && !trocouDeConta) return;
    trocarDeMundo(false, queryClient);
    const paraAInicial = () => router.navigate({ to: '/', search: { aviso: AVISO_LABORATORIO_ENCERRADO } as never, ignoreBlocker: true });
    // no modo de um módulo a rota ainda é a dele: reler o contexto antes de sair o faria entrar no modo de novo
    void (moduloDoEffect ? paraAInicial() : router.invalidate().then(paraAInicial));
  }, [emUso.data, trocouDeConta, queryClient, router, moduloDoEffect]);

  /** "Voltar ao sistema" (6.244.2): volta à conta de verdade; o perfil de teste continua guardado no servidor. */
  async function voltar() {
    if (!podeDescartar()) return;
    trocarDeMundo(false, queryClient);
    // sem `router.invalidate()` antes: a rota ainda é a do módulo, e o `_app` entraria no modo de novo; ir à tela inicial já lê o `eu` da conta
    await router.navigate({ to: '/', ignoreBlocker: true });
  }

  async function sair() {
    // quem tem alteração pendente é avisado antes (como no Sair da conta): ao desistir, nada muda
    if (!podeDescartar()) return;
    setSaindo(true);
    try {
      await encerrarSessaoNoLaboratorio();
    } catch {
      // a sessão no servidor pode ficar: o modo desliga mesmo assim, e a conta real nunca ficou sem acesso ao real
    }
    trocarDeMundo(false, queryClient);
    setSaindo(false);
    await router.invalidate();
    await router.navigate({ to: '/', ignoreBlocker: true });
  }

  if (modulo) {
    return (
      <div role="region" aria-label="Módulo em desenvolvimento" data-faixa-do-laboratorio data-faixa-do-modulo className="faixa-do-laboratorio sticky top-0 z-45 grid h-[var(--faixa)] content-center gap-y-1 overflow-hidden px-3 text-apoio leading-5 font-medium text-white md:px-6 lg:flex lg:items-center lg:gap-x-4">
        <p className="flex min-w-0 items-center gap-2 lg:shrink-0">
          <FlaskConical aria-hidden className="size-4 shrink-0" />
          {erro ? <span role="alert" className="min-w-0 truncate font-semibold" title={erro}>{erro}</span> : <span className="font-semibold">Em desenvolvimento: dados de teste</span>}
        </p>
        {atual && <p className="min-w-0 truncate lg:ml-auto" title={`${atual.nome} · ${atual.unidade}`}>{atual.nome} · {atual.unidade}</p>}
        <div className="flex min-w-0 items-center justify-between gap-3 lg:shrink-0 lg:justify-end">
          <button type="button" onClick={() => setTrocandoDePerfil(true)} className="shrink-0 underline decoration-white/60 underline-offset-2 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            Trocar de perfil
          </button>
          <button type="button" onClick={() => void voltar()} className="shrink-0 rounded-controle border border-white/70 px-2 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white max-lg:ml-auto">
            Voltar ao sistema
          </button>
        </div>
        <EscolherPerfil aberto={trocandoDePerfil} aoFechar={() => setTrocandoDePerfil(false)} atual={atual?.perfilId} modulo={modulo} />
      </div>
    );
  }

  return (
    <div role="region" aria-label="Laboratório" data-faixa-do-laboratorio className="faixa-do-laboratorio sticky top-0 z-45 grid h-[var(--faixa)] content-center gap-y-1 overflow-hidden px-3 text-apoio leading-5 font-medium text-white md:px-6 lg:flex lg:items-center lg:gap-x-4">
      <p className="flex min-w-0 items-center gap-2 lg:shrink-0">
        <FlaskConical aria-hidden className="size-4 shrink-0" />
        {/* a troca que falha diz o motivo no lugar do aviso, até a próxima tentativa (o diálogo de antes mostrava o erro) */}
        {erro ? <span role="alert" className="min-w-0 truncate font-semibold" title={erro}>{erro}</span> : <span className="font-semibold">Laboratório: dados de teste. Nada aqui vale.</span>}
      </p>
      {atual && (
        <div data-seletores-da-faixa className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 lg:ml-auto lg:flex lg:min-w-0 lg:items-center">
          <Selecao aria-label="Nível de acesso" value={atual.nivel} disabled={trocando} onChange={(e) => { const primeiro = perfis.find((x) => x.nivel === e.target.value); if (primeiro) void trocar(primeiro.perfilId); }} className={SELETOR + ' lg:w-44'}>
            {niveis.map((n) => <option key={n} value={n}>{nomeDoNivelDeTeste(n)}</option>)}
          </Selecao>
          <Selecao aria-label="Usuário de teste" value={atual.perfilId} disabled={trocando} onChange={(e) => void trocar(e.target.value)} className={SELETOR + ' lg:w-80'}>
            {usuarios.map((x) => <option key={x.perfilId} value={x.perfilId}>{`${x.nome} · ${x.unidade}`}</option>)}
          </Selecao>
        </div>
      )}
      <div className="flex min-w-0 items-center justify-between gap-3 lg:shrink-0 lg:justify-end">
        {emTeste.length > 0 && (
          <button type="button" onClick={() => setRetornando(true)} className="shrink-0 underline decoration-white/60 underline-offset-2 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            Deixar retorno
          </button>
        )}
        <button type="button" disabled={saindo} onClick={() => void sair()} className="shrink-0 rounded-controle border border-white/70 px-2 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white max-lg:ml-auto">
          Sair do Laboratório
        </button>
      </div>
      {retornando && <DeixarRetorno ferramentas={emTeste} aoFechar={() => setRetornando(false)} />}
    </div>
  );
}
