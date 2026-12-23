import { useQuery, useQueryClient } from '@tanstack/react-query';
import { mesPorExtenso, somarMeses, type Equipe, type Parametro } from 'contratos';
import { useId, useState, type FormEvent } from 'react';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { consultaParametros, salvarParametro } from '@/api/configuracoes';
import { desligarEquipe, excluirEquipe, incluirEquipe, reativarEquipe, religarEquipe, renomearEquipe } from '@/api/equipes';
import { consultaEquipes } from '@/api/militares';
import { useTravadoPor } from '@/api/travas';
import { AvisoDeTrava } from '@/componentes/AvisoDeTrava';
import { AlinhamentoDoCiclo } from '@/componentes/configuracoes/AlinhamentoDoCiclo';
import { ServicosDosPapeis } from '@/componentes/configuracoes/ServicosDosPapeis';
import { Espera } from '@/componentes/resposta/Espera';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { mesAtual } from '@/lib/meses';

const CHAVE_DO_CICLO = 'CICLO_DO_PRONTO_EQUIPES';
const POSICOES_DO_CICLO = 8;
/** A equipe já está desligada neste mês (pela unidade ou por uma de cima)? O desligamento marcado para depois ainda deixa a equipe no ciclo. */
const desligadaAgora = (e: Equipe) => [e.desligadaDesde, e.desligadaDeCima?.desde].some((d) => d != null && d <= mesAtual());

const GRUPOS: { tipo: Equipe['tipo']; titulo: string }[] = [
  { tipo: 'pronto', titulo: 'Pronto' },
  { tipo: 'adm', titulo: 'ADM' },
  { tipo: 'externa', titulo: 'Externa' },
];

/**
 * As equipes que a unidade vê (6.64): as da corporação, as das unidades de cima e as dela, por tipo (Pronto, ADM e Externa). As herdadas levam a marca de onde vêm e só quem as criou
 * as muda (o administrador, na corporação); o gestor cria equipes do ADM ou do Pronto na própria unidade, renomeia e exclui as dela. A API confere cada regra e a frase do erro aparece aqui.
 * 6.98.1: o grupo do Pronto traz o tamanho do ciclo (regra da unidade) e o gestor desliga, só para a unidade, uma equipe do Pronto herdada.
 * `podeGerir`: gestor ou acima; `admin`: o administrador, que também renomeia as padrão.
 */
