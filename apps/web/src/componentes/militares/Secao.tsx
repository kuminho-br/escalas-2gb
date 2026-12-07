import { MSG_SEM_PECULIO } from 'contratos';
import { ChevronRight } from 'lucide-react';
import { useContext, useId, useState, type ReactNode } from 'react';
import { DentroDaFichaNova, EdicaoAberta } from '@/componentes/ficha-do-militar/contexto';
import { CartaoDaSecao } from '@/componentes/minha-ficha/CartaoDaSecao';
import { cn } from '@/lib/utils';

const CHAVE_DA_MEMORIA = 'ficha:recolhidas';

/** O que a pessoa deixou recolhido (true) ou aberto (false) em cada seção, por título. Sem armazenamento (janela anônima, bloqueio), vale o padrão. */
function lerMemoria(): Record<string, boolean> {
  try {
    const texto = localStorage.getItem(CHAVE_DA_MEMORIA);
    const lido: unknown = texto ? JSON.parse(texto) : null;
    return lido && typeof lido === 'object' && !Array.isArray(lido) ? (lido as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}
function guardarNaMemoria(titulo: string, recolhida: boolean) {
  try {
    localStorage.setItem(CHAVE_DA_MEMORIA, JSON.stringify({ ...lerMemoria(), [titulo]: recolhida }));
  } catch {
    // sem armazenamento, a escolha vale só enquanto a ficha está na tela
  }
}

/**
 * Bloco da ficha (dentro do FichaPainel, que desenha a moldura e as linhas entre os blocos): título, conteúdo e, opcionalmente, ações à direita do título.
 * Toda seção recolhe e abre pelo botão do título, que mostra o `resumo` só com a seção recolhida (aberta, o conteúdo logo abaixo já diz o mesmo). Começa aberta (ou recolhida, com `recolhidaDeInicio`), a menos que a pessoa já tenha escolhido:
 * a escolha de cada seção fica guardada no navegador (`localStorage['ficha:recolhidas']`, por título) e vale nas fichas de todos os militares. As `acoes` só aparecem com a seção aberta.
 * Na ficha refeita (6.130) ela é um cartão sempre aberto, com as `acoes` à direita do título; e, com a seção aberta para edição ali, só o conteúdo (o cartão de fora já tem o título).
 */
export function Secao({ titulo, acoes, resumo, recolhidaDeInicio = false, children }: { titulo: string; acoes?: ReactNode; resumo?: string; recolhidaDeInicio?: boolean; children: ReactNode }) {
  const [aberta, setAberta] = useState(() => !(lerMemoria()[titulo] ?? recolhidaDeInicio));
  const idConteudo = useId();
  const naFichaNova = useContext(DentroDaFichaNova);
  const emEdicao = useContext(EdicaoAberta);
  const alternar = () => {
    guardarNaMemoria(titulo, aberta);
    setAberta(!aberta);
  };
  if (emEdicao) return <>{children}</>;
  if (naFichaNova) return <CartaoDaSecao titulo={titulo} lateral={acoes}>{children}</CartaoDaSecao>;
  return (
    <section className="p-4">
      <header className={cn('flex items-center justify-between gap-2', aberta && 'mb-3')}>
        <h3 className="min-w-0 flex-1 font-cond text-lg font-semibold">
          <button type="button" aria-expanded={aberta} aria-controls={idConteudo} onClick={alternar} className="flex w-full items-center gap-2 text-left">
            <ChevronRight className={cn('size-4 shrink-0 transition-transform', aberta && 'rotate-90')} aria-hidden />
            <span>{titulo}</span>
            {!aberta && resumo && <span className="truncate font-sans text-sm font-normal text-apagado">{resumo}</span>}
          </button>
        </h3>
        {aberta && acoes}
      </header>
      {aberta && <div id={idConteudo}>{children}</div>}
    </section>
  );
}

/** Bloquear não é esconder: o bloco sem permissão aparece só para leitura, e esta frase diz por quê (por padrão, que o bloco é do Pecúlio). */
export function DonoDoBloco({ texto = MSG_SEM_PECULIO }: { texto?: string }) {
  return <p className="mb-3 rounded-md bg-pendencia-fundo px-3 py-2 text-sm text-pendencia">{texto}</p>;
}

/** O que a tela diz perto do campo quando uma lista (postos, tipos de afastamento) não carrega: sem isso o botão ficaria apagado sem explicação. */
export const LISTA_NAO_CARREGOU = 'Não deu para carregar a lista. Recarregue a página.';
export const LISTA_NAO_ATUALIZOU = 'Não deu para atualizar.';

/**
 * O aviso de uma lista (postos, funções, tipos) que falhou: sem lista na tela, "não deu para carregar" (o campo fica sem opções); com a lista já carregada,
 * só um aviso pequeno de que não atualizou (as opções que estão na tela continuam valendo).
 */
export function avisoDaLista(consulta: { isError: boolean; data?: unknown }): string | undefined {
  if (!consulta.isError) return undefined;
  return consulta.data ? LISTA_NAO_ATUALIZOU : LISTA_NAO_CARREGOU;
}

export const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
