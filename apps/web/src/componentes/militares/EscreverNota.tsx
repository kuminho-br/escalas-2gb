import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LIMITE_DA_NOTA, type LembreteNovo, type ModuloDaNota, type SugestoesDeLembrete } from 'contratos';
import { Building2, Plus, User, X } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { consultaSugestoesDeLembrete, escreverNota } from '@/api/notas';
import { Campo } from '@/componentes/Campo';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Textarea } from '@/componentes/ui/textarea';
import { hoje } from '@/lib/meses';

/** Um lembrado já escolhido: o que vai à API e como aparece (a unidade traz quantas pessoas recebem hoje). */
type Escolhido = { chave: string; lembrete: LembreteNovo; rotulo: string; detalhe: string; tipo: 'pessoa' | 'unidade'; pessoas?: number; assunto?: ModuloDaNota };

const frase = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const MINIMO_DA_BUSCA = 2;

/** O aviso de uma unidade em que ninguém recebe o lembrete hoje ("Ninguém cuida do Pecúlio da 1ª SB hoje"). */
const semNinguem = (e: Escolhido) => (e.assunto === 'escalas' ? `${e.detalhe.replace(/^Quem escala/, 'Ninguém escala')} hoje` : `Ninguém cuida do ${e.rotulo} hoje`);

/**
 * "Escrever nota" (mockup aprovado, 6.130, opção 3B: numa janela, como a "Nova missão"): a nota (até 200 caracteres, o texto da Missão), o prazo (opcional) e "Lembrar", que busca pessoas e unidades pelo nome e põe cada
 * escolhido numa etiqueta com um "x". A unidade vale por assunto ("Pecúlio da 1ª SB", "Escalante da 1ª SB"); se ninguém a recebe hoje, a janela avisa antes de gravar, e a nota fica só na ficha para ela.
 */
