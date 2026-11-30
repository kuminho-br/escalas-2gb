import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { TipoDeUnidadeComUso } from 'contratos';
import { useState, type FormEvent } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { alterarTipoDeUnidade, consultaTiposDeUnidade, criarTipoDeUnidade, excluirTipoDeUnidade } from '@/api/estrutura';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Campo } from '@/componentes/Campo';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Espera } from '@/componentes/resposta/Espera';

/**
 * O cadastro "Tipos de unidade" (entrega 6.25, só o administrador): grupamento, divisão, seção, pelotão… O tipo é só um nome que aparece na árvore;
 * nenhuma regra do sistema depende dele. A ordem serve só para ordenar a lista. Só se exclui o tipo que nenhuma unidade usa, nem extinta.
 * Duas caixas por tipo (6.92) dizem como a lotação é escrita: se a unidade deste tipo aparece e se traz junto a unidade de cima. Mudar uma caixa grava na hora.
 */
export function TiposDeUnidade() {
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(consultaTiposDeUnidade);
  const [nome, setNome] = useState('');
  const [ordem, setOrdem] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();

  /** Roda a ação, atualiza a lista e diz se deu certo; o erro aparece na tela. */
  async function executar(acao: () => Promise<unknown>): Promise<boolean> {
    setErro(null);
    setCampos({});
    try {
      await acao();
      await queryClient.invalidateQueries({ queryKey: ['tipos-de-unidade'] });
      // o nome do tipo aparece na árvore, e as marcas mudam a lotação escrita na consulta e na Minha ficha
      void queryClient.invalidateQueries({ queryKey: ['estrutura'] });
      void queryClient.invalidateQueries({ queryKey: ['consulta'] });
      void queryClient.invalidateQueries({ queryKey: ['eu'] });
      return true;
    } catch (e) {
      const doCampo = camposDe(e);
      setCampos(doCampo);
      setErro(Object.keys(doCampo).length ? null : mensagemDe(e));
      return false;
    }
  }
  const incluir = travar(async () => {
    if (await executar(() => criarTipoDeUnidade({ nome, ...(ordem !== '' ? { ordem: Number(ordem) } : {}) }))) {
      setNome('');
      setOrdem('');
    }
  });

  if (isPending) return <Espera className="py-6" />;
  if (error) return <p role="alert" className="py-6 text-alerta">{mensagemDe(error)}</p>;
  return (
    <div className="max-w-xl rounded-xl border border-linha bg-superficie">
      <p className="border-b border-linha px-4 py-3 text-sm text-apagado">
        O tipo é o nome que aparece ao lado de cada unidade. Qualquer tipo fica abaixo de qualquer tipo, e a ordem só organiza a lista. As caixas dizem como a lotação do militar é escrita. Só se exclui o tipo que nenhuma unidade usa.
      </p>
      <ul className="divide-y divide-linha">
        {data.map((t) => <Item key={t.id} tipo={t} aoSalvar={(d) => executar(() => alterarTipoDeUnidade(t.id, d))} aoExcluir={() => executar(() => excluirTipoDeUnidade(t.id))} />)}
      </ul>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void incluir(); }} className="grid gap-3 border-t border-linha px-4 py-3 sm:grid-cols-[1fr_7rem_auto] sm:items-end">
        <Campo id="novo-tipo-nome" rotulo="Novo tipo de unidade" erro={campos.nome}><Input id="novo-tipo-nome" value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} /></Campo>
        <Campo id="novo-tipo-ordem" rotulo="Ordem" opcional erro={campos.ordem}><Input id="novo-tipo-ordem" type="number" min={0} max={1000} value={ordem} onChange={(e) => setOrdem(e.target.value)} /></Campo>
        <Button type="submit" disabled={!nome.trim() || salvando}>Incluir</Button>
      </form>
      {erro && <p role="alert" className="px-4 pb-3 text-sm text-alerta">{erro}</p>}
    </div>
  );
}

function Item({ tipo, aoSalvar, aoExcluir }: { tipo: TipoDeUnidadeComUso; aoSalvar: (d: { nome?: string; ordem?: number; apareceNaLotacao?: boolean; mostraUnidadeDeCima?: boolean }) => Promise<boolean>; aoExcluir: () => Promise<boolean> }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(tipo.nome);
  const [ordem, setOrdem] = useState(String(tipo.ordem));
  const { salvando, travar } = useTrava();
  const salvar = travar(async () => {
    if (await aoSalvar({ ...(nome !== tipo.nome ? { nome } : {}), ...(Number(ordem) !== tipo.ordem ? { ordem: Number(ordem) } : {}) })) setEditando(false);
  });
  const marcar = travar(async (d: { apareceNaLotacao?: boolean; mostraUnidadeDeCima?: boolean }) => { await aoSalvar(d); });
  if (editando) {
    return (
      <li className="px-4 py-2">
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void salvar(); }} className="flex flex-wrap items-center gap-2">
          <Input aria-label={`Novo nome de ${tipo.nome}`} className="min-w-40 flex-1" value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} autoFocus />
          <Input aria-label={`Ordem de ${tipo.nome}`} className="w-24" type="number" min={0} max={1000} value={ordem} onChange={(e) => setOrdem(e.target.value)} />
          <Button type="submit" size="sm" disabled={salvando}>Salvar</Button>
          <Button type="button" size="sm" variant="discreto" onClick={() => { setNome(tipo.nome); setOrdem(String(tipo.ordem)); setEditando(false); }}>Cancelar</Button>
        </form>
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
      <span className="font-medium">{tipo.nome}</span>
      <span className="text-apoio text-apagado">{tipo.unidades === 0 ? 'Nenhuma unidade' : tipo.unidades === 1 ? '1 unidade' : `${tipo.unidades} unidades`} · ordem {tipo.ordem}</span>
      <span className="ml-auto flex gap-1">
        <Button size="sm" variant="discreto" onClick={() => setEditando(true)}>Renomear</Button>
        {/* o tipo em uso não se exclui: o botão fica desligado e diz por quê */}
        <Button size="sm" variant="discreto" disabled={tipo.unidades > 0} title={tipo.unidades > 0 ? 'Há unidades deste tipo.' : undefined} aria-label={`Excluir ${tipo.nome}`} onClick={() => void aoExcluir()}>Excluir</Button>
      </span>
      <span className="flex basis-full flex-wrap gap-x-5 gap-y-1 text-sm">
        <Marca rotulo="Aparece na lotação" tipo={tipo.nome} marcada={tipo.apareceNaLotacao} desligada={salvando} aoMudar={(v) => void marcar({ apareceNaLotacao: v })} />
        <Marca rotulo="Mostra a unidade de cima" tipo={tipo.nome} marcada={tipo.mostraUnidadeDeCima} desligada={salvando} aoMudar={(v) => void marcar({ mostraUnidadeDeCima: v })} />
      </span>
    </li>
  );
}

/** Uma das duas caixas do tipo. O nome do tipo vai no rótulo de leitura, para o leitor de tela distinguir a caixa de cada linha. */
function Marca({ rotulo, tipo, marcada, desligada, aoMudar }: { rotulo: string; tipo: string; marcada: boolean; desligada: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-2">
      <Checkbox checked={marcada} disabled={desligada} aria-label={`${rotulo} (${tipo})`} onChange={(e) => aoMudar(e.target.checked)} />
      <span aria-hidden="true">{rotulo}</span>
    </label>
  );
}
