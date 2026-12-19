import { useQueryClient } from '@tanstack/react-query';
import { NOME_DA_SECAO, SECOES_DO_PEDIDO, type CampoDoPedido, type PedidoNaFila as Pedido } from 'contratos';
import { ArrowRight, Check, Search, UserCheck, UserMinus, X } from 'lucide-react';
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
import { diaEMes, diaMesEAno, estaVazio, estadoDoCampo, nomeDoCampo, textoDoValor } from '@/lib/pedido-da-ficha';
import { cn } from '@/lib/utils';

const frase = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/** Um botão pequeno da fila (32 px, 13 px). */
const PEQUENO = 'px-2.5 text-apoio';

type Contexto = {
  /** A pessoa que está com a tela: "Em análise por você" e o "Largar" são dela. */
  souEu: (por: string) => boolean;
  /** O pedido ou a análise mudou (ou deu erro): a fila é lida de novo. */
  aoMudar: () => void;
};

/**
 * Um campo do pedido, como item da fila (mockup aprovado, 6.127): o nome, o valor registrado ao lado do pedido e o estado com as ações. "Aprovar" e "Recusar" (a recusa pede o motivo) decidem o campo; "Analisar", "Assumir a análise" e
 * "Largar a análise" só marcam quem está analisando, para o setor saber: não travam nada, e quem quiser pode decidir um campo que outra pessoa analisa. Já decidido, diz como ficou.
 */
