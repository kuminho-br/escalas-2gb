import { FiltroNegavel, type FiltrosDaBusca } from 'contratos';
import { useQuery } from '@tanstack/react-query';
import { categoriasQueHabilitam } from 'dominio';
import type { ReactNode } from 'react';
import { consultaFuncoesDoMilitar, consultaPostos, consultaQuadros, consultaSituacoesDoMilitar } from '@/api/militares';
import { Selecao } from '@/componentes/Selecao';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { cn } from '@/lib/utils';

/** Os filtros de "Outros filtros" (6.51), como a tela os guarda; `''` é "indiferente". `negados`: os filtros de valor em "Não possui" (6.135). */
export type Extras = {
  postoGradId: string;
  quadroId: string;
  jornada: '' | 'pronto' | 'adm';
  equipe: string;
  situacaoId: string;
  funcaoId: string;
  voluntarioPjes: '' | 'sim' | 'nao';
  motorista: '' | 'sim' | 'nao';
  afastadoHoje: '' | 'sim' | 'nao';
  cadastroIncompleto: '' | 'sim' | 'nao';
  cnh: string[];
  negados: FiltroNegavel[];
};
export const EXTRAS_VAZIOS: Extras = { postoGradId: '', quadroId: '', jornada: '', equipe: '', situacaoId: '', funcaoId: '', voluntarioPjes: '', motorista: '', afastadoHoje: '', cadastroIncompleto: '', cnh: [], negados: [] };

/** Quantos filtros de "Outros filtros" a pessoa preencheu (o número vai no botão). O "Não possui" não conta: ele só vira o filtro do avesso. */
export function contarExtras(e: Extras): number {
  return [e.postoGradId, e.quadroId, e.jornada, e.equipe.trim(), e.situacaoId, e.funcaoId, e.voluntarioPjes, e.motorista, e.afastadoHoje, e.cadastroIncompleto].filter(Boolean).length + (e.cnh.length > 0 ? 1 : 0);
}

/** Cada filtro de valor está preenchido? Um "Não possui" sem o filtro preenchido não vale (a API também o ignora). */
const PREENCHIDO: Record<FiltroNegavel, (e: Extras) => boolean> = {
  postoGrad: (e) => Boolean(e.postoGradId),
  quadro: (e) => Boolean(e.quadroId),
  jornada: (e) => Boolean(e.jornada),
  equipe: (e) => Boolean(e.equipe.trim()),
  situacao: (e) => Boolean(e.situacaoId),
  funcao: (e) => Boolean(e.funcaoId),
  cnh: (e) => e.cnh.length > 0,
};
/** O filtro de valor que cada campo de `Extras` guarda (quem tira o campo da etiqueta tira também o "não" dele). */
export const FILTRO_DO_CAMPO: Partial<Record<keyof Extras, FiltroNegavel>> = { postoGradId: 'postoGrad', quadroId: 'quadro', jornada: 'jornada', equipe: 'equipe', situacaoId: 'situacao', funcaoId: 'funcao', cnh: 'cnh' };
/** Os filtros em "Não possui" que valem na busca: os preenchidos, na ordem de sempre. */
export const negadosEmUso = (e: Extras): FiltroNegavel[] => FiltroNegavel.options.filter((n) => e.negados.includes(n) && PREENCHIDO[n](e));

const simNao = (v: '' | 'sim' | 'nao') => (v === '' ? undefined : v === 'sim');

