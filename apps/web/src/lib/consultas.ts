import { QueryClient } from '@tanstack/react-query';
import { ErroApi, definirAoGravar, navegador, saida } from '@/api/cliente';
import { descartarPendencias } from '@/componentes/AlteracoesPendentes';
import { sairDoModo } from '@/laboratorio/modo';

/**
 * Uma consulta que falhou tenta de novo? Erro 4xx (a ficha não existe mais, sem permissão, pedido recusado) não, fora o 408 e o 429: tentar não muda a resposta e a
 * tela ficaria na espera até as tentativas acabarem. Sem conexão (status 0), erro 5xx e qualquer outra falha tentam mais duas vezes.
 */
export function deveTentarDeNovo(falhas: number, erro: unknown): boolean {
  // 408 (o pedido demorou) e 429 (muitos pedidos) passam sozinhos: tentar de novo ajuda
  if (erro instanceof ErroApi && erro.status >= 400 && erro.status <= 499 && erro.status !== 408 && erro.status !== 429) return false;
  return falhas < 2;
}

/** A busca de militares tem limite de pedidos por minuto (429): tentar de novo só gasta a janela, então o 429 vai direto para a tela. O resto segue `deveTentarDeNovo`. */
export function deveTentarDeNovoNaBusca(falhas: number, erro: Error): boolean {
  if (erro instanceof ErroApi && erro.status === 429) return false;
  return deveTentarDeNovo(falhas, erro);
}

/**
 * O que toda consulta faz por padrão (6.213, a economia do tráfego do banco): o que chegou vale por 30 s (voltar à tela não busca de novo) e voltar à aba do navegador não busca nada. O que é gravado continua
 * invalidando a consulta (a invalidação vale mais que o prazo), e as telas ao vivo (o quiz, as ocorrências, a enquete) têm o intervalo delas. Os testes usam estas opções, só sem as novas tentativas.
 */
export const OPCOES_PADRAO_DAS_CONSULTAS = { retry: deveTentarDeNovo, staleTime: 30_000, refetchOnWindowFocus: false };

/** O canal que as abas do mesmo navegador usam para se avisar (6.213): quem gravou ou saiu numa aba avisa as outras, que não buscam sozinhas ao voltar para elas. */
export const CANAL_ENTRE_ABAS = 'escalas-gravou';
type Aviso = { tipo: 'gravou' } | { tipo: 'saiu' };

/** O Sair feito em outra aba: esta perde o que tinha do usuário e vai para a tela de entrar (num computador de uso comum, a pessoa seguinte não vê as telas da anterior). */
function sairPorOutraAba(): void {
  saida.marcar(true); // um pedido atrasado que volta 401 é o Sair, não uma sessão que terminou
  descartarPendencias(); // sem o aviso "Sair do site?" do navegador
  sairDoModo();
  if (window.location.pathname !== '/entrar') navegador.ir('/entrar');
}

/** Uma aba avisa no máximo uma vez a cada 2 s (6.263): as gravações de dentro da janela viram um aviso só, no fim dela. */
export const JANELA_DO_AVISO_MS = 2000;
/** Teto da releitura causada por um aviso: passado esse tempo, uma gravação de verdade volta a avisar (um pedido pendurado não cala a aba). */
const TETO_DA_RELEITURA_MS = 10_000;
/** Depois que a releitura acaba, a tela ainda monta consultas novas com o que chegou (ids novos): o silêncio segue por mais um instante para elas não avisarem de volta. */
const SILENCIO_DEPOIS_DA_RELEITURA_MS = 1500;

/**
 * Liga este cliente ao canal entre as abas (6.213). `gravou` avisa as outras que algo foi gravado: elas marcam o cache como velho e releem só o que está na tela; `saiu` avisa que a pessoa saiu: elas limpam o
 * cache e vão para a tela de entrar. O aviso recebido nunca é reenviado (sem laço), e sem `BroadcastChannel` (navegador antigo) o canal não existe e nada quebra.
 * 6.263, a defesa contra o laço de leituras: (1) os pedidos feitos durante a releitura que um aviso causou, e no instante logo depois dela, não emitem `gravou` (um aviso recebido não gera outro, mesmo que alguma leitura por POST fique fora da lista do
 * `cliente.ts`); (2) no máximo um `gravou` a cada `JANELA_DO_AVISO_MS`: o primeiro sai na hora e o resto da janela se junta num só, enviado no fim dela.
 */
