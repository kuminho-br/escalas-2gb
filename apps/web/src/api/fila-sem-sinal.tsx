// A fila sem sinal do registro de ocorrências (6.210.5): o envio. Cada gravação das ocorrências passa por `fazer`: com sinal e a fila vazia, vai na hora, com a chave do pedido; sem sinal, com itens na fila ou com a
// conexão que falhou, fica guardada no aparelho (`localStorage`, uma fila por pessoa) com a hora do toque e segue sozinha, na ordem, quando o sinal volta. A API grava uma vez só por chave: repetir um envio é seguro.
// A fila guarda só o que a pessoa fez, nunca uma cópia do serviço.
import { useQueryClient } from '@tanstack/react-query';
import { CABECALHO_DA_CHAVE } from 'contratos';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { registrarPendencia } from '@/componentes/AlteracoesPendentes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { rotaDoItem, type AcaoDaFila, type ItemDaFila } from '@/lib/fila-sem-sinal';
import { ErroApi, pedir } from './cliente';
import { ehOcorrencia, guardarOcorrencia } from './ocorrencias-cache';

/** Sem resposta neste prazo, o envio vale como falta de sinal e o item segue guardado. */
const PRAZO_DO_ENVIO_MS = 20_000;
/** Enquanto houver itens, o aparelho tenta de novo a cada tanto (além de quando o sinal volta e do "Tentar agora"). */
const DE_QUANTO_EM_QUANTO_MS = 30_000;
export const FRASE_SEM_SINAL = 'Sem sinal. Tente de novo quando o sinal voltar.';
const AVISO_GUARDADO = 'Guardado neste aparelho. Segue quando o sinal voltar.';
const CHAVE_DA_PENDENCIA = 'fila-sem-sinal';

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

const estaOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;
const ehFalhaDeConexao = (e: unknown) => e instanceof ErroApi && (e.status === 0 || e.status >= 500);
const chaveDoPedido = () => crypto.randomUUID();

function enviarItem<T>(item: ItemDaFila): Promise<T> {
  const { metodo, caminho, corpo } = rotaDoItem(item.acao);
  return pedir<T>(metodo, caminho, corpo, { cabecalhos: { [CABECALHO_DA_CHAVE]: item.chave }, prazoMs: PRAZO_DO_ENVIO_MS });
}

/** O que falta na ação para ela esperar na fila: o horário de agora no empenho que não o trazia (o servidor usaria o dele). */
function completar(acao: AcaoDaFila, feitoEm: string): AcaoDaFila {
  return acao.tipo === 'empenhar' && !acao.corpo.empenhadaEm ? { ...acao, corpo: { ...acao.corpo, empenhadaEm: feitoEm } } : acao;
}

// sem o provedor (as telas fora do `_app`, os testes de peças soltas): envia direto, sem fila
const SEM_PROVEDOR: Fila = {
  semSinal: false,
  itens: [],
  enviando: false,
  fazer: (acao) => enviarItem({ chave: chaveDoPedido(), feitoEm: new Date().toISOString(), acao, recusa: null }),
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
    return Array.isArray(v) ? (v as ItemDaFila[]).filter((i) => i && typeof i.chave === 'string' && i.acao) : [];
  } catch {
    return [];
  }
}
function gravar(chave: string, itens: ItemDaFila[]) {
  try {
    if (itens.length) localStorage.setItem(chave, JSON.stringify(itens));
    else localStorage.removeItem(chave);
  } catch {
    // sem armazenamento (modo privado cheio): a fila vale só enquanto a aba está aberta
  }
}

