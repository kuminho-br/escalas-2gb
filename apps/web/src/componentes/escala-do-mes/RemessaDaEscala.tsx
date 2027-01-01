import { useQuery, useQueryClient } from '@tanstack/react-query';
import { mesPorExtenso, type EscalaDoMes } from 'contratos';
import { useId, useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { baixarEscalaExecutada, consultaResumoDaRemessa, desfazerRemessa, mudarSeiDaRemessa, remessarEscala } from '@/api/escala-do-mes';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Textarea } from '@/componentes/ui/textarea';
import { hoje } from '@/lib/meses';

/** O que a remessa (6.273) usa da escala do mês. */
export type EscalaParaARemessa = Pick<EscalaDoMes, 'escalaId' | 'unidadeId' | 'mes' | 'estado' | 'remessa'>;

const MIN_JUSTIFICATIVA = 10;
/** O dia e a hora de Recife (o prazo e a liberação são de lá), qualquer que seja o fuso do navegador: Fernando de Noronha (UTC-2) também é Pernambuco. */
const DE_RECIFE = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const quandoLibera = (d: Date) => {
  const p = Object.fromEntries(DE_RECIFE.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month} às ${p.hour}:${p.minute}`;
};
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const noPrazo = (e: EscalaParaARemessa) => e.estado.estado === 'publicada' || e.estado.estado === 'retificada';

/** A linha embaixo do botão: por que ainda não liga, ou o prazo (só aviso; passado o prazo, o tom muda e o botão continua ligado). */
function frasesDoPrazo(r: NonNullable<EscalaDoMes['remessa']>, agora: Date): { texto: string; atencao: boolean } {
  const libera = new Date(r.liberaEm);
  if (agora < libera) return { texto: `O mês ainda não terminou: remessa a partir de ${quandoLibera(libera)}.`, atencao: false };
  const hojeEmRecife = hoje(agora);
  const dia = `${r.prazo.slice(8, 10)}/${r.prazo.slice(5, 7)}`;
  if (hojeEmRecife > r.prazo) return { texto: `Prazo da remessa passou em ${dia}`, atencao: true };
  if (hojeEmRecife === r.prazo) return { texto: 'Remessar até hoje', atencao: false };
  const faltam = Math.round((Date.parse(`${r.prazo}T00:00:00Z`) - Date.parse(`${hojeEmRecife}T00:00:00Z`)) / 86_400_000);
  return { texto: `Remessar até ${dia} (faltam ${faltam} ${faltam === 1 ? 'dia' : 'dias'})`, atencao: false };
}

/**
 * O botão "Remessar" (6.273), ao lado de "Republicar": só aparece para quem pode (gestor da unidade, fora da consulta), na escala publicada ou retificada. Fica desligado até o mês terminar. O clique abre
 * a confirmação, com o resumo do mês e o campo do SEI (opcional); ao remessar, o PDF da escala executada é baixado.
 */
export function BotaoDaRemessa({ escala, soConsulta }: { escala: EscalaParaARemessa; soConsulta: boolean }) {
  const queryClient = useQueryClient();
  const idDoSei = useId();
  const [aberta, setAberta] = useState(false);
  const [sei, setSei] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const r = escala.remessa;
  const resumo = useQuery({ ...consultaResumoDaRemessa(escala.escalaId, escala.unidadeId, escala.mes), enabled: aberta });
  if (soConsulta || !r || !r.podeRemessar || !noPrazo(escala)) return null;
  const ligado = new Date() >= new Date(r.liberaEm);
  const mes = mesPorExtenso(escala.mes);

  const remessar = async () => {
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    try {
      const { documentoId } = await remessarEscala(queryClient, escala.escalaId, escala.unidadeId, escala.mes, sei);
      setAberta(false);
      setSei('');
      // o PDF da escala executada sai na hora; se o download falhar, a escala já está remessada e o PDF está no histórico
      if (documentoId) await baixarEscalaExecutada(documentoId).catch(() => {});
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  };

  const d = resumo.data;
  return (
    <>
      <Button type="button" variant="secundario" size="sm" disabled={!ligado} onClick={() => { setErro(null); setAberta(true); }}>Remessar</Button>
      <Dialog open={aberta} onOpenChange={(o) => { if (!o && !ocupado) setAberta(false); }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Remessar a escala de {mes}</DialogTitle>
            <DialogDescription>Confira o que o mês tem antes de remessar.</DialogDescription>
          </DialogHeader>
          {d ? (
            <ul className="grid gap-1 text-corpo">
              <li>{plural(d.servicos, 'serviço', 'serviços')} em {plural(d.dias, 'dia', 'dias')}</li>
              <li>{plural(d.permutas, 'permuta registrada', 'permutas registradas')}</li>
              <li>{d.alteracoes === 1 ? '1 alteração em turno que já tinha começado' : `${d.alteracoes} alterações em turnos que já tinham começado`}</li>
            </ul>
          ) : resumo.error ? <p role="alert" className="text-alerta">{mensagemDe(resumo.error)}</p> : <p className="text-apagado">Contando o mês…</p>}
          {escala.estado.emRetificacao && <p className="text-corpo">Esta escala está em retificação: a remessa vale como a versão final.</p>}
          <div className="grid gap-1.5">
            <Label htmlFor={idDoSei}>Número do processo no SEI (opcional)</Label>
            <Input id={idDoSei} value={sei} maxLength={60} onChange={(e) => setSei(e.target.value)} />
          </div>
          <p className="text-apoio text-apagado">Depois de remessada, só o administrador altera a escala.</p>
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="secundario" disabled={ocupado} onClick={() => setAberta(false)}>Cancelar</Button>
            <Button type="button" disabled={ocupado} onClick={() => void remessar()}>Remessar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * As linhas da remessa na barra do estado (6.273): antes de remessar, o prazo (ou por que ainda não liga); depois, o número do SEI (com "Alterar" para o gestor) e, para o administrador, "Desfazer a remessa".
 * Quem só consulta vê o número, sem botão.
 */
export function LinhasDaRemessa({ escala, soConsulta }: { escala: EscalaParaARemessa; soConsulta: boolean }) {
  const queryClient = useQueryClient();
  const idDoSei = useId();
  const [editando, setEditando] = useState(false);
  const [sei, setSei] = useState('');
  const [desfazendo, setDesfazendo] = useState(false);
  const [justificativa, setJustificativa] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const r = escala.remessa;
  if (!r) return null;

  const tenta = async (feito: () => Promise<unknown>, depois: () => void) => {
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    try {
      await feito();
      depois();
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  };

  if (noPrazo(escala)) {
    if (soConsulta || !r.podeRemessar) return null;
    const { texto, atencao } = frasesDoPrazo(r, new Date());
    return <p className={`basis-full text-apoio ${atencao ? 'text-pendencia' : 'text-apagado'}`}>{texto}</p>;
  }
  if (escala.estado.estado !== 'remessada') return null;

  return (
    <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2">
      {editando ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void tenta(() => mudarSeiDaRemessa(queryClient, escala.escalaId, escala.unidadeId, escala.mes, sei), () => setEditando(false));
          }}
        >
          <div className="grid gap-1">
            <Label htmlFor={idDoSei}>Número do processo no SEI</Label>
            <Input id={idDoSei} value={sei} maxLength={60} onChange={(e) => setSei(e.target.value)} className="sm:w-80" />
          </div>
          <Button type="submit" size="sm" disabled={ocupado}>Salvar</Button>
          <Button type="button" variant="secundario" size="sm" disabled={ocupado} onClick={() => setEditando(false)}>Cancelar</Button>
        </form>
      ) : (
        <>
          <span className="text-corpo">{r.sei ? `Processo SEI: ${r.sei}` : 'Sem número do SEI'}</span>
          {!soConsulta && r.podeRemessar && <Button type="button" variant="discreto" size="sm" onClick={() => { setSei(r.sei ?? ''); setEditando(true); }}>Alterar</Button>}
        </>
      )}
      {!soConsulta && r.podeDesfazer && <Button type="button" variant="secundario" size="sm" className="sm:ml-auto" onClick={() => { setErro(null); setJustificativa(''); setDesfazendo(true); }}>Desfazer a remessa</Button>}
      {erro && !desfazendo && <p role="alert" className="basis-full text-sm text-alerta">{erro}</p>}
      <Dialog open={desfazendo} onOpenChange={(o) => { if (!o && !ocupado) setDesfazendo(false); }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Desfazer a remessa</DialogTitle>
            <DialogDescription>A escala volta a ficar aberta para o gestor. O PDF da escala executada continua no histórico.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor={`${idDoSei}-j`}>Justificativa</Label>
            <Textarea id={`${idDoSei}-j`} value={justificativa} onChange={(e) => setJustificativa(e.target.value)} />
            <p className="text-apoio text-apagado">Pelo menos {MIN_JUSTIFICATIVA} letras.</p>
          </div>
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="secundario" disabled={ocupado} onClick={() => setDesfazendo(false)}>Cancelar</Button>
            <Button
              type="button"
              variant="perigoso"
              disabled={ocupado || justificativa.trim().length < MIN_JUSTIFICATIVA}
              onClick={() => void tenta(() => desfazerRemessa(queryClient, escala.escalaId, escala.unidadeId, escala.mes, justificativa.trim()), () => setDesfazendo(false))}
            >
              Desfazer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
