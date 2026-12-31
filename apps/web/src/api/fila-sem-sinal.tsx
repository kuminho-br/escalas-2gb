// A fila sem sinal do registro de ocorrências (6.210.5): o envio. Cada gravação das ocorrências passa por `fazer`: com sinal e a fila vazia, vai na hora, com a chave do pedido; sem sinal, com itens na fila ou com a
// conexão que falhou, fica guardada no aparelho (`localStorage`, uma fila por pessoa) com a hora do toque e segue sozinha, na ordem, quando o sinal volta. A API grava uma vez só por chave: repetir um envio é seguro.
// A fila guarda só o que a pessoa fez, nunca uma cópia do serviço.
import { useQueryClient } from '@tanstack/react-query';
import { CABECALHO_DA_CHAVE } from 'contratos';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { haAlteracoesPendentes, registrarPendencia } from '@/componentes/AlteracoesPendentes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { aoMudarModo, emLaboratorio } from '@/laboratorio/modo';
import { comNomesNovos, dependentesDoAcionamento, mundoDoItem, rotaDoItem, type AcaoDaFila, type ItemDaFila, type MundoDoItem } from '@/lib/fila-sem-sinal';
import { ErroApi, foiCancelado, pedir } from './cliente';
import { CHAVE_DO_SERVICO, ehOcorrencia, guardarOcorrencia } from './ocorrencias-cache';

/** Sem resposta neste prazo, o envio vale como falta de sinal e o item segue guardado. */
const PRAZO_DO_ENVIO_MS = 20_000;
/** Enquanto houver itens, o aparelho tenta de novo a cada tanto (além de quando o sinal volta e do "Tentar agora"). */
const DE_QUANTO_EM_QUANTO_MS = 30_000;
export const FRASE_SEM_SINAL = 'Sem sinal. Tente de novo quando o sinal voltar.';
const AVISO_GUARDADO = 'Guardado neste aparelho. Segue quando o sinal voltar.';
const AVISO_NA_FILA = 'Na fila: segue logo depois dos registros anteriores.';
const MSG_SEM_OCORRENCIA = 'Não entrou porque a ocorrência não foi registrada.';
/** A pergunta do "Sair" com a fila pendente (a da ficha do militar continua a de sempre). */
const fraseDoSair = (n: number) => `Há ${n === 1 ? '1 registro das Ocorrências ainda não enviado' : `${n} registros das Ocorrências ainda não enviados`} neste aparelho. ${n === 1 ? 'Ele fica guardado e segue' : 'Eles ficam guardados e seguem'} quando você entrar de novo, com sinal. Sair mesmo assim?`;
const CHAVE_DA_PENDENCIA = 'fila-sem-sinal';
/** Quantas respostas de erro do servidor (5xx) um item aguenta antes de ir para "Não entraram": um defeito do servidor não pode travar a fila inteira. */
const TENTATIVAS_COM_ERRO_DO_SERVIDOR = 3;
/** O prazo da fila: o servidor guarda a chave por 7 dias; depois disso um reenvio não se reconheceria, e rodaria de novo. */
const PRAZO_DA_FILA_MS = 7 * 86_400_000;
const MSG_ERRO_DO_SERVIDOR = 'O sistema não conseguiu gravar este registro (erro do servidor). Avise quem cuida do sistema.';
const MSG_MUITO_VELHO = 'Este registro ficou guardado por mais de 7 dias e não foi enviado.';

export type EstadoDoEnvio = { semSinal: boolean; itens: ItemDaFila[]; enviando: boolean };
export type Fila = EstadoDoEnvio & {
  /** Com a fila vazia e sinal: envia na hora, com a chave, e devolve a resposta. Com itens na fila, sem sinal ou com falha de conexão: guarda e devolve `null`. A recusa (4xx) com sinal lança, como sempre. */
  fazer<T>(acao: AcaoDaFila): Promise<T | null>;
  tentarAgora(): void;
  tirarDaLista(chave: string): void;
  /** Troca os itens (o `null` da função é "nada mudou"); `false`: nada mudou. */
  trocarItens(f: (itens: ItemDaFila[]) => ItemDaFila[] | null): boolean;
  /** Lança a frase "Sem sinal…" se não há sinal: para as ações que dependem do servidor na hora. */
  exigirSinal(): void;
};

/** O mundo desta aba agora (6.244.2): o espelho no Laboratório e no modo de teste de um módulo; senão o real. */
const mundoAgora = (): MundoDoItem => (emLaboratorio() ? 'espelho' : 'real');
const estaOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;
const ehFalhaDeConexao = (e: unknown) => e instanceof ErroApi && (e.status === 0 || e.status >= 500);
const chaveDoPedido = () => crypto.randomUUID();

