import { Checkbox } from '@/componentes/ui/checkbox';
import { Button } from '@/componentes/ui/button';
import { Selecao } from '@/componentes/Selecao';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { BotaoDeAjuda } from '@/componentes/ajuda/BotaoDeAjuda';
import { FaixaDaGrade } from '../FaixaDaGrade';

export type CamposDoLote = {
  modo: 'escalar' | 'remover';
  servicos: { chave: string; nome: string }[];
  servico: string;
  turnos: { id: string; texto: string }[];
  turno: string;
  /** 'sem', 'cada' ou a chave de uma das `vagas` (6.187) */
  vaga: string;
  /** as vagas por função do serviço e do turno (6.187): "Motorista, ABT" */
  vagas: { chave: string; rotulo: string }[];
  ignorarVoluntariado: boolean;
  qualquer: boolean;
  /** "Feitos neste lote: n." e, com cota, "Resta da cota: m." */
  feitos: number;
  resta: number | null;
  /** a frase de recusa, ou o motivo da célula travada tocada (no toque não há dica) */
  aviso: string | null;
  historicoAberto: boolean;
};

const AVISO_DO_QUALQUER = 'Com "Qualquer serviço", o clique tira o serviço que estiver na célula, seja qual for. Confira antes de clicar.';

/**
 * A faixa do lote (6.84), entre a legenda e a tabela, sem rótulo em cima: o texto de cada campo está dentro da própria caixa ("Serviço: JES"). Escalar ou Remover, o serviço, o turno, a vaga (só
 * no Escalar) e "Qualquer serviço" (só no Remover, com o aviso do risco antes de ligar); a contagem do que foi feito e do que resta da cota; "Desfazer" abre o histórico e "Concluir" fecha o lote.
 */
export function FaixaDoLote({ campos, aoMudar, aoAlternarHistorico, aoConcluir }: { campos: CamposDoLote; aoMudar: (parcial: Partial<Pick<CamposDoLote, 'modo' | 'servico' | 'turno' | 'vaga' | 'ignorarVoluntariado' | 'qualquer'>>) => void; aoAlternarHistorico: () => void; aoConcluir: () => void }) {
  const confirmar = useConfirmar();
  const { modo } = campos;
  async function mudarQualquer(ligar: boolean) {
    if (!ligar) return aoMudar({ qualquer: false });
    // ligar pede a confirmação do risco; desligar não
    if (await confirmar({ titulo: 'Qualquer serviço', texto: AVISO_DO_QUALQUER, verbo: 'Ligar mesmo assim', perigoso: true })) aoMudar({ qualquer: true });
  }
  const texto = `Feitos neste lote: ${campos.feitos}.${campos.resta !== null ? ` Resta da cota: ${campos.resta}.` : ''}`;
  const campo = 'max-md:h-11 md:w-auto md:max-w-56';
  return (
    <FaixaDaGrade
      nome="Lote"
      texto={texto}
      aviso={campos.aviso}
      semCancelar
      aoCancelar={aoConcluir}
      acoes={
        <div className="flex flex-wrap items-center justify-end gap-2 max-md:w-full max-md:justify-start">
          <span role="group" aria-label="O que fazer" className="inline-flex overflow-hidden rounded-controle border border-encaixe">
            {(['escalar', 'remover'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={modo === m}
                onClick={() => aoMudar({ modo: m })}
                className="h-(--altura-controle) bg-superficie px-3 font-cond text-corpo font-semibold transition-colors hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-white max-md:h-11"
              >
                {m === 'escalar' ? 'Escalar' : 'Remover'}
              </button>
            ))}
          </span>
          <Selecao aria-label="Serviço" className={campo} value={campos.servico} onChange={(e) => aoMudar({ servico: e.target.value })}>
            {campos.servicos.map((s) => <option key={s.chave} value={s.chave}>{`Serviço: ${s.nome}`}</option>)}
          </Selecao>
          <Selecao aria-label="Turno" className={campo} value={campos.turno} onChange={(e) => aoMudar({ turno: e.target.value })}>
            {campos.turnos.map((t) => <option key={t.id} value={t.id}>{t.texto}</option>)}
          </Selecao>
          {modo === 'escalar' && (
            <>
              <Selecao aria-label="Vaga" className={campo} value={campos.vaga} onChange={(e) => aoMudar({ vaga: e.target.value })}>
                <option value="sem">Vaga: sem função</option>
                <option value="cada">Vaga: escolher a cada clique</option>
                {campos.vagas.map((v) => <option key={v.chave} value={v.chave}>{`Vaga: ${v.rotulo}`}</option>)}
              </Selecao>
              <label className="flex h-(--altura-controle) cursor-pointer items-center gap-2 text-corpo max-md:h-11">
                <Checkbox checked={campos.ignorarVoluntariado} onChange={(e) => aoMudar({ ignorarVoluntariado: e.target.checked })} />
                Ignorar voluntariado
              </label>
            </>
          )}
          {modo === 'remover' && (
            <label className="flex h-(--altura-controle) cursor-pointer items-center gap-2 text-corpo max-md:h-11">
              <Checkbox checked={campos.qualquer} onChange={(e) => void mudarQualquer(e.target.checked)} />
              Qualquer serviço
            </label>
          )}
          <BotaoDeAjuda chave="lote" />
          <Button type="button" variant="secundario" aria-pressed={campos.historicoAberto} className="max-md:h-11" onClick={aoAlternarHistorico}>Desfazer</Button>
          <Button type="button" className="max-md:h-11" onClick={aoConcluir}>Concluir</Button>
        </div>
      }
    />
  );
}
