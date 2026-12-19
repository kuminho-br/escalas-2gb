import { useQueryClient } from '@tanstack/react-query';
import type { CampoDoPedido } from 'contratos';
import { Check, Search, UserCheck, UserMinus, X } from 'lucide-react';
import { useState } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { assumirAnalise, decidirCampo, largarAnalise } from '@/api/pedidos-da-ficha';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Campo } from '@/componentes/Campo';
import { AprovarComProcesso, pedeProcesso } from '@/componentes/pedido-da-ficha/AprovarComProcesso';
import { SeloDoEstado } from '@/componentes/pedido-da-ficha/SeloDoEstado';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Textarea } from '@/componentes/ui/textarea';
import { diaEMes, estaVazio, estadoDoCampo, nomeDoCampo, textoDoValor } from '@/lib/pedido-da-ficha';
import { cn } from '@/lib/utils';

/** Um botão pequeno do pedido (32 px, 13 px), como os da fila. */
const PEQUENO = 'px-2.5 text-apoio';

/**
 * O pedido do militar no próprio campo da ficha (mockup aprovado, 6.130): o que ele pediu, o estado (aguardando ou em análise por quem) e as ações de quem decide: "Aprovar", "Recusar" (o motivo é obrigatório, até 300
 * caracteres), "Analisar", "Assumir a análise" e "Largar a análise". Quem não decide lê "Quem cuida do Pecúlio decide." Aprovar grava na ficha na hora (pela mesma edição da ficha); a decisão leva o valor que a tela mostrava.
 */
