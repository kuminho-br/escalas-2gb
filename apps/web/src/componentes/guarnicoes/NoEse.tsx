import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MSG_COMBINACAO_SEM_ACUMULADA, type BlocoDoEse, type BlocosDoEse, type FichaGuarnicao, type FuncaoDoBlocoDoEse, type ItemDoEse } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaBlocosDoEse, consultaItensDoEse, marcarFuncoesDoBloco, marcarLancamentoDoBloco } from '@/api/ese';
import { consultaFuncoes } from '@/api/guarnicoes';
import { AreaTravada } from '@/componentes/AreaTravada';
import { CampoDoEse } from '@/componentes/ese/CampoDoEse';
import { Secao } from '@/componentes/militares/Secao';
import { Espera } from '@/componentes/resposta/Espera';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Label } from '@/componentes/ui/label';
import { opcoesDeFuncaoDoLancamento, opcoesDeLancamento } from '@/lib/ese';

type Modo = 'normal' | 'acumulada';
type Funcao = { id: string; nome: string };

const mesmaChave = (a: FuncaoDoBlocoDoEse, funcaoId: string, acumuladas: string[]) => a.funcaoId === funcaoId && a.acumuladas.join(',') === acumuladas.join(',');

/**
 * O bloco "No ESE" da guarnição para a unidade de quem lê (6.268.1): as marcas do ESE são de cada unidade. O que a unidade não marca vem da unidade de cima mais próxima que marcou
 * (o texto diz "vem do ..."); marcar grava a marca da unidade, e "Seguir a de cima" a apaga. Fica fora da trava de guarnições e da leitura da guarnição herdada: a seção de baixo marca o bloco
 * dela na guarnição de cima. O que trava é o assunto "escalas".
 */
export function NoEse({ ficha, unidade }: { ficha: FichaGuarnicao; unidade: { id: string; sigla: string } }) {
  const blocos = useQuery(consultaBlocosDoEse(ficha.id, unidade.id));
  const itens = useQuery(consultaItensDoEse);
  const funcoes = useQuery(consultaFuncoes(unidade.id));
  // as funções da composição (de qualquer versão: a API só aceita a marca de função que está numa versão gravada) e os nomes de todas as que a unidade enxerga
  const daComposicao: Funcao[] = [...new Map(ficha.versoes.flatMap((v) => v.composicao.map((c) => [c.funcaoId, { id: c.funcaoId, nome: c.funcao }] as const))).values()];
  const visiveis: Funcao[] = funcoes.data ?? daComposicao;
  const nomes = new Map([...visiveis, ...daComposicao].map((f) => [f.id, f.nome]));

  return (
    <Secao titulo={`No ESE · ${unidade.sigla}`}>
      <AreaTravada assunto="escalas" unidadeId={unidade.id}>
        {blocos.error ? (
          <p role="alert" className="text-sm text-alerta">{mensagemDe(blocos.error)}</p>
        ) : !blocos.data ? (
          <Espera linhas={4} />
        ) : (
          <div className="grid gap-6">
            <Modo modo="normal" titulo="Normal" ficha={ficha} unidadeId={unidade.id} blocos={blocos.data} itens={itens.data} daComposicao={daComposicao} visiveis={visiveis} nomes={nomes} />
            <Modo modo="acumulada" titulo="Acumulada" explicacao="Quando esta guarnição acumula outra guarnição inteira." ficha={ficha} unidadeId={unidade.id} blocos={blocos.data} itens={itens.data} daComposicao={daComposicao} visiveis={visiveis} nomes={nomes} />
          </div>
        )}
      </AreaTravada>
    </Secao>
  );
}

