import { useQuery, useQueryClient } from '@tanstack/react-query';
import { mesPorExtenso, type Candidato, type CandidatoEmChoque, type TipoExtra, type VoluntariadoDoCandidato } from 'contratos';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { acumular, consultaCandidatos, desfazerResolucao, escalar, escalarResolvendoChoque, voltarAoTurno } from '@/api/escala-do-mes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { CotaDeSaldo } from '@/componentes/CotaDeSaldo';
import { AbasDeGrupos } from '@/componentes/AbasDeGrupos';
import { FAIXA_DE_NOTA_NO_CARTAO, NotaNaLista, useMarcasDeNota } from '@/componentes/militares/MarcaDeNota';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { BarraComparativa } from '@/componentes/grade/BarraComparativa';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { frasesDeFora, livreNaChave } from '@/lib/escala';
import { dicaDosExtras, extrasDaEscolha, falaDosExtras, maximosDosExtras, type EscolhaDosExtras } from '@/lib/extras-do-mes';
import { hoje } from '@/lib/meses';
import { correspondeABusca } from '@/lib/texto';
import type { VagaDaTela } from './CardDaGuarnicao';
import { EtiquetaDoServico } from './EtiquetaDoServico';
import { IndiceDoVoluntariado } from './IndiceDoVoluntariado';
import { ItemEmChoque } from './ItemEmChoque';
import { Espera } from '@/componentes/resposta/Espera';
import { horarioDoTurno } from '@/lib/horario';

/**
 * "Escolher militar": quem pode ocupar a vaga (CNH, choque, afastamento, lotação) em quatro grupos (6.174): Da unidade, Externos, Acumulando e Em choque, que abrem e fecham (6.189; abrem todos abertos). Numa vaga de serviço que considera o voluntariado
 * (`consideraVoluntariado`), a chave "Marcaram o voluntariado neste horário" vale para os quatro: marcada (o padrão), só quem marcou; desmarcada, quem não marcou (RN-48) e quem já é livre noutro serviço (o Pronto) e só não marcou o JES (6.221), com "mesmo assim" no que não foi marcado. No rodapé,
 * quantos ficaram de fora e por quê.
 */
