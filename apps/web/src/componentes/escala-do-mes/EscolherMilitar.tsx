import { useQuery, useQueryClient } from '@tanstack/react-query';
import { mesPorExtenso, textoFaixa, textoHora, type Candidato, type CandidatoEmChoque } from 'contratos';
import { useState, type ReactNode } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { acumular, consultaCandidatos, desfazerResolucao, escalar, escalarResolvendoChoque, voltarAoTurno } from '@/api/escala-do-mes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { CotaDeSaldo } from '@/componentes/CotaDeSaldo';
import { Placa } from '@/componentes/Placa';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';
import { frasesDeFora } from '@/lib/escala';
import type { VagaDaTela } from './CardDaGuarnicao';
import { Espera } from '@/componentes/resposta/Espera';

/**
 * "Escolher militar": quem pode ocupar a vaga (CNH, choque, afastamento, lotação) em quatro grupos (6.174): Da unidade, Externos, Acumulando e Em choque. Numa vaga de serviço que considera o voluntariado
 * (`consideraVoluntariado`), a chave "Marcaram o voluntariado neste horário" vale para os quatro: marcada (o padrão), só quem marcou; desmarcada, só quem não marcou (RN-48), com "mesmo assim". No rodapé,
 * quantos ficaram de fora e por quê.
 */