function Modo({ modo, titulo, explicacao, ficha, unidadeId, blocos, itens, daComposicao, visiveis, nomes }: {
  modo: Modo;
  titulo: string;
  explicacao?: string;
  ficha: FichaGuarnicao;
  unidadeId: string;
  blocos: BlocosDoEse;
  itens: ItemDoEse[] | undefined;
  daComposicao: Funcao[];
  visiveis: Funcao[];
  nomes: Map<string, string>;
}) {
  const queryClient = useQueryClient();
  const bloco: BlocoDoEse = blocos[modo];
  const cima: BlocoDoEse = blocos.cima?.[modo] ?? { lancamentoId: null, lancamentoDe: null, funcoes: [] };
  const [criando, setCriando] = useState(false);
  const guardar = async (resposta: Promise<BlocosDoEse>) => {
    queryClient.setQueryData(consultaBlocosDoEse(ficha.id, unidadeId).queryKey, await resposta);
  };
  const lancamento = bloco.lancamentoId;
  const lancamentoPropria = bloco.lancamentoDe === null && lancamento !== null;
  const nomeDe = (id: string) => nomes.get(id) ?? 'Função';
  const marcar = (funcaoId: string, acumuladas: string[], eseFuncaoId: string | null) => guardar(marcarFuncoesDoBloco(ficha.id, modo, unidadeId, [{ funcaoId, acumuladas, eseFuncaoId }]));
  const combinacoes = bloco.funcoes.filter((f) => f.acumuladas.length > 0);
  const nomeDaCombinacao = (f: FuncaoDoBlocoDoEse) => [f.funcaoId, ...f.acumuladas].map(nomeDe).join(' + ');

  /** Um campo de função do ESE (a marca simples de uma função ou uma combinação), com o "vem do ..." e o "Seguir a de cima". */
  const campoDaFuncao = (id: string, rotulo: string, nomeAcessivel: string, funcaoId: string, acumuladas: string[]) => {
    const marca = bloco.funcoes.find((f) => mesmaChave(f, funcaoId, acumuladas));
    // a marca de cima só vale (e só há o que seguir) quando é para o mesmo lançamento que vale para a unidade
    const daCima = cima.lancamentoId === lancamento && cima.funcoes.some((f) => mesmaChave(f, funcaoId, acumuladas));
    const propria = marca !== undefined && marca.de === null;
    return (
      <div key={id} className="grid content-start gap-1.5">
        <CampoDoEse
          id={id}
          rotulo={rotulo}
          nomeAcessivel={nomeAcessivel}
          valor={marca?.eseFuncaoId ?? null}
          opcoes={itens && lancamento ? opcoesDeFuncaoDoLancamento(itens, lancamento, marca?.eseFuncaoId ?? null) : itens ? [] : undefined}
          desabilitado={lancamento === null}
          vazio={daCima ? null : undefined}
          ajuda={lancamento === null ? 'Escolha antes o lançamento.' : marca?.de ? `(vem do ${marca.de})` : undefined}
          aoEscolher={(eseFuncaoId) => marcar(funcaoId, acumuladas, eseFuncaoId)}
        />
        {propria && daCima && <SeguirADeCima aoClicar={() => marcar(funcaoId, acumuladas, null)} />}
      </div>
    );
  };

  return (
    <div className="grid gap-3" role="group" aria-label={`No ESE, ${titulo.toLowerCase()}`}>
      <div>
        <h4 className="font-cond text-base font-semibold">{titulo}</h4>
        {explicacao && <p className="text-apoio text-apagado">{explicacao}</p>}
      </div>

      <div className="grid content-start gap-1.5 sm:max-w-xl">
        <CampoDoEse
          id={`ese-${modo}-lancamento`}
          rotulo="Lançamento"
          nomeAcessivel={`Lançamento (${titulo.toLowerCase()})`}
          valor={lancamento}
          opcoes={itens && opcoesDeLancamento(itens, lancamento)}
          vazio={cima.lancamentoId ? null : undefined}
          ajuda={bloco.lancamentoDe ? `(vem do ${bloco.lancamentoDe})` : undefined}
          aoEscolher={(itemId) => guardar(marcarLancamentoDoBloco(ficha.id, modo, unidadeId, itemId))}
        />
        {lancamentoPropria && cima.lancamentoId && <SeguirADeCima aoClicar={() => guardar(marcarLancamentoDoBloco(ficha.id, modo, unidadeId, null))} />}
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-medium">Funções</p>
        {daComposicao.length === 0 ? (
          <p className="text-sm text-apagado">A guarnição ainda não tem funções na composição.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">{daComposicao.map((f) => campoDaFuncao(`ese-${modo}-funcao-${f.id}`, f.nome, `Função (ESE) de ${f.nome} (${titulo.toLowerCase()})`, f.id, []))}</div>
        )}
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-medium">Quando acumula</p>
        {combinacoes.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {combinacoes.map((f) => campoDaFuncao(`ese-${modo}-comb-${f.funcaoId}-${f.acumuladas.join('-')}`, nomeDaCombinacao(f), `Função (ESE) de ${nomeDaCombinacao(f)} (${titulo.toLowerCase()})`, f.funcaoId, f.acumuladas))}
          </div>
        )}
        {criando ? (
          <NovaCombinacao
            modo={modo}
            lancamentoId={lancamento}
            itens={itens}
            daComposicao={daComposicao}
            visiveis={visiveis}
            aoGravar={async (funcaoId, acumuladas, eseFuncaoId) => {
              await marcar(funcaoId, acumuladas, eseFuncaoId);
              setCriando(false);
            }}
            aoCancelar={() => setCriando(false)}
          />
        ) : (
          <div>
            <Button type="button" size="sm" variant="secundario" disabled={lancamento === null || daComposicao.length === 0} onClick={() => setCriando(true)}>
              + Combinação
            </Button>
            {lancamento === null && <p className="mt-1 text-apoio text-apagado">Escolha antes o lançamento.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function SeguirADeCima({ aoClicar }: { aoClicar: () => Promise<unknown> }) {
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="grid justify-items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant="discreto"
        onClick={() => {
          setErro(null);
          aoClicar().catch((e: unknown) => setErro(mensagemDe(e)));
        }}
      >
        Seguir a de cima
      </Button>
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
    </div>
  );
}

/** A combinação "função principal + acumuladas": a principal é uma função da composição, as acumuladas são quaisquer funções que a unidade enxerga, e a função do ESE é do lançamento que vale. */
function NovaCombinacao({ modo, lancamentoId, itens, daComposicao, visiveis, aoGravar, aoCancelar }: {
  modo: Modo;
  lancamentoId: string | null;
  itens: ItemDoEse[] | undefined;
  daComposicao: Funcao[];
  visiveis: Funcao[];
  aoGravar: (funcaoId: string, acumuladas: string[], eseFuncaoId: string) => Promise<unknown>;
  aoCancelar: () => void;
}) {
  const [principal, setPrincipal] = useState('');
  const [acumuladas, setAcumuladas] = useState<string[]>([]);
  const [eseFuncao, setEseFuncao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pode = principal !== '' && acumuladas.length > 0 && eseFuncao !== '';
  const opcoes = itens && lancamentoId ? opcoesDeFuncaoDoLancamento(itens, lancamentoId, null) : [];

  async function gravar() {
    setErro(null);
    setSalvando(true);
    try {
      await aoGravar(principal, acumuladas, eseFuncao);
    } catch (e) {
      setErro(mensagemDe(e));
      setSalvando(false);
    }
  }

  return (
    <fieldset className="grid gap-3 rounded-controle border border-linha p-3 sm:max-w-xl">
      <legend className="px-1 text-sm font-medium">Nova combinação</legend>
      <div className="grid gap-1.5">
        <Label htmlFor={`ese-${modo}-nova-principal`}>Função principal</Label>
        <Selecao id={`ese-${modo}-nova-principal`} value={principal} onChange={(e) => { setPrincipal(e.target.value); setAcumuladas((a) => a.filter((x) => x !== e.target.value)); }}>
          <option value="">Escolha a função</option>
          {daComposicao.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </Selecao>
      </div>
      <div className="grid gap-1.5">
        <p className="text-sm font-medium">Funções acumuladas</p>
        <ul className="grid gap-1 sm:grid-cols-2">
          {visiveis.filter((f) => f.id !== principal).map((f) => (
            <li key={f.id}>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={acumuladas.includes(f.id)} onChange={(e) => setAcumuladas((a) => (e.target.checked ? [...a, f.id] : a.filter((x) => x !== f.id)))} />
                {f.nome}
              </label>
            </li>
          ))}
        </ul>
        {principal !== '' && acumuladas.length === 0 && <p className="text-apoio text-apagado">{MSG_COMBINACAO_SEM_ACUMULADA}</p>}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`ese-${modo}-nova-ese`}>Função no ESE</Label>
        <Selecao id={`ese-${modo}-nova-ese`} value={eseFuncao} onChange={(e) => setEseFuncao(e.target.value)}>
          <option value="">Escolha a função do ESE</option>
          {opcoes.map((o) => <option key={o.id} value={o.id}>{o.texto}</option>)}
        </Selecao>
      </div>
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={!pode || salvando} onClick={() => void gravar()}>Gravar combinação</Button>
        <Button type="button" size="sm" variant="discreto" onClick={aoCancelar}>Cancelar</Button>
      </div>
    </fieldset>
  );
}