/** Monta uma vez por pessoa (a `key` é o usuário): a fila é dela, e outra pessoa no mesmo aparelho nunca a envia. */
export function ProvedorDaFila({ usuarioId, children }: { usuarioId: string; children: ReactNode }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const armazenamento = `fila-sem-sinal:${usuarioId}`;
  const [itens, setItensDoEstado] = useState<ItemDaFila[]>(() => ler(armazenamento));
  const itensRef = useRef(itens);
  const [online, setOnline] = useState(estaOnline);
  const [falhou, setFalhou] = useState(false);
  const falhouRef = useRef(false);
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);
  const cadeia = useRef<Promise<unknown>>(Promise.resolve());

  const setItens = useCallback(
    (f: (atual: ItemDaFila[]) => ItemDaFila[]) => {
      const novo = f(itensRef.current);
      itensRef.current = novo;
      setItensDoEstado(novo);
      gravar(armazenamento, novo);
    },
    [armazenamento],
  );
  const marcarFalha = useCallback((v: boolean) => {
    falhouRef.current = v;
    setFalhou(v);
  }, []);
  const faltam = () => itensRef.current.some((i) => !i.recusa);

  const enviarFila = useCallback(async () => {
    if (enviandoRef.current || !estaOnline() || !faltam()) return;
    enviandoRef.current = true;
    setEnviando(true);
    let enviados = 0;
    try {
      for (;;) {
        const item = itensRef.current.find((i) => !i.recusa);
        if (!item) break;
        try {
          const r = await enviarItem<unknown>(item);
          setItens((l) => l.filter((i) => i.chave !== item.chave));
          marcarFalha(false);
          enviados++;
          // a ocorrência que a gravação devolveu entra na tela sem esperar a releitura
          if (ehOcorrencia(r)) guardarOcorrencia(queryClient, r);
        } catch (e) {
          if (e instanceof ErroApi && e.status === 401) break; // a sessão terminou: a fila fica guardada e segue na próxima entrada
          if (!(e instanceof ErroApi) || ehFalhaDeConexao(e)) {
            marcarFalha(true);
            break;
          }
          // a API recusou (outra pessoa finalizou antes, o prazo passou…): o item vai para "Não entraram", com a frase dela, e os seguintes seguem
          const frase = e.message;
          setItens((l) => l.map((i) => (i.chave === item.chave ? { ...i, recusa: frase } : i)));
          enviados++;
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
  }, [avisar, marcarFalha, queryClient, setItens]);

  const guardarItem = useCallback(
    (item: ItemDaFila) => {
      setItens((l) => [...l, item]);
      // o aviso entra depois do que quem chamou diz ao terminar ("Andamento registrado…"): o último a falar é este
      setTimeout(() => avisar({ texto: AVISO_GUARDADO }), 0);
    },
    [avisar, setItens],
  );

  const fazer = useCallback(
    <T,>(acao: AcaoDaFila): Promise<T | null> => {
      const executar = async (): Promise<T | null> => {
        const feitoEm = new Date().toISOString();
        const item: ItemDaFila = { chave: chaveDoPedido(), feitoEm, acao, recusa: null };
        // com itens na fila, sem sinal ou com a conexão que falhou, a ação entra atrás dos itens: nada passa na frente
        if (faltam() || !estaOnline() || falhouRef.current) {
          guardarItem({ ...item, acao: completar(acao, feitoEm) });
          if (!falhouRef.current) void enviarFila();
          return null;
        }
        try {
          return await enviarItem<T>(item);
        } catch (e) {
          if (!ehFalhaDeConexao(e)) throw e;
          // não se sabe se a API gravou: o item guarda a MESMA chave, e a repetição não grava duas vezes
          marcarFalha(true);
          guardarItem({ ...item, acao: completar(acao, feitoEm) });
          return null;
        }
      };
      // um de cada vez, na ordem em que a pessoa tocou
      const resultado = cadeia.current.then(executar, executar);
      cadeia.current = resultado.then(() => {}, () => {});
      return resultado;
    },
    [enviarFila, guardarItem, marcarFalha],
  );

  // o sinal voltou: tenta já; o aparelho avisa quando o sinal vai e volta
  useEffect(() => {
    const voltou = () => {
      setOnline(true);
      marcarFalha(false);
      void enviarFila();
    };
    const foi = () => setOnline(false);
    window.addEventListener('online', voltou);
    window.addEventListener('offline', foi);
    return () => {
      window.removeEventListener('online', voltou);
      window.removeEventListener('offline', foi);
    };
  }, [enviarFila, marcarFalha]);

  // o que ficou guardado de antes (a pessoa fechou e abriu de novo) segue assim que o aplicativo abre
  useEffect(() => {
    void enviarFila();
  }, [enviarFila]);

  const aEnviar = itens.filter((i) => !i.recusa).length;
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
    registrarPendencia(CHAVE_DA_PENDENCIA, aEnviar > 0);
    if (!aEnviar) return;
    const avisarAoFechar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisarAoFechar);
    return () => {
      window.removeEventListener('beforeunload', avisarAoFechar);
      registrarPendencia(CHAVE_DA_PENDENCIA, false);
    };
  }, [aEnviar]);

  const valor = useMemo<Fila>(
    () => ({
      semSinal: !online || falhou,
      itens,
      enviando,
      fazer,
      tentarAgora: () => {
        marcarFalha(false);
        void enviarFila();
      },
      tirarDaLista: (chave) => setItens((l) => l.filter((i) => i.chave !== chave)),
      trocarItens: (f) => {
        const novo = f(itensRef.current);
        if (!novo) return false;
        setItens(() => novo);
        return true;
      },
      exigirSinal: () => {
        if (!estaOnline() || falhouRef.current) throw new ErroApi(FRASE_SEM_SINAL, 0);
      },
    }),
    [online, falhou, itens, enviando, fazer, enviarFila, marcarFalha, setItens],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
