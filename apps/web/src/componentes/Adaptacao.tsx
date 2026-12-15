import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useRouteContext } from '@tanstack/react-router';
import { mesPorExtenso, MSG_TRAVADO, somarMeses, type Adaptacao, type AdaptadoAbaixoNaFicha, type GuardaDaMudancaNaFicha, type MudancaDeCimaNaFicha, type NaFicha, type TravaDoItemNaFicha } from 'contratos';
import { CornerDownRight, Lock, RefreshCw } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { adaptarCadastro, desfazerAdaptacao, destravarItem, ficarCiente, forcarMudanca, travarItem, voltarAUsarAdaptacao, type TipoAdaptavel } from '@/api/adaptacao';
import { mensagemDe } from '@/api/cliente';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { useDescartarDigitado } from '@/componentes/DescartarDigitado';
import { Selecao } from '@/componentes/Selecao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { listaComE } from '@/lib/escala';
import { dataBr, mesAtual } from '@/lib/meses';

// 6.98.6: a unidade de baixo adapta o cadastro que recebe (e desfaz), e a dona trava um item só. O mesmo desenho nas três fichas.

const FICHA_DE = { servicos: '/servicos/$id', escalas: '/escalas/$id', guarnicoes: '/configuracoes/modelos-de-guarnicao/$id' } as const;

/** O mês atual e os onze seguintes, os que se escolhem para adaptar ou desfazer. */
const meses = () => Array.from({ length: 12 }, (_, i) => somarMeses(mesAtual(), i));

/** Os avisos no alto da ficha: de quem é a adaptação e quando vale, a trava que a guarda, a adaptação já feita e a trava de cima sobre o cadastro herdado. */
export function AvisosDaAdaptacao({ tipo, id, ficha, herdadoDe }: { tipo: TipoAdaptavel; id: string; ficha: NaFicha; herdadoDe: string | null | undefined }) {
  const unidade = useRouteContext({ from: '/_app', select: (c) => c.eu.unidade });
  return (
    <>
      {ficha.adaptacao && <AvisoDeAdaptacao tipo={tipo} id={id} adaptacao={ficha.adaptacao} podeDesfazer={!herdadoDe && ficha.adaptacao.ate === null} />}
      {ficha.abaixo && <AdaptadoAbaixo abaixo={ficha.abaixo} travado={Boolean(ficha.trava?.travaPropria || ficha.trava?.temaTravado)} />}
      {ficha.mudancaDeCima && ficha.adaptacao && <MudancaDeCima mudanca={ficha.mudancaDeCima} nome={ficha.adaptacao.origemNome} parada={Boolean(ficha.guardadaPorMudanca || ficha.guardada)} />}
      {ficha.guardadaPorMudanca && ficha.adaptacao && <VoltarAUsar tipo={tipo} id={id} guarda={ficha.guardadaPorMudanca} nome={ficha.adaptacao.origemNome} de={ficha.adaptacao.de} />}
      {/* a guarda pela mudança forçada toma o lugar do aviso da trava */}
      {ficha.guardada && !ficha.guardadaPorMudanca && (
        <Faixa trava>{`Guardada a partir de ${mesPorExtenso(ficha.guardada.aPartirDe)}: ${ficha.guardada.por} travou o cadastro de origem. Enquanto a trava estiver, vale o de ${ficha.guardada.por}.`}</Faixa>
      )}
      {herdadoDe && ficha.adaptacaoDaUnidade && (
        <p className="mt-2 text-corpo">
          <Link to={FICHA_DE[tipo]} params={{ id: ficha.adaptacaoDaUnidade.id }} className="font-medium text-vinho-texto underline underline-offset-2">{`Ver a adaptação da ${unidade.sigla}`}</Link>
        </p>
      )}
      {herdadoDe && ficha.trava?.travadoPor && <Faixa trava>{MSG_TRAVADO(ficha.trava.travadoPor.rotulo)}</Faixa>}
    </>
  );
}

function Faixa({ trava, children }: { trava?: boolean; children: string }) {
  const Icone = trava ? Lock : CornerDownRight;
  return (
    <p role="status" className={trava ? 'mt-2 flex items-center gap-2 rounded-md bg-pendencia-fundo px-3 py-2 text-corpo text-pendencia' : 'flex min-w-0 flex-[1_1_14rem] items-center gap-2 text-corpo text-tinta'}>
      <Icone aria-hidden className={trava ? 'size-4 shrink-0' : 'size-4 shrink-0 text-apagado'} />
      {children}
    </p>
  );
}

