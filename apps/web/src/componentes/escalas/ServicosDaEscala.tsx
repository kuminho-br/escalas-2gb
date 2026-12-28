import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NOME_DO_PAPEL_NA_RODADA, PapelNaRodada, type Escala } from 'contratos';
import { Link } from '@tanstack/react-router';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { atualizarEscalas, salvarServicosDaEscala } from '@/api/escalas';
import { consultaServicos } from '@/api/servicos';
import { AcoesDoBloco, usePendencia, useTrava, useSincronizar } from '@/componentes/AlteracoesPendentes';
import { Secao } from '@/componentes/militares/Secao';
import { Selecao } from '@/componentes/Selecao';
import { QuadradoDaCor } from '@/componentes/QuadradoDaCor';
import { Button } from '@/componentes/ui/button';

/** `papel`: só na escala de rodada de cotas (a dos oficiais); vazio é o serviço ainda sem papel escolhido. */
type Item = { id: string; nome: string; cor: string; papel?: PapelNaRodada | '' };
const comPapel = (servicos: Escala['servicos']): Item[] => servicos.map((s) => ({ id: s.id, nome: s.nome, cor: s.cor, papel: s.papel ?? '' }));
/** O que difere do gravado: a ordem e, na rodada de cotas, o papel de cada serviço. */
const assinaturaDe = (itens: Item[]) => itens.map((x) => `${x.id}:${x.papel ?? ''}`).join('|');

/** Serviços reunidos na ordem de preenchimento (o primeiro é o que uma alocação nova recebe). */
export function ServicosDaEscala({ escala, unidadeId }: { escala: Escala; unidadeId: string }) {
  const queryClient = useQueryClient();
  const servicos = useQuery(consultaServicos(unidadeId));
  const daRodada = escala.distribuicao === 'rodada_de_cotas';
  const [itens, setItens] = useState<Item[]>(() => comPapel(escala.servicos));
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null);
  // o último gravado (começa com o que veio do servidor): a ordem que difere dele é alteração pendente
  const [salvo, setSalvo] = useState(() => assinaturaDe(comPapel(escala.servicos)));
  const sujo = assinaturaDe(itens) !== salvo;
  usePendencia('servicos', sujo);
  const doServidor = escala.servicos.map((x) => `${x.id}:${x.nome}:${x.cor}:${x.papel ?? ''}`).join('|');
  useSincronizar(doServidor, sujo, () => {
    setItens(comPapel(escala.servicos));
    setSalvo(assinaturaDe(comPapel(escala.servicos)));
  });
  const fora = (servicos.data ?? []).filter((s) => s.ativo && !itens.some((i) => i.id === s.id));
  // escolher na lista só marca; quem põe o serviço na escala é o botão "Incluir" (e quem grava é o "Salvar serviços")
  const [escolhido, setEscolhido] = useState('');
  const doEscolhido = fora.find((x) => x.id === escolhido);

  /** Inclui o serviço escolhido na lista; o Enter passa o valor que a lista mostra agora, que pode estar à frente do estado (Firefox). */
  function incluir(id = escolhido) {
    const s = fora.find((x) => x.id === id);
    if (!s) return;
    setItens([...itens, { id: s.id, nome: s.nome, cor: s.cor, papel: '' }]);
    setEscolhido('');
  }

  function mover(i: number, delta: number) {
    const j = i + delta;
    if (j < 0 || j >= itens.length) return;
    const n = [...itens];
    [n[i], n[j]] = [n[j]!, n[i]!];
    setItens(n);
  }
  const { salvando, travar } = useTrava();
  const salvar = travar(gravar);
  async function gravar() {
    setAviso(null);
    try {
      // 6.313.1: na escala dos oficiais cada serviço leva o papel dele; o que ficou sem escolha vai de fora, e a API diz o que falta
      const papeis = daRodada ? Object.fromEntries(itens.filter((i) => i.papel).map((i) => [i.id, i.papel as PapelNaRodada])) : undefined;
      await salvarServicosDaEscala(escala.id, itens.map((i) => i.id), papeis);
      setSalvo(assinaturaDe(itens));
      atualizarEscalas(queryClient);
      setAviso({ erro: false, texto: 'Serviços salvos.' });
    } catch (err) {
      setAviso({ erro: true, texto: mensagemDe(err) });
    }
  }

  return (
    <Secao titulo="Serviços">
      <p className="-mt-1 mb-3 text-xs text-apagado">Na ordem de preenchimento: o primeiro é o que um militar novo na escala recebe.</p>
      {daRodada && <p className="-mt-1 mb-3 text-xs text-apagado">Na escala dos oficiais, cada serviço tem um papel: o do saldo (só um) ou lançado antes (vem por cota e é lançado à mão).</p>}
      <ol className="grid gap-1.5">
        {itens.map((s, i) => (
          <li key={s.id} className="flex items-center gap-2 rounded-lg border border-linha px-3 py-1.5 text-sm">
            <QuadradoDaCor cor={s.cor} />
            <Link to="/servicos/$id" params={{ id: s.id }} className="font-medium text-vinho-texto hover:underline">{s.nome}</Link>
            {daRodada && (
              <Selecao aria-label={`Papel de ${s.nome} na rodada`} value={s.papel ?? ''} className="w-48" disabled={Boolean(escala.herdadoDe)} onChange={(ev) => setItens(itens.map((x) => (x.id === s.id ? { ...x, papel: ev.target.value as Item['papel'] } : x)))}>
                <option value="">Escolha o papel…</option>
                {PapelNaRodada.options.map((p) => <option key={p} value={p}>{NOME_DO_PAPEL_NA_RODADA[p]}</option>)}
              </Selecao>
            )}
            {!escala.herdadoDe && (
            <span className="ml-auto flex gap-1">
              <Button type="button" size="icon" variant="discreto" aria-label={`Subir ${s.nome}`} disabled={i === 0} onClick={() => mover(i, -1)}>
                <ArrowUp aria-hidden />
              </Button>
              <Button type="button" size="icon" variant="discreto" aria-label={`Descer ${s.nome}`} disabled={i === itens.length - 1} onClick={() => mover(i, 1)}>
                <ArrowDown aria-hidden />
              </Button>
              <Button type="button" size="sm" variant="discreto" aria-label={`Remover ${s.nome}`} onClick={() => setItens(itens.filter((x) => x.id !== s.id))}>
                Remover
              </Button>
            </span>
            )}
          </li>
        ))}
      </ol>
      {itens.length === 0 && <p className="text-sm text-apagado">Nenhum serviço ainda.</p>}
      {!escala.herdadoDe && (
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {fora.length > 0 && (
          <span className="inline-flex items-center gap-2">
            <Selecao aria-label="Incluir serviço" value={doEscolhido ? escolhido : ''} className="w-56" onChange={(ev) => setEscolhido(ev.target.value)} onKeyDown={(ev) => { if (ev.key === 'Enter' && ev.currentTarget.value) { ev.preventDefault(); incluir(ev.currentTarget.value); } }}>
              <option value="">Incluir serviço…</option>
              {fora.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </Selecao>
            <Button
              type="button"
              variant="secundario"
              disabled={!doEscolhido}
              onClick={() => incluir()}
            >
              Incluir
            </Button>
          </span>
        )}
        <AcoesDoBloco salvando={salvando} sujo={sujo} aviso={aviso} tipo="button" rotulo="Salvar serviços" aoSalvar={() => void salvar()} />
      </div>
      )}
    </Secao>
  );
}