function CampoNaFila({ campo, de, ctx }: { campo: CampoDoPedido; de: string; ctx: Contexto }) {
  const avisar = useAviso();
  const nome = nomeDoCampo(campo.campo);
  const [recusando, setRecusando] = useState(false);
  // 6.272: o "sim" do voluntário PJES pede o número do processo antes de aprovar
  const [aprovando, setAprovando] = useState(false);
  const [erroDoProcesso, setErroDoProcesso] = useState<string | undefined>();
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [erroDoMotivo, setErroDoMotivo] = useState<string | undefined>();
  const { salvando, travar } = useTrava();
  const decidido = campo.situacao !== 'pendente';
  const meu = Boolean(campo.emAnalise && ctx.souEu(campo.emAnalise.por));
  // o valor atual e o pedido, na ordem de leitura; o pedido recusado fica riscado
  const sentenca = (de_: string) => `${nome} de ${de_}`;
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
      avisar({ texto: acao === 'aprovar' ? `${sentenca(de)} aprovado. Já vale na ficha.` : `${sentenca(de)} recusado. O militar vê o motivo na ficha.` });
      setAprovando(false);
    } catch (e) {
      // o processo que faltou fica no campo do processo; o resto, na linha do campo
      const doProcesso = camposDe(e).processo;
      if (aprovando && doProcesso) {
        setErroDoProcesso(doProcesso);
        return;
      }
      setAprovando(false);
      setErro(mensagemDe(e));
    }
    // decidido, ou o pedido mudou / já foi decidido: a fila volta a ser lida, com o valor novo
    ctx.aoMudar();
  });
  const analisar = travar(async (acao: 'assumir' | 'largar') => {
    setErro(null);
    try {
      await (acao === 'assumir' ? assumirAnalise : largarAnalise)(campo.id);
      avisar({
        texto:
          acao === 'largar'
            ? `Você largou a análise de ${sentenca(de)}. Ele volta a aguardar.`
            : campo.emAnalise
              ? `Você assumiu a análise de ${sentenca(de)}. ${campo.emAnalise.por} vê que você assumiu.`
              : `Você está analisando ${sentenca(de)}. O setor vê.`,
      });
    } catch (e) {
      setErro(mensagemDe(e));
    }
    ctx.aoMudar();
  });
  const vazioAtual = estaVazio(campo.campo, campo.atual);
  const vazioPedido = estaVazio(campo.campo, campo.pedido);
  return (
    <li className={cn('grid gap-x-5 gap-y-2 border-t border-linha px-4 py-3 first:border-t-0 @min-[860px]:grid-cols-[9rem_minmax(0,1.15fr)_minmax(0,1fr)] @min-[860px]:items-start', decidido && 'bg-decidida')}>
      <p className="font-semibold">{nome}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-2.5 gap-y-1 @max-[520px]:grid-cols-1">
        <span className="grid min-w-0">
          <small className="text-apoio text-apagado">Registrado</small>
          <span className={cn('font-medium [overflow-wrap:anywhere]', vazioAtual && 'font-normal text-apagado')}>{textoDoValor(campo.campo, campo.atual)}</span>
        </span>
        <ArrowRight aria-hidden className="mt-4.5 size-4 text-encaixe @max-[520px]:hidden" strokeWidth={2} />
        <span className="-mx-2 -mt-0.5 -mb-1 grid min-w-0 rounded-controle bg-passa px-2 pt-0.5 pb-1 @max-[520px]:m-0">
          <small className="text-apoio text-apagado">Pedido</small>
          <span className={cn('font-semibold [overflow-wrap:anywhere]', campo.situacao === 'recusado' && 'font-normal text-apagado line-through', vazioPedido && campo.situacao !== 'recusado' && 'font-normal text-apagado')}>{textoDoValor(campo.campo, campo.pedido)}</span>
        </span>
      </div>
      <div className="grid min-w-0 justify-items-start gap-2">
        <SeloDoEstado estado={estadoDoCampo(campo)}>
          {campo.situacao === 'pendente'
            ? campo.emAnalise
              ? `Em análise por ${meu ? 'você' : campo.emAnalise.por} desde ${diaMesEAno(campo.emAnalise.desde)}.`
              : 'Aguardando'
            : campo.situacao === 'aprovado'
              ? `Aprovado em ${diaEMes(campo.decididoEm ?? '')}. Já vale.`
              : `Recusado em ${diaEMes(campo.decididoEm ?? '')}`}
        </SeloDoEstado>
        {campo.situacao === 'recusado' && <p className="text-apoio text-alerta">{`Motivo: ${campo.motivo ?? ''}`.trim()}</p>}
        {!decidido &&
          (aprovando ? (
            <AprovarComProcesso inicial={campo.processoAtual ?? null} erro={erroDoProcesso} ocupado={salvando} aoConfirmar={(processo) => void decidir('aprovar', processo)} aoVoltar={() => { setAprovando(false); setErroDoProcesso(undefined); }} />
          ) : recusando ? (
            <form onSubmit={(e) => { e.preventDefault(); void decidir('recusar'); }} className="grid w-full gap-1.5">
              <Campo id={`motivo-${campo.id}`} rotulo={`Motivo da recusa de ${nome} (de ${de})`} erro={erroDoMotivo}>
                <Textarea id={`motivo-${campo.id}`} value={motivo} maxLength={300} rows={2} onChange={(e) => setMotivo(e.target.value)} />
              </Campo>
              <span className="justify-self-end text-apoio text-apagado">{motivo.length} de 300</span>
              <div className="flex flex-wrap gap-1.5">
                <Button type="submit" variant="perigoso" size="sm" className={PEQUENO} disabled={salvando}>Confirmar recusa</Button>
                <Button type="button" variant="discreto" size="sm" className={PEQUENO} disabled={salvando} onClick={() => { setRecusando(false); setErroDoMotivo(undefined); }}>Voltar</Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              <Button type="button" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Aprovar ${sentenca(de)}`} onClick={() => (pedeProcesso(campo) ? setAprovando(true) : void decidir('aprovar'))}>
                <Check aria-hidden className="size-3.5" strokeWidth={2} />
                Aprovar
              </Button>
              <Button type="button" variant="secundario" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Recusar ${sentenca(de)}`} onClick={() => setRecusando(true)}>
                <X aria-hidden className="size-3.5" strokeWidth={2} />
                Recusar
              </Button>
              {!campo.emAnalise ? (
                <Button type="button" variant="discreto" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Analisar ${sentenca(de)}`} onClick={() => void analisar('assumir')}>
                  <Search aria-hidden className="size-3.5" strokeWidth={2} />
                  Analisar
                </Button>
              ) : meu ? (
                <Button type="button" variant="discreto" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Largar a análise de ${sentenca(de)}`} onClick={() => void analisar('largar')}>
                  <UserMinus aria-hidden className="size-3.5" strokeWidth={2} />
                  Largar a análise
                </Button>
              ) : (
                <Button type="button" variant="discreto" size="sm" className={PEQUENO} disabled={salvando} aria-label={`Assumir a análise de ${sentenca(de)}`} onClick={() => void analisar('assumir')}>
                  <UserCheck aria-hidden className="size-3.5" strokeWidth={2} />
                  Assumir a análise
                </Button>
              )}
            </div>
          ))}
        {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}
      </div>
    </li>
  );
}