export function EscolherMilitar({ escalaId, unidadeId, vaga, justificativa, aoFechar }: { escalaId: string; /** a unidade de trabalho (6.98.4): os candidatos e a alocação são dela */ unidadeId: string; vaga: VagaDaTela; /** O motivo que o "Trocar militar" já pediu ao tirar quem estava na vaga (turno passado): vai junto ao escalar, para a pessoa não digitar de novo. */ justificativa?: string; /** `escolheu`: fechou porque escalou (ou acumulou) alguém; sem ele, a pessoa desistiu. */ aoFechar: (escolheu?: boolean) => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const mes = vaga.data.slice(0, 7);
  const candidatos = useQuery(consultaCandidatos(escalaId, unidadeId, mes, { data: vaga.data, inicio: vaga.inicio, fim: vaga.fim, guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId }));
  const [busca, setBusca] = useState('');
  const [aba, setAba] = useState<string>('unidade');
  // 6.174: a chave de voluntariado abre marcada; só existe quando algum serviço da faixa considera o voluntariado
  const [soVoluntarios, setSoVoluntarios] = useState(true);
  const [turnoDe, setTurnoDe] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const dia = Number(vaga.data.slice(8));

  const escolher = travar(async (militarId: string, turnoId: string, noTurno?: { alocacaoId: string }, quem?: string) => {
    setErro(null);
    try {
      const { aviso } = await escalar(queryClient, escalaId, unidadeId, { militarId, data: vaga.data, turnoId, guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId, ...(justificativa ? { justificativa } : {}) });
      // quem estava no turno sem função (6.40) foi movido para a vaga: o aviso diz e o "Desfazer" o devolve ao turno; o de quem é mais antigo que o adjunto de dia (6.163) vai junto, em atenção
      if (noTurno) {
        avisar({
          texto: [`${quem} saiu do turno sem função e foi para a vaga de ${vaga.funcao} na ${vaga.guarnicao}.`, aviso].filter(Boolean).join(' '),
          desfazer: async () => void (await voltarAoTurno(queryClient, noTurno.alocacaoId, { guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId })),
          ...(aviso ? { atencao: true } : {}),
        });
      } else if (aviso) avisar({ texto: aviso, atencao: true });
      aoFechar(true);
    } catch (e) {
      setErro(foiCancelado(e) ? null : mensagemDe(e));
    }
  });

  /** "Tirar de lá e escalar aqui" (ou "do expediente"): confirma com a frase fixa, escala resolvendo o choque numa transação só e avisa com "Desfazer". */
  const resolver = travar(async (c: CandidatoEmChoque, s: CandidatoEmChoque['servicos'][number]) => {
    setErro(null);
    const quem = `${c.posto} ${c.nomeGuerra}`;
    const dd = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
    const ch = s.choque;
    const pergunta = ch.tipo === 'alocacao'
      ? `${quem} está em ${ch.servico}, ${dd(ch.data)} das ${textoHora(ch.inicio)} às ${textoHora(ch.fim)}${ch.escala ? ` (${ch.escala})` : ''}. Tirar de lá e escalar aqui?`
      : `${quem} está de expediente em ${dd(ch.data)}. Tirar do expediente e escalar em ${s.nome}?`;
    if (!(await confirmar({ titulo: pergunta, verbo: 'Tirar e escalar' }))) return;
    try {
      const { desfazer, aviso } = await escalarResolvendoChoque(queryClient, escalaId, unidadeId, {
        militarId: c.militarId, data: vaga.data, turnoId: s.turnoId, guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId,
        resolverChoque: ch.tipo === 'alocacao' ? { alocacaoId: ch.alocacaoId } : { expediente: true },
        ...(justificativa ? { justificativa } : {}),
      });
      avisar({
        texto: [ch.tipo === 'alocacao' ? `${quem} saiu de ${ch.servico} e foi escalado aqui.` : `${quem} saiu do expediente e foi escalado em ${s.nome}.`, aviso].filter(Boolean).join(' '),
        desfazer: async () => void (await desfazerResolucao(queryClient, desfazer)),
        ...(aviso ? { atencao: true } : {}),
      });
      aoFechar(true);
    } catch (e) {
      setErro(foiCancelado(e) ? null : mensagemDe(e));
    }
  });

  const acumulando = travar(async (alocacaoId: string) => {
    setErro(null);
    try {
      await acumular(queryClient, alocacaoId, { guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId, ...(justificativa ? { justificativa } : {}) });
      aoFechar(true);
    } catch (e) {
      setErro(foiCancelado(e) ? null : mensagemDe(e));
    }
  });

  const texto = busca.trim().toLowerCase();
  const combina = (c: { nomeGuerra: string; matricula: string }) => !texto || c.nomeGuerra.toLowerCase().includes(texto) || c.matricula.includes(texto);
  const considera = candidatos.data?.consideraVoluntariado === true;
  // a chave: marcada, só quem marcou o horário (sem `voluntario: false`); desmarcada, só quem não marcou. Sem a chave (o serviço não considera), todos aparecem
  const passaNaChave = (c: { voluntario?: false }) => !considera || (soVoluntarios ? c.voluntario !== false : c.voluntario === false);
  const visivel = (c: { nomeGuerra: string; matricula: string; voluntario?: false }) => combina(c) && passaNaChave(c);
  const aptos = (candidatos.data?.aptos ?? []).filter(visivel);
  const daUnidade = aptos.filter((c) => !c.externo);
  const externos = aptos.filter((c) => c.externo);
  const paraAcumular = (candidatos.data?.acumular ?? []).filter(visivel);
  const emChoque = (candidatos.data?.emChoque ?? []).filter(visivel);
  // com a chave desmarcada o botão diz que é "mesmo assim": o escalante combina direto com o militar
  const mesmoAssim = considera && !soVoluntarios;

  // as quatro abas, cada uma com a contagem de quem aparece nela (a busca e a chave valem para todas)
  const ABAS: [string, string, number][] = [['unidade', 'Da unidade', daUnidade.length], ['externos', 'Externos', externos.length], ['acumulando', 'Acumulando', paraAcumular.length], ['emChoque', 'Em choque', emChoque.length]];
  /** A aba sem ninguém não some: diz isso (e, com busca, que ninguém tem esse nome nela). */
  const lista = (vazia: boolean, filhos: ReactNode) => (vazia ? <p className="py-2 text-apagado">{texto ? 'Ninguém com esse nome nesta aba.' : 'Ninguém nesta aba.'}</p> : <div className="max-h-80 overflow-y-auto">{filhos}</div>);

  /** Uma linha da lista (da unidade ou externo): o botão de escolher ("Escalar mesmo assim" com a chave desmarcada) e, havendo mais de um serviço, a troca de serviço. */
  const itemDe = (c: Candidato) => {
    const acao = mesmoAssim ? 'Escalar mesmo assim' : undefined;
    const turnoId = turnoDe[c.militarId] ?? c.servicos[0]!.turnoId;
    return (
      <li key={c.militarId} className="flex items-center gap-2">
        <button
          type="button"
          disabled={salvando}
          onClick={() => void escolher(c.militarId, turnoId, c.noTurno, `${c.posto} ${c.nomeGuerra}`)}
          className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 rounded-md border border-linha px-3 py-2 text-left hover:bg-accent disabled:opacity-60"
        >
          <span className="text-xs text-apagado">{c.posto}</span>
          <span className="font-cond text-base font-semibold">{c.nomeGuerra}</span>
          {c.unidade && <span className="text-xs font-semibold text-apagado">{c.unidade}</span>}
          <span className="flex items-center gap-1.5 text-xs text-apagado">
            {c.saldos && <CotaDeSaldo feitos={c.saldos.feitos} total={c.saldos.total} />}
            {c.matricula}
          </span>
          <span className="text-xs text-apagado">{c.equipe ?? 'ADM'}</span>
          {c.noTurno && <span className="text-apoio font-medium text-pendencia">No turno, sem função</span>}
          <span className="ml-auto text-apoio font-medium text-vinho" aria-hidden={acao ? undefined : true}>{acao ?? 'Escolher'}</span>
        </button>
        {c.servicos.length > 1 && (
          <Selecao aria-label={`Serviço de ${c.nomeGuerra}`} value={turnoId} onChange={(e) => setTurnoDe({ ...turnoDe, [c.militarId]: e.target.value })} className="w-28">
            {c.servicos.map((s) => <option key={s.turnoId} value={s.turnoId}>{s.nome}</option>)}
          </Selecao>
        )}
      </li>
    );
  };

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar(false)}>
      {/* no celular (toque) o foco não vai para a busca: o teclado cobriria a lista, e só aparece quando a pessoa toca na caixa */}
      <DialogContent
        // no celular a janela sobe de baixo e ocupa quase a tela toda (até 90dvh, cantos de cima arredondados); do tablet para cima segue flutuante, no meio
        className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto overflow-x-hidden max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none sm:max-h-[85dvh] sm:max-w-xl"
        onOpenAutoFocus={(e) => {
          if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Escolher militar</DialogTitle>
          <DialogDescription>
            Dia {dia} de {mesPorExtenso(mes)}, {textoFaixa(vaga.inicio, vaga.fim)}: {vaga.funcao}
            {vaga.cnhExigida ? ` (CNH ${vaga.cnhExigida})` : ''} na {vaga.guarnicao}.
          </DialogDescription>
        </DialogHeader>
        <Input aria-label="Buscar por nome ou matrícula" placeholder="Buscar por nome ou matrícula" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {considera && (
          <div className="grid gap-1">
            <label htmlFor="em-so-voluntarios" className="flex items-center gap-2 text-sm font-medium">
              <Checkbox id="em-so-voluntarios" checked={soVoluntarios} onChange={(e) => setSoVoluntarios(e.target.checked)} aria-describedby={soVoluntarios ? undefined : 'em-so-voluntarios-ajuda'} />
              Marcaram o voluntariado neste horário
            </label>
            {!soVoluntarios && <p id="em-so-voluntarios-ajuda" className="text-apoio text-apagado">Quem não marcou o voluntariado neste horário. Dá para escalar mesmo assim, combinando com o militar.</p>}
          </div>
        )}
        {candidatos.isPending && <Espera />}
        {candidatos.error && <p role="alert" className="text-alerta">{mensagemDe(candidatos.error)}</p>}
        {candidatos.data && (
          <Tabs value={aba} onValueChange={setAba} className="min-h-0 min-w-0 gap-3">
            <TabsList aria-label="Quem pode ocupar a vaga">
              {ABAS.map(([chave, rotulo, n]) => (
                <TabsTrigger key={chave} value={chave} className="px-2">
                  {rotulo}
                  <span className="grid h-4.5 min-w-4.5 place-items-center rounded-full bg-passa px-1 text-xs leading-none font-semibold text-tinta">{n}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="unidade">{lista(daUnidade.length === 0, <ul className="grid gap-1.5">{daUnidade.map((c) => itemDe(c))}</ul>)}</TabsContent>
            <TabsContent value="externos">{lista(externos.length === 0, <ul className="grid gap-1.5">{externos.map((c) => itemDe(c))}</ul>)}</TabsContent>
            <TabsContent value="acumulando">
              {lista(paraAcumular.length === 0, (
                <ul className="grid gap-1.5">
                  {paraAcumular.map((c) => (
                    <li key={c.alocacaoId}>
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => void acumulando(c.alocacaoId)}
                        className="flex w-full min-w-0 flex-wrap items-baseline gap-x-2 rounded-md border border-linha px-3 py-2 text-left hover:bg-accent disabled:opacity-60"
                      >
                        <span className="text-xs text-apagado">{c.posto}</span>
                        <span className="font-cond text-base font-semibold">{c.nomeGuerra}</span>
                        <span className="text-xs text-apagado">{c.matricula}</span>
                        <span className="text-xs text-apagado">hoje em {c.vaga}</span>
                        <span className="ml-auto text-apoio font-medium text-vinho">{mesmoAssim ? 'Acumular mesmo assim' : 'Acumular'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
            </TabsContent>
            <TabsContent value="emChoque">
              {lista(emChoque.length === 0, (
                <ul className="grid gap-2">{emChoque.map((c) => <ItemEmChoque key={c.militarId} c={c} dataDaVaga={vaga.data} salvando={salvando} aoResolver={(s) => void resolver(c, s)} />)}</ul>
              ))}
            </TabsContent>
            {candidatos.data.fora.length > 0 && (
              <p className="text-xs text-apagado">
                Ficaram de fora {candidatos.data.fora.reduce((n, f) => n + f.quantidade, 0)}: {frasesDeFora(candidatos.data.fora)}
              </p>
            )}
          </Tabs>
        )}
        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
      </DialogContent>
    </Dialog>
  );
}

/** Quem só não pode porque choca: a placa com a frase do que choca e, quando dá para resolver, o botão de tirar de lá e escalar aqui. */
function ItemEmChoque({ c, dataDaVaga, salvando, aoResolver }: { c: CandidatoEmChoque; dataDaVaga: string; salvando: boolean; aoResolver: (s: CandidatoEmChoque['servicos'][number]) => void }) {
  // o serviço que mostra: o primeiro que dá para resolver (o Saldo, para o Adm no expediente); senão, o primeiro
  const s = c.servicos.find((x) => x.choque.podeResolver) ?? c.servicos[0]!;
  const ch = s.choque;
  const frase = ch.tipo === 'expediente'
    ? 'De expediente neste dia.'
    : `Já está em ${ch.servico} das ${textoHora(ch.inicio)} às ${textoHora(ch.fim)}${ch.data === dataDaVaga ? '' : ` do dia ${ch.data.slice(8)}/${ch.data.slice(5, 7)}`} (${[ch.escala, ch.unidadeSigla].filter(Boolean).join(', ')}).`;
  const botao = ch.tipo === 'alocacao' ? `Tirar de ${ch.servico} e escalar aqui` : 'Tirar do expediente e escalar aqui';
  return (
    <li className="grid gap-1.5">
      <Placa
        patente={c.posto} nome={c.nomeGuerra} matricula={c.matricula} estado="choque" choque={frase}
        antesDaMatricula={c.saldos ? <CotaDeSaldo feitos={c.saldos.feitos} total={c.saldos.total} /> : undefined}
        extra={c.unidade ? <span className="font-semibold">{c.unidade}</span> : undefined}
      />
      {ch.podeResolver && (
        <Button type="button" variant="secundario" size="sm" disabled={salvando} aria-label={`${botao}: ${c.posto} ${c.nomeGuerra}`} onClick={() => aoResolver(s)} className="justify-self-start">
          {botao}
        </Button>
      )}
    </li>
  );
}