export function EscolherMilitar({ escalaId, unidadeId, vaga, justificativa, aoFechar }: { escalaId: string; /** a unidade de trabalho (6.98.4): os candidatos e a alocação são dela */ unidadeId: string; vaga: VagaDaTela; /** O motivo que o "Trocar militar" já pediu ao tirar quem estava na vaga (turno passado): vai junto ao escalar, para a pessoa não digitar de novo. */ justificativa?: string; /** `escolheu`: fechou porque escalou (ou acumulou) alguém; sem ele, a pessoa desistiu. */ aoFechar: (escolheu?: boolean) => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const mes = vaga.data.slice(0, 7);
  const candidatos = useQuery(consultaCandidatos(escalaId, unidadeId, mes, { data: vaga.data, inicio: vaga.inicio, fim: vaga.fim, guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId }));
  // 6.237: a bolinha de quem tem nota aberta, ao lado do nome; uma consulta para a lista toda (a busca e a chave não a refazem). Nada bloqueia a escalação
  const marcas = useMarcasDeNota(candidatos.data ? [...(candidatos.data.aptos ?? []), ...(candidatos.data.acumular ?? []), ...(candidatos.data.emChoque ?? [])].map((c) => c.militarId) : []);
  const dia0 = hoje();
  const [busca, setBusca] = useState('');
  // 6.174: a chave de voluntariado abre marcada; só existe quando algum serviço da faixa considera o voluntariado
  const [soVoluntarios, setSoVoluntarios] = useState(true);
  const [turnoDe, setTurnoDe] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  const dia = Number(vaga.data.slice(8));

  const escolher = travar(async (militarId: string, turnoId: string, quem: string) => {
    setErro(null);
    try {
      const { movida, alocacaoId } = await escalar(queryClient, escalaId, unidadeId, { militarId, data: vaga.data, turnoId, guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId, ...(justificativa ? { justificativa } : {}) });
      // quem estava no turno sem função (6.40) foi movido para a vaga: o aviso diz e o "Desfazer" o devolve ao turno.
      // Quem diz se moveu é a resposta, e não a lista lida antes, que pode estar velha (6.199)
      if (movida && alocacaoId) {
        avisar({
          texto: `${quem} saiu do turno sem função e foi para a vaga de ${vaga.funcao} na ${vaga.guarnicao}.`,
          desfazer: async () => void (await voltarAoTurno(queryClient, alocacaoId, { guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId })),
        });
      }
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
      ? `${quem} está em ${ch.servico}, ${dd(ch.data)} das ${horarioDoTurno(ch.inicio, ch.fim)}${ch.escala ? ` (${ch.escala})` : ''}. Tirar de lá e escalar aqui?`
      : `${quem} está de expediente em ${dd(ch.data)}. Tirar do expediente e escalar em ${s.nome}?`;
    if (!(await confirmar({ titulo: pergunta, verbo: 'Tirar e escalar' }))) return;
    try {
      const { desfazer } = await escalarResolvendoChoque(queryClient, escalaId, unidadeId, {
        militarId: c.militarId, data: vaga.data, turnoId: s.turnoId, guarnicaoId: vaga.guarnicaoId, funcaoId: vaga.funcaoId,
        resolverChoque: ch.tipo === 'alocacao' ? { alocacaoId: ch.alocacaoId } : { expediente: true },
        ...(justificativa ? { justificativa } : {}),
      });
      avisar({
        texto: ch.tipo === 'alocacao' ? `${quem} saiu de ${ch.servico} e foi escalado aqui.` : `${quem} saiu do expediente e foi escalado em ${s.nome}.`,
        desfazer: async () => void (await desfazerResolucao(queryClient, desfazer)),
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

  const considera = candidatos.data?.consideraVoluntariado === true;
  // a chave: marcada, só quem marcou o horário (sem `voluntario: false`); desmarcada, quem não marcou (acumulando e em choque) e, nos livres, também quem só falta o horário de outro serviço (`livreNaChave`). Sem a chave, todos aparecem
  const passaNaChave = (c: { voluntario?: false }) => !considera || (soVoluntarios ? c.voluntario !== false : c.voluntario === false);
  const visivel = (c: { nomeGuerra: string; matricula: string; voluntario?: false }) => correspondeABusca(`${c.nomeGuerra} ${c.matricula}`, busca) && passaNaChave(c);
  // 6.221: quem já é livre no Pronto e só não marcou o JES também aparece com a chave desmarcada, com o JES na frente (`livreNaChave`)
  const aptos = (candidatos.data?.aptos ?? []).flatMap((c) => {
    const naChave = livreNaChave(c, considera, soVoluntarios);
    return naChave && correspondeABusca(`${c.nomeGuerra} ${c.matricula}`, busca) ? [{ c, ...naChave }] : [];
  });
  const daUnidade = aptos.filter(({ c }) => !c.externo);
  const externos = aptos.filter(({ c }) => c.externo);
  // 6.282 e 6.286: a barra da Grade (PJES ou diárias) entra no lugar do "Escolher" conforme o serviço da escolha, e não a vaga; o máximo é por tipo e vem de todos os candidatos da resposta (os quatro grupos, antes da chave e da busca)
  const tiposDe = (servicos: { tipoExtra?: TipoExtra }[]) => servicos.flatMap((x) => (x.tipoExtra ? [x.tipoExtra] : []));
  const maximos = maximosDosExtras([
    ...(candidatos.data?.aptos ?? []).map((c) => ({ extrasDoMes: c.extrasDoMes, tipos: tiposDe([...c.servicos, ...(c.servicosSemVoluntariado ?? [])]) })),
    ...(candidatos.data?.emChoque ?? []).map((c) => ({ extrasDoMes: c.extrasDoMes, tipos: tiposDe(c.servicos) })),
    ...(candidatos.data?.acumular ?? []).map((c) => ({ extrasDoMes: c.extrasDoMes, tipos: tiposDe([c]) })),
  ]);
  // 6.320: o índice do voluntariado e as horas vêm antes da barra, na mesma linha, e só onde a barra aparece (a mesma escolha de serviço); a ordem da lista não muda. Em tela estreita o grupo não passa do espaço do cartão
  // (antes da etiqueta do serviço): o que não couber desce para a linha de baixo, e as horas nunca são escondidas
  const barraDaEscolha = (escolha: EscolhaDosExtras | null, voluntariado?: VoluntariadoDoCandidato) =>
    escolha ? (
      <span className="flex max-w-full min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1">
        {voluntariado && <IndiceDoVoluntariado v={voluntariado} mes={mes} />}
        <BarraComparativa valor={escolha.quantidade} maximo={maximos[escolha.tipo]} dica={dicaDosExtras(escolha, mes)} className="w-20 shrink-0" />
      </span>
    ) : null;
  const paraAcumular = (candidatos.data?.acumular ?? []).filter(visivel);
  const emChoque = (candidatos.data?.emChoque ?? []).filter(visivel);
  // 6.243 (item 217): a faixa tem mais de um serviço quando os candidatos (da unidade, externos e em choque, com o serviço em que só falta o horário marcado, antes da chave e da busca) somam mais de um nome de serviço; só então o serviço fica fixo na placa de quem tem um só
  const faixaTemMaisDeUmServico = new Set([...(candidatos.data?.aptos ?? []), ...(candidatos.data?.emChoque ?? [])].flatMap((c) => [...c.servicos, ...(c.servicosSemVoluntariado ?? [])].map((x) => x.nome))).size > 1;
  // com a chave desmarcada o botão diz que é "mesmo assim": o escalante combina direto com o militar
  const mesmoAssim = considera && !soVoluntarios;


  /** Uma linha da lista (da unidade ou externo): o botão de escolher ("Escalar mesmo assim" com a chave desmarcada) e, havendo mais de um serviço, a troca de serviço. */
  const itemDe = ({ c, servicos, mesmoAssim: mesmoAssimNeste }: { c: Candidato; servicos: Candidato['servicos']; mesmoAssim: (turnoId: string) => boolean }) => {
    // o serviço que a pessoa escolheu só vale se ainda está na lista (desmarcar e marcar a chave muda os serviços do militar)
    const escolhido = turnoDe[c.militarId];
    const turnoId = escolhido && servicos.some((s) => s.turnoId === escolhido) ? escolhido : servicos[0]!.turnoId;
    // 6.253: o cartão diz "Escolher", como os outros; o nome acessível continua "Escalar mesmo assim" (quem não marcou o voluntariado)
    const mesmoAssimAqui = mesmoAssimNeste(turnoId);
    const marca = marcas[c.militarId];
    // 6.286: a barra é a do serviço que está escolhido na etiqueta (o tipo dele), e não a da vaga: Pronto, Saldo e Expediente ficam com o "Escolher"
    const extras = extrasDaEscolha(c.extrasDoMes, servicos.find((x) => x.turnoId === turnoId)?.tipoExtra);
    // 6.260: o serviço é uma etiqueta dentro da placa (a ponta direita); numa faixa de um serviço só, nem etiqueta nem caixa (6.243); a placa reserva o espaço dela para o nome nunca ficar embaixo
    const comEtiqueta = servicos.length > 1 || faixaTemMaisDeUmServico;
    return (
      <li key={c.militarId} className="relative">
        <button
          type="button"
          disabled={salvando}
          data-faixa-de-nota={marca ? '' : undefined}
          onClick={() => void escolher(c.militarId, turnoId, `${c.posto} ${c.nomeGuerra}`)}
          className={cn('flex w-full min-w-0 flex-wrap items-baseline gap-x-2 rounded-md border border-linha px-3 py-2 text-left hover:bg-accent disabled:opacity-60', marca && FAIXA_DE_NOTA_NO_CARTAO, comEtiqueta && 'pr-32')}
        >
          {/* o cartão diz "Escolher"; o leitor de tela ouve "Escalar mesmo assim" na frente do resto (a matrícula, a equipe, a nota), que continua sendo lido */}
          {/* 6.282: com a barra no lugar do "Escolher", o nome acessível começa por quem e quantos ("Escolher SOUZA, tirou 3 PJES") e segue com o resto, que continua sendo lido (a unidade, o "No turno", a equipe, a nota) */}
          {extras ? (
            <span className="sr-only">{mesmoAssimAqui ? 'Escalar mesmo assim: ' : 'Escolher '}{c.nomeGuerra}, {falaDosExtras(extras)}. </span>
          ) : (
            mesmoAssimAqui && <span className="sr-only">Escalar mesmo assim: </span>
          )}
          <span className="text-xs text-apagado">{c.posto}</span>
          <span className="font-cond text-base font-semibold">{c.nomeGuerra}</span>
          {c.unidade && <span className="text-xs font-semibold text-apagado">{c.unidade}</span>}
          <span className="flex items-center gap-1.5 text-xs text-apagado">
            {c.saldos && <CotaDeSaldo feitos={c.saldos.feitos} total={c.saldos.total} />}
            {c.matricula}
          </span>
          <span className="text-xs text-apagado">{c.equipe ?? 'ADM'}</span>
          {c.noTurno && <span className="text-apoio font-medium text-pendencia">No turno, sem função</span>}
          {extras ? <span className="ml-auto max-w-full min-w-0">{barraDaEscolha(extras, c.voluntariadoDoMes)}</span> : <span className="ml-auto text-apoio font-medium text-vinho-texto" aria-hidden>Escolher</span>}
          {/* a primeira nota dentro do cartão, depois de um fio (6.253): o clique no cartão segue escalando */}
          <NotaNaLista marca={marca} hoje={dia0} noCartao />
        </button>
        {comEtiqueta && <EtiquetaDoServico servicos={servicos} turnoId={turnoId} aoTrocar={(t) => setTurnoDe({ ...turnoDe, [c.militarId]: t })} nome={c.nomeGuerra} />}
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
            Dia {dia} de {mesPorExtenso(mes)}, {horarioDoTurno(vaga.inicio, vaga.fim)}: {vaga.funcao}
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
          <AbasDeGrupos
            rotulo="Quem pode ocupar a vaga"
            comBusca={busca.trim() !== ''}
            abas={[
              { chave: 'unidade', titulo: 'Da unidade', quantos: daUnidade.length, conteudo: <ul className="grid gap-1.5">{daUnidade.map((x) => itemDe(x))}</ul> },
              { chave: 'externos', titulo: 'Externos', quantos: externos.length, conteudo: <ul className="grid gap-1.5">{externos.map((x) => itemDe(x))}</ul> },
              {
                chave: 'acumulando',
                titulo: 'Acumulando',
                quantos: paraAcumular.length,
                conteudo: (
                  <ul className="grid gap-1.5">
                {paraAcumular.map((c) => (
                  <li key={c.alocacaoId} className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={salvando}
                      data-faixa-de-nota={marcas[c.militarId] ? '' : undefined}
                      onClick={() => void acumulando(c.alocacaoId)}
                      className={cn('flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 rounded-md border border-linha px-3 py-2 text-left hover:bg-accent disabled:opacity-60', marcas[c.militarId] && FAIXA_DE_NOTA_NO_CARTAO)}
                    >
                      {/* 6.260: o cartão diz "Acumular"; o nome acessível segue "Acumular mesmo assim" (quem não marcou o voluntariado), na frente do resto, como no "Escolher" (6.253) */}
                      {extrasDaEscolha(c.extrasDoMes, c.tipoExtra) ? (
                        <span className="sr-only">{mesmoAssim ? 'Acumular mesmo assim: ' : 'Acumular '}{c.nomeGuerra}, {falaDosExtras(extrasDaEscolha(c.extrasDoMes, c.tipoExtra)!)}. </span>
                      ) : (
                        mesmoAssim && <span className="sr-only">Acumular mesmo assim: </span>
                      )}
                      <span className="text-xs text-apagado">{c.posto}</span>
                      <span className="font-cond text-base font-semibold">{c.nomeGuerra}</span>
                      <span className="text-xs text-apagado">{c.matricula}</span>
                      <span className="text-xs text-apagado">hoje em {c.vaga}</span>
                      <span className="ml-auto flex max-w-full min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1">
                        <span className="text-apoio font-medium text-vinho-texto" aria-hidden>Acumular</span>
                        {barraDaEscolha(extrasDaEscolha(c.extrasDoMes, c.tipoExtra), c.voluntariadoDoMes)}
                      </span>
                      <NotaNaLista marca={marcas[c.militarId]} hoje={dia0} noCartao />
                    </button>
                  </li>
                ))}
              </ul>
                ),
              },
              { chave: 'emChoque', titulo: 'Em choque', quantos: emChoque.length, conteudo: <ul className="grid gap-2">{emChoque.map((c) => <ItemEmChoque key={c.militarId} c={c} marca={marcas[c.militarId]} barraDoServico={(x) => barraDaEscolha(extrasDaEscolha(c.extrasDoMes, x.tipoExtra), c.voluntariadoDoMes)} dataDaVaga={vaga.data} salvando={salvando} aoResolver={(s) => void resolver(c, s)} />)}</ul> },
            ]}
          >
            {candidatos.data.fora.length > 0 && (
              <p className="text-xs text-apagado">
                Ficaram de fora {candidatos.data.fora.reduce((n, f) => n + f.quantidade, 0)}: {frasesDeFora(candidatos.data.fora)}
              </p>
            )}
          </AbasDeGrupos>
        )}
        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
      </DialogContent>
    </Dialog>
  );
}
