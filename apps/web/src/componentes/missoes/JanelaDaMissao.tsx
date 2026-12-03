import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LIMITE_DA_MISSAO, MSG_DATA_PASSADA, type Destino, type MissaoEnviada, type ModoDaMissao, type PessoaDoAlcance } from 'contratos';
import { useId, useRef, useState, type FormEvent } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import type { Eu } from '@/api/eu';
import { atualizarMissoes, cadastrarMissao, consultaAlcanceDaMissao, mudarMissao } from '@/api/missoes';
import { Campo } from '@/componentes/Campo';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Radio } from '@/componentes/ui/radio';
import { Textarea } from '@/componentes/ui/textarea';
import { hoje } from '@/lib/meses';
import { EscolherPessoas } from './EscolherPessoas';

type Tipo = Destino['tipo'];
const TIPOS: { tipo: Tipo; rotulo: string }[] = [
  { tipo: 'pessoa', rotulo: 'Uma pessoa' },
  { tipo: 'unidade', rotulo: 'Uma unidade' },
  { tipo: 'equipe', rotulo: 'Uma equipe do Pronto' },
  { tipo: 'nivel', rotulo: 'Um nível de acesso' },
  { tipo: 'lista', rotulo: 'Escolher pessoas' },
];
const MODOS: { modo: ModoDaMissao; rotulo: string }[] = [
  { modo: 'cada_um', rotulo: 'Cada um cumpre a sua' },
  { modo: 'uma_vez', rotulo: 'Uma vez basta' },
];

/**
 * "Nova missão" (6.102.4): em nome de que unidade, o que fazer, até quando, como se cumpre e para quem (a pessoa, a unidade, a equipe, o nível de acesso ou uma lista). A lista fica fixa no cadastro. Com
 * `missao`, é "Editar missão": só o texto e o prazo. A recusa da API fica na janela.
 */
