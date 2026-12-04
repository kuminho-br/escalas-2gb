import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LETRAS_DO_QUIZ, TEMPO_DO_CARTAO, type CartaoDoQuiz, type DadosCartao, type LetraDoQuiz } from 'contratos';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { foiCancelado, mensagemComCampo, mensagemDe } from '@/api/cliente';
import { apagarCartao, consultaBaralho, criarCartao, mudarCartao } from '@/api/quiz';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Textarea } from '@/componentes/ui/textarea';
import { Marca } from './letras';

const textoDe = (k: CartaoDoQuiz, letra: LetraDoQuiz) => k[letra.toLowerCase() as 'a' | 'b' | 'c' | 'd'] ?? '';

/** As perguntas de um baralho, com a certa, para quem cuida da Instrução: pôr, alterar e tirar (o que já apareceu numa sessão não sai). */
export function PerguntasDoBaralho({ baralhoId }: { baralhoId: string }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const dados = useQuery(consultaBaralho(baralhoId));
  const [editando, setEditando] = useState<CartaoDoQuiz | 'nova' | null>(null);
  const tirar = async (k: CartaoDoQuiz) => {
    if (!(await confirmar({ titulo: 'Tirar a pergunta?', texto: k.pergunta, verbo: 'Tirar', perigoso: true }))) return;
    try {
      await apagarCartao(queryClient, k.id);
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  };
  if (dados.isPending) return <Espera />;
  if (dados.error) return <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>;
  return (
    <div className="grid gap-3 border-t border-linha pt-3">
      <ol className="grid gap-2">
        {dados.data.cartoes.map((k) => (
          <li key={k.id} className="flex flex-wrap items-start gap-x-4 gap-y-1">
            <div className="min-w-0 grow basis-56">
              <p className="text-corpo font-medium">{k.pergunta}</p>
              <p className="flex items-center gap-2 text-apoio text-apagado">
                <Marca letra={k.certa} className="text-corpo" />
                <span>{`Certa: ${k.certa}, ${textoDe(k, k.certa)}. ${k.tempoSegundos} s.`}</span>
              </p>
            </div>
            <div className="flex gap-1">
              <Button type="button" variant="discreto" size="sm" aria-label={`Alterar a pergunta "${k.pergunta}"`} onClick={() => setEditando(k)}>Alterar</Button>
              <Button type="button" variant="discreto" size="sm" aria-label={`Tirar a pergunta "${k.pergunta}"`} onClick={() => void tirar(k)}>Tirar</Button>
            </div>
          </li>
        ))}
      </ol>
      <Button type="button" variant="secundario" className="justify-self-start" onClick={() => setEditando('nova')}>
        <Plus aria-hidden />
        Nova pergunta
      </Button>
      {editando && <JanelaDaPergunta baralhoId={baralhoId} cartao={editando === 'nova' ? null : editando} aoFechar={() => setEditando(null)} />}
    </div>
  );
}

function JanelaDaPergunta({ baralhoId, cartao, aoFechar }: { baralhoId: string; cartao: CartaoDoQuiz | null; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const [pergunta, setPergunta] = useState(cartao?.pergunta ?? '');
  const [alternativas, setAlternativas] = useState<Record<LetraDoQuiz, string>>({ A: cartao?.a ?? '', B: cartao?.b ?? '', C: cartao?.c ?? '', D: cartao?.d ?? '' });
  const [certa, setCerta] = useState<LetraDoQuiz>(cartao?.certa ?? 'A');
  const [tempo, setTempo] = useState(String(cartao?.tempoSegundos ?? TEMPO_DO_CARTAO.padrao));
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const preenchidas = LETRAS_DO_QUIZ.filter((l) => alternativas[l].trim() || l === certa);
  const gravar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setGravando(true);
    const d: DadosCartao = { pergunta: pergunta.trim(), a: alternativas.A.trim(), b: alternativas.B.trim(), c: alternativas.C.trim() || null, d: alternativas.D.trim() || null, certa, tempoSegundos: Number(tempo) };
    try {
      await (cartao ? mudarCartao(queryClient, cartao.id, d) : criarCartao(queryClient, baralhoId, d));
      aoFechar();
    } catch (x) {
      if (!foiCancelado(x)) setErro(mensagemComCampo(x));
      setGravando(false);
    }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{cartao ? 'Alterar a pergunta' : 'Nova pergunta'}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => void gravar(e)} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="pergunta">Pergunta</Label>
            <Textarea id="pergunta" value={pergunta} maxLength={300} onChange={(e) => setPergunta(e.target.value)} />
          </div>
          {LETRAS_DO_QUIZ.map((l) => (
            <div key={l} className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-2">
              <Label htmlFor={`alternativa-${l}`}>{l}</Label>
              <Input id={`alternativa-${l}`} value={alternativas[l]} maxLength={120} placeholder={l === 'C' || l === 'D' ? 'opcional' : undefined} onChange={(e) => setAlternativas((a) => ({ ...a, [l]: e.target.value }))} />
            </div>
          ))}
          <p className="text-apoio text-apagado">Verdadeiro ou falso: escreva Verdadeiro na A e Falso na B.</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="certa">Certa</Label>
              <select id="certa" value={certa} onChange={(e) => setCerta(e.target.value as LetraDoQuiz)} className="h-(--altura-controle) rounded-controle border border-encaixe bg-superficie px-2 text-corpo">
                {preenchidas.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="tempo">Tempo (segundos)</Label>
              <Input id="tempo" type="number" inputMode="numeric" min={TEMPO_DO_CARTAO.min} max={TEMPO_DO_CARTAO.max} value={tempo} onChange={(e) => setTempo(e.target.value)} />
            </div>
          </div>
          {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="discreto" onClick={aoFechar}>Cancelar</Button>
            <Button type="submit" disabled={gravando}>Gravar a pergunta</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
