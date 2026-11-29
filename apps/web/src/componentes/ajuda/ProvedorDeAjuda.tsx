import { useLocation } from '@tanstack/react-router';
import type { ChaveDeAjuda } from 'contratos';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { JanelaDeAjuda } from './JanelaDeAjuda';

type Ajuda = { aberta: ChaveDeAjuda | null; alternar: (chave: ChaveDeAjuda, origem: HTMLElement | null) => void; fechar: () => void; /** fecha só se a janela aberta é a desta chave (a função que a explica foi desligada) */ fecharSe: (chave: ChaveDeAjuda) => void };
const ContextoDaAjuda = createContext<Ajuda | null>(null);

/** Quem controla a janela da ajuda (6.91): uma só por vez (abrir outra troca o conteúdo), e sair da tela a fecha. Fica na casca, em volta de todas as telas. */
export function ProvedorDeAjuda({ children }: { children: ReactNode }) {
  const [aberta, setAberta] = useState<ChaveDeAjuda | null>(null);
  // o botão que abriu: o foco volta a ele quando a janela fecha
  const origem = useRef<HTMLElement | null>(null);
  // fecha ao mudar de tela, e não ao escolher um item dela (em Militares, Turnos e Escalas o item escolhido muda o endereço): vale o primeiro trecho do caminho
  const tela = useLocation({ select: (l) => l.pathname.split('/')[1] ?? '' });
  useEffect(() => setAberta(null), [tela]);
  const fechar = useCallback(() => {
    setAberta(null);
    origem.current?.focus();
  }, []);
  const alternar = useCallback((chave: ChaveDeAjuda, de: HTMLElement | null) => {
    origem.current = de;
    setAberta((atual) => (atual === chave ? null : chave));
  }, []);
  const fecharSe = useCallback((chave: ChaveDeAjuda) => setAberta((atual) => (atual === chave ? null : atual)), []);
  const valor = useMemo(() => ({ aberta, alternar, fechar, fecharSe }), [aberta, alternar, fechar, fecharSe]);
  return (
    <ContextoDaAjuda.Provider value={valor}>
      {children}
      {aberta && <JanelaDeAjuda chave={aberta} aoFechar={fechar} />}
    </ContextoDaAjuda.Provider>
  );
}

/** Sem o provedor (uma tela fora da casca), não há janela: o botão não aparece. */
export const useAjuda = () => useContext(ContextoDaAjuda);