export function AvisoDeAdaptacao({ tipo, id, adaptacao, podeDesfazer }: { tipo: TipoAdaptavel; id: string; adaptacao: Adaptacao; podeDesfazer: boolean }) {
  const [desfazendo, setDesfazendo] = useState(false);
  const vale = adaptacao.ate ? `Vale de ${mesPorExtenso(adaptacao.desde)} a ${mesPorExtenso(adaptacao.ate)}.` : `Vale de ${mesPorExtenso(adaptacao.desde)} em diante.`;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-passa px-3 py-2">
      <Faixa>{`Adaptado de ${adaptacao.origemNome} (${adaptacao.de}). ${vale}`}</Faixa>
      {podeDesfazer && (
        <Button type="button" variant="secundario" size="sm" onClick={() => setDesfazendo(true)}>
          Desfazer a adaptação
        </Button>
      )}
      {desfazendo && <DesfazerDialogo tipo={tipo} id={id} adaptacao={adaptacao} aoFechar={() => setDesfazendo(false)} />}
    </div>
  );
}

function DesfazerDialogo({ tipo, id, adaptacao, aoFechar }: { tipo: TipoAdaptavel; id: string; adaptacao: Adaptacao; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [desde, setDesde] = useState(somarMeses(mesAtual(), 1));
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const desfazer = travar(async () => {
    setErro(null);
    try {
      const r = await desfazerAdaptacao(tipo, id, { desde });
      aoFechar();
      // a cópia apagada não existe mais: volta para a ficha da origem antes de as consultas recomeçarem
      if (r.apagada) await navigate({ to: FICHA_DE[tipo], params: { id: adaptacao.origemId }, replace: true });
      void queryClient.invalidateQueries();
    } catch (err) {
      setErro(mensagemDe(err));
    }
  });
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Desfazer a adaptação</DialogTitle>
          <DialogDescription>{`A partir do mês escolhido volta a valer o cadastro de ${adaptacao.de}. O que já passou não muda.`}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void desfazer(); }} className="grid gap-3">
          <div className="grid gap-1.5 sm:max-w-64">
            <Label htmlFor="ad-fim">Deixa de valer a partir de</Label>
            <Selecao id="ad-fim" value={desde} onChange={(e) => setDesde(e.target.value)}>
              {meses().map((m) => <option key={m} value={m}>{mesPorExtenso(m)}</option>)}
            </Selecao>
          </div>
          {desde <= adaptacao.desde && <p className="text-apoio text-apagado">Ela ainda não terá começado a valer: é apagada.</p>}
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="submit" disabled={salvando}>Desfazer a adaptação</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Os botões do alto da ficha: adaptar (na herdada) e a trava deste item (na da dona). Sem nada a oferecer, não mostra nada. */
export function AcoesDoItem({ tipo, id, nome, nomeFixo, ficha, herdadoDe }: { tipo: TipoAdaptavel; id: string; nome: string; /** serviço fixo do sistema: a cópia leva o mesmo nome */ nomeFixo?: boolean; ficha: NaFicha; herdadoDe: string | null | undefined }) {
  return (
    <>
      {ficha.podeAdaptar && <AdaptarCadastro tipo={tipo} id={id} nome={nome} nomeFixo={nomeFixo} de={herdadoDe ?? ''} />}
      {ficha.trava && (ficha.trava.podeTravar || ficha.trava.temaTravado) && !herdadoDe && <TravaDoItem tipo={tipo} id={id} trava={ficha.trava} />}
    </>
  );
}

export function AdaptarCadastro({ tipo, id, nome, nomeFixo, de }: { tipo: TipoAdaptavel; id: string; nome: string; nomeFixo?: boolean; de: string }) {
  const unidade = useRouteContext({ from: '/_app', select: (c) => c.eu.unidade });
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button type="button" onClick={() => setAberto(true)}>{`Adaptar para ${unidade.sigla}`}</Button>
      {aberto && <AdaptarDialogo tipo={tipo} id={id} nome={nome} nomeFixo={nomeFixo} de={de} unidade={unidade} aoFechar={() => setAberto(false)} />}
    </>
  );
}

