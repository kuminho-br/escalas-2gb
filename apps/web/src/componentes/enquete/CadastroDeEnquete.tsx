import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EditarEnquete, MSG_SO_TITULO_E_PRAZO, NovaEnquete, type EnqueteNaLista } from 'contratos';
import { useState, type FormEvent } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { atualizarEnquetes, consultaEnquetes, criarEnquete, editarEnquete, excluirEnquete } from '@/api/enquete';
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

/** O cadastro das enquetes dos destaques (6.122): a lista, com "Editar" nas que não terminaram e "Excluir" em todas (6.123), e o formulário de uma nova. */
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
          {lista.data.map((e) => <Item key={e.id} enquete={e} eu={eu} />)}
        </ul>
      )}
      <FormDaEnquete eu={eu} />
    </div>
  );
}

/** A confirmação de excluir, na própria linha (6.123): diz quantos votos vão junto e que não dá para desfazer. */
function ConfirmarExclusao({ enquete: e, aoCancelar }: { enquete: EnqueteNaLista; aoCancelar: () => void }) {
  const queryClient = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  async function excluir() {
    setErro(null);
    setExcluindo(true);
    try {
      await excluirEnquete(e.id);
      atualizarEnquetes(queryClient);
    } catch (err) {
      setErro(mensagemDe(err));
      setExcluindo(false);
    }
  }
  return (
    <div role="group" aria-label={`Excluir ${e.titulo}`} className="grid gap-2 rounded-controle border border-alerta bg-alerta-fundo px-3 py-2">
      <p className="font-medium">{`Excluir a enquete "${e.titulo}"?`}</p>
      <p className="text-corpo">
        {e.votaram > 0 ? `Os votos de ${e.votaram} ${e.votaram === 1 ? 'militar' : 'militares'} serão apagados.` : 'Ninguém votou ainda.'} Não dá para desfazer.
      </p>
      {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="perigoso-cheio" disabled={excluindo} onClick={() => void excluir()}>Excluir</Button>
        <Button type="button" size="sm" variant="secundario" disabled={excluindo} onClick={aoCancelar}>Cancelar</Button>
      </div>
    </div>
  );
}

function Item({ enquete: e, eu }: { enquete: EnqueteNaLista; eu: Eu }) {
  const [editando, setEditando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const terminada = new Date(e.fechaEm) <= new Date();
  return (
    <li className="grid gap-2 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <b className="font-cond text-nome font-semibold">{e.titulo}</b>
            <span className="text-corpo text-apagado">{e.unidadeSigla}</span>
            {e.deTeste && <Etiqueta tipo="neutra">De teste</Etiqueta>}
            {e.oficiaisVotam && <Etiqueta tipo="neutra">Oficiais votam</Etiqueta>}
          </p>
          <p className="text-apoio text-apagado">De {diaEHora(e.abreEm)}, a {diaEHora(e.fechaEm)}</p>
          <p className="text-apoio">{e.votaram} de {e.total} {e.votaram === 1 ? 'votou' : 'votaram'}{terminada ? '. Terminada.' : ''}</p>
        </div>
        {!editando && !excluindo && (
          <div className="flex gap-2">
            {!terminada && <Button type="button" size="sm" variant="secundario" onClick={() => setEditando(true)}>Editar</Button>}
            <Button type="button" size="sm" variant="perigoso" onClick={() => setExcluindo(true)}>Excluir</Button>
          </div>
        )}
      </div>
      {editando && <FormDaEnquete eu={eu} enquete={e} aoFechar={() => setEditando(false)} />}
      {excluindo && <ConfirmarExclusao enquete={e} aoCancelar={() => setExcluindo(false)} />}
    </li>
  );
}

/**
 * O formulário da enquete: o do cadastro (sem `enquete`) e o da edição, que abre na própria linha já preenchido (6.123). Sem voto, tudo muda; com voto, só o título e o prazo: a unidade, os nomes
 * das categorias e a opção dos oficiais ficam desligados, com a frase que diz por quê. A jornada e a imagem de cada categoria o formulário não mostra: na edição seguem as que a enquete já tem.
 */
function FormDaEnquete({ eu, enquete, aoFechar }: { eu: Eu; enquete?: EnqueteNaLista; aoFechar?: () => void }) {
  const queryClient = useQueryClient();
  const todas = useQuery(consultaUnidadesDaBusca);
  const editando = enquete !== undefined;
  const travado = editando && enquete.votaram > 0;
  const chave = enquete?.id ?? 'nova';
  const [titulo, setTitulo] = useState(enquete?.titulo ?? 'Destaques do 2º GB');
  const [unidade, setUnidade] = useState(enquete?.unidadeId ?? '');
  const [abre, setAbre] = useState(enquete ? paraOCampo(enquete.abreEm) : '');
  const [fecha, setFecha] = useState(enquete ? paraOCampo(enquete.fechaEm) : '');
  const [oficiaisVotam, setOficiaisVotam] = useState(enquete?.oficiaisVotam ?? false);
  const [nomes, setNomes] = useState<string[]>(CATEGORIAS.map((c, i) => enquete?.categorias[i]?.nome ?? c.padrao));
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState('');
  const [gravando, setGravando] = useState(false);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    setFeito('');
    const dados = {
      titulo,
      unidadeId: unidade,
      abreEm: doCampo(abre),
      fechaEm: doCampo(fecha),
      oficiaisVotam,
      categorias: CATEGORIAS.map((c, i) => ({ nome: nomes[i]!, jornada: enquete?.categorias[i]?.jornada ?? c.jornada, arte: enquete?.categorias[i]?.arte ?? c.arte })),
    };
    const conferido = (editando ? EditarEnquete : NovaEnquete).safeParse(dados);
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
      if (enquete) await editarEnquete(enquete.id, dados);
      else await criarEnquete(dados);
      atualizarEnquetes(queryClient);
      if (enquete) return aoFechar?.();
      setFeito('Enquete criada.');
      setAbre('');
      setFecha('');
      setOficiaisVotam(false);
    } catch (err) {
      setErro(mensagemDe(err));
      setCampos(camposDe(err));
    } finally {
      setGravando(false);
    }
  }

  return (
    <form
      aria-label={enquete ? `Editar ${enquete.titulo}` : 'Nova enquete'}
      onSubmit={(ev) => void enviar(ev)}
      noValidate
      className={editando ? 'grid gap-3 border-t border-dashed border-linha pt-3 sm:grid-cols-2' : 'grid gap-3 rounded-superficie border border-linha bg-superficie p-4 sm:grid-cols-2'}
    >
      {!editando && <h2 className="font-cond text-bloco font-semibold sm:col-span-2">Nova enquete</h2>}
      {travado && <p role="note" className="text-corpo text-apagado sm:col-span-2">{MSG_SO_TITULO_E_PRAZO}</p>}
      <div className="sm:col-span-2">
        <Campo id={`enq-${chave}-titulo`} rotulo="Título" erro={campos.titulo}>
          <Input id={`enq-${chave}-titulo`} value={titulo} onChange={(ev) => setTitulo(ev.target.value)} />
        </Campo>
      </div>
      <div className="sm:col-span-2">
        <Campo id={`enq-${chave}-unidade`} rotulo="Unidade" ajuda="Votam os militares do QBMG lotados nela e nas de baixo (e os oficiais, se a opção abaixo estiver marcada); os oficiais dela acompanham." erro={campos.unidadeId}>
          <EscolherUnidade id={`enq-${chave}-unidade`} rotulo="Unidade" unidades={eu.unidades} todas={todas.data} valor={unidade} aoEscolher={setUnidade} textoDoValor={enquete?.unidadeSigla} disabled={travado} />
        </Campo>
      </div>
      <Campo id={`enq-${chave}-abre`} rotulo="Abertura" erro={campos.abreEm}>
        <Input id={`enq-${chave}-abre`} type="datetime-local" value={abre} onChange={(ev) => setAbre(ev.target.value)} />
      </Campo>
      <Campo id={`enq-${chave}-fecha`} rotulo="Encerramento" erro={campos.fechaEm}>
        <Input id={`enq-${chave}-fecha`} type="datetime-local" value={fecha} onChange={(ev) => setFecha(ev.target.value)} />
      </Campo>
      {CATEGORIAS.map((c, i) => (
        <Campo key={c.arte} id={`enq-${chave}-cat-${i}`} rotulo={c.rotulo} ajuda={c.ajuda} erro={campos[`categorias.${i}.nome`]}>
          <Input id={`enq-${chave}-cat-${i}`} value={nomes[i]} onChange={(ev) => setNomes((n) => n.map((x, k) => (k === i ? ev.target.value : x)))} disabled={travado} />
        </Campo>
      ))}
      <label className="flex min-h-(--altura-controle) items-center gap-2 text-corpo sm:col-span-2">
        <Checkbox checked={oficiaisVotam} onChange={(ev) => setOficiaisVotam(ev.target.checked)} disabled={travado} />
        Os oficiais (QOC e QOA) também votam
      </label>
      {erro && <p role="alert" className="text-corpo text-alerta sm:col-span-2">{erro}</p>}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" size={editando ? 'sm' : undefined} disabled={gravando}>{editando ? 'Salvar enquete' : 'Criar a enquete'}</Button>
        {editando ? (
          <Button type="button" size="sm" variant="secundario" onClick={aoFechar} disabled={gravando}>Cancelar</Button>
        ) : (
          <p role="status" className="text-corpo text-apagado">{feito}</p>
        )}
      </div>
    </form>
  );
}