/**
 * Um pedido da fila, por militar (mockup aprovado, 6.127): quem pediu (posto, nome de guerra, matrícula, lotação e o dia), quantos campos estão em cada estado, o atalho "Analisar os que aguardam" e, em cada seção do pedido, um item por campo.
 * `passa` é o filtro da tela: só os campos que passam aparecem, mas a contagem do militar é do pedido todo. Decidido o último campo, o pedido sai da fila.
 */
export function PedidoNaFila({ pedido, unidadeId, passa, souEu }: { pedido: Pedido; unidadeId: string; passa: (c: CampoDoPedido) => boolean; souEu: (por: string) => boolean }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const quem = `${pedido.militar.posto} ${pedido.militar.nomeGuerra}`;
  const aoMudar = () => void queryClient.invalidateQueries({ queryKey: ['pedidos-da-ficha', unidadeId] });
  const ctx: Contexto = { souEu, aoMudar };
  const aguardam = pedido.campos.filter((c) => c.situacao === 'pendente' && !c.emAnalise);
  const emAnalise = pedido.campos.filter((c) => c.situacao === 'pendente' && c.emAnalise);
  const decididos = pedido.campos.filter((c) => c.situacao !== 'pendente');
  const conta = [aguardam.length ? frase(aguardam.length, 'aguardando', 'aguardando') : '', emAnalise.length ? frase(emAnalise.length, 'em análise', 'em análise') : '', decididos.length ? frase(decididos.length, 'decidido', 'decididos') : ''].filter(Boolean).join(', ');
  const { salvando, travar } = useTrava();
  const analisarTodos = travar(async () => {
    try {
      await Promise.all(aguardam.map((c) => assumirAnalise(c.id)));
      avisar({ texto: `Você está analisando ${frase(aguardam.length, 'campo', 'campos')} de ${pedido.militar.nomeGuerra}.` });
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    }
    aoMudar();
  });
  return (
    <section aria-label={`Pedido de ${quem}`} className="grid overflow-hidden rounded-superficie border border-linha bg-superficie">
      <header className="flex flex-wrap items-start gap-x-4 gap-y-2 border-b border-linha px-4 py-3.5">
        <div className="mr-auto min-w-0">
          <h4 className="font-cond text-bloco font-semibold">
            <span className="font-sans text-corpo font-medium text-apagado">{pedido.militar.posto}</span> {pedido.militar.nomeGuerra}
          </h4>
          <p className="text-apoio text-apagado">{[`Matrícula ${pedido.militar.matricula}.`, pedido.militar.lotacao && `${pedido.militar.lotacao}.`, `Pedido em ${diaEMes(pedido.pedidoEm)}.`].filter(Boolean).join(' ')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span className="text-apoio text-apagado">{conta}</span>
          {aguardam.length > 0 && (
            <Button type="button" variant="discreto" size="sm" className={PEQUENO} disabled={salvando} onClick={() => void analisarTodos()}>
              <Search aria-hidden className="size-3.5" strokeWidth={2} />
              Analisar os que aguardam
            </Button>
          )}
        </div>
      </header>
      {SECOES_DO_PEDIDO.map((secao) => {
        const campos = pedido.campos.filter((c) => c.secao === secao && passa(c));
        if (!campos.length) return null;
        return (
          <div key={secao}>
            <h5 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 bg-passa px-4 py-2 text-apoio font-semibold text-apagado">{NOME_DA_SECAO[secao]}</h5>
            <ul>
              {campos.map((c) => <CampoNaFila key={c.id} campo={c} de={pedido.militar.nomeGuerra} ctx={ctx} />)}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