function AdaptarDialogo({ tipo, id, nome, nomeFixo, de, unidade, aoFechar }: { tipo: TipoAdaptavel; id: string; nome: string; nomeFixo?: boolean; de: string; unidade: { id: string; sigla: string }; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const descarte = useDescartarDigitado(aoFechar);
  const [desde, setDesde] = useState(somarMeses(mesAtual(), 1));
  const [novoNome, setNovoNome] = useState(nome);
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const adaptar = travar(async () => {
    setErro(null);
    try {
      const copia = await adaptarCadastro(tipo, id, { unidadeId: unidade.id, desde, nome: novoNome.trim() });
      void queryClient.invalidateQueries();
      aoFechar();
      await navigate({ to: FICHA_DE[tipo], params: { id: copia.id } });
    } catch (err) {
      setErro(mensagemDe(err));
    }
  });
  return (
    <Dialog open onOpenChange={descarte.aoMudarAberto}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{`Adaptar para ${unidade.sigla}`}</DialogTitle>
          <DialogDescription>{`${unidade.sigla} ganha a própria cópia, que vale do mês escolhido em diante. O cadastro de ${de} não muda.`}</DialogDescription>
        </DialogHeader>
        <form ref={descarte.ref} onSubmit={(e: FormEvent) => { e.preventDefault(); void adaptar(); }} className="grid gap-3">
          <div className="grid gap-1.5 sm:max-w-64">
            <Label htmlFor="ad-desde">A partir de</Label>
            <Selecao id="ad-desde" value={desde} onChange={(e) => setDesde(e.target.value)}>
              {meses().map((m) => <option key={m} value={m}>{mesPorExtenso(m)}</option>)}
            </Selecao>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ad-nome">Nome</Label>
            <Input id="ad-nome" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} required disabled={nomeFixo} />
            {nomeFixo && <p className="text-apoio text-apagado">Serviço fixo do sistema: a cópia leva o mesmo nome.</p>}
          </div>
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="submit" disabled={salvando}>Adaptar</Button>
          </DialogFooter>
        </form>
        {descarte.confirmacao}
      </DialogContent>
    </Dialog>
  );
}

export function TravaDoItem({ tipo, id, trava }: { tipo: TipoAdaptavel; id: string; trava: TravaDoItemNaFicha }) {
  const queryClient = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const mudar = travar(async () => {
    setErro(null);
    try {
      if (trava.travaPropria) await destravarItem(tipo, trava.unidadeId, id);
      else await travarItem(tipo, trava.unidadeId, id);
      await queryClient.invalidateQueries();
    } catch (err) {
      setErro(mensagemDe(err));
    }
  });
  if (trava.temaTravado) return <p className="text-apoio text-apagado">O tema inteiro está travado nesta unidade.</p>;
  return (
    <>
      <Button type="button" variant="secundario" size="sm" disabled={salvando} onClick={() => void mudar()}>
        <Lock aria-hidden />
        {trava.travaPropria ? 'Tirar a trava deste item' : 'Travar este item'}
      </Button>
      {erro && <p role="alert" className="w-full text-right text-sm text-alerta">{erro}</p>}
    </>
  );
}

/** O aviso da mudança de cima (6.98.7): as frases e, ao lado, o que se pode fazer com elas. */
function Painel({ tom, icone: Icone, frases, children }: { tom: 'neutro' | 'pendencia'; icone: typeof Lock; frases: string[]; children?: ReactNode }) {
  return (
    <div className={tom === 'pendencia' ? 'mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-pendencia-fundo px-3 py-2 text-pendencia' : 'mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-passa px-3 py-2 text-tinta'}>
      <div role="status" className="flex min-w-0 flex-[1_1_14rem] items-start gap-2 text-corpo">
        <Icone aria-hidden className={tom === 'pendencia' ? 'mt-1 size-4 shrink-0' : 'mt-1 size-4 shrink-0 text-apagado'} />
        <div className="grid gap-0.5">
          {frases.map((f) => <p key={f}>{f}</p>)}
        </div>
      </div>
      {children}
    </div>
  );
}

/** Grava e recarrega as consultas, como na adaptação; o erro aparece como aviso. */
function useGravarEAtualizar() {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const gravar = travar(async (acao: () => Promise<unknown>) => {
    try {
      await acao();
      await queryClient.invalidateQueries();
    } catch (err) {
      avisar({ texto: mensagemDe(err), erro: true });
    }
  });
  return { salvando, gravar };
}

