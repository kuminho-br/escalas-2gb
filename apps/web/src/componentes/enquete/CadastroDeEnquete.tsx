import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MudarPrazo, NovaEnquete, type EnqueteNaLista } from 'contratos';
import { useState, type FormEvent } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { atualizarEnquetes, consultaEnquetes, criarEnquete, mudarPrazo } from '@/api/enquete';
import type { Eu } from '@/api/eu';
import { Campo } from '@/componentes/Campo';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { diaEHora, doCampo, paraOCampo } from '@/componentes/enquete/datas';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Input } from '@/componentes/ui/input';
import { NOME_JORNADA } from '@/lib/militares';

const SEM_DATA = 'Informe a data e a hora.';

/** O primeiro erro de cada campo, do esquema (o caminho junto: "categorias.0.nome"). */
function camposDoEsquema(erros: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const e of erros) {
    const k = e.path.map(String).join('.');
    if (!(k in campos)) campos[k] = e.message;
  }
  return campos;
}

const CATEGORIAS = [
  { rotulo: 'Nome da primeira categoria', padrao: 'Destaque operacional', jornada: 'pronto', arte: 'operacional', ajuda: 'Candidatos do Pronto, com a imagem operacional.' },
  { rotulo: 'Nome da segunda categoria', padrao: 'Destaque administrativo', jornada: 'adm', arte: 'administrativo', ajuda: `Candidatos do ${NOME_JORNADA.adm}, com a imagem administrativa.` },
] as const;

/** O cadastro das enquetes dos destaques (6.122): a lista, com "Mudar prazo" nas que não terminaram, e o formulário de uma nova. */
export function CadastroDeEnquete({ eu }: { eu: Eu }) {
  const lista = useQuery(consultaEnquetes);
  return (
    <div className="grid max-w-3xl gap-6">
      {lista.isPending ? (
        <Espera />
      ) : lista.error ? (
        <p role="alert" className="text-alerta">{mensagemDe(lista.error)}</p>
      ) : (
        <ul aria-label="Enquetes cadastradas" className="divide-y divide-linha rounded-superficie border border-linha bg-superficie">
          {lista.data.length === 0 && <li className="px-4 py-3 text-corpo text-apagado">Nenhuma enquete cadastrada.</li>}
          {lista.data.map((e) => <Item key={e.id} enquete={e} />)}
        </ul>
      )}
      <NovaEnqueteForm eu={eu} />
    </div>
  );
}

function Item({ enquete: e }: { enquete: EnqueteNaLista }) {
  const [mudando, setMudando] = useState(false);
  const terminada = new Date(e.fechaEm) <= new Date();
  return (
    <li className="grid gap-2 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <b className="font-cond text-nome font-semibold">{e.titulo}</b>
            <span className="text-corpo text-apagado">{e.unidadeSigla}</span>
            {e.deTeste && <Etiqueta tipo="neutra">De teste</Etiqueta>}
          </p>
          <p className="text-apoio text-apagado">De {diaEHora(e.abreEm)}, a {diaEHora(e.fechaEm)}</p>
          <p className="text-apoio">{e.votaram} de {e.total} {e.votaram === 1 ? 'votou' : 'votaram'}{terminada ? '. Terminada.' : ''}</p>
        </div>
        {!terminada && !mudando && <Button type="button" size="sm" variant="secundario" onClick={() => setMudando(true)}>Mudar prazo</Button>}
      </div>
      {mudando && <FormDoPrazo enquete={e} aoFechar={() => setMudando(false)} />}
    </li>
  );
}

