import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NOME_DO_PAPEL, type PapelDoServico } from 'contratos';
import { useId, useState, type FormEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaServicosDosPapeis, trocarServicoDoPapel } from '@/api/equipes';
import { consultaServicos } from '@/api/servicos';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Label } from '@/componentes/ui/label';

/** Os papéis que o administrador troca (6.310: os três). */
const TROCAVEIS: PapelDoServico[] = ['rodizio', 'administrativo', 'operacional'];
/** 6.310: a troca do rodízio e do Operacional não move o que já está gravado, e a cota de saldo e a equipe do dia 1 recomeçam no serviço novo (decisão do usuário de 27/12); o Administrativo não leva a linha (a pré-escala lança o expediente de novo). */
const LINHA_DAS_ALOCACOES = 'As alocações já feitas continuam no serviço antigo; a próxima pré-escala usa o novo. A cota de saldo e a equipe do dia 1 recomeçam no serviço novo: troque no início do mês, com a âncora do ciclo marcada.';
const COM_LINHA_DAS_ALOCACOES: PapelDoServico[] = ['rodizio', 'operacional'];
/** O que cada papel quer dizer, em palavras do escalante, logo abaixo do nome do campo. */
const AJUDA: Record<PapelDoServico, string> = {
  rodizio: 'O serviço que as equipes do Pronto tiram em rodízio.',
  administrativo: 'O serviço do expediente de quem é do ADM.',
  operacional: 'O serviço operacional de quem é do ADM; a cota de saldo conta por ele.',
};

/**
 * 6.300: o serviço que cumpre cada papel na unidade, com quem o define ("Definido nesta unidade" ou "Definido por CBMPE"). Todo mundo que vê as equipes vê; só o administrador troca, por uma lista dos serviços
 * ordinários e ativos que a unidade enxerga. A unidade que tem o seu pode voltar ao de cima (a corporação sempre tem o seu). `papeis`: os campos que este grupo de equipes mostra.
 * Os três se trocam (6.310): desde a 6.307.1 a 6.307.3 todos os leitores usam o papel, e não o nome.
 */
export function ServicosDosPapeis({ unidadeId, papeis, podeMudar, daRaiz }: { unidadeId: string; papeis: PapelDoServico[]; podeMudar: boolean; daRaiz: boolean }) {
  const dados = useQuery(consultaServicosDosPapeis(unidadeId));
  if (dados.error) return <p className="border-b border-linha px-4 py-3 text-apoio text-apagado">{mensagemDe(dados.error)}</p>;
  if (!dados.data) return null;
  return (
    <>
      {papeis.map((papel) => <Campo key={papel} unidadeId={unidadeId} papel={papel} podeMudar={podeMudar} daRaiz={daRaiz} />)}
    </>
  );
}

function Campo({ unidadeId, papel, podeMudar, daRaiz }: { unidadeId: string; papel: PapelDoServico; podeMudar: boolean; daRaiz: boolean }) {
  const queryClient = useQueryClient();
  const titulo = useId();
  const idDoCampo = useId();
  const dados = useQuery(consultaServicosDosPapeis(unidadeId));
  const troca = podeMudar && TROCAVEIS.includes(papel);
  const servicos = useQuery({ ...consultaServicos(unidadeId), enabled: troca });
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const atual = dados.data?.find((x) => x.papel === papel);
  if (!atual) return null;
  const opcoes = (servicos.data ?? []).filter((s) => s.tipo === 'ordinario' && s.ativo);
  const valor = escolhido ?? atual.servicoId ?? '';

  async function gravar(servicoId: string | null) {
    setErro(null);
    setSalvo(null);
    setSalvando(true);
    try {
      const nova = await trocarServicoDoPapel(unidadeId, { papel, servicoId });
      await queryClient.invalidateQueries({ queryKey: ['equipes'] });
      setEscolhido(null);
      setSalvo(`Salvo: ${nova.find((x) => x.papel === papel)?.servico ?? 'sem serviço'}.`);
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setSalvando(false);
    }
  }
  function trocar(e: FormEvent) {
    e.preventDefault();
    if (valor) void gravar(valor);
  }
  const definidoPor = atual.servicoId === null ? 'Ainda não definido.' : atual.propria ? 'Definido nesta unidade.' : `Definido ${/ª|^D[A-Za-z]*(\/|$)/.test(atual.deQuem ?? '') ? 'pela' : 'pelo'} ${atual.deQuem}.`;
  return (
    <div role="group" aria-labelledby={titulo} className="grid gap-1.5 border-b border-linha px-4 py-3">
      <span id={titulo} className="font-medium">{NOME_DO_PAPEL[papel]}</span>
      <p className="text-apoio text-apagado">{AJUDA[papel]}</p>
      <p className="text-corpo">
        <span className="font-medium">{atual.servico ?? 'Nenhum serviço'}</span> <span className="text-apagado">{definidoPor}</span>
      </p>
      {troca && (
        <form onSubmit={trocar} className="flex flex-wrap items-end gap-x-3 gap-y-2">
          <div className="grid gap-1">
            <Label htmlFor={idDoCampo} className="text-apoio">{`Serviço para ${NOME_DO_PAPEL[papel]}`}</Label>
            <Selecao id={idDoCampo} value={valor} onChange={(e) => setEscolhido(e.target.value)} className="w-56 max-w-full">
              {!atual.servicoId && <option value="">Escolha um serviço</option>}
              {opcoes.map((s) => <option key={s.id} value={s.id}>{s.herdadoDe ? `${s.nome} (${s.herdadoDe})` : s.nome}</option>)}
            </Selecao>
          </div>
          <Button type="submit" size="sm" disabled={salvando || !valor || valor === atual.servicoId}>Trocar</Button>
          {atual.propria && !daRaiz && <Button type="button" size="sm" variant="secundario" disabled={salvando} onClick={() => void gravar(null)}>Voltar ao de cima</Button>}
          {COM_LINHA_DAS_ALOCACOES.includes(papel) && <p className="basis-full text-apoio text-apagado">{LINHA_DAS_ALOCACOES}</p>}
        </form>
      )}
      {salvo && <p role="status" className="text-corpo">{salvo}</p>}
      {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
    </div>
  );
}
