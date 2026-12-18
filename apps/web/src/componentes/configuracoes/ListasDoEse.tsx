import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ItemDoEse, TipoDeItemDoEse } from 'contratos';
import { useState, type FormEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaItensDoEse, editarItemDoEse, incluirItemDoEse } from '@/api/ese';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';

type Gravar = (acao: () => Promise<unknown>) => Promise<boolean>;

/** Os blocos de uma só lista, na ordem da tela: cada um é um tipo do catálogo, sem item de cima. */
const BLOCOS_PLANOS: { tipo: TipoDeItemDoEse; titulo: string; novo: string }[] = [
  { tipo: 'ome', titulo: 'OME', novo: 'Nova OME' },
  { tipo: 'ponto_base', titulo: 'Ponto-base', novo: 'Novo ponto-base' },
  { tipo: 'categoria', titulo: 'Categoria', novo: 'Nova categoria' },
  { tipo: 'turno', titulo: 'Turno', novo: 'Novo turno' },
];

/**
 * O catálogo do ESE (6.264.1), nas Configurações, só para o administrador alterar: as opções que as listas do ESE oferecem, que os campos de equivalência dos cadastros escolhem. O item não se apaga: desativa-se,
 * e o desativado continua valendo onde já está marcado, mas sai da lista de escolha. Os grupos mostram os lançamentos dentro, e os lançamentos mostram as funções.
 */
export function ListasDoEse({ podeEditar }: { podeEditar: boolean }) {
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(consultaItensDoEse);
  const [erro, setErro] = useState<string | null>(null);

  const gravar: Gravar = async (acao) => {
    setErro(null);
    try {
      await acao();
      await queryClient.invalidateQueries({ queryKey: ['ese-itens'] });
      return true;
    } catch (e) {
      setErro(mensagemDe(e));
      return false;
    }
  };

  if (isPending) return <Espera className="py-6" />;
  if (error) return <p role="alert" className="py-6 text-alerta">{mensagemDe(error)}</p>;

  const doTipo = (tipo: TipoDeItemDoEse) => data.filter((i) => i.tipo === tipo);
  const filhosDe = (pai: ItemDoEse) => data.filter((i) => i.paiId === pai.id);
  return (
    <div className="grid max-w-3xl gap-4">
      <p className="text-sm text-apagado">
        As opções das listas do ESE, como aparecem lá. Lista do sistema todo. {podeEditar ? 'Desativar tira da lista de escolha, mas mantém onde já está marcado.' : 'Só o administrador altera.'}
      </p>
      {BLOCOS_PLANOS.map((b) => (
        <section key={b.tipo} aria-label={b.titulo} className="rounded-xl border border-linha bg-superficie">
          <h3 className="border-b border-linha px-4 py-2.5 font-cond text-base font-semibold">{b.titulo}</h3>
          <ul className="divide-y divide-linha">
            {doTipo(b.tipo).map((i) => <li key={i.id}><LinhaDoItem item={i} podeEditar={podeEditar} gravar={gravar} /></li>)}
            {doTipo(b.tipo).length === 0 && <li className="px-4 py-2.5 text-sm text-apagado">Nenhum item.</li>}
          </ul>
          {podeEditar && <NovoItem tipo={b.tipo} rotulo={b.novo} gravar={gravar} />}
        </section>
      ))}
      <section aria-label="Grupos e lançamentos" className="rounded-xl border border-linha bg-superficie">
        <h3 className="border-b border-linha px-4 py-2.5 font-cond text-base font-semibold">Grupos e lançamentos</h3>
        <ul className="divide-y divide-linha">
          {doTipo('grupo').map((g) => (
            <li key={g.id} className="px-0">
              <LinhaDoItem item={g} podeEditar={podeEditar} gravar={gravar} />
              <ul className="mb-2 ml-4 grid gap-1 border-l border-linha pl-3">
                {filhosDe(g).map((l) => (
                  <li key={l.id}>
                    <Lancamento lancamento={l} funcoes={filhosDe(l)} podeEditar={podeEditar} gravar={gravar} />
                  </li>
                ))}
                {podeEditar && <li><NovoItem tipo="lancamento" paiId={g.id} rotulo={`Novo lançamento de ${g.nome}`} gravar={gravar} /></li>}
              </ul>
            </li>
          ))}
          {doTipo('grupo').length === 0 && <li className="px-4 py-2.5 text-sm text-apagado">Nenhum grupo.</li>}
        </ul>
        {podeEditar && <NovoItem tipo="grupo" rotulo="Novo grupo" gravar={gravar} />}
      </section>
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
    </div>
  );
}