export function PedidoNoCampo({ campo, militarId, podeDecidir, souEu }: { campo: CampoDoPedido; militarId: string; podeDecidir: boolean; souEu: (por: string) => boolean }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const nome = nomeDoCampo(campo.campo);
  const [recusando, setRecusando] = useState(false);
  // 6.272: o "sim" do voluntário PJES pede o número do processo antes de aprovar
  const [aprovando, setAprovando] = useState(false);
  const [erroDoProcesso, setErroDoProcesso] = useState<string | undefined>();
  const [motivo, setMotivo] = useState('');
  const [erroDoMotivo, setErroDoMotivo] = useState<string | undefined>();
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const meu = Boolean(campo.emAnalise && souEu(campo.emAnalise.por));
  const vazio = estaVazio(campo.campo, campo.pedido);
  // depois de decidir (ou de dar erro porque o pedido mudou), a ficha e o pedido são lidos de novo
  const atualizar = () => {
    void queryClient.invalidateQueries({ queryKey: ['pedido-da-ficha', militarId] });
    void queryClient.invalidateQueries({ queryKey: ['militar', militarId] });
    void queryClient.invalidateQueries({ queryKey: ['pedidos-da-ficha'] });
  };
  const decidir = travar(async (acao: 'aprovar' | 'recusar', processo?: string) => {
    setErro(null);
    setErroDoMotivo(undefined);
    setErroDoProcesso(undefined);
    if (acao === 'recusar' && !motivo.trim()) {
      setErroDoMotivo('Diga o motivo da recusa.');
      return;
    }
    try {
      await decidirCampo(campo.id, acao, campo.pedido, motivo.trim(), processo);
      avisar({ texto: acao === 'aprovar' ? `${nome} aprovado. Já vale na ficha.` : `${nome} recusado. O militar vê o motivo na ficha.` });
      setRecusando(false);
      setAprovando(false);
    } catch (e) {
      const doProcesso = camposDe(e).processo;
      if (aprovando && doProcesso) setErroDoProcesso(doProcesso);
      else {
        setAprovando(false);
        setErro(mensagemDe(e));
      }
    }
    atualizar();
  });
  const analisar = travar(async (acao: 'assumir' | 'largar') => {
    setErro(null);
    try {
      await (acao === 'assumir' ? assumirAnalise : largarAnalise)(campo.id);
      avisar({ texto: acao === 'largar' ? `Você largou a análise de ${nome}. O pedido volta a aguardar.` : `Você está analisando ${nome}. O setor vê.` });
    } catch (e) {
      setErro(mensagemDe(e));
    }
    atualizar();
  });
  return (
    <div
      data-pedido-no-campo={campo.campo}
      className={cn('mt-1 grid w-full justify-items-start gap-1.5 rounded-controle bg-passa px-2.5 py-2', campo.emAnalise ? 'shadow-[inset_3px_0_0_var(--color-analise)]' : 'shadow-[inset_3px_0_0_var(--color-ambar)]')}
    >
      <p className="grid min-w-0">
        <small className="text-apoio text-apagado">O militar pediu</small>
        <span className={cn('font-semibold [overflow-wrap:anywhere]', vazio && 'font-normal text-apagado')}>{textoDoValor(campo.campo, campo.pedido)}</span>
      </p>
      <SeloDoEstado estado={estadoDoCampo(campo)}>
        {campo.emAnalise ? `Em análise por ${meu ? 'você' : campo.emAnalise.por} desde ${diaEMes(campo.emAnalise.desde)}` : 'Aguardando'}
      </SeloDoEstado>
      {!podeDecidir ? (
        <p className="text-apoio text-apagado">Quem cuida do Pecúlio decide.</p>
      ) : aprovando ? (
        <AprovarComProcesso inicial={campo.processoAtual ?? null} erro={erroDoProcesso} ocupado={salvando} aoConfirmar={(processo) => void decidir('aprovar', processo)} aoVoltar={() => { setAprovando(false); setErroDoProcesso(undefined); }} />
      ) : recusando ? (
        <form onSubmit={(e) => { e.preventDefault(); void decidir('recusar'); }} className="grid w-full gap-1.5">
          <Campo id={`motivo-${campo.id}`} rotulo={`Motivo da recusa de ${nome}`} erro={erroDoMotivo}>
            <Textarea id={`motivo-${campo.id}`} value={motivo} maxLength={300} rows={2} className="bg-superficie" onChange={(e) => setMotivo(e.target.value)} />
          </Campo>
          <span className="justify-self-end text-apoio text-apagado">{motivo.length} de 300</span>
          <div className="flex flex-wrap gap-1.5">
            <Button type="submit" variant="perigoso" size="sm" className={PEQUENO} disabled={salvando}>Confirmar recusa</Button>
            <Button type="button" variant="discreto" size="sm" className={PEQUENO} disabled={salvando} onClick={() => { setRecusando(false); setErroDoMotivo(undefined); }}>Voltar</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Aprovar o pedido de ${nome}`} onClick={() => (pedeProcesso(campo) ? setAprovando(true) : void decidir('aprovar'))}>
            <Check aria-hidden className="size-3.5" strokeWidth={2} />
            Aprovar
          </Button>
          <Button type="button" variant="secundario" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Recusar o pedido de ${nome}`} onClick={() => setRecusando(true)}>
            <X aria-hidden className="size-3.5" strokeWidth={2} />
            Recusar
          </Button>
          {!campo.emAnalise ? (
            <Button type="button" variant="discreto" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Analisar o pedido de ${nome}`} onClick={() => void analisar('assumir')}>
              <Search aria-hidden className="size-3.5" strokeWidth={2} />
              Analisar
            </Button>
          ) : meu ? (
            <Button type="button" variant="discreto" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Largar a análise de ${nome}`} onClick={() => void analisar('largar')}>
              <UserMinus aria-hidden className="size-3.5" strokeWidth={2} />
              Largar a análise
            </Button>
          ) : (
            <Button type="button" variant="discreto" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Assumir a análise de ${nome}`} onClick={() => void analisar('assumir')}>
              <UserCheck aria-hidden className="size-3.5" strokeWidth={2} />
              Assumir a análise
            </Button>
          )}
        </div>
      )}
      {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}
    </div>
  );
}