export function ligarCanalEntreAbas(cliente: QueryClient, aoSairEmOutraAba: () => void = sairPorOutraAba): { gravou: () => void; saiu: () => void; fechar: () => void } {
  if (typeof BroadcastChannel === 'undefined') return { gravou: () => undefined, saiu: () => undefined, fechar: () => undefined };
  const canal = new BroadcastChannel(CANAL_ENTRE_ABAS);
  let relendoPorAviso = 0;
  let silencioAte = 0;
  canal.onmessage = (e: MessageEvent<Aviso>) => {
    if (e.data?.tipo === 'gravou') {
      relendoPorAviso++;
      let solta = false;
      const soltar = () => { if (!solta) { solta = true; relendoPorAviso--; silencioAte = Date.now() + SILENCIO_DEPOIS_DA_RELEITURA_MS; } };
      const teto = setTimeout(soltar, TETO_DA_RELEITURA_MS);
      void cliente.invalidateQueries({ refetchType: 'active' }).finally(() => { clearTimeout(teto); soltar(); });
    } else if (e.data?.tipo === 'saiu') {
      cliente.clear();
      aoSairEmOutraAba();
    }
  };
  const enviar = (aviso: Aviso) => { try { canal.postMessage(aviso); } catch { /* canal já fechado */ } };
  let ultimoAviso = -Infinity;
  let adiado: ReturnType<typeof setTimeout> | null = null;
  const gravou = () => {
    if (relendoPorAviso > 0 || Date.now() < silencioAte) return; // o pedido é da releitura que o aviso de outra aba causou (ou de uma consulta que nasceu dela)
    const espera = ultimoAviso + JANELA_DO_AVISO_MS - Date.now();
    if (espera <= 0) {
      ultimoAviso = Date.now();
      enviar({ tipo: 'gravou' });
    } else if (!adiado) {
      adiado = setTimeout(() => {
        adiado = null;
        ultimoAviso = Date.now();
        enviar({ tipo: 'gravou' });
      }, espera);
    }
  };
  return {
    gravou,
    saiu: () => enviar({ tipo: 'saiu' }),
    fechar: () => {
      // o aviso adiado sai agora: a gravação dos últimos instantes não se perde
      if (adiado) { clearTimeout(adiado); enviar({ tipo: 'gravou' }); }
      adiado = null;
      canal.close();
    },
  };
}

let canalDaAba: ReturnType<typeof ligarCanalEntreAbas> | null = null;
/** Fecha o canal desta aba (um só por aba: ligar o cache de novo fecha o anterior). */
export function fecharCanalDaAba(): void {
  canalDaAba?.fechar();
  canalDaAba = null;
}
/** O Sair desta aba terminou: avisa as outras. */
export function avisarOutrasAbasQueSaiu(): void {
  canalDaAba?.saiu();
}

/**
 * Liga o cache à gravação (6.213): depois de qualquer gravação que deu certo, tudo o que está no cache passa a valer como velho, sem buscar de novo o que está aberto (cada tela já invalida o que ela sabe
 * que mudou, e busca na hora). Quem abrir uma tela depois busca de novo, como antes do cache de 30 s: uma gravação numa tela nunca deixa outra mostrando o antigo. As outras abas do navegador são avisadas
 * e releem o que está na tela delas. O cliente do site e o dos testes o usam.
 */
export function ligarCacheAGravacao(cliente: QueryClient): void {
  fecharCanalDaAba();
  canalDaAba = ligarCanalEntreAbas(cliente);
  const canal = canalDaAba;
  definirAoGravar(() => {
    void cliente.invalidateQueries({ refetchType: 'none' });
    canal.gravou();
  });
}

/**
 * O cliente de consultas do site (os testes usam o próprio, sem tentativas). Quando a conta de `['eu']` muda para outra pessoa (outra entra na mesma aba, depois do Sair
 * ou de uma sessão que terminou), as consultas da conta anterior são descartadas na hora: a tela inicial e a Minha escala nunca mostram, nem por um instante, o que era dela.
 * A mesma conta de novo não descarta nada.
 */
export function criarQueryClient(): QueryClient {
  const cliente = new QueryClient({ defaultOptions: { queries: OPCOES_PADRAO_DAS_CONSULTAS } });
  ligarCacheAGravacao(cliente);
  let ultimaConta: string | null = null;
  cliente.getQueryCache().subscribe((evento) => {
    if (evento.type !== 'updated' || evento.action.type !== 'success' || evento.query.queryKey[0] !== 'eu') return;
    const id = (evento.query.state.data as { usuario?: { id?: string } } | null | undefined)?.usuario?.id;
    if (!id) return; // sem sessão: o Sair já limpa tudo, e quem entrar depois é conferido contra a última conta
    if (ultimaConta && ultimaConta !== id) void cliente.resetQueries({ predicate: (q) => q.queryKey[0] !== 'eu' });
    ultimaConta = id;
  });
  return cliente;
}