function FormDoPrazo({ enquete: e, aoFechar }: { enquete: EnqueteNaLista; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const [abre, setAbre] = useState(() => paraOCampo(e.abreEm));
  const [fecha, setFecha] = useState(() => paraOCampo(e.fechaEm));
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);

  async function salvar(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    const dados = { abreEm: doCampo(abre), fechaEm: doCampo(fecha) };
    const conferido = MudarPrazo.safeParse(dados);
    if (!conferido.success) return setCampos(camposDoEsquema(conferido.error.issues));
    setCampos({});
    setGravando(true);
    try {
      await mudarPrazo(e.id, dados);
      atualizarEnquetes(queryClient);
      aoFechar();
    } catch (err) {
      setErro(mensagemDe(err));
      setCampos(camposDe(err));
    } finally {
      setGravando(false);
    }
  }

  return (
    <form aria-label={`Prazo de ${e.titulo}`} onSubmit={(ev) => void salvar(ev)} className="grid gap-3 border-t border-dashed border-linha pt-3 sm:grid-cols-2">
      <Campo id={`prazo-abre-${e.id}`} rotulo="Abertura" erro={campos.abreEm}>
        <Input id={`prazo-abre-${e.id}`} type="datetime-local" value={abre} onChange={(ev) => setAbre(ev.target.value)} />
      </Campo>
      <Campo id={`prazo-fecha-${e.id}`} rotulo="Encerramento" erro={campos.fechaEm}>
        <Input id={`prazo-fecha-${e.id}`} type="datetime-local" value={fecha} onChange={(ev) => setFecha(ev.target.value)} />
      </Campo>
      {erro && <p role="alert" className="text-corpo text-alerta sm:col-span-2">{erro}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={gravando}>Salvar prazo</Button>
        <Button type="button" size="sm" variant="secundario" onClick={aoFechar} disabled={gravando}>Cancelar</Button>
      </div>
    </form>
  );
}

function NovaEnqueteForm({ eu }: { eu: Eu }) {
  const queryClient = useQueryClient();
  const todas = useQuery(consultaUnidadesDaBusca);
  const [titulo, setTitulo] = useState('Destaques do 2º GB');
  const [unidade, setUnidade] = useState('');
  const [abre, setAbre] = useState('');
  const [fecha, setFecha] = useState('');
  const [deTeste, setDeTeste] = useState(false);
  const [nomes, setNomes] = useState<string[]>(CATEGORIAS.map((c) => c.padrao));
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState('');
  const [gravando, setGravando] = useState(false);

  async function criar(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    setFeito('');
    const dados = { titulo, unidadeId: unidade, abreEm: doCampo(abre), fechaEm: doCampo(fecha), deTeste, categorias: CATEGORIAS.map((c, i) => ({ nome: nomes[i]!, jornada: c.jornada, arte: c.arte })) };
    const conferido = NovaEnquete.safeParse(dados);
    if (!conferido.success) {
      const recusados = camposDoEsquema(conferido.error.issues);
      if (!unidade) recusados.unidadeId = 'Escolha a unidade.';
      if (!abre) recusados.abreEm = SEM_DATA;
      if (!fecha) recusados.fechaEm = SEM_DATA;
      return setCampos(recusados);
    }
    setCampos({});
    setGravando(true);
    try {
      await criarEnquete(dados);
      atualizarEnquetes(queryClient);
      setFeito('Enquete criada.');
      setAbre('');
      setFecha('');
      setDeTeste(false);
    } catch (err) {
      setErro(mensagemDe(err));
      setCampos(camposDe(err));
    } finally {
      setGravando(false);
    }
  }

  return (
    <form aria-label="Nova enquete" onSubmit={(ev) => void criar(ev)} noValidate className="grid gap-3 rounded-superficie border border-linha bg-superficie p-4 sm:grid-cols-2">
      <h2 className="font-cond text-bloco font-semibold sm:col-span-2">Nova enquete</h2>
      <div className="sm:col-span-2">
        <Campo id="enq-titulo" rotulo="Título" erro={campos.titulo}>
          <Input id="enq-titulo" value={titulo} onChange={(ev) => setTitulo(ev.target.value)} />
        </Campo>
      </div>
      <div className="sm:col-span-2">
        <Campo id="enq-unidade" rotulo="Unidade" ajuda="Votam os militares do QBMG lotados nela e nas de baixo; os oficiais dela acompanham." erro={campos.unidadeId}>
          <EscolherUnidade id="enq-unidade" rotulo="Unidade" unidades={eu.unidades} todas={todas.data} valor={unidade} aoEscolher={setUnidade} />
        </Campo>
      </div>
      <Campo id="enq-abre" rotulo="Abertura" erro={campos.abreEm}>
        <Input id="enq-abre" type="datetime-local" value={abre} onChange={(ev) => setAbre(ev.target.value)} />
      </Campo>
      <Campo id="enq-fecha" rotulo="Encerramento" erro={campos.fechaEm}>
        <Input id="enq-fecha" type="datetime-local" value={fecha} onChange={(ev) => setFecha(ev.target.value)} />
      </Campo>
      {CATEGORIAS.map((c, i) => (
        <Campo key={c.arte} id={`enq-cat-${i}`} rotulo={c.rotulo} ajuda={c.ajuda} erro={campos[`categorias.${i}.nome`]}>
          <Input id={`enq-cat-${i}`} value={nomes[i]} onChange={(ev) => setNomes((n) => n.map((x, k) => (k === i ? ev.target.value : x)))} />
        </Campo>
      ))}
      <label className="flex min-h-(--altura-controle) items-center gap-2 text-corpo sm:col-span-2">
        <Checkbox checked={deTeste} onChange={(ev) => setDeTeste(ev.target.checked)} />
        Enquete de teste (só militares de teste)
      </label>
      {erro && <p role="alert" className="text-corpo text-alerta sm:col-span-2">{erro}</p>}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={gravando}>Criar a enquete</Button>
        <p role="status" className="text-corpo text-apagado">{feito}</p>
      </div>
    </form>
  );
}
