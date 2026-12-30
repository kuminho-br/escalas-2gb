import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Escala } from 'contratos';
import { useId, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { atualizarEscalas, consultaEscalasComDesligadas, desligarEscala, religarEscala } from '@/api/escalas';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { marcaDoDesligamento, voltaAValer } from '@/lib/desligamento-da-escala';
import { mesAtual } from '@/lib/meses';

/**
 * 6.322: na ficha da escala herdada, o desligamento só para a unidade (e as de baixo). Mostra a marca quando há desligamento e, para o gestor e o administrador, o "Desligar nesta unidade" ou o
 * "Religar", com o campo do mês (começa no mês corrente), no desenho do `Item` das equipes. O que uma unidade de cima desligou só mostra a marca: quem desligou é que religa. A escala da própria
 * unidade não tem nada disso (ela se desativa).
 */
export function DesligarNaUnidade({ escala, unidadeId, podeMudar }: { escala: Escala; unidadeId: string; podeMudar: boolean }) {
  const queryClient = useQueryClient();
  // a linha da lista traz o desligamento (a tela Escalas já a leu): a ficha não tem esse campo
  const desligamento = useQuery({ ...consultaEscalasComDesligadas(unidadeId), enabled: !!escala.herdadoDe }).data?.find((l) => l.id === escala.id)?.desligada;
  const [acao, setAcao] = useState<'desligar' | 'religar' | null>(null);
  const [mes, setMes] = useState(mesAtual());
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const idDoMes = useId();
  if (!escala.herdadoDe) return null;
  const deCima = desligamento !== undefined && desligamento.por !== null;
  const mexe = podeMudar && !deCima;

  async function confirmar() {
    if (!acao) return;
    setErro(null);
    setEnviando(true);
    try {
      await (acao === 'desligar' ? desligarEscala : religarEscala)(unidadeId, escala.id, mes);
      atualizarEscalas(queryClient);
      setAcao(null);
    } catch (err) {
      setErro(mensagemDe(err));
    } finally {
      setEnviando(false);
    }
  }
  function abrir(qual: 'desligar' | 'religar') {
    setErro(null);
    setMes(mesAtual());
    setAcao(qual);
  }

  return (
    <div className="grid justify-items-end gap-1.5">
      {desligamento && <p className="rounded bg-pendencia-fundo px-1.5 text-apoio text-pendencia">{marcaDoDesligamento(desligamento)}</p>}
      {desligamento && voltaAValer(desligamento) && <p className="text-apoio text-apagado">{voltaAValer(desligamento)}</p>}
      {mexe && !acao && (
        desligamento
          ? <Button type="button" size="sm" variant="discreto" onClick={() => abrir('religar')}>Religar</Button>
          : <Button type="button" size="sm" variant="discreto" onClick={() => abrir('desligar')} className="h-auto min-h-8 py-1 text-right whitespace-normal">Desligar nesta unidade</Button>
      )}
      {mexe && acao && (
        <div className="flex flex-wrap items-end justify-end gap-2">
          <span className="grid gap-1">
            <Label htmlFor={idDoMes} className="text-apoio">{acao === 'desligar' ? 'Desligar a partir de' : 'Religar a partir de'}</Label>
            <Input id={idDoMes} type="month" min={mesAtual()} value={mes} onChange={(e) => setMes(e.target.value)} className="w-44 max-w-full" />
          </span>
          <Button type="button" size="sm" disabled={!mes || enviando} aria-label={acao === 'desligar' ? `Confirmar o desligamento de ${escala.nome}` : `Confirmar o religamento de ${escala.nome}`} onClick={() => void confirmar()}>
            {acao === 'desligar' ? 'Desligar' : 'Religar'}
          </Button>
          <Button type="button" size="sm" variant="discreto" onClick={() => setAcao(null)}>Cancelar</Button>
        </div>
      )}
      {erro && <p role="alert" className="text-right text-sm text-alerta">{erro}</p>}
    </div>
  );
}