/** Os filtros preenchidos, no formato da busca (o que ficou indiferente nem vai). */
export function extrasParaFiltros(e: Extras): Partial<FiltrosDaBusca> {
  const f: Partial<FiltrosDaBusca> = {};
  if (e.postoGradId) f.postoGradIds = [e.postoGradId];
  if (e.quadroId) f.quadroIds = [e.quadroId];
  if (e.jornada) f.jornada = e.jornada;
  if (e.equipe.trim()) f.equipe = e.equipe.trim();
  if (e.situacaoId) f.situacaoIds = [e.situacaoId];
  if (e.funcaoId) f.funcaoIds = [e.funcaoId];
  for (const k of ['voluntarioPjes', 'motorista', 'afastadoHoje', 'cadastroIncompleto'] as const) {
    const v = simNao(e[k]);
    if (v !== undefined) f[k] = v;
  }
  if (e.cnh.length > 0) f.cnh = e.cnh as FiltrosDaBusca['cnh'];
  const negados = negadosEmUso(e);
  if (negados.length > 0) f.negados = negados;
  return f;
}

/** O que "Não possui" inclui, dito pelo dado que falta: "Inclui quem está sem equipe cadastrada." */
const SEM_O_DADO: Record<Exclude<FiltroNegavel, 'cnh'>, string> = {
  postoGrad: 'posto ou graduação cadastrada',
  quadro: 'quadro cadastrado',
  jornada: 'jornada cadastrada',
  equipe: 'equipe cadastrada',
  situacao: 'situação cadastrada',
  funcao: 'função cadastrada',
};

