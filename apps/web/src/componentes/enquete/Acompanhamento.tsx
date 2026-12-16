import { useQuery } from '@tanstack/react-query';
import type { Acompanhamento as Dados, CategoriaDaEnquete, MinhaEnquete, PessoaDaEnquete } from 'contratos';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { baixarRelatorioDaEnquete, consultaAcompanhamento, marcarVisto } from '@/api/enquete';
import { RecadoDaEnquete, TopoDaEnquete } from '@/componentes/enquete/TopoDaEnquete';
import { diaEMes, diaMesEHora, prazo } from '@/componentes/enquete/datas';
import { Espera } from '@/componentes/resposta/Espera';
import { podeAnimar } from '@/lib/entrada-no-modulo';
import { normalizarBusca } from '@/lib/texto';
import { cn } from '@/lib/utils';

type Estado = Pick<Dados, 'participacao' | 'grupos' | 'apuracao' | 'ultimaOrdem'>;
/** O que está desenhado: o estado, o de que ele andou (para as setas e os brilhos), se é a volta (FLIP mais lento) e se já é o de agora (então se marca o visto). */
type Quadro = { agora: Estado; antes: Estado | null; volta: boolean; atual: boolean };

const TOPO_DO_RANKING = 10;
/** Quanto "Desde a sua última visita" fica à vista. */
const DESDE_POR = 6000;
const SEM_COPIA = 'Não deu para copiar por aqui. Selecione os nomes na lista.';

const estadoDe = (d: Estado): Estado => ({ participacao: d.participacao, grupos: d.grupos, apuracao: d.apuracao, ultimaOrdem: d.ultimaOrdem });
const naVolta = (d: Dados) => d.antes !== null && d.antes.ultimaOrdem < d.ultimaOrdem;
const por = (a: number, b: number) => `${b ? (a / b) * 100 : 0}%`;

/** As barras da participação, da maior para a menor (6.189); no empate, pelo nome, para a ordem não pular entre uma resposta e outra. Grupo sem ninguém conta como zero. */
const daMaiorParticipacao = (grupos: Dados['grupos']) => {
  const taxa = (g: Dados['grupos'][number]) => (g.total ? g.votaram / g.total : 0);
  return [...grupos].sort((a, b) => taxa(b) - taxa(a) || a.nome.localeCompare(b.nome, 'pt-BR'));
};

/** A sala dos oficiais (6.122, mockup `oficiais`): a participação, a apuração em ranking, quem falta e os votos; ao vivo, e na volta anda do que o oficial viu até o de agora. */
export function Acompanhamento({ minha }: { minha: NonNullable<MinhaEnquete> }) {
  const consulta = useQuery(consultaAcompanhamento(minha.enquete.id));
  if (consulta.data) return <Sala minha={minha} dados={consulta.data} />;
  if (consulta.error) return <RecadoDaEnquete><p role="alert">{mensagemDe(consulta.error)}</p></RecadoDaEnquete>;
  return <RecadoDaEnquete><Espera /></RecadoDaEnquete>;
}

