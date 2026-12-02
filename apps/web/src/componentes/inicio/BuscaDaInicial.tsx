import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, type LinkProps } from '@tanstack/react-router';
import { Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaDaBusca } from '@/api/consulta';
import type { Eu } from '@/api/eu';
import { modulosQueCasam } from '@/lib/busca-da-inicial';
import { cn } from '@/lib/utils';

const LETRAS_PARA_MILITARES = 3;
const PAUSA = 300;
const MAXIMO = 5;

type Opcao = { chave: string; para: LinkProps['to']; params?: Record<string, string>; busca?: Record<string, string>; corpo: ReactNode };

/** O texto, depois de `PAUSA` ms parado; '' enquanto for curto demais para procurar militar. */
function useTextoParado(texto: string): string {
  const [parado, setParado] = useState('');
  useEffect(() => {
    if (texto.length < LETRAS_PARA_MILITARES) return setParado('');
    const t = setTimeout(() => setParado(texto), PAUSA);
    return () => clearTimeout(t);
  }, [texto]);
  return parado;
}

/**
 * A busca da tela inicial (6.102.1), na base da foto: acha módulos (no próprio site) e militares (pela Consulta, a partir de 3 letras e depois de uma pausa).
 * Ctrl K (ou ⌘K) leva o foco a ela. As setas andam pelas opções, Enter abre, Esc fecha.
 */
export function BuscaDaInicial({ eu, agora }: { eu: Eu; agora: Date }) {
  const id = useId();
  const navigate = useNavigate();
  const caixa = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [aberta, setAberta] = useState(false);
  const [escolhida, setEscolhida] = useState(-1);
  const termo = texto.trim();
  const parado = useTextoParado(termo);

  useEffect(() => {
    const atalho = (e: globalThis.KeyboardEvent) => {
      // com uma janela aberta, o atalho não rouba o foco dela
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      caixa.current?.focus();
      setAberta(true);
    };
    window.addEventListener('keydown', atalho);
    return () => window.removeEventListener('keydown', atalho);
  }, []);

  const comMilitares = termo.length >= LETRAS_PARA_MILITARES;
  const consulta = useQuery({ ...consultaDaBusca(parado, ''), enabled: comMilitares && parado === termo });
  const emDia = parado === termo && !consulta.isPending;
  const achados = comMilitares && emDia && !consulta.error ? (consulta.data?.militares ?? []) : [];

  const modulos: Opcao[] = modulosQueCasam(eu, termo, agora)
    .slice(0, MAXIMO)
    .map((m) => ({ chave: `modulo-${m.id}`, para: m.para, corpo: <Linha titulo={m.nome} detalhe={m.situacao} /> }));
  const militares: Opcao[] = achados.slice(0, MAXIMO).map((m) => ({
    chave: `militar-${m.id}`,
    para: '/peculio/militar/$id',
    params: { id: m.id },
    // o "Voltar" da ficha cai na pesquisa com o mesmo texto
    busca: { de: 'pesquisa', texto: termo },
    corpo: <Linha titulo={`${m.postoGrad} ${m.nomeGuerra}`} detalhe={`${m.matricula}, ${m.lotacaoCaminho ?? 'Sem lotação'}`} />,
  }));
  if (militares.length > 0) militares.push({ chave: 'todos', para: '/peculio/pesquisar', busca: { texto: termo }, corpo: <span className="font-medium underline underline-offset-4">Ver todos no Pecúlio Digital</span> });
  const aviso = !comMilitares ? null : !emDia ? 'Buscando militares…' : consulta.error ? mensagemDe(consulta.error) : achados.length === 0 ? 'Nenhum militar com esse nome.' : null;

  const opcoes = [...modulos, ...militares];
  const mostrar = aberta && termo !== '' && (opcoes.length > 0 || aviso !== null);
  const atual = mostrar ? opcoes[escolhida] : undefined;
  const idDaOpcao = (o: Opcao) => `${id}-${o.chave}`;
  const irPara = (o: Opcao) => navigate({ to: o.para, params: o.params as never, search: o.busca as never });

  const teclas = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setAberta(false);
      setEscolhida(-1);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setAberta(true);
      const passo = e.key === 'ArrowDown' ? 1 : -1;
      setEscolhida((n) => (opcoes.length === 0 ? -1 : n < 0 ? (passo > 0 ? 0 : opcoes.length - 1) : (n + passo + opcoes.length) % opcoes.length));
    } else if (e.key === 'Enter' && atual) {
      e.preventDefault();
      void irPara(atual);
    }
  };

  const grupo = (nome: string, itens: Opcao[]) =>
    itens.length > 0 && (
      <ul role="group" aria-labelledby={`${id}-${nome}`} className="grid">
        <li role="presentation" id={`${id}-${nome}`} className="px-3 pt-2 pb-1 text-apoio text-apagado">{nome}</li>
        {itens.map((o) => (
          <li key={o.chave} role="presentation">
            <Link
              id={idDaOpcao(o)}
              role="option"
              aria-selected={atual === o}
              tabIndex={-1}
              to={o.para}
              params={o.params as never}
              search={o.busca as never}
              ref={(el) => {
                if (el && atual === o) el.scrollIntoView?.({ block: 'nearest' });
              }}
              onMouseMove={() => setEscolhida(opcoes.indexOf(o))}
              className={cn('flex min-h-[var(--altura-controle)] flex-col justify-center px-3 py-1', atual === o && 'bg-passa')}
            >
              {o.corpo}
            </Link>
          </li>
        ))}
      </ul>
    );

  return (
    // ao sair o foco de dentro (a caixa e a lista), a lista fecha
    <div role="search" className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setAberta(false)}>
      <div className="focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-limao">
        <label className="caixa-de-busca flex h-[50px] items-center gap-3 pr-3 pl-4 md:h-14">
          <Search aria-hidden className="size-5 flex-none text-vinho" />
          <input
            ref={caixa}
            type="text"
            role="combobox"
            aria-label="Buscar militar ou módulo"
            aria-expanded={mostrar}
            aria-controls={`${id}-lista`}
            aria-activedescendant={atual ? idDaOpcao(atual) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            placeholder="Buscar militar ou módulo"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setAberta(true);
              setEscolhida(-1);
            }}
            onFocus={() => setAberta(true)}
            onKeyDown={teclas}
            className="h-full min-w-0 flex-1 bg-transparent text-nome outline-none focus-visible:outline-hidden"
          />
          <kbd aria-hidden className="hidden flex-none rounded-controle border border-current/25 px-2 py-0.5 font-sans text-apoio font-semibold opacity-70 md:inline">Ctrl K</kbd>
        </label>
      </div>
      {mostrar && (
        // o clique numa opção não tira o foco da caixa (há navegadores que não focam um link clicado, e a lista fecharia antes do clique)
        <div onMouseDown={(e) => e.preventDefault()} className="absolute inset-x-0 top-full z-20 mt-1 max-h-[min(360px,60vh)] overflow-y-auto rounded-controle border border-linha bg-popover pb-1 text-popover-foreground shadow-por-cima">
          <div id={`${id}-lista`} role="listbox" aria-label="Resultados">
            {grupo('Módulos', modulos)}
            {grupo('Militares', militares)}
          </div>
          {aviso && <p role="status" className="px-3 py-2 text-apoio text-apagado">{aviso}</p>}
        </div>
      )}
    </div>
  );
}

function Linha({ titulo, detalhe }: { titulo: string; detalhe: string }) {
  return (
    <>
      <b className="font-cond text-corpo font-semibold">{titulo}</b>
      <small className="truncate text-apoio text-apagado">{detalhe}</small>
    </>
  );
}