export function EquipesDaUnidade({ unidadeId, podeGerir: podeGerirBruto, admin, daRaiz = false }: { unidadeId: string; podeGerir: boolean; admin: boolean; /** a unidade de trabalho é a corporação (a raiz da árvore) */ daRaiz?: boolean }) {
  const queryClient = useQueryClient();
  // travadas por uma unidade de cima (6.98.2), as equipes só se leem aqui (o administrador nunca é travado)
  const travado = useTravadoPor(unidadeId, 'equipes') !== null;
  const podeGerir = podeGerirBruto && !travado;
  const equipes = useQuery(consultaEquipes(unidadeId));
  const ciclo = useQuery(consultaParametros(unidadeId, mesAtual()));
  const [nome, setNome] = useState('');
  const [tipoNovo, setTipoNovo] = useState<'adm' | 'pronto'>('adm');
  const [erroDoNome, setErroDoNome] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function executar<T>(acao: () => Promise<T>): Promise<T | null> {
    setErro(null);
    setAviso(null);
    try {
      const r = await acao();
      await queryClient.invalidateQueries({ queryKey: ['equipes'] });
      return r;
    } catch (e) {
      setErro(mensagemDe(e));
      return null;
    }
  }
  async function incluir(e: FormEvent) {
    e.preventDefault();
    setErroDoNome(null);
    setErro(null);
    setAviso(null);
    try {
      await incluirEquipe(unidadeId, nome, tipoNovo);
      await queryClient.invalidateQueries({ queryKey: ['equipes'] });
      setNome('');
    } catch (err) {
      // o nome repetido aparece junto do campo, com o que foi digitado
      if (err instanceof ErroApi && err.campos?.nome) setErroDoNome(err.campos.nome);
      else setErro(mensagemDe(err));
    }
  }
  const podeMudar = (e: Equipe) => admin || (podeGerir && !e.herdada);

  if (equipes.isPending) return <Espera className="py-6" />;
  if (equipes.error) return <p role="alert" className="py-6 text-alerta">{mensagemDe(equipes.error)}</p>;
  const lista = equipes.data;
  const soHerdadas = lista.some((e) => e.herdada) && !lista.some((e) => !e.herdada);
  // o campo do ciclo só aparece com a regra na resposta (sem ela, a aba segue como era)
  const regraDoCiclo = ciclo.data?.find((p) => p.chave === CHAVE_DO_CICLO);
  // as posições do ciclo que as equipes do Pronto (ligadas nesta unidade) ocupam: a nova vai para a menor livre
  const doProntoLigadas = lista.filter((e) => e.tipo === 'pronto' && !desligadaAgora(e));
  const ocupadas = new Set(doProntoLigadas.map((e) => e.posicaoCiclo));
  const posicaoLivre = Array.from({ length: POSICOES_DO_CICLO }, (_, i) => i + 1).find((p) => !ocupadas.has(p)) ?? null;
  return (
    // a 768 px sobra pouco ao lado do menu: a coluna encolhe com o espaço, e os botões de texto comprido quebram em vez de empurrar a página (6.121)
    <div className="grid max-w-2xl grid-cols-[minmax(0,1fr)] gap-4">
      <AvisoDeTrava assunto="equipes" unidadeId={unidadeId} />
      <p className="text-corpo text-apagado">
        As equipes padrão são da corporação, e toda unidade as usa. {podeGerir ? 'Você pode criar equipes do ADM ou do Pronto na sua unidade.' : 'Quem cuida do cadastro cria as equipes de cada unidade.'}
      </p>
      {soHerdadas && <p className="text-corpo text-apagado">Esta unidade só usa as equipes da corporação.</p>}
      {GRUPOS.map(({ tipo, titulo }) => {
        const doTipo = lista.filter((e) => e.tipo === tipo);
        if (doTipo.length === 0) return null;
        return (
          <section key={tipo} aria-label={titulo} className="rounded-xl border border-linha bg-superficie">
            <h3 className="border-b border-linha px-4 py-2.5 font-cond text-lg font-semibold">{titulo}</h3>
            {tipo === 'pronto' && regraDoCiclo && <CicloDoPronto unidadeId={unidadeId} regra={regraDoCiclo} podeMudar={podeGerir} ligadas={doProntoLigadas.filter((e) => e.ativa).length} />}
            {tipo === 'pronto' && <AlinhamentoDoCiclo unidadeId={unidadeId} podeMudar={podeGerir} />}
            {tipo === 'pronto' && <ServicosDosPapeis unidadeId={unidadeId} papeis={['rodizio']} podeMudar={admin} daRaiz={daRaiz} />}
            {tipo === 'adm' && <ServicosDosPapeis unidadeId={unidadeId} papeis={['administrativo', 'operacional']} podeMudar={admin} daRaiz={daRaiz} />}
            <ul className="divide-y divide-linha">
              {doTipo.map((e) => (
                <Item key={e.id} equipe={e} podeMudar={podeMudar(e)} podeLigar={podeGerir && e.tipo === 'pronto' && e.herdada && !e.desligadaDeCima}
                  aoRenomear={(novo) => executar(() => renomearEquipe(e.id, novo))} aoReativar={() => void executar(() => reativarEquipe(e.id))}
                  aoDesligar={(mes) => executar(() => desligarEquipe(unidadeId, e.id, mes))} aoReligar={(mes) => executar(() => religarEquipe(unidadeId, e.id, mes))}
                  aoExcluir={async () => { const r = await executar(() => excluirEquipe(e.id)); if (r?.aviso) setAviso(r.aviso); }} />
              ))}
            </ul>
          </section>
        );
      })}
      {aviso && <p role="status" className="rounded-md bg-pendencia-fundo px-3 py-2 text-corpo text-pendencia">{aviso}</p>}
      {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
      {podeGerir && (
        <form onSubmit={incluir} className="grid max-w-md gap-2 rounded-xl border border-linha bg-superficie p-4">
          <div className="grid gap-1.5">
            <Label htmlFor="tipo-da-nova-equipe">Tipo da nova equipe</Label>
            <Selecao id="tipo-da-nova-equipe" value={tipoNovo} onChange={(e) => setTipoNovo(e.target.value === 'pronto' ? 'pronto' : 'adm')} className="w-40">
              <option value="adm">ADM</option>
              <option value="pronto">Pronto</option>
            </Selecao>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="nova-equipe">Nome da nova equipe</Label>
            <Input id="nova-equipe" value={nome} maxLength={60} onChange={(e) => { setNome(e.target.value); setErroDoNome(null); }} aria-invalid={erroDoNome ? true : undefined} aria-describedby={erroDoNome ? 'nova-equipe-erro' : undefined} autoComplete="off" />
            {erroDoNome && <p id="nova-equipe-erro" role="alert" className="text-apoio text-alerta">{erroDoNome}</p>}
          </div>
          {tipoNovo === 'pronto' && <p className="text-apoio text-apagado">{posicaoLivre ? `Vai para a posição ${posicaoLivre} do ciclo.` : 'Já há 8 equipes no ciclo do Pronto.'}</p>}
          <div><Button type="submit" disabled={!nome.trim()}>Incluir</Button></div>
        </form>
      )}
    </div>
  );
}

/**
 * O tamanho do ciclo do Pronto (6.98.1): o valor em vigor, de onde vem e, para o gestor, o campo para mudar a partir de um mês. Se não bate com as equipes do Pronto ligadas na unidade,
 * avisa; nunca bloqueia.
 */
function CicloDoPronto({ unidadeId, regra, podeMudar, ligadas }: { unidadeId: string; regra: Parametro; podeMudar: boolean; ligadas: number }) {
  const queryClient = useQueryClient();
  const titulo = useId();
  const [valor, setValor] = useState(String(regra.valor));
  const [vigencia, setVigencia] = useState(somarMeses(mesAtual(), 1));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState<string | null>(null);
  const tamanho = Number(regra.valor);
  // a mudança já marcada para um mês que vem (a regra em vigor é a do mês atual)
  const agendada = regra.historico.find((h) => h.vigencia > mesAtual());
  const origem = regra.origem === 'padrao' ? 'padrão do sistema' : `${regra.origem === 'propria' ? 'desta unidade' : `de ${regra.unidadeSigla}`}, desde ${mesPorExtenso(regra.vigencia)}`;
  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvo(null);
    setSalvando(true);
    try {
      await salvarParametro(unidadeId, { chave: CHAVE_DO_CICLO, valor, vigencia });
      await queryClient.invalidateQueries({ queryKey: ['parametros'] });
      setSalvo(`Salvo: o ciclo passa a ter ${valor} equipes a partir de ${mesPorExtenso(vigencia)}.`);
    } catch (err) {
      setErro(mensagemDe(err));
    } finally {
      setSalvando(false);
    }
  }
  return (
    <div role="group" aria-labelledby={titulo} className="grid gap-2 border-b border-linha px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span id={titulo} className="font-medium">Equipes no ciclo do Pronto</span>
        <span className="font-cond text-lg font-semibold">{`${tamanho} equipes`}</span>
        <span className="text-apoio text-apagado">{origem}</span>
      </div>
      {agendada && <p className="text-apoio text-apagado">{`Passa a ${agendada.valor} equipes em ${mesPorExtenso(agendada.vigencia)}.`}</p>}
      {tamanho !== ligadas && (
        <p role="status" className="rounded-md bg-pendencia-fundo px-3 py-2 text-corpo text-pendencia">
          {`O ciclo tem ${tamanho} equipes, mas a unidade tem ${ligadas}. A pré-escala só escala as posições de 1 a ${tamanho}.`}
        </p>
      )}
      {podeMudar && (
        <form onSubmit={salvar} className="flex flex-wrap items-end gap-x-3 gap-y-2">
          <div className="grid gap-1">
            <Label htmlFor="ciclo-valor" className="text-apoio">Novo número de equipes</Label>
            <Input id="ciclo-valor" aria-label="Novo número de equipes no ciclo" type="number" min={2} max={8} step={1} value={valor} onChange={(e) => setValor(e.target.value)} className="w-24" />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="ciclo-mes" className="text-apoio">A partir de</Label>
            <Input id="ciclo-mes" type="month" min={mesAtual()} value={vigencia} onChange={(e) => setVigencia(e.target.value)} className="w-44 max-w-full" />
          </div>
          <Button type="submit" size="sm" disabled={salvando || !vigencia || !valor} className="h-auto min-h-8 max-w-full py-1 whitespace-normal">{`Salvar a partir de ${vigencia ? mesPorExtenso(vigencia) : '…'}`}</Button>
        </form>
      )}
      {salvo && <p role="status" className="text-corpo">{salvo}</p>}
      {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
    </div>
  );
}

function Item({ equipe, podeMudar, podeLigar, aoRenomear, aoReativar, aoDesligar, aoReligar, aoExcluir }: {
  equipe: Equipe;
  podeMudar: boolean;
  /** gestor numa equipe do Pronto herdada: desliga ou religa só para a unidade (6.98.1) */
  podeLigar: boolean;
  aoRenomear: (nome: string) => Promise<unknown>;
  aoReativar: () => void;
  aoDesligar: (aPartirDe: string) => Promise<unknown>;
  aoReligar: (aPartirDe: string) => Promise<unknown>;
  aoExcluir: () => Promise<void>;
}) {
  const [ligando, setLigando] = useState<'desligar' | 'religar' | null>(null);
  const [mesDoLigamento, setMesDoLigamento] = useState(somarMeses(mesAtual(), 1));
  const idDoMes = useId();
  const [editando, setEditando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [nome, setNome] = useState(equipe.nome);
  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (await aoRenomear(nome)) setEditando(false);
  }
  // as padrão da corporação só se renomeiam (a API diz quais são: `padrao`); a ADM extra e as criadas pela unidade também se excluem
  const podeExcluir = podeMudar && equipe.tipo === 'adm' && !equipe.padrao;
  if (editando) {
    return (
      <li className="px-4 py-2">
        <form onSubmit={salvar} className="flex flex-wrap items-center gap-2">
          <Input aria-label={`Novo nome de ${equipe.nome}`} value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} autoFocus className="max-w-xs" />
          <Button type="submit" size="sm" disabled={!nome.trim()}>Salvar</Button>
          <Button type="button" size="sm" variant="discreto" onClick={() => { setNome(equipe.nome); setEditando(false); }}>Cancelar</Button>
        </form>
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
      <span className={equipe.ativa ? 'font-medium' : 'text-apagado'}>{equipe.nome}</span>
      {equipe.tipo === 'pronto' && equipe.posicaoCiclo !== null && <span className="text-apoio text-apagado">{`${equipe.posicaoCiclo}ª no ciclo`}</span>}
      {equipe.herdada && <span className="rounded bg-passa px-1.5 text-apoio text-apagado">{equipe.daCorporacao ? 'da corporação' : `de ${equipe.unidadeSigla}`}</span>}
      {!equipe.ativa && <span className="rounded bg-passa px-1.5 text-apoio text-apagado">desativada</span>}
      {equipe.desligadaDeCima && <span className="rounded bg-pendencia-fundo px-1.5 text-apoio text-pendencia">{`Desligada em ${equipe.desligadaDeCima.unidadeSigla} desde ${mesPorExtenso(equipe.desligadaDeCima.desde)}`}</span>}
      {equipe.desligadaDesde && <span className="rounded bg-pendencia-fundo px-1.5 text-apoio text-pendencia">{`Desligada nesta unidade desde ${mesPorExtenso(equipe.desligadaDesde)}`}</span>}
      {/* as ações da linha ficam juntas, à direita */}
      <span className="ml-auto flex flex-wrap items-end justify-end gap-1">
        {podeLigar && !ligando && (
          <span>
            {equipe.desligadaDesde
              ? <Button size="sm" variant="discreto" aria-label={`Religar ${equipe.nome}`} onClick={() => setLigando('religar')}>Religar</Button>
              : <Button size="sm" variant="discreto" aria-label={`Desligar ${equipe.nome} nesta unidade`} onClick={() => setLigando('desligar')} className="h-auto min-h-8 py-1 text-right whitespace-normal">Desligar nesta unidade</Button>}
          </span>
        )}
        {podeLigar && ligando && (
          <span className="flex flex-wrap items-end gap-2">
            <span className="grid gap-1">
              <Label htmlFor={idDoMes} className="text-apoio">{ligando === 'desligar' ? 'Desligar a partir de' : 'Religar a partir de'}</Label>
              <Input id={idDoMes} type="month" min={mesAtual()} value={mesDoLigamento} onChange={(e) => setMesDoLigamento(e.target.value)} className="w-44 max-w-full" />
            </span>
            <Button size="sm" disabled={!mesDoLigamento} aria-label={ligando === 'desligar' ? `Confirmar o desligamento de ${equipe.nome}` : `Confirmar o religamento de ${equipe.nome}`}
              onClick={() => void (ligando === 'desligar' ? aoDesligar(mesDoLigamento) : aoReligar(mesDoLigamento)).then(() => setLigando(null))}>
              {ligando === 'desligar' ? 'Desligar' : 'Religar'}
            </Button>
            <Button size="sm" variant="discreto" onClick={() => setLigando(null)}>Cancelar</Button>
          </span>
        )}
        {podeMudar && !excluindo && (
          <span className="flex gap-1">
            <Button size="sm" variant="discreto" aria-label={`Renomear ${equipe.nome}`} onClick={() => setEditando(true)}>Renomear</Button>
            {!equipe.ativa && <Button size="sm" variant="discreto" aria-label={`Reativar ${equipe.nome}`} onClick={aoReativar}>Reativar</Button>}
            {podeExcluir && <Button size="sm" variant="discreto" aria-label={`Excluir ${equipe.nome}`} onClick={() => setExcluindo(true)}>Excluir</Button>}
          </span>
        )}
        {podeMudar && excluindo && (
          <span className="flex flex-wrap items-center gap-1">
            <span className="text-corpo">{`Excluir ${equipe.nome}?`}</span>
            <Button size="sm" aria-label={`Confirmar a exclusão de ${equipe.nome}`} onClick={() => { setExcluindo(false); void aoExcluir(); }}>Excluir</Button>
            <Button size="sm" variant="discreto" onClick={() => setExcluindo(false)}>Cancelar</Button>
          </span>
        )}
      </span>
    </li>
  );
}
