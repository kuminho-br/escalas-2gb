import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaAncora, marcarAncora } from '@/api/equipes';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { dataBr } from '@/lib/meses';

/**
 * A âncora do ciclo (6.111): em que dia uma equipe trabalha; as outras seguem o ciclo, um dia cada. A frase diz qual vale (a desta unidade ou a de uma de cima) e, para quem pode, o gestor marca a
 * sua. É dela que a pré-escala tira a equipe do dia 1.
 */
export function AlinhamentoDoCiclo({ unidadeId, podeMudar }: { unidadeId: string; podeMudar: boolean }) {
  const queryClient = useQueryClient();
  const titulo = useId();
  const idDaEquipe = useId();
  const idDoDia = useId();
  const dados = useQuery(consultaAncora(unidadeId));
  const [posicao, setPosicao] = useState<number | null>(null);
  const [dia, setDia] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // a leitura que falha não derruba a aba: o aviso fica no lugar do bloco
  if (dados.error) return <p className="border-b border-linha px-4 py-3 text-apoio text-apagado">{mensagemDe(dados.error)}</p>;
  if (!dados.data) return null;
  const { vale, cicloDiferente, equipes } = dados.data;
  const escolhida = equipes.find((e) => e.posicao === (posicao ?? vale?.posicao)) ?? equipes[0];
  const frase = vale
    ? `${vale.unidadeId === unidadeId ? 'Marcado nesta unidade' : `Vem da ${vale.unidade}`}: ${vale.equipe} trabalha em ${dataBr(vale.data)}.`
    : cicloDiferente
      ? 'Esta seção tem um ciclo diferente: marque em que dia uma equipe trabalha.'
      : 'Sem dia marcado: a pré-escala acha a equipe do dia 1 pelo mês anterior.';
  async function marcar(e: FormEvent) {
    e.preventDefault();
    if (!escolhida) return;
    setErro(null);
    setSalvo(null);
    setSalvando(true);
    try {
      await marcarAncora(unidadeId, { posicao: escolhida.posicao, data: dia });
      await queryClient.invalidateQueries({ queryKey: ['equipes'] });
      await queryClient.invalidateQueries({ queryKey: ['pre-escala'] });
      setSalvo(`Marcado: ${escolhida.nome} trabalha em ${dataBr(dia)}.`);
      setDia('');
    } catch (err) {
      setErro(mensagemDe(err));
    } finally {
      setSalvando(false);
    }
  }
  return (
    <div role="group" aria-labelledby={titulo} className="grid gap-2 border-b border-linha px-4 py-3">
      <span id={titulo} className="font-medium">Em que dia cada equipe trabalha</span>
      <p className={cicloDiferente ? 'rounded-md bg-pendencia-fundo px-3 py-2 text-corpo text-pendencia' : 'text-corpo'}>{frase}</p>
      {podeMudar && escolhida && (
        <form onSubmit={marcar} className="flex flex-wrap items-end gap-x-3 gap-y-2">
          <div className="grid gap-1">
            <Label htmlFor={idDaEquipe} className="text-apoio">Equipe</Label>
            <Selecao id={idDaEquipe} value={escolhida.posicao} onChange={(e) => setPosicao(Number(e.target.value))} className="w-40">
              {equipes.map((x) => <option key={x.posicao} value={x.posicao}>{x.nome}</option>)}
            </Selecao>
          </div>
          <div className="grid gap-1">
            <Label htmlFor={idDoDia} className="text-apoio">{`Em que dia trabalha a equipe ${escolhida.nome}?`}</Label>
            <Input id={idDoDia} type="date" value={dia} onChange={(e) => setDia(e.target.value)} className="w-44 max-w-full" />
          </div>
          <Button type="submit" size="sm" disabled={salvando || !dia}>Marcar</Button>
        </form>
      )}
      {salvo && <p role="status" className="text-corpo">{salvo}</p>}
      {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
    </div>
  );
}