/** Na ficha da dona: quem adaptou o item e a última mudança dele; o gestor a força daqui. `travado`: o item ou o tema está travado, e as adaptações não valem. */
export function AdaptadoAbaixo({ abaixo, travado }: { abaixo: AdaptadoAbaixoNaFicha; travado?: boolean }) {
  const confirmar = useConfirmar();
  const { salvando, gravar } = useGravarEAtualizar();
  const m = abaixo.ultimaMudanca;
  const guardadas = abaixo.unidades.flatMap((u) => u.guardadaDesde ?? []).sort();
  const frases = [`Adaptado por ${listaComE(abaixo.unidades.map((u) => (u.guardadaDesde ? `${u.sigla} (guardada)` : u.sigla)))}.`];
  if (m) {
    frases.push(
      m.forcada
        ? `A mudança de ${dataBr(m.feitaEm)} foi forçada.${guardadas[0] ? ` As adaptações estão guardadas a partir de ${mesPorExtenso(guardadas[0])}.` : ''}`
        : `A mudança de ${dataBr(m.feitaEm)} (${listaComE(m.oQue)}) foi avisada a elas.${travado || guardadas.length ? '' : ' As adaptações continuam valendo.'}`,
    );
  }
  async function forcar() {
    const sim = await confirmar({
      titulo: 'Forçar a mudança',
      texto: `O item fica travado para as unidades de baixo, e as adaptações ficam guardadas a partir de ${mesPorExtenso(somarMeses(mesAtual(), 1))}. Os meses já lançados não mudam. Elas só voltam a usar a adaptação depois que a trava sair.`,
      verbo: 'Forçar',
    });
    if (sim) await gravar(() => forcarMudanca(m!.id));
  }
  return (
    <Painel tom="neutro" icone={CornerDownRight} frases={frases}>
      {m?.podeForcar && (
        <Button type="button" variant="secundario" size="sm" disabled={salvando} onClick={() => void forcar()}>
          Forçar a mudança
        </Button>
      )}
    </Painel>
  );
}

/** Na ficha da cópia: o que a unidade de cima mudou, até a unidade ficar ciente. `nome` é o do cadastro de origem; `parada`: a adaptação está guardada ou suspensa pela trava. */
export function MudancaDeCima({ mudanca, nome, parada }: { mudanca: MudancaDeCimaNaFicha; nome: string; parada?: boolean }) {
  const { salvando, gravar } = useGravarEAtualizar();
  const quando = `em ${dataBr(mudanca.feitaEm)} (${listaComE(mudanca.oQue)}).`;
  return (
    <Painel tom="pendencia" icone={RefreshCw} frases={[mudanca.forcada ? `${mudanca.de} forçou a mudança no ${nome} ${quando}` : `${mudanca.de} mudou o ${nome} ${quando}${parada ? '' : ' A sua adaptação continua valendo.'}`]}>
      <Button type="button" variant="secundario" size="sm" disabled={salvando} onClick={() => void gravar(() => ficarCiente(mudanca.avisoId))}>
        Ciente
      </Button>
    </Painel>
  );
}

/** Na ficha da cópia guardada por uma mudança forçada: desde quando, o que vale e, sem trava, voltar a usar a adaptação. */
export function VoltarAUsar({ tipo, id, guarda, nome, de }: { tipo: TipoAdaptavel; id: string; guarda: GuardaDaMudancaNaFicha; nome: string; de: string }) {
  const [aberto, setAberto] = useState(false);
  const frases = [`A sua adaptação está guardada a partir de ${mesPorExtenso(guarda.desde)}. Vale o ${nome} de ${de}.`];
  if (guarda.travadaPor) frases.push(`Para voltar a usar a adaptação, a trava de ${guarda.travadaPor} precisa sair.`);
  return (
    <Painel tom="pendencia" icone={Lock} frases={frases}>
      {guarda.podeVoltar && (
        <Button type="button" variant="secundario" size="sm" onClick={() => setAberto(true)}>
          Voltar a usar a adaptação
        </Button>
      )}
      {aberto && <VoltarDialogo tipo={tipo} id={id} desdeAGuarda={guarda.desde} aoFechar={() => setAberto(false)} />}
    </Painel>
  );
}

function VoltarDialogo({ tipo, id, desdeAGuarda, aoFechar }: { tipo: TipoAdaptavel; id: string; desdeAGuarda: string; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const [desde, setDesde] = useState(desdeAGuarda > mesAtual() ? desdeAGuarda : mesAtual());
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const voltar = travar(async () => {
    setErro(null);
    try {
      await voltarAUsarAdaptacao(tipo, id, { desde });
      aoFechar();
      await queryClient.invalidateQueries();
    } catch (err) {
      setErro(mensagemDe(err));
    }
  });
  return (
    <Dialog open onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Voltar a usar a adaptação</DialogTitle>
          <DialogDescription>A adaptação volta a valer do mês escolhido em diante. O que já passou não muda.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); void voltar(); }} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="ad-volta">A partir de</Label>
            <Selecao id="ad-volta" className="sm:max-w-64" value={desde} aria-invalid={Boolean(erro)} onChange={(e) => setDesde(e.target.value)}>
              {meses().map((m) => <option key={m} value={m}>{mesPorExtenso(m)}</option>)}
            </Selecao>
            {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="discreto" onClick={aoFechar}>Cancelar</Button>
            <Button type="submit" disabled={salvando}>Voltar a usar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