export function EscreverNota({ militarId, nomeDoMilitar, modulo, aoFechar, aoGravar }: { militarId: string; nomeDoMilitar: string; modulo: ModuloDaNota; aoFechar: () => void; aoGravar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const ids = useId();
  const [texto, setTexto] = useState('');
  const [prazo, setPrazo] = useState('');
  const [busca, setBusca] = useState('');
  const [verTodos, setVerTodos] = useState(false);
  const [escolhidos, setEscolhidos] = useState<Escolhido[]>([]);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const enviando = useRef(false);
  const termo = busca.trim();
  const buscando = termo.length >= MINIMO_DA_BUSCA || verTodos;
  const sugestoes = useQuery({ ...consultaSugestoesDeLembrete(militarId, termo.length >= MINIMO_DA_BUSCA ? termo : ''), enabled: buscando });

  const jaEscolhido = (chave: string) => escolhidos.some((e) => e.chave === chave);
  const linhas: { chave: string; rotulo: string; detalhe: string; tipo: 'pessoa' | 'unidade'; lembrete: LembreteNovo; pessoas?: number; assunto?: ModuloDaNota }[] = sugestoes.data ? paraLinhas(sugestoes.data) : [];
  const livres = linhas.filter((l) => !jaEscolhido(l.chave));
  const poe = (l: (typeof linhas)[number]) => {
    setEscolhidos((e) => [...e, { chave: l.chave, lembrete: l.lembrete, rotulo: l.rotulo, detalhe: l.detalhe, tipo: l.tipo, pessoas: l.pessoas, assunto: l.assunto }]);
    setBusca('');
  };
  const tira = (chave: string) => setEscolhidos((e) => e.filter((x) => x.chave !== chave));

  async function gravar(e: FormEvent) {
    e.preventDefault();
    if (enviando.current) return;
    setErro(null);
    const recusados: Record<string, string> = {};
    if (!texto.trim()) recusados.texto = 'Escreva a nota.';
    if (prazo && prazo < hoje()) recusados.prazo = 'A data já passou.';
    setCampos(recusados);
    if (Object.keys(recusados).length) return;
    enviando.current = true;
    setGravando(true);
    try {
      const { semDestinatarios } = await escreverNota(militarId, { texto: texto.trim(), prazo: prazo || null, modulo, lembrar: escolhidos.map((x) => x.lembrete) });
      avisar({ texto: semDestinatarios.length ? `Nota salva. Ninguém recebe o lembrete de ${semDestinatarios.join(' e ')}: a nota fica só na ficha para essa unidade.` : escolhidos.length ? 'Nota salva. Quem ela lembra recebe a Missão.' : 'Nota salva.' });
      void queryClient.invalidateQueries({ queryKey: ['notas-do-militar', militarId] });
      aoGravar();
      aoFechar();
    } catch (err) {
      setCampos(camposDe(err));
      setErro(mensagemDe(err));
    } finally {
      enviando.current = false;
      setGravando(false);
    }
  }

  const vazias = escolhidos.filter((x) => x.tipo === 'unidade' && x.pessoas === 0);
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-135">
        <DialogHeader>
          <DialogTitle>Escrever nota sobre {nomeDoMilitar}</DialogTitle>
          <DialogDescription>O militar não vê as notas sobre ele. Cada lembrado recebe a nota nas Missões da tela inicial.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(e) => void gravar(e)} className="grid gap-3.5">
          <div className="grid gap-1.5">
            <Campo id={`${ids}-texto`} rotulo="Nota" erro={campos.texto}>
              <Textarea id={`${ids}-texto`} value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={LIMITE_DA_NOTA} />
            </Campo>
            <span className="justify-self-end text-apoio text-apagado">{texto.length} de {LIMITE_DA_NOTA}</span>
          </div>
          <Campo id={`${ids}-prazo`} rotulo="Prazo" opcional erro={campos.prazo}>
            <Input id={`${ids}-prazo`} type="date" min={hoje()} value={prazo} onChange={(e) => setPrazo(e.target.value)} className="w-48 max-w-full" />
          </Campo>
          <div className="grid gap-1.5">
            <Campo id={`${ids}-busca`} rotulo="Lembrar" opcional erro={campos.lembrar}>
              <Input id={`${ids}-busca`} type="search" autoComplete="off" placeholder="Nome de guerra ou unidade" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </Campo>
            {escolhidos.length > 0 && (
              <ul aria-label="Quem a nota lembra" className="flex flex-wrap gap-1.5">
                {escolhidos.map((x) => {
                  const Icone = x.tipo === 'pessoa' ? User : Building2;
                  return (
                    <li key={x.chave} className="inline-flex min-h-7.5 items-center gap-1.5 rounded-full bg-tinta py-0 pr-0.5 pl-2.5 text-apoio leading-none font-medium text-superficie">
                      <Icone aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />
                      <span>{x.rotulo}{x.tipo === 'unidade' && x.pessoas !== undefined && <small className="ml-1.5 text-apoio font-normal opacity-80">{frase(x.pessoas, 'pessoa', 'pessoas')}</small>}</span>
                      <button type="button" aria-label={`Tirar ${x.rotulo}`} onClick={() => tira(x.chave)} className="grid size-7 place-items-center rounded-full hover:bg-superficie/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-superficie">
                        <X aria-hidden className="size-3.5" strokeWidth={2} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {vazias.map((x) => <p key={x.chave} role="status" className="text-apoio font-medium text-pendencia">{semNinguem(x)}. A nota fica só na ficha para essa unidade.</p>)}
            {!buscando && (
              <button type="button" onClick={() => setVerTodos(true)} className="min-h-7 justify-self-start text-apoio text-tinta underline underline-offset-3">
                Ver as sugestões
              </button>
            )}
            {buscando &&
              (sugestoes.isPending ? (
                <p className="text-apoio text-apagado">Buscando…</p>
              ) : livres.length ? (
                <ul aria-label="Sugestões" className="grid max-h-59 overflow-y-auto rounded-controle border border-linha bg-superficie">
                  {livres.map((l) => {
                    const Icone = l.tipo === 'pessoa' ? User : Building2;
                    return (
                      <li key={l.chave} className="border-t border-linha first:border-t-0">
                        <button type="button" onClick={() => poe(l)} className="grid min-h-11 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 px-2.5 py-1.5 text-left hover:bg-passa">
                          <Icone aria-hidden className="size-4 text-apagado" strokeWidth={2} />
                          <span className="grid min-w-0">
                            <b className="text-corpo font-semibold">{l.rotulo}</b>
                            <small className="text-apoio text-apagado">{l.detalhe}{l.tipo === 'unidade' && l.pessoas !== undefined ? `, ${frase(l.pessoas, 'pessoa', 'pessoas')}` : ''}</small>
                          </span>
                          <Plus aria-hidden className="size-4 text-apagado" strokeWidth={2} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-apoio text-apagado">Ninguém com esse nome.</p>
              ))}
            <p className="text-apoio text-apagado">Cada um recebe a nota nas Missões da tela inicial. Numa unidade, recebe quem cuida do Pecúlio dela ou quem escala nela, conforme a opção. Sem ninguém, a nota fica só na ficha.</p>
          </div>
          {erro && !Object.keys(campos).length && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="discreto" onClick={aoFechar} disabled={gravando}>Cancelar</Button>
            <Button type="submit" ocupado={gravando ? 'Salvando…' : undefined}>Salvar nota</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** As sugestões da API como linhas da lista: as pessoas primeiro e depois as unidades, cada uma com a chave que a distingue. */
function paraLinhas(s: SugestoesDeLembrete) {
  return [
    ...s.pessoas.map((p) => ({ chave: `p-${p.militarId}`, rotulo: p.nome, detalhe: p.detalhe, tipo: 'pessoa' as const, lembrete: { pessoa: p.militarId } as LembreteNovo })),
    ...s.unidades.map((u) => ({ chave: `u-${u.assunto}-${u.unidadeId}`, rotulo: u.rotulo, detalhe: u.detalhe, tipo: 'unidade' as const, lembrete: { unidade: u.unidadeId, assunto: u.assunto } as LembreteNovo, pessoas: u.pessoas, assunto: u.assunto })),
  ];
}