/** Um lançamento: a linha dele e, abertas por um botão (são muitas), as funções dentro. */
function Lancamento({ lancamento, funcoes, podeEditar, gravar }: { lancamento: ItemDoEse; funcoes: ItemDoEse[]; podeEditar: boolean; gravar: Gravar }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center">
        <div className="min-w-0 flex-1"><LinhaDoItem item={lancamento} podeEditar={podeEditar} gravar={gravar} /></div>
        <Button type="button" size="sm" variant="discreto" aria-expanded={aberto} aria-label={`${aberto ? 'Esconder' : 'Mostrar'} as funções de ${lancamento.nome}`} onClick={() => setAberto(!aberto)}>
          {aberto ? 'Esconder funções' : `Funções (${funcoes.length})`}
        </Button>
      </div>
      {aberto && (
        <div className="mb-1 ml-4 border-l border-linha pl-3">
          <ul>{funcoes.map((f) => <li key={f.id}><LinhaDoItem item={f} podeEditar={podeEditar} gravar={gravar} /></li>)}</ul>
          {podeEditar && <NovoItem tipo="funcao" paiId={lancamento.id} rotulo={`Nova função de ${lancamento.nome}`} gravar={gravar} comSoNoEditar />}
        </div>
      )}
    </div>
  );
}

/** Uma linha do catálogo: o nome, o código, as marcas e, para o administrador, Editar e Desativar. */
function LinhaDoItem({ item, podeEditar, gravar }: { item: ItemDoEse; podeEditar: boolean; gravar: Gravar }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(item.nome);
  const [codigo, setCodigo] = useState(item.codigoEse ?? '');
  const [soNoEditar, setSoNoEditar] = useState(item.soNoEditar);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const dados = { nome: nome.trim(), codigoEse: codigo.trim() === '' ? null : codigo.trim(), ...(item.tipo === 'funcao' ? { soNoEditar } : {}) };
    if (await gravar(() => editarItemDoEse(item.id, dados))) setEditando(false);
  }

  if (editando) {
    return (
      <form onSubmit={salvar} className="grid gap-2 px-4 py-2.5">
        <div className="grid gap-2 sm:grid-cols-[1fr_8rem]">
          <Input aria-label={`Nome de ${item.nome}`} value={nome} onChange={(e) => setNome(e.target.value)} autoFocus />
          <Input aria-label={`Código de ${item.nome} no ESE`} placeholder="Código" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        </div>
        {item.tipo === 'funcao' && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={soNoEditar} onChange={(e) => setSoNoEditar(e.target.checked)} />
            Só no Editar
          </label>
        )}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={!nome.trim()}>Salvar</Button>
          <Button type="button" size="sm" variant="discreto" onClick={() => { setNome(item.nome); setCodigo(item.codigoEse ?? ''); setSoNoEditar(item.soNoEditar); setEditando(false); }}>Cancelar</Button>
        </div>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
      <span className={item.ativo ? '' : 'text-apagado'}>{item.nome}</span>
      {item.codigoEse && <span className="text-apoio text-apagado">código {item.codigoEse}</span>}
      {item.soNoEditar && <span className="rounded border border-linha px-1.5 text-apoio text-apagado">só no Editar</span>}
      {!item.ativo && <span className="rounded bg-muted px-1.5 text-xs text-apagado">desativado</span>}
      {podeEditar && (
        <span className="ml-auto flex gap-1">
          <Button type="button" size="sm" variant="discreto" aria-label={`Editar ${item.nome}`} onClick={() => setEditando(true)}>Editar</Button>
          <Button type="button" size="sm" variant="discreto" aria-label={`${item.ativo ? 'Desativar' : 'Reativar'} ${item.nome}`} onClick={() => void gravar(() => editarItemDoEse(item.id, { ativo: !item.ativo }))}>
            {item.ativo ? 'Desativar' : 'Reativar'}
          </Button>
        </span>
      )}
    </div>
  );
}

/** O formulário de incluir um item (nome e código; a função também diz se é "só no Editar"). */
function NovoItem({ tipo, paiId, rotulo, gravar, comSoNoEditar = false }: { tipo: TipoDeItemDoEse; paiId?: string; rotulo: string; gravar: Gravar; comSoNoEditar?: boolean }) {
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [soNoEditar, setSoNoEditar] = useState(false);
  const id = `novo-ese-${tipo}-${paiId ?? 'raiz'}`;

  async function incluir(e: FormEvent) {
    e.preventDefault();
    const ok = await gravar(() => incluirItemDoEse({ tipo, nome: nome.trim(), ...(codigo.trim() ? { codigoEse: codigo.trim() } : {}), ...(paiId ? { paiId } : {}), ...(comSoNoEditar && soNoEditar ? { soNoEditar } : {}) }));
    if (ok) {
      setNome('');
      setCodigo('');
      setSoNoEditar(false);
    }
  }
  return (
    <form onSubmit={incluir} className="flex flex-wrap items-end gap-2 border-t border-linha px-4 py-3">
      <div className="grid min-w-48 flex-1 gap-1.5">
        <Label htmlFor={id}>{rotulo}</Label>
        <Input id={id} value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      <div className="grid w-28 gap-1.5">
        <Label htmlFor={`${id}-codigo`}>Código</Label>
        <Input id={`${id}-codigo`} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
      </div>
      {comSoNoEditar && (
        <label className="flex h-(--altura-controle) items-center gap-2 text-sm">
          <Checkbox checked={soNoEditar} onChange={(e) => setSoNoEditar(e.target.checked)} />
          Só no Editar
        </label>
      )}
      <Button type="submit" disabled={!nome.trim()}>Incluir</Button>
    </form>
  );
}