function Sala({ minha, dados }: { minha: NonNullable<MinhaEnquete>; dados: Dados }) {
  const categorias = [...minha.categorias].sort((a, b) => a.ordem - b.ordem);
  const { encerrada, fechaEm, id } = minha.enquete;
  // a volta: a tela abre no que o oficial viu e, no quadro seguinte, anda até o de agora
  const [quadro, setQuadro] = useState<Quadro>(() => (naVolta(dados) ? { agora: dados.antes!, antes: null, volta: false, atual: false } : { agora: estadoDe(dados), antes: null, volta: false, atual: true }));
  const [desde, setDesde] = useState<number | null>(null);
  const esperaAVolta = useRef(!quadro.atual);
  useEffect(() => {
    if (!esperaAVolta.current) return;
    const t = requestAnimationFrame(() => {
      esperaAVolta.current = false;
      const antes = dados.antes!;
      setQuadro({ agora: estadoDe(dados), antes, volta: true, atual: true });
      setDesde(dados.participacao.votaram - antes.participacao.votaram);
    });
    return () => cancelAnimationFrame(t);
    // a volta é da primeira resposta da visita
  }, []);
  // ao vivo: cada resposta nova anda do que está à vista até ela
  const lido = useRef(dados);
  useEffect(() => {
    if (lido.current === dados) return;
    lido.current = dados;
    esperaAVolta.current = false;
    setQuadro((q) => {
      const mudou = q.agora.ultimaOrdem !== dados.ultimaOrdem;
      return mudou ? { agora: estadoDe(dados), antes: q.agora, volta: false, atual: true } : { ...q, agora: estadoDe(dados), atual: true };
    });
  }, [dados]);
  useEffect(() => {
    if (desde === null) return;
    const t = setTimeout(() => setDesde(null), DESDE_POR);
    return () => clearTimeout(t);
  }, [desde]);
  // a marca do visto: o último voto mostrado, uma vez por voto (vale mesmo se o navegador fechar sem aviso)
  const marcado = useRef<number | null>(null);
  useEffect(() => {
    if (!quadro.atual || marcado.current === quadro.agora.ultimaOrdem) return;
    marcado.current = quadro.agora.ultimaOrdem;
    marcarVisto(id, quadro.agora.ultimaOrdem);
  }, [quadro, id]);

  const { agora, antes } = quadro;
  const ranks = useRef<HTMLDivElement>(null);
  usarTrocaDePosicao(ranks, quadro);
  const { votaram, total } = agora.participacao;
  const mudou = antes !== null && antes.participacao.votaram !== votaram;
  // o relatório em PDF (6.233): o servidor o monta na hora, com os números de agora
  const [baixando, setBaixando] = useState(false);
  const [erroDoRelatorio, setErroDoRelatorio] = useState('');
  async function baixarRelatorio() {
    // ocupado, não desligado: o botão desligado perde o foco do teclado
    if (baixando) return;
    setBaixando(true);
    setErroDoRelatorio('');
    try {
      await baixarRelatorioDaEnquete(id);
    } catch (e) {
      setErroDoRelatorio(mensagemDe(e));
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div className="ti enq-of-pagina">
      <div className="enq-of">
        <TopoDaEnquete>
          <span className="prazo">{encerrada ? `A votação terminou em ${diaEMes(fechaEm)}` : `Votação aberta até ${prazo(fechaEm)}`}</span>
          <button type="button" className="of-baixar" aria-busy={baixando} aria-disabled={baixando} onClick={() => void baixarRelatorio()}>{baixando ? 'Baixando…' : 'Baixar o relatório em PDF'}</button>
        </TopoDaEnquete>
        {erroDoRelatorio && <p role="alert" className="of-erro">{erroDoRelatorio}</p>}
        {desde !== null && desde > 0 && (
          <p role="status" className="of-desde">Desde a sua última visita: <b>+{desde}</b> {desde === 1 ? 'voto' : 'votos'}</p>
        )}
        <section className="of-painel of-part" aria-label="Participação">
          <div className="grande">
            <b key={votaram} className={cn(mudou && 'enq-brilha')}>{votaram}</b>
            <span>de {total} votaram</span>
            <em>{total ? Math.round((votaram / total) * 100) : 0}%</em>
          </div>
          <span aria-hidden className="enq-barra geral"><i style={{ width: por(votaram, total) }} /></span>
          <ul className="of-grupos">
            {daMaiorParticipacao(agora.grupos).map((g) => {
              const era = antes?.grupos.find((x) => x.nome === g.nome);
              return (
                <li key={g.nome}>
                  <span>{g.nome}</span>
                  <span aria-hidden className="enq-barra"><i style={{ width: por(g.votaram, g.total) }} /></span>
                  <b key={g.votaram} className={cn(antes && era?.votaram !== g.votaram && 'enq-brilha')}>{g.votaram} de {g.total}</b>
                </li>
              );
            })}
          </ul>
        </section>
        <div ref={ranks} className="of-rank">
          {categorias.map((c) => (
            <Ranking key={c.id} categoria={c} agora={agora} antes={antes} encerrada={encerrada} />
          ))}
        </div>
        <div className="of-baixo">
          <Faltam dados={dados} grupos={agora.grupos.map((g) => g.nome)} />
          <Votos dados={dados} categorias={categorias} grupos={agora.grupos.map((g) => g.nome)} novosDepoisDe={antes?.ultimaOrdem ?? null} />
        </div>
      </div>
    </div>
  );
}

const Nome = ({ pessoa }: { pessoa: PessoaDaEnquete }) => (
  <b className="enq-nome"><i>{pessoa.posto}</i> {pessoa.nomeGuerra}</b>
);

function Ranking({ categoria, agora, antes, encerrada }: { categoria: CategoriaDaEnquete; agora: Estado; antes: Estado | null; encerrada: boolean }) {
  const [todos, setTodos] = useState(false);
  const ranking = agora.apuracao.find((a) => a.categoriaId === categoria.id)?.ranking ?? [];
  const velho = antes?.apuracao.find((a) => a.categoriaId === categoria.id)?.ranking ?? null;
  const maior = ranking[0]?.votos || 1;
  return (
    <section className="of-painel" aria-label={categoria.nome}>
      <header>
        <h2>{categoria.nome}</h2>
        <small>{encerrada ? 'Resultado' : 'Apuração parcial'}</small>
      </header>
      {ranking.length ? (
        <ol className={cn(todos && 'todos')}>
          {(todos ? ranking : ranking.slice(0, TOPO_DO_RANKING)).map(({ votado, votos }, i) => {
            const lugarAntes = velho ? velho.findIndex((x) => x.votado.id === votado.id) + 1 : 0;
            const subiu = lugarAntes > i + 1 ? lugarAntes - i - 1 : 0;
            const eram = velho?.find((x) => x.votado.id === votado.id)?.votos;
            return (
              <li key={votado.id} data-id={`${categoria.id}:${votado.id}`} title={subiu ? `Subiu ${subiu} ${subiu === 1 ? 'posição' : 'posições'}` : undefined}>
                <span className="pos">{i + 1}</span>
                <span className="quem"><Nome pessoa={votado} /><small>{votado.lotacao}</small></span>
                <span className="sobe">{subiu || ''}</span>
                <b key={votos} className={cn('v', velho && eram !== votos && 'enq-brilha')}>{votos}</b>
                <span aria-hidden className="enq-barra"><i style={{ width: por(votos, maior) }} /></span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="of-vazio">Nenhum voto ainda.</p>
      )}
      {ranking.length > TOPO_DO_RANKING && (
        <button type="button" className="of-ver" onClick={() => setTodos((t) => !t)}>{todos ? 'Ver só os 10 primeiros' : 'Ver todos'}</button>
      )}
    </section>
  );
}

/** Os militares trocam de posição deslizando (1100 ms na volta, 600 ms ao vivo); só os 10 primeiros de cada ranking se animam. */
function usarTrocaDePosicao(ranks: React.RefObject<HTMLDivElement | null>, quadro: Quadro) {
  const lugares = useRef(new Map<string, { x: number; y: number }>());
  const desenhado = useRef(quadro);
  useLayoutEffect(() => {
    const raiz = ranks.current;
    if (!raiz) return;
    const base = raiz.getBoundingClientRect();
    const linhas = [...raiz.querySelectorAll<HTMLElement>('li[data-id]')];
    const agora = new Map(linhas.map((li) => {
      const r = li.getBoundingClientRect();
      return [li.dataset.id!, { x: r.left - base.left, y: r.top - base.top }];
    }));
    if (desenhado.current !== quadro && quadro.antes && podeAnimar()) {
      const duracao = quadro.volta ? 1100 : 600;
      for (const li of linhas) {
        if ([...li.parentElement!.children].indexOf(li) >= TOPO_DO_RANKING) continue;
        const a = lugares.current.get(li.dataset.id!);
        const d = agora.get(li.dataset.id!)!;
        if (!a) li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duracao });
        else if (a.x !== d.x || a.y !== d.y) li.animate([{ transform: `translate(${a.x - d.x}px,${a.y - d.y}px)`, zIndex: 2, background: 'var(--casco3)' }, { transform: 'none', zIndex: 2, background: 'var(--casco)' }], { duration: duracao, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }
    desenhado.current = quadro;
    lugares.current = agora;
  });
}

function Filtro({ grupos, valor, aoMudar }: { grupos: string[]; valor: string | null; aoMudar: (g: string | null) => void }) {
  return (
    <div className="of-filtro" role="group" aria-label="Unidade">
      {[null, ...grupos].map((g) => (
        <button key={g ?? ''} type="button" aria-pressed={valor === g} onClick={() => aoMudar(g)}>{g ?? 'Todas'}</button>
      ))}
    </div>
  );
}

const MARCA_DA_CONTA = { 'sem-conta': ['sem', 'Sem conta', ', sem conta'], 'nao-ativada': ['nao', 'Conta não ativada', ', conta não ativada'], ativa: null } as const;

function Faltam({ dados, grupos }: { dados: Dados; grupos: string[] }) {
  const titulo = useId();
  const [grupo, setGrupo] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const lista = dados.faltam.filter((f) => !grupo || f.grupo === grupo);

  async function copiar() {
    const texto = ['Ainda não votaram nos destaques do 2º GB:', ...lista.map((f) => `${f.posto} ${f.nomeGuerra} (${f.lotacao})${MARCA_DA_CONTA[f.conta]?.[2] ?? ''}`)].join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      setAviso(`Lista copiada: ${lista.length} ${lista.length === 1 ? 'nome' : 'nomes'}.`);
    } catch {
      setAviso(SEM_COPIA);
    }
  }

  return (
    <section className="of-painel of-faltam" aria-labelledby={titulo}>
      <header>
        <h2 id={titulo}>Ainda não votaram <span className="n">{dados.faltam.length}</span></h2>
        <button type="button" className="of-copiar" onClick={() => void copiar()}>Copiar a lista</button>
        <Filtro grupos={grupos} valor={grupo} aoMudar={(g) => { setGrupo(g); setAviso(''); }} />
        <span role="status" className="of-copiou">{aviso}</span>
      </header>
      <div className="of-rol">
        <ul>
          {lista.map((f) => {
            const marca = MARCA_DA_CONTA[f.conta];
            return (
              <li key={f.id}>
                <Nome pessoa={f} />
                <small>{f.lotacao}</small>
                {marca && <span className={cn('of-marca', marca[0])}>{marca[1]}</span>}
              </li>
            );
          })}
          {!lista.length && <li><small>Ninguém falta votar aqui.</small></li>}
        </ul>
      </div>
    </section>
  );
}

const CURTO = { operacional: 'Operacional', administrativo: 'Administrativo' } as const;

function Votos({ dados, categorias, grupos, novosDepoisDe }: { dados: Dados; categorias: CategoriaDaEnquete[]; grupos: string[]; novosDepoisDe: number | null }) {
  const [busca, setBusca] = useState('');
  const [grupo, setGrupo] = useState<string | null>(null);
  const q = normalizarBusca(busca);
  const lista = dados.votos.filter((v) => (!grupo || v.votante.grupo === grupo) && (!q || [v.votante, ...v.escolhas.map((e) => e.votado)].some((p) => normalizarBusca(p.nomeGuerra).includes(q))));
  return (
    <section className="of-painel of-votos" aria-label="Votos">
      <header>
        <h2>Votos</h2>
        <label className="enq-busca">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
          <input type="search" aria-label="Buscar por um nome" placeholder="Buscar por um nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <Filtro grupos={grupos} valor={grupo} aoMudar={setGrupo} />
      </header>
      <div className="of-rol">
        <table>
          <thead>
            <tr>
              <th scope="col">Quem votou</th>
              {categorias.map((c) => <th key={c.id} scope="col">{CURTO[c.arte]}</th>)}
              <th scope="col">Quando</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((v) => (
              <tr key={v.votante.id} className={cn(novosDepoisDe !== null && v.ordem > novosDepoisDe && 'nova')}>
                <td><Nome pessoa={v.votante} /><small>{v.votante.lotacao}</small></td>
                {categorias.map((c) => {
                  const p = v.escolhas.find((e) => e.categoriaId === c.id)?.votado;
                  return <td key={c.id} data-r={CURTO[c.arte]}>{p ? <><Nome pessoa={p} /><small>{p.lotacao}</small></> : <small>sem voto</small>}</td>;
                })}
                <td className="q">{diaMesEHora(v.votadoEm)}</td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={categorias.length + 2}>{dados.votos.length ? 'Nenhum voto com esse nome.' : 'Nenhum voto ainda.'}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