export function JanelaDaMissao({ eu, missao, aoFechar }: { eu: Eu; missao?: MissaoEnviada; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const ids = useId();
  const alcance = useQuery({ ...consultaAlcanceDaMissao, enabled: !missao });
  const todas = useQuery({ ...consultaUnidadesDaBusca, enabled: !missao }).data;
  const [texto, setTexto] = useState(missao?.texto ?? '');
  const [prazo, setPrazo] = useState(missao?.prazo ?? '');
  const [modo, setModo] = useState<ModoDaMissao>('cada_um');
  const [tipo, setTipo] = useState<Tipo>('pessoa');
  const [emNomeDe, setEmNomeDe] = useState<string | null>(null);
  const [unidadeDoDestino, setUnidadeDoDestino] = useState<string | null>(null);
  const [soAUnidade, setSoAUnidade] = useState(false);
  const [equipe, setEquipe] = useState('');
  const [papel, setPapel] = useState<'gestor' | 'escalante'>('gestor');
  const [pessoa, setPessoa] = useState<PessoaDoAlcance[]>([]);
  const [lista, setLista] = useState<PessoaDoAlcance[]>([]);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const enviando = useRef(false);

  const unidades = alcance.data?.unidades ?? [];
  const comNivel = unidades.filter((u) => u.comNivel);
  const nome = emNomeDe ?? (comNivel.find((u) => u.id === eu.unidade.id) ?? comNivel[0])?.id ?? '';
  const destinoEm = unidadeDoDestino ?? nome;
  const doDestino = unidades.find((u) => u.id === destinoEm);
  // sem as de baixo no alcance, a missão vai só para a unidade
  const soForcado = doDestino !== undefined && !doDestino.alcancaAsDeBaixo;
  const so = soForcado || soAUnidade;
  const daArvore = (permitidas: { id: string }[]) => (todas ?? []).filter((u) => permitidas.some((p) => p.id === u.id));
  const daUnidade = tipo === 'unidade' || tipo === 'equipe' || tipo === 'nivel';

  function destino(): Destino | string {
    if (tipo === 'pessoa') return pessoa[0] ? { tipo, militarId: pessoa[0].militarId } : 'Escolha a pessoa.';
    if (tipo === 'lista') return lista.length ? { tipo, militarIds: lista.map((p) => p.militarId) } : 'Escolha ao menos uma pessoa.';
    if (!destinoEm) return 'Escolha a unidade.';
    if (tipo === 'equipe') return equipe ? { tipo, unidadeId: destinoEm, equipeId: equipe, soAUnidade: so } : 'Escolha a equipe.';
    if (tipo === 'nivel') return { tipo, unidadeId: destinoEm, papel, soAUnidade: so };
    return { tipo, unidadeId: destinoEm, soAUnidade: so };
  }

  async function gravar(e: FormEvent) {
    e.preventDefault();
    if (enviando.current) return;
    setErro(null);
    const recusados: Record<string, string> = {};
    if (!texto.trim()) recusados.texto = 'Escreva o que fazer.';
    // o prazo só se confere quando muda: a atrasada continua editável
    if (prazo && prazo < hoje() && prazo !== missao?.prazo) recusados.prazo = MSG_DATA_PASSADA;
    const para = missao ? null : destino();
    if (typeof para === 'string') recusados.destino = para;
    setCampos(recusados);
    if (Object.keys(recusados).length) return;
    enviando.current = true;
    setGravando(true);
    try {
      if (missao) await mudarMissao(missao.id, { texto: texto.trim(), prazo: prazo || null });
      else {
        const { destinatarios } = await cadastrarMissao({ unidadeId: nome, texto: texto.trim(), prazo: prazo || null, modo, destino: para as Destino });
        avisar({ texto: `Missão cadastrada para ${destinatarios === 1 ? '1 militar' : `${destinatarios} militares`}.` });
      }
      void atualizarMissoes(queryClient);
      aoFechar();
    } catch (err) {
      const daApi = camposDe(err);
      setCampos(daApi);
      setErro(mensagemDe(err));
    } finally {
      enviando.current = false;
      setGravando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{missao ? 'Editar missão' : 'Nova missão'}</DialogTitle>
          <DialogDescription>{missao ? 'Quem recebeu continua o mesmo.' : 'A lista de quem recebe fica fixa no cadastro. Não há notificação nem e-mail.'}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(e) => void gravar(e)} className="grid gap-4">
          {!missao && (
            <Campo id={`${ids}-nome`} rotulo="Em nome de" erro={campos.unidadeId}>
              <EscolherUnidade id={`${ids}-nome`} rotulo="Em nome de" unidades={daArvore(comNivel)} todas={todas} valor={nome} aoEscolher={setEmNomeDe} textoDoValor={unidades.find((u) => u.id === nome)?.rotulo} />
            </Campo>
          )}
          <Campo id={`${ids}-texto`} rotulo="O que fazer" erro={campos.texto}>
            <Textarea id={`${ids}-texto`} value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={LIMITE_DA_MISSAO} />
          </Campo>
          <Campo id={`${ids}-prazo`} rotulo="Prazo" opcional erro={campos.prazo}>
            <Input id={`${ids}-prazo`} type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          </Campo>
          {!missao && (
            <>
              <Escolhas titulo="Como se cumpre" nome={`${ids}-modo`} opcoes={MODOS.map((m) => ({ valor: m.modo, rotulo: m.rotulo }))} valor={modo} aoEscolher={setModo} />
              <Escolhas titulo="Para quem" nome={`${ids}-tipo`} opcoes={TIPOS.map((t) => ({ valor: t.tipo, rotulo: t.rotulo }))} valor={tipo} aoEscolher={(t) => { setTipo(t); setCampos(({ destino: _, ...resto }) => resto); }} />
              {tipo === 'pessoa' && <EscolherPessoas key="pessoa" multipla={false} valor={pessoa} aoMudar={setPessoa} erro={campos.destino} />}
              {tipo === 'lista' && <EscolherPessoas key="lista" multipla valor={lista} aoMudar={setLista} erro={campos.destino} />}
              {daUnidade && (
                <div className="grid gap-3">
                  <Campo id={`${ids}-unidade`} rotulo="Unidade" erro={tipo !== 'equipe' || equipe ? campos.destino : undefined}>
                    <EscolherUnidade id={`${ids}-unidade`} rotulo="Unidade" unidades={daArvore(unidades)} todas={todas} valor={destinoEm} aoEscolher={setUnidadeDoDestino} textoDoValor={doDestino?.rotulo} />
                  </Campo>
                  {tipo === 'equipe' && (
                    <Campo id={`${ids}-equipe`} rotulo="Equipe" erro={equipe ? undefined : campos.destino}>
                      <Selecao id={`${ids}-equipe`} value={equipe} onChange={(e) => setEquipe(e.target.value)}>
                        <option value="">Escolha a equipe</option>
                        {alcance.data?.equipes.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                      </Selecao>
                    </Campo>
                  )}
                  {tipo === 'nivel' && (
                    <Escolhas titulo="Nível de acesso" nome={`${ids}-papel`} opcoes={[{ valor: 'gestor', rotulo: 'Gestor' }, { valor: 'escalante', rotulo: 'Auxiliar administrativo' }]} valor={papel} aoEscolher={setPapel} />
                  )}
                  <div className="flex min-h-[var(--altura-controle)] items-center gap-2">
                    <Checkbox id={`${ids}-so`} checked={so} disabled={soForcado} onChange={(e) => setSoAUnidade(e.target.checked)} />
                    <Label htmlFor={`${ids}-so`}>Só esta unidade</Label>
                  </div>
                </div>
              )}
            </>
          )}
          {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="secundario" onClick={aoFechar} disabled={gravando}>Cancelar</Button>
            <Button type="submit" ocupado={gravando ? (missao ? 'Salvando…' : 'Cadastrando…') : undefined} disabled={!missao && !nome}>{missao ? 'Salvar' : 'Cadastrar missão'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Um grupo de escolha (um entre vários), com o título à vista. */
function Escolhas<T extends string>({ titulo, nome, opcoes, valor, aoEscolher }: { titulo: string; nome: string; opcoes: { valor: T; rotulo: string }[]; valor: T; aoEscolher: (v: T) => void }) {
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 text-corpo font-medium">{titulo}</legend>
      <div className="flex flex-wrap gap-x-4">
        {opcoes.map((o) => (
          <label key={o.valor} className="flex min-h-[var(--altura-controle)] cursor-pointer items-center gap-2 text-corpo">
            <Radio name={nome} checked={valor === o.valor} onChange={() => aoEscolher(o.valor)} />
            {o.rotulo}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