/** O item é de outro mundo que o desta aba na hora de enviar (a aba entrou ou saiu do modo de teste no meio da cadeia): não se envia, para o endereço não sair do mundo errado. */
class DeOutroMundo extends Error {
  constructor() {
    super('O item é de outro mundo.');
  }
}

function enviarItem<T>(item: ItemDaFila): Promise<T> {
  // o endereço sai do modo da aba (`cliente.ts`) na hora do envio: o item só vai se o mundo dele é o de agora (6.244.2)
  if (mundoDoItem(item) !== mundoAgora()) return Promise.reject(new DeOutroMundo());
  const { metodo, caminho, corpo } = rotaDoItem(item.acao);
  return pedir<T>(metodo, caminho, corpo, { cabecalhos: { [CABECALHO_DA_CHAVE]: item.chave }, prazoMs: PRAZO_DO_ENVIO_MS });
}

/** O que falta na ação para ela esperar na fila: o horário de agora no empenho que não o trazia (o servidor usaria o dele). */
function completar(acao: AcaoDaFila, feitoEm: string): AcaoDaFila {
  // a baixa e a volta valem a hora do toque, e não a do envio
  if (acao.tipo === 'baixar' && !acao.corpo.em) return { ...acao, corpo: { ...acao.corpo, em: feitoEm } };
  if (acao.tipo === 'voltou' && !acao.em) return { ...acao, em: feitoEm };
  return acao.tipo === 'empenhar' && !acao.corpo.empenhadaEm ? { ...acao, corpo: { ...acao.corpo, empenhadaEm: feitoEm } } : acao;
}

// sem o provedor (as telas fora do `_app`, os testes de peças soltas): envia direto, sem fila
const SEM_PROVEDOR: Fila = {
  semSinal: false,
  itens: [],
  enviando: false,
  fazer: (acao) => enviarItem({ chave: chaveDoPedido(), feitoEm: new Date().toISOString(), acao, recusa: null, mundo: mundoAgora() }),
  tentarAgora: () => {},
  tirarDaLista: () => {},
  trocarItens: () => false,
  exigirSinal: () => {},
};
const Contexto = createContext<Fila>(SEM_PROVEDOR);
export const useFila = (): Fila => useContext(Contexto);

function ler(chave: string): ItemDaFila[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(chave) ?? '[]');
    // o que a API recusou há mais de 7 dias já teve tempo de ser visto: sai sozinho (o dado guardado não fica no aparelho para sempre)
    return Array.isArray(v) ? (v as ItemDaFila[]).filter((i) => i && typeof i.chave === 'string' && i.acao && !(i.recusa && Date.now() - Date.parse(i.feitoEm) > PRAZO_DA_FILA_MS)).map(comNomesNovos) : [];
  } catch {
    return [];
  }
}
/** O que está guardado agora (a outra aba pode ter mexido); `null` se o armazenamento não responde. */
function lerSeHouver(chave: string): ItemDaFila[] | null {
  try {
    localStorage.getItem(chave);
  } catch {
    return null;
  }
  return ler(chave);
}
/** Grava a lista; devolve se gravou. Sem armazenamento (modo privado, ou cheio), a fila vale só enquanto a aba está aberta e segue pela memória. */
function gravar(chave: string, itens: ItemDaFila[]): boolean {
  try {
    if (itens.length) localStorage.setItem(chave, JSON.stringify(itens));
    else localStorage.removeItem(chave);
    return true;
  } catch {
    return false;
  }
}

