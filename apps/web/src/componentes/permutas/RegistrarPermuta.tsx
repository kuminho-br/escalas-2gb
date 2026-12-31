import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { BlocoDaGrade, LinhaDaGrade, NovaPermuta, ServicoDeOutroMes } from 'contratos';
import { mesPorExtenso } from 'contratos';
import { CircleAlert, CircleCheck, Search } from 'lucide-react';
import { useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { conferirPermuta, consultaOutroMes, registrarPermuta } from '@/api/permutas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { BotaoDeAjuda } from '@/componentes/ajuda/BotaoDeAjuda';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Textarea } from '@/componentes/ui/textarea';
import { estiloDaCor } from '@/lib/cores';
import { normalizarBusca } from '@/lib/texto';
import { motivoDoQueNaoVeio, type MotivosDaTroca } from './escolha-da-permuta';
import { OutroMes } from './OutroMes';
import { classeDaPlaca, diaComMes, diaCurto } from './situacao';

const nomeDe = (l: LinhaDaGrade) => `${l.posto} ${l.nomeGuerra}`;

type Servico = { alocacaoId: string; data: string; bloco: BlocoDaGrade; linha: LinhaDaGrade };
/** "qui 3, Pronto A"; com o mês ("qui 05/02, Pronto A") quando a permuta cruza meses (6.325) */
const textoDe = (s: Servico, comMes = false) => `${comMes ? diaComMes(s.data) : diaCurto(s.data)}, ${s.bloco.servico.nome} ${s.bloco.letra}`;

/** Uma ponta da permuta como a janela a escreve: quem é, de que seção e o serviço. O serviço do outro mês não está na Grade, e por isso a ponta não depende dela. */
type Ponta = { nome: string; unidadeSigla: string; texto: string };
const pontaDoOutroMes = (s: ServicoDeOutroMes): Ponta => ({ nome: s.militar.nome, unidadeSigla: s.militar.unidadeSigla, texto: `${diaComMes(s.data)}, ${s.servico} ${s.letra}` });

/** Os serviços do mês de um militar (os dele numa permuta já feita ficam de fora: a marca está na Grade). */
function servicosDe(l: LinhaDaGrade): Servico[] {
  return Object.entries(l.dias)
    .flatMap(([data, blocos]) => blocos.filter((b) => !b.permuta && !b.deOutraUnidade).map((bloco) => ({ alocacaoId: bloco.alocacaoId, data, bloco, linha: l })))
    .sort((x, y) => x.data.localeCompare(y.data) || x.bloco.inicio.localeCompare(y.bloco.inicio));
}

/**
 * "Registrar permuta" (6.85, refeita na 6.85.1): abre com os dois serviços já escolhidos na Grade, cada lado em texto com "Trocar". "ou procure pelo nome" é o outro caminho para o serviço do colega:
 * o militar pelo nome ou matrícula e os serviços dele do mês em plaquinhas (só as que podem trocar são clicáveis; as outras trazem o motivo na dica). Embaixo, a conferência das regras (a cada mudança)
 * e o motivo obrigatório. Com a chave dos meses diferentes, a procura tem o link "Outro mês" (6.325): o dia, o militar e o serviço de outro mês, sem a Grade dele. Os botões são os do papel: o gestor vê "Registrar e autorizar" e "Só registrar"; o escalante, "Registrar e enviar ao gestor". Uma recusa na conferência desabilita os botões.
 */
export function RegistrarPermuta({ mes, linhas, gestor, sai, colega, motivos, unidadeDaGrade, abrirNoOutroMes = false, aoTrocar, aoEscolherColega, aoFechar, aoRegistrada }: {
  mes: string;
  linhas: LinhaDaGrade[];
  gestor: boolean;
  /** o serviço que sai, escolhido na Grade */
  sai: string;
  /** o serviço do colega; nulo quando ainda falta (no celular a janela abre antes dele) */
  colega: string | null;
  /** os motivos das opções do serviço que sai: o que a procura pelo nome habilita */
  motivos: MotivosDaTroca | null;
  /** a unidade da Grade com "Unidades subordinadas" (6.324): o "Outro mês" busca nela, com as chaves dela */
  unidadeDaGrade?: string;
  /** a janela abre já no formulário do "Outro mês" (a ação da faixa da Grade, 6.325.1); "Voltar" leva à procura pelo nome */
  abrirNoOutroMes?: boolean;
  /** "Trocar" num lado: a Grade volta àquele passo */
  aoTrocar: (lado: 'sai' | 'colega') => void;
  aoEscolherColega: (alocacaoId: string) => void;
  aoFechar: () => void;
  aoRegistrada: () => void;
}) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  // um militar com dois períodos no mês tem duas linhas na Grade: aqui é um só, com os serviços dos dois
  const porMilitar = new Map<string, LinhaDaGrade>();
  for (const l of linhas) {
    const antes = porMilitar.get(l.militarId);
    porMilitar.set(l.militarId, antes ? { ...antes, dias: Object.fromEntries([...new Set([...Object.keys(antes.dias), ...Object.keys(l.dias)])].map((d) => [d, [...(antes.dias[d] ?? []), ...(l.dias[d] ?? [])]])) } : l);
  }
  const militares = [...porMilitar.values()].sort((a, b) => nomeDe(a).localeCompare(nomeDe(b), 'pt-BR'));
  const todos = new Map<string, Servico>(militares.flatMap((l) => [...servicosDe(l), ...Object.entries(l.dias).flatMap(([data, bs]) => bs.filter((b) => b.permuta).map((bloco) => ({ alocacaoId: bloco.alocacaoId, data, bloco, linha: l }))) ].map((s) => [s.alocacaoId, s] as const)));
  const a = todos.get(sai);
  // o serviço do outro mês escolhido no "Outro mês" (6.325): só vale enquanto ele é o colega da janela
  const [deOutroMes, setDeOutroMes] = useState<ServicoDeOutroMes | null>(null);
  const doOutroMes = deOutroMes && deOutroMes.alocacaoId === colega ? deOutroMes : null;
  const b = colega ? todos.get(colega) : undefined;
  // o militar de outra seção (a permuta entre seções, 6.324) leva a sigla da seção dele
  const comSigla = (nome: string, sigla: string) => (a && sigla !== a.linha.unidadeSigla ? `${nome} (${sigla})` : nome);
  const comSecao = (l: LinhaDaGrade) => comSigla(nomeDe(l), l.unidadeSigla);
  // as duas pontas; quando a permuta cruza meses, o serviço que sai também diz o mês dele
  const pontaA: Ponta | undefined = a ? { nome: nomeDe(a.linha), unidadeSigla: a.linha.unidadeSigla, texto: textoDe(a, !!doOutroMes) } : undefined;
  const pontaB: Ponta | undefined = doOutroMes ? pontaDoOutroMes(doOutroMes) : b ? { nome: nomeDe(b.linha), unidadeSigla: b.linha.unidadeSigla, texto: textoDe(b) } : undefined;

  const [motivo, setMotivo] = useState('');
  const [sei, setSei] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [procurando, setProcurando] = useState(colega === null);
  const [texto, setTexto] = useState('');
  const [militarDaBusca, setMilitarDaBusca] = useState<string | null>(null);
  const [outroMes, setOutroMes] = useState(abrirNoOutroMes);
  const pronto = !!a && !!pontaB;
  // a conferência a cada mudança dos dois serviços; nunca grava
  const conferencia = useQuery({ queryKey: ['permutas', 'conferir', sai, colega], queryFn: () => conferirPermuta(sai, colega!), enabled: pronto, gcTime: 0, staleTime: 0, retry: false });
  const c = conferencia.data;
  // o link "Outro mês" só aparece com a chave dos meses diferentes ligada (na seção ou, entre seções, na unidade de cima); carregando ou com erro, não aparece
  const chaveDosMeses = useQuery({ ...consultaOutroMes(sai, null, unidadeDaGrade), enabled: procurando });
  const podeGravar = pronto && !!c?.pode && motivo.trim().length >= 3 && !salvando;

  const gravar = travar(async (comoGestor: NovaPermuta['comoGestor']) => {
    setErro(null);
    try {
      const p = await registrarPermuta(queryClient, { alocacaoA: sai, alocacaoB: colega!, motivo: motivo.trim(), ...(sei.trim() ? { numeroSei: sei.trim() } : {}), ...(comoGestor ? { comoGestor } : {}) });
      avisar({ texto: p.situacao === 'autorizada' ? `Permuta nº ${p.numero} autorizada.` : `Permuta nº ${p.numero} registrada.` });
      aoRegistrada();
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });

  // a procura pelo nome: nome de guerra ou matrícula (só os dígitos), sem acento nem maiúscula; o militar que sai não entra
  const procura = normalizarBusca(texto);
  const digitos = /^[\d.\-\s]+$/.test(procura) ? procura.replace(/\D/g, '') : '';
  const achados = procura
    ? militares.filter((l) => l.militarId !== a?.linha.militarId && (normalizarBusca(l.nomeGuerra).includes(procura) || (digitos !== '' && l.matricula.replace(/\D/g, '').includes(digitos)))).slice(0, 6)
    : [];
  const doBuscado = militarDaBusca ? porMilitar.get(militarDaBusca) : undefined;

  const lado = (rotulo: 'sai' | 'colega', quem: Ponta | undefined, recebe: Ponta | undefined) => (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="min-w-0 flex-1 text-corpo">
        {quem ? (
          <>
            <b>{comSigla(quem.nome, quem.unidadeSigla)}</b> deixa {quem.texto} <span aria-hidden>→</span> assume {recebe ? recebe.texto : <span className="text-apagado">o serviço do colega</span>}
          </>
        ) : (
          <span className="text-apagado">Falta escolher o serviço do colega.</span>
        )}
      </p>
      {quem && (
        <Button
          type="button"
          variant="secundario"
          size="sm"
          className="max-sm:h-11"
          aria-label={`Trocar o serviço de ${comSigla(quem.nome, quem.unidadeSigla)}`}
          onClick={() => {
            // trocar o colega esquece o serviço do outro mês: a conferência e os botões não podem ficar com o id velho (6.325)
            if (rotulo === 'colega') setDeOutroMes(null);
            aoTrocar(rotulo);
          }}
        >
          Trocar
        </Button>
      )}
    </li>
  );

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto overflow-x-hidden max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none sm:max-w-xl">
        <DialogHeader>
          {/* a janela é modal: a ajuda das permutas abre aqui dentro */}
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>Registrar permuta</DialogTitle>
            <BotaoDeAjuda chave="permutas" dentro />
          </div>
          <DialogDescription>{mesPorExtenso(mes)}. Os dois serviços trocam de dono.</DialogDescription>
        </DialogHeader>
        <ul aria-label="Os dois serviços" className="grid gap-2">
          {lado('sai', pontaA, pontaB)}
          {pontaB || colega === null ? lado('colega', pontaB, pontaA) : null}
        </ul>

        {!procurando ? (
          <div>
            <Button type="button" variant="link" className="h-auto p-0" onClick={() => setProcurando(true)}>ou procure pelo nome</Button>
          </div>
        ) : (
          <div className="grid gap-2 rounded-lg border border-linha p-3">
            {outroMes ? (
              <OutroMes
                sai={sai}
                mesDoQueSai={(a?.data ?? `${mes}-01`).slice(0, 7)}
                unidadeDaGrade={unidadeDaGrade}
                secaoDeQuemSai={a?.linha.unidadeSigla ?? null}
                colega={colega}
                aoEscolher={(s) => {
                  setDeOutroMes(s);
                  aoEscolherColega(s.alocacaoId);
                }}
                aoVoltar={() => setOutroMes(false)}
              />
            ) : (
              <>
                <Label htmlFor="registrar-busca">Buscar por nome ou matrícula</Label>
                <div className="relative">
                  <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-apagado" />
                  <Input id="registrar-busca" type="search" className="pl-9" value={texto} onChange={(e) => { setTexto(e.target.value); setMilitarDaBusca(null); }} autoFocus={colega === null} />
                </div>
                {procura && !doBuscado && (
                  achados.length > 0 ? (
                    <ul aria-label="Militares achados" className="flex flex-wrap gap-1.5">
                      {achados.map((l) => (
                        <li key={l.militarId}>
                          <Button type="button" variant="secundario" size="sm" className="max-sm:h-11" onClick={() => setMilitarDaBusca(l.militarId)}>{comSecao(l)}</Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-apagado">Ninguém com esse nome ou matrícula.</p>
                  )
                )}
                {doBuscado && (
                  <div className="grid gap-1.5">
                    <p className="text-sm text-apagado">Serviços de {nomeDe(doBuscado)} em {mesPorExtenso(mes)}:</p>
                    {servicosDe(doBuscado).length === 0 && <p className="text-sm text-apagado">Sem serviço neste mês.</p>}
                    <ul aria-label={`Serviços de ${nomeDe(doBuscado)}`} className="flex flex-wrap gap-1.5">
                      {servicosDe(doBuscado).map((s) => {
                        const motivoDaPlaca = motivos === null ? 'Escolha antes o serviço que sai.' : motivos.has(s.alocacaoId) ? motivos.get(s.alocacaoId)! : motivoDoQueNaoVeio(s.bloco.servico);
                        const livre = motivoDaPlaca === null;
                        const marcada = s.alocacaoId === colega;
                        return (
                          <li key={s.alocacaoId}>
                            <button
                              type="button"
                              aria-label={livre ? `${textoDe(s)}` : `${textoDe(s)}: não pode trocar. ${motivoDaPlaca}`}
                              aria-disabled={livre ? undefined : true}
                              aria-pressed={livre ? marcada : undefined}
                              title={livre ? undefined : motivoDaPlaca!}
                              onClick={() => (livre ? aoEscolherColega(s.alocacaoId) : undefined)}
                              className={classeDaPlaca(livre, marcada)}
                            >
                              <span aria-hidden className="h-[18px] w-5 rounded-sm" style={estiloDaCor(s.bloco.servico.cor)} />
                              {diaCurto(s.data)} · {s.bloco.letra}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                {chaveDosMeses.data?.ligada && (
                  <div>
                    <Button type="button" variant="link" className="h-auto p-0 text-sm max-sm:min-h-11" onClick={() => setOutroMes(true)}>Outro mês</Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {pronto && (
          <ul aria-label="Conferência" className="grid gap-1.5 text-sm">
            {conferencia.isPending && <li className="text-apagado">Conferindo…</li>}
            {conferencia.error && <li role="alert" className="text-alerta">{mensagemDe(conferencia.error)}</li>}
            {c?.pode && (
              <li className="flex items-start gap-2"><CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-tinta" strokeWidth={1.75} />{c.resumo}</li>
            )}
            {c?.pode && c.avisos.map((av) => (
              <li key={av} className="flex items-start gap-2 text-pendencia"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />{av}</li>
            ))}
            {c && !c.pode && <li role="alert" className="flex items-start gap-2 text-alerta"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />{c.recusa}</li>}
          </ul>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor="motivo-da-permuta">Motivo (obrigatório)</Label>
          <Textarea id="motivo-da-permuta" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} placeholder="Ex.: consulta médica, curso, compromisso de família." />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="sei-da-permuta">Número SEI do documento (opcional)</Label>
          <Input id="sei-da-permuta" value={sei} maxLength={60} onChange={(e) => setSei(e.target.value)} />
        </div>
        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
        <DialogFooter className="gap-2 sm:justify-end">
          <Button type="button" variant="discreto" className="max-sm:min-h-11" onClick={aoFechar}>Cancelar</Button>
          {gestor ? (
            <>
              <Button type="button" variant="secundario" className="max-sm:min-h-11" disabled={!podeGravar} onClick={() => void gravar('so-registrar')}>Só registrar</Button>
              <Button type="button" className="max-sm:min-h-11" disabled={!podeGravar} onClick={() => void gravar('autorizar')}>Registrar e autorizar</Button>
            </>
          ) : (
            <Button type="button" className="max-sm:min-h-11" disabled={!podeGravar} onClick={() => void gravar(undefined)}>Registrar e enviar ao gestor</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
