import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Pencil, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaClassificacao } from '@/api/ocorrencias-cadastros';
import { CONTA, QUADRO, Recusa, TITULO_DO_QUADRO, useGravarCadastro } from '@/componentes/ocorrencias/comum';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { cn } from '@/lib/utils';

type Item = { id: string; nome: string; pedeArea?: boolean };

/** O nome de um item, novo ou em edição; `aoApagar` só na edição. */
function Formulario({ inicial, gravando, aoSalvar, aoApagar, aoFechar }: { inicial: string; gravando: boolean; aoSalvar: (nome: string) => void; aoApagar?: () => void; aoFechar: () => void }) {
  const [nome, setNome] = useState(inicial);
  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (nome.trim()) aoSalvar(nome.trim());
      }}
      className="grid gap-2 bg-passa p-2"
    >
      <div className="grid gap-1">
        <Label htmlFor="classificacao-nome">Nome</Label>
        <Input id="classificacao-nome" autoFocus maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={gravando || !nome.trim()}>Salvar</Button>
        <Button type="button" size="sm" variant="discreto" onClick={aoFechar}>Cancelar</Button>
        {aoApagar && <Button type="button" size="sm" variant="perigoso" className="ml-auto" disabled={gravando} onClick={aoApagar}>Apagar</Button>}
      </div>
    </form>
  );
}

/** Uma das três colunas: os itens, o escolhido, "Novo" e o lápis que renomeia ou apaga. */
function Coluna({ titulo, novo, itens, escolhido, aoEscolher, vazio, podeCriar, aoCriar, aoRenomear, aoApagar, gravando, aoMudarArea }: {
  titulo: string; novo: string; itens: Item[]; escolhido?: string | null; aoEscolher?: (id: string) => void; vazio: string; podeCriar: boolean; gravando: boolean;
  aoCriar: (nome: string) => Promise<boolean>; aoRenomear: (item: Item, nome: string) => Promise<boolean>; aoApagar: (item: Item) => Promise<boolean>; aoMudarArea?: (item: Item, pede: boolean) => void;
}) {
  const [aberto, setAberto] = useState<string | 'novo' | null>(null);
  const fecharSe = (ok: boolean) => ok && setAberto(null);
  const id = `classificacao-${titulo}`;
  return (
    <section aria-labelledby={id} className="grid min-w-0 content-start border-linha max-md:border-t max-md:first:border-t-0 md:border-l md:first:border-l-0">
      <div className="flex items-center justify-between gap-2 border-b border-linha bg-passa py-1.5 pr-2 pl-3.5">
        <h2 id={id} className="font-cond text-nome font-semibold">{titulo}</h2>
        {podeCriar && (
          <Button type="button" variant="discreto" size="sm" className="max-sm:min-h-11" aria-label={novo} onClick={() => setAberto('novo')}>
            <Plus aria-hidden />
            Novo
          </Button>
        )}
      </div>
      {aberto === 'novo' && <Formulario inicial="" gravando={gravando} aoFechar={() => setAberto(null)} aoSalvar={(nome) => void aoCriar(nome).then(fecharSe)} />}
      <ul>
        {itens.map((x) => (
          <li key={x.id} className="border-b border-linha last:border-b-0">
            {aberto === x.id ? (
              <Formulario inicial={x.nome} gravando={gravando} aoFechar={() => setAberto(null)} aoSalvar={(nome) => void aoRenomear(x, nome).then(fecharSe)} aoApagar={() => void aoApagar(x).then(fecharSe)} />
            ) : (
              <div className={cn('flex items-center gap-1 pr-1', escolhido === x.id && 'bg-tinta text-superficie')}>
                {aoEscolher ? (
                  <button type="button" aria-pressed={escolhido === x.id} onClick={() => aoEscolher(x.id)} className={cn('flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 py-1.5 pr-1 pl-3.5 text-left text-corpo', escolhido === x.id && 'font-semibold')}>
                    <span>{x.nome}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0" />
                  </button>
                ) : (
                  <span className="grid min-w-0 flex-1 gap-1 py-2 pl-3.5">
                    <span className="text-corpo font-medium">{x.nome}</span>
                    <label className="flex min-h-7 items-center gap-2 text-apoio text-apagado">
                      <Checkbox checked={x.pedeArea} aria-label={`Pede área atingida: ${x.nome}`} onChange={(e) => aoMudarArea!(x, e.target.checked)} />
                      Pede área atingida
                    </label>
                  </span>
                )}
                <Button type="button" variant="discreto" size="icon-sm" className={cn('max-sm:size-11', escolhido === x.id && 'text-superficie hover:text-tinta')} aria-label={`Editar ${x.nome}`} onClick={() => setAberto(x.id)}>
                  <Pencil aria-hidden />
                </Button>
              </div>
            )}
          </li>
        ))}
        {itens.length === 0 && <li className="px-3.5 py-3 text-apoio text-apagado">{vazio}</li>}
      </ul>
    </section>
  );
}