const juntar = (itens: string[]) => (itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`);

/**
 * Quem tem uma categoria que ainda não foi escolhida e habilita as escolhidas (a hierarquia do CTB, fixa no código): "E habilita D.", "C, D e E habilitam B.".
 * As que habilitam as mesmas categorias vêm juntas. Vazio quando ninguém habilita as escolhidas (E, e A, que é isolada).
 */
export function habilitamAsEscolhidas(escolhidas: string[]): string {
  const habilita = new Map<string, string[]>();
  for (const x of escolhidas) {
    for (const h of categoriasQueHabilitam([x])) if (!escolhidas.includes(h)) habilita.set(h, [...(habilita.get(h) ?? []), x]);
  }
  const grupos = new Map<string, string[]>();
  for (const [h, xs] of habilita) grupos.set(xs.join(','), [...(grupos.get(xs.join(',')) ?? []), h]);
  return [...grupos].map(([xs, hs]) => `${juntar(hs)} ${hs.length === 1 ? 'habilita' : 'habilitam'} ${juntar(xs.split(','))}.`).join(' ');
}

const AVISO_DA_CNH = 'Inclui quem tem uma categoria que habilita a escolhida';

/** O par "Possui | Não possui" ao lado do nome do filtro: começa em "Possui"; "Não possui" fica vermelho. */
function PossuiNaoPossui({ nome, negado, aoMudar }: { nome: string; negado: boolean; aoMudar: (negado: boolean) => void }) {
  const botao = 'h-6 rounded-full px-2.5 text-apoio whitespace-nowrap text-apagado transition-colors aria-pressed:bg-faixa-do-turno aria-pressed:font-semibold aria-pressed:text-tinta';
  return (
    <span role="group" aria-label={`${nome}: possui ou não possui`} className="inline-flex shrink-0 rounded-full border border-linha bg-superficie p-0.5">
      <button type="button" aria-pressed={!negado} onClick={() => aoMudar(false)} className={botao}>Possui</button>
      <button type="button" aria-pressed={negado} onClick={() => aoMudar(true)} className={cn(botao, 'aria-pressed:bg-alerta aria-pressed:text-white')}>Não possui</button>
    </span>
  );
}

/**
 * O cartão de um filtro de valor: o nome com o par "Possui | Não possui" (6.135), o campo e, embaixo, o aviso. Preenchido, o cartão fica branco com a borda escura;
 * em "Não possui" a borda é vermelha e o aviso, em vermelho, diz o que o "não" inclui.
 */
function CartaoDoFiltro({ filtro, nome, nomeDoCampo, preenchido, negado, aoNegar, aviso, children }: { filtro: FiltroNegavel; nome: string; nomeDoCampo: ReactNode; preenchido: boolean; negado: boolean; aoNegar: (negado: boolean) => void; aviso?: string | null; children: ReactNode }) {
  const negando = preenchido && negado;
  return (
    <div data-filtro={filtro} className={cn('grid min-w-0 content-start gap-1.5 rounded-controle border px-3 py-2.5', preenchido ? 'border-tinta bg-superficie' : 'border-linha bg-passa', negando && 'border-alerta shadow-[inset_3px_0_0_var(--color-alerta)]')}>
      <div className="flex items-center justify-between gap-2">
        {nomeDoCampo}
        <PossuiNaoPossui nome={nome} negado={negado} aoMudar={aoNegar} />
      </div>
      {children}
      {aviso && <p className={cn('text-apoio', negando ? 'text-alerta' : 'text-apagado')}>{aviso}</p>}
    </div>
  );
}

/** Um filtro de sim ou não: sem o par, porque já tem o "Não" ("Tanto faz", "Sim", "Não"). */
function SimNao({ id, rotulo, valor, aoMudar }: { id: string; rotulo: string; valor: '' | 'sim' | 'nao'; aoMudar: (v: '' | 'sim' | 'nao') => void }) {
  return (
    <div className={cn('grid min-w-0 content-start gap-1.5 rounded-controle border px-3 py-2.5', valor ? 'border-tinta bg-superficie' : 'border-linha bg-passa')}>
      <Label htmlFor={id}>{rotulo}</Label>
      <Selecao id={id} value={valor} onChange={(e) => aoMudar(e.target.value as '' | 'sim' | 'nao')}>
        <option value="">Tanto faz</option>
        <option value="sim">Sim</option>
        <option value="nao">Não</option>
      </Selecao>
    </div>
  );
}

/** "Outros filtros": só para quem tem nível de acesso. Os catálogos vêm da API e cada filtro escolhe um item (ou "Tanto faz"). Os de valor têm "Possui | Não possui" (6.135). */
export function FiltrosDaPesquisa({ valor, aoMudar }: { valor: Extras; aoMudar: (e: Extras) => void }) {
  const postos = useQuery(consultaPostos);
  const quadros = useQuery(consultaQuadros);
  const situacoes = useQuery(consultaSituacoesDoMilitar);
  const funcoes = useQuery(consultaFuncoesDoMilitar);
  const mudar = (parte: Partial<Extras>) => aoMudar({ ...valor, ...parte });
  const negado = (f: FiltroNegavel) => valor.negados.includes(f);
  const negar = (f: FiltroNegavel) => (nao: boolean) => mudar({ negados: nao ? [...valor.negados.filter((n) => n !== f), f] : valor.negados.filter((n) => n !== f) });
  /** O cartão de um filtro de valor com o campo `filtro` e o aviso do "não". */
  const cartao = (f: Exclude<FiltroNegavel, 'cnh'>, nome: string, id: string, campo: ReactNode) => (
    <CartaoDoFiltro
      filtro={f}
      nome={nome}
      nomeDoCampo={<Label htmlFor={id}>{nome}</Label>}
      preenchido={PREENCHIDO[f](valor)}
      negado={negado(f)}
      aoNegar={negar(f)}
      aviso={PREENCHIDO[f](valor) && negado(f) ? `Inclui quem está sem ${SEM_O_DADO[f]}.` : null}
    >
      {campo}
    </CartaoDoFiltro>
  );
  const dasEscolhidas = habilitamAsEscolhidas(valor.cnh);
  // "Possui" inclui quem tem uma categoria que habilita a escolhida; "Não possui" tira essa gente também (E habilita D). Sem categoria que habilite (E, A), o "não" não tem o que avisar
  const avisoDaCnh = (() => {
    if (valor.cnh.length === 0) return `${AVISO_DA_CNH}.`;
    if (negado('cnh')) return dasEscolhidas ? `Tira também quem tem uma categoria que habilita a escolhida: ${dasEscolhidas}` : null;
    return dasEscolhidas ? `${AVISO_DA_CNH}: ${dasEscolhidas}` : `${AVISO_DA_CNH}.`;
  })();
  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cartao('postoGrad', 'Posto ou graduação', 'f-posto', (
          <Selecao id="f-posto" value={valor.postoGradId} onChange={(e) => mudar({ postoGradId: e.target.value })}>
            <option value="">Todos</option>
            {(postos.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.sigla}</option>)}
          </Selecao>
        ))}
        {cartao('quadro', 'Quadro', 'f-quadro', (
          <Selecao id="f-quadro" value={valor.quadroId} onChange={(e) => mudar({ quadroId: e.target.value })}>
            <option value="">Todos</option>
            {(quadros.data ?? []).map((q) => <option key={q.id} value={q.id}>{q.sigla}</option>)}
          </Selecao>
        ))}
        {cartao('jornada', 'Jornada', 'f-jornada', (
          <Selecao id="f-jornada" value={valor.jornada} onChange={(e) => mudar({ jornada: e.target.value as Extras['jornada'] })}>
            <option value="">Todas</option>
            <option value="pronto">Pronto</option>
            <option value="adm">ADM</option>
          </Selecao>
        ))}
        {cartao('equipe', 'Equipe', 'f-equipe', (
          <Input id="f-equipe" value={valor.equipe} onChange={(e) => mudar({ equipe: e.target.value })} placeholder="Nome da equipe" maxLength={40} autoComplete="off" className="bg-superficie" />
        ))}
        {cartao('situacao', 'Situação do militar', 'f-situacao', (
          <Selecao id="f-situacao" value={valor.situacaoId} onChange={(e) => mudar({ situacaoId: e.target.value })}>
            <option value="">Todas</option>
            {(situacoes.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </Selecao>
        ))}
        {cartao('funcao', 'Função', 'f-funcao', (
          <Selecao id="f-funcao" value={valor.funcaoId} onChange={(e) => mudar({ funcaoId: e.target.value })}>
            <option value="">Todas</option>
            {(funcoes.data ?? []).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </Selecao>
        ))}
        <CartaoDoFiltro
          filtro="cnh"
          nome="Categoria de CNH"
          nomeDoCampo={<span id="f-cnh" className="text-corpo font-medium">Categoria de CNH</span>}
          preenchido={valor.cnh.length > 0}
          negado={negado('cnh')}
          aoNegar={negar('cnh')}
          aviso={avisoDaCnh}
        >
          <div role="group" aria-labelledby="f-cnh" className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
            {['A', 'B', 'C', 'D', 'E'].map((c) => (
              <label key={c} className="flex items-center gap-1.5 text-corpo">
                <Checkbox aria-label={`CNH ${c}`} checked={valor.cnh.includes(c)} onChange={(e) => mudar({ cnh: e.target.checked ? [...valor.cnh, c].sort() : valor.cnh.filter((x) => x !== c) })} />
                {c}
              </label>
            ))}
          </div>
        </CartaoDoFiltro>
      </div>
      <h3 className="mt-1 text-apoio font-semibold text-apagado">Sim ou não</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SimNao id="f-jes" rotulo="Voluntário PJES" valor={valor.voluntarioPjes} aoMudar={(v) => mudar({ voluntarioPjes: v })} />
        <SimNao id="f-motorista" rotulo="No quadro de motoristas" valor={valor.motorista} aoMudar={(v) => mudar({ motorista: v })} />
        <SimNao id="f-afastado" rotulo="Afastado hoje" valor={valor.afastadoHoje} aoMudar={(v) => mudar({ afastadoHoje: v })} />
        <SimNao id="f-incompleto" rotulo="Cadastro incompleto" valor={valor.cadastroIncompleto} aoMudar={(v) => mudar({ cadastroIncompleto: v })} />
      </div>
    </div>
  );
}