/** Monta uma vez por pessoa (a `key` é o usuário): a fila é dela, e outra pessoa no mesmo aparelho nunca a envia. */
export function ProvedorDaFila({ usuarioId, ocorrenciasEmDesenvolvimento = false, children }: { usuarioId: string; /** O `eu` do real diz que as Ocorrências estão em desenvolvimento (6.244.2): o item do real fica guardado, e o provedor nem tenta enviá-lo (o real o recusaria). */ ocorrenciasEmDesenvolvimento?: boolean; children: ReactNode }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const armazenamento = `fila-sem-sinal:${usuarioId}`;
  // o que estava no ar quando o aplicativo fechou (a resposta nunca chegou) volta para a fila, com a mesma chave: a API não grava duas vezes
  const noAr = `${armazenamento}:em-voo`;
  const [itens, setItensDoEstado] = useState<ItemDaFila[]>(() => {
    const guardados = ler(armazenamento);
    const perdidos = ler(noAr).filter((i) => !guardados.some((g) => g.chave === i.chave)).map((i) => ({ ...i, acao: completar(i.acao, i.feitoEm) }));
    if (perdidos.length) gravar(armazenamento, [...guardados, ...perdidos]);
    gravar(noAr, []);
    return [...guardados, ...perdidos];
  });
  const itensRef = useRef(itens);
  const [online, setOnline] = useState(estaOnline);
  const [falhou, setFalhou] = useState(false);
  const falhouRef = useRef(false);
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);
  const cadeia = useRef<Promise<unknown>>(Promise.resolve());
  /** A chave do item que o laço está enviando agora: ele não pode ser tirado nem trocado da lista (a resposta pode já estar a caminho). */
  const enviandoChave = useRef<string | null>(null);
  /** A última gravação no armazenamento falhou: a cópia da memória é a verdadeira, e reler o armazenamento a trocaria por uma lista velha. */
  const semArmazenamento = useRef(false);
  const lerAgora = useCallback(() => (semArmazenamento.current ? null : lerSeHouver(armazenamento)), [armazenamento]);

  const setItens = useCallback(
    (f: (atual: ItemDaFila[]) => ItemDaFila[]) => {
      // duas abas da mesma pessoa: a mudança parte do que está guardado AGORA (a outra aba pode ter guardado ou enviado algo), e não da cópia desta aba; assim uma não apaga a outra
      const novo = f(lerAgora() ?? itensRef.current);
      itensRef.current = novo;
      setItensDoEstado(novo);
      semArmazenamento.current = !gravar(armazenamento, novo);
    },
    [armazenamento, lerAgora],
  );
  const marcarFalha = useCallback((v: boolean) => {
    falhouRef.current = v;
    setFalhou(v);
  }, []);
  // só o que é do mundo desta aba espera envio: o item feito no modo de teste nunca vai ao real, nem o do real ao espelho (6.244.2)
  const seguraOsReais = useRef(ocorrenciasEmDesenvolvimento);
  seguraOsReais.current = ocorrenciasEmDesenvolvimento;
  const doMundo = (i: ItemDaFila) => mundoDoItem(i) === mundoAgora() && !(mundoDoItem(i) === 'real' && seguraOsReais.current);
  const faltam = () => itensRef.current.some((i) => !i.recusa && doMundo(i));

  /** O que ainda está no ar (enviado na hora, sem resposta): guardado à parte, para o que o navegador matar com a aba não se perder. */
  const marcarNoAr = useCallback(
    (item: ItemDaFila, noArAgora: boolean) => {
      const l = ler(noAr).filter((i) => i.chave !== item.chave);
      gravar(noAr, noArAgora ? [...l, item] : l);
    },
    [noAr],
  );

  const enviarFila = useCallback(async () => {
    if (enviandoRef.current || !estaOnline() || !faltam()) return;
    enviandoRef.current = true;
    setEnviando(true);
    let enviados = 0;
    try {
      for (;;) {
        // a outra aba pode ter enviado este item: confere no que está guardado agora
        const agora = lerAgora();
        if (agora) {
          itensRef.current = agora;
          setItensDoEstado(agora);
        }
        const item = itensRef.current.find((i) => !i.recusa && doMundo(i));
        if (!item) break;
        // o servidor guarda a chave por 7 dias: um item mais velho não se reconheceria num reenvio e podia rodar de novo
        if (Date.now() - Date.parse(item.feitoEm) > PRAZO_DA_FILA_MS) {
          setItens((l) => l.map((i) => (i.chave === item.chave ? { ...i, recusa: MSG_MUITO_VELHO } : i)));
          enviados++;
          continue;
        }
        enviandoChave.current = item.chave;
        try {
          const r = await enviarItem<unknown>(item);
          setItens((l) => l.filter((i) => i.chave !== item.chave));
          marcarFalha(false);
          enviados++;
          // a ocorrência que a gravação devolveu entra na tela sem esperar a releitura (e uma releitura que começou antes do envio não a cobre)
          if (ehOcorrencia(r)) {
            await queryClient.cancelQueries({ queryKey: CHAVE_DO_SERVICO });
            guardarOcorrencia(queryClient, r);
          }
        } catch (e) {
          // a aba mudou de mundo no meio do envio, ou o servidor respondeu "módulo em desenvolvimento" (o `eu` estava velho): o item fica guardado, sem recusa e sem falta de sinal
          if (e instanceof DeOutroMundo || foiCancelado(e)) break;
          if (e instanceof ErroApi && e.status === 401) break; // a sessão terminou: a fila fica guardada e segue na próxima entrada
          if (e instanceof ErroApi && e.status >= 500) {
            // erro do servidor: tenta de novo mais tarde, mas um item que ele sempre devolve com erro não trava os de trás
            const falhas = (item.falhas ?? 0) + 1;
            if (falhas >= TENTATIVAS_COM_ERRO_DO_SERVIDOR) {
              setItens((l) => l.map((i) => (i.chave === item.chave ? { ...i, falhas, recusa: MSG_ERRO_DO_SERVIDOR } : i)));
              enviados++;
              continue;
            }
            setItens((l) => l.map((i) => (i.chave === item.chave ? { ...i, falhas } : i)));
            marcarFalha(true);
            break;
          }
          if (!(e instanceof ErroApi) || e.status === 0) {
            marcarFalha(true);
            break;
          }
          // a API recusou (outra pessoa finalizou antes, o prazo passou…): o item vai para "Não entraram", com a frase dela, e os seguintes seguem
          const frase = e.message;
          // o acionamento recusado leva junto o que dependia dele: não adianta mandar um a um para ouvir "Ocorrência não encontrada."
          const dependentes = new Set(dependentesDoAcionamento(itensRef.current, item));
          setItens((l) => l.map((i) => (i.chave === item.chave ? { ...i, recusa: frase } : dependentes.has(i.chave) && !i.recusa ? { ...i, recusa: MSG_SEM_OCORRENCIA } : i)));
          enviados++;
        } finally {
          enviandoChave.current = null;
        }
      }
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
    if (enviados) {
      void queryClient.invalidateQueries({ queryKey: ['ocorrencias'] });
      if (!faltam() && !falhouRef.current) {
        // o que a API recusou fica na lista "Não entraram", e o aviso não diz que tudo entrou
        if (itensRef.current.length) avisar({ texto: 'Alguns registros não entraram. Veja o que falta enviar.', atencao: true });
        else avisar({ texto: 'Tudo enviado.' });
      }
    }
  }, [avisar, lerAgora, marcarFalha, queryClient, setItens]);

  const guardarItem = useCallback(
    (item: ItemDaFila, aviso: string = AVISO_GUARDADO) => {
      setItens((l) => [...l, item]);
      // o aviso entra depois do que quem chamou diz ao terminar ("Andamento registrado…"): o último a falar é este
      setTimeout(() => avisar({ texto: aviso }), 0);
    },
    [avisar, setItens],
  );

  const fazer = useCallback(
    <T,>(acao: AcaoDaFila): Promise<T | null> => {
      // o item nasce no toque, com a hora do toque, e fica guardado no aparelho desde já (em "em voo"): se o navegador matar a aba antes da resposta, ele volta para a fila na próxima abertura
      const feitoEm = new Date().toISOString();
      const item: ItemDaFila = { chave: chaveDoPedido(), feitoEm, acao, recusa: null, mundo: mundoAgora() };
      marcarNoAr(item, true);
      const executar = async (): Promise<T | null> => {
        try {
          // com itens na fila, sem sinal ou com a conexão que falhou, a ação entra atrás dos itens: nada passa na frente
          if (faltam() || !estaOnline() || falhouRef.current) {
            // sem sinal, o item fica guardado; com sinal, só espera os anteriores, e o aviso diz isso
            guardarItem({ ...item, acao: completar(acao, feitoEm) }, !estaOnline() || falhouRef.current ? AVISO_GUARDADO : AVISO_NA_FILA);
            if (!falhouRef.current) void enviarFila();
            return null;
          }
          try {
            return await enviarItem<T>(item);
          } catch (e) {
            // a aba mudou de mundo enquanto o item esperava a vez: fica guardado, do mundo em que nasceu
            if (e instanceof DeOutroMundo) {
              guardarItem({ ...item, acao: completar(acao, feitoEm) });
              return null;
            }
            if (!ehFalhaDeConexao(e)) throw e;
            // não se sabe se a API gravou: o item guarda a MESMA chave, e a repetição não grava duas vezes
            marcarFalha(true);
            guardarItem({ ...item, acao: completar(acao, feitoEm) });
            return null;
          }
        } finally {
          marcarNoAr(item, false);
        }
      };
      // um de cada vez, na ordem em que a pessoa tocou
      const resultado = cadeia.current.then(executar, executar);
      cadeia.current = resultado.then(() => {}, () => {});
      return resultado;
    },
    [enviarFila, guardarItem, marcarFalha, marcarNoAr],
  );

  // a outra aba guardou ou enviou algo: a lista desta aba segue o que está guardado
  useEffect(() => {
    const mudou = (e: StorageEvent) => {
      if (e.key !== null && e.key !== armazenamento) return;
      const guardados = ler(armazenamento);
      itensRef.current = guardados;
      setItensDoEstado(guardados);
    };
    window.addEventListener('storage', mudou);
    return () => window.removeEventListener('storage', mudou);
  }, [armazenamento]);

  // o sinal voltou: tenta já; o aparelho avisa quando o sinal vai e volta
  useEffect(() => {
    const voltou = () => {
      setOnline(true);
      marcarFalha(false);
      void enviarFila();
    };
    const foi = () => setOnline(false);
    // a pessoa volta ao aplicativo: se o sinal já voltou, não precisa esperar o relógio
    const voltouAoAplicativo = () => {
      if (document.visibilityState === 'visible') {
        marcarFalha(false);
        void enviarFila();
      }
    };
    window.addEventListener('online', voltou);
    window.addEventListener('offline', foi);
    document.addEventListener('visibilitychange', voltouAoAplicativo);
    return () => {
      window.removeEventListener('online', voltou);
      window.removeEventListener('offline', foi);
      document.removeEventListener('visibilitychange', voltouAoAplicativo);
    };
  }, [enviarFila, marcarFalha]);

  // o que ficou guardado de antes (a pessoa fechou e abriu de novo) segue assim que o aplicativo abre
  useEffect(() => {
    void enviarFila();
  }, [enviarFila]);

  // a aba muda de mundo (o modo de teste liga ou desliga): a lista que a tela mostra e a contagem seguem o mundo de agora
  const espelho = useSyncExternalStore(aoMudarModo, emLaboratorio, () => false);
  const doMundoDaAba = useMemo(() => itens.filter((i) => mundoDoItem(i) === (espelho ? 'espelho' : 'real')), [itens, espelho]);
  const aEnviar = doMundoDaAba.filter((i) => !i.recusa).length;
  // voltou ao mundo de um item guardado (saiu do modo de teste, ou voltou a ele): o que é daqui segue
  useEffect(() => {
    void enviarFila();
  }, [espelho, ocorrenciasEmDesenvolvimento, enviarFila]);
  // a cada 30 s enquanto houver itens; o "Sair" pergunta e fechar a aba usa o aviso do navegador
  useEffect(() => {
    if (!aEnviar) return;
    const t = setInterval(() => {
      marcarFalha(false);
      void enviarFila();
    }, DE_QUANTO_EM_QUANTO_MS);
    return () => clearInterval(t);
  }, [aEnviar, enviarFila, marcarFalha]);
  useEffect(() => {
    registrarPendencia(CHAVE_DA_PENDENCIA, aEnviar > 0, aEnviar > 0 ? fraseDoSair(aEnviar) : undefined);
    if (!aEnviar) return;
    // a sessão que termina limpa as pendências (`descartarPendencias`): aí o aviso "Sair do site?" não faz sentido, e a fila segue guardada
    const avisarAoFechar = (e: BeforeUnloadEvent) => {
      if (haAlteracoesPendentes(CHAVE_DA_PENDENCIA)) e.preventDefault();
    };
    window.addEventListener('beforeunload', avisarAoFechar);
    return () => {
      window.removeEventListener('beforeunload', avisarAoFechar);
      registrarPendencia(CHAVE_DA_PENDENCIA, false);
    };
  }, [aEnviar]);

  const valor = useMemo<Fila>(
    () => ({
      semSinal: !online || falhou,
      itens: doMundoDaAba,
      enviando,
      fazer,
      tentarAgora: () => {
        marcarFalha(false);
        void enviarFila();
      },
      tirarDaLista: (chave) => setItens((l) => l.filter((i) => i.chave !== chave)),
      trocarItens: (f) => {
        const novo = f(lerAgora() ?? itensRef.current);
        if (!novo) return false;
        // o item que está saindo agora não se tira nem se troca: o pedido pode já estar no servidor (quem chamou segue pela API, atrás dele)
        const saindo = itensRef.current.find((i) => i.chave === enviandoChave.current);
        const nele = saindo && novo.find((i) => i.chave === saindo.chave);
        if (saindo && (!nele || JSON.stringify(nele) !== JSON.stringify(saindo))) return false;
        setItens(() => novo);
        return true;
      },
      exigirSinal: () => {
        if (!estaOnline() || falhouRef.current) throw new ErroApi(FRASE_SEM_SINAL, 0);
      },
    }),
    [lerAgora, online, falhou, doMundoDaAba, enviando, fazer, enviarFila, marcarFalha, setItens],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