/** "Classificação das ocorrências" (6.210.1): a natureza, o grupo e o subgrupo lado a lado, e o que os despachantes escreveram como "Outro". */
export function Classificacao() {
  const dados = useQuery(consultaClassificacao());
  const { gravar, erro, gravando } = useGravarCadastro();
  const [naturezaId, setNaturezaId] = useState<string | null>(null);
  const [grupoId, setGrupoId] = useState<string | null>(null);
  if (dados.isPending) return <Espera />;
  if (dados.error) return <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>;
  const { naturezas, outros } = dados.data;
  const natureza = naturezas.find((n) => n.id === naturezaId) ?? naturezas[0] ?? null;
  const grupo = natureza?.grupos.find((g) => g.id === grupoId) ?? natureza?.grupos[0] ?? null;
  const subgrupos = grupo?.subgrupos ?? [];

  return (
    <div className="grid gap-4">
      <Recusa texto={erro} />
      <div className="grid overflow-hidden rounded-xl border border-linha bg-superficie md:grid-cols-3">
        <Coluna
          titulo="Natureza" novo="Nova natureza" itens={naturezas} escolhido={natureza?.id} aoEscolher={(id) => { setNaturezaId(id); setGrupoId(null); }} vazio="Nenhuma natureza. Carregue a planilha ou crie a primeira." podeCriar gravando={gravando}
          aoCriar={(nome) => gravar('POST', 'naturezas', { nome })} aoRenomear={(x, nome) => gravar('PATCH', `naturezas/${x.id}`, { nome })} aoApagar={(x) => gravar('DELETE', `naturezas/${x.id}`)}
        />
        <Coluna
          titulo="Grupo" novo="Novo grupo" itens={natureza?.grupos ?? []} escolhido={grupo?.id} aoEscolher={setGrupoId} vazio="Esta natureza não tem grupos." podeCriar={!!natureza} gravando={gravando}
          aoCriar={(nome) => gravar('POST', 'grupos', { naturezaId: natureza!.id, nome })} aoRenomear={(x, nome) => gravar('PATCH', `grupos/${x.id}`, { nome })} aoApagar={(x) => gravar('DELETE', `grupos/${x.id}`)}
        />
        <Coluna
          titulo="Subgrupo" novo="Novo subgrupo" itens={subgrupos} vazio={grupo ? 'Este grupo não tem subgrupos.' : 'Sem subgrupos.'} podeCriar={!!grupo} gravando={gravando}
          aoCriar={(nome) => gravar('POST', 'subgrupos', { grupoId: grupo!.id, nome })}
          aoRenomear={(x, nome) => gravar('PATCH', `subgrupos/${x.id}`, { nome, pedeArea: x.pedeArea })} aoApagar={(x) => gravar('DELETE', `subgrupos/${x.id}`)}
          aoMudarArea={(x, pede) => void gravar('PATCH', `subgrupos/${x.id}`, { nome: x.nome, pedeArea: pede })}
        />
      </div>
      <section aria-labelledby="classificacao-outros" className={QUADRO}>
        <h2 id="classificacao-outros" className={TITULO_DO_QUADRO}>Escritos como "Outro" <span className={CONTA}>{outros.length}</span></h2>
        <p className="text-apoio text-apagado">O que os despachantes escreveram por não achar na lista. Se aparece muito, vale virar item.</p>
        <ul>
          {outros.map((o) => (
            <li key={`${o.grupoId}|${o.texto}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-linha py-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto_auto]">
              <b className="font-cond text-nome font-semibold">{o.texto}</b>
              <span className="text-apoio text-apagado max-md:col-start-1">{`${o.natureza} › ${o.grupo}`}</span>
              <span className="text-apoio text-apagado">{o.vezes} {o.vezes === 1 ? 'vez' : 'vezes'}</span>
              <Button type="button" variant="secundario" size="sm" className="max-sm:min-h-11" disabled={gravando} aria-label={`Virar item da lista: ${o.texto}`} onClick={() => void gravar('POST', 'outros/virar', { grupoId: o.grupoId, texto: o.texto })}>
                Virar item da lista
              </Button>
            </li>
          ))}
          {outros.length === 0 && <li className="border-t border-linha py-2 text-apoio text-apagado">Nada para revisar.</li>}
        </ul>
      </section>
    </div>
  );
}
