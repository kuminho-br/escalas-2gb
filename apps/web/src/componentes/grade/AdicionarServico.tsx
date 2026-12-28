import type { FalhaDoDia, NovasAlocacoesDoDia, OpcaoDeServico } from 'contratos';
import { createContext, useContext, useState } from 'react';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { tipoNaFrase } from '@/lib/afastamento-na-grade';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';
import { horarioDoTurno } from '@/lib/horario';

type Aba = 'ordinario' | 'operacoes';
type TurnoDoServico = { turnoId: string; inicio: string; fim: string; semVoluntariado: boolean; /** as vagas em que ele entra neste turno, na ordem em que a API as manda */ opcoes: OpcaoDeServico[] };
type ServicoDoDia = { chave: string; nome: string; tipo?: 'ordinario' | 'pjes' | 'diaria'; turnos: TurnoDoServico[] };
/** O que a pessoa escolheu numa linha do serviço: o turno e a vaga ("" = o padrão: "Sem turno" e "Sem função"). */
type Linha = { turno: string; vaga: string };
type Itens = NovasAlocacoesDoDia['itens'];
/** O que o "Escalar" devolve: deu certo (as listas voltam ao padrão) ou não (a frase e, no tudo ou nada, a lista do que falhou). */
export type ResultadoDoEscalar = { ok: true } | { ok: false; erro: string; falhas?: FalhaDoDia[] };

const FRASE_SEM_TURNO = 'Escolha ao menos um turno';

/** A mesma escala pode vir da linha e da unidade da Grade de cima (6.121): são serviços separados, cada um lançando na sua unidade. */
const chaveDoServico = (o: OpcaoDeServico, servicoId: string) => `${o.unidadeId ?? ''}|${servicoId}`;

/** Agrupa as opções por serviço e, dentro dele, por turno do serviço; a ordem é a da API (por escala e faixa). */
function agrupar(opcoes: OpcaoDeServico[]): ServicoDoDia[] {
  const servicos: ServicoDoDia[] = [];
  for (const o of opcoes) {
    for (const s of o.servicos) {
      const chave = chaveDoServico(o, s.servicoId);
      let servico = servicos.find((x) => x.chave === chave);
      if (!servico) servicos.push((servico = { chave, nome: s.nome, ...(s.tipo ? { tipo: s.tipo } : {}), turnos: [] }));
      let turno = servico.turnos.find((t) => t.turnoId === s.turnoId);
      if (!turno) servico.turnos.push((turno = { turnoId: s.turnoId, inicio: o.inicio, fim: o.fim, semVoluntariado: s.semVoluntariado, opcoes: [] }));
      turno.opcoes.push(o);
    }
  }
  return servicos;
}

/** A vaga pela escala, a guarnição e a função (6.82.1): é o que a lista guarda, e não a posição dela, que muda quando alguém ocupa uma vaga e a tela relê. */
const chaveDaVaga = (o: OpcaoDeServico) => `${o.escalaId ?? ''}|${o.guarnicaoId ?? ''}|${o.funcaoId ?? ''}`;

/** O padrão do turno: "Sem função", a opção sem guarnição (a primeira, se mais de uma escala a oferece); se o turno não a tem, a primeira vaga. */
const semFuncaoDe = (t: TurnoDoServico) => t.opcoes.find((o) => o.guarnicaoId === null) ?? t.opcoes[0]!;

/** O texto da vaga na lista: "Guarnição · Função" quando o turno tem mais de uma guarnição, só a função quando tem uma só; com mais de uma escala no turno, a escala vai no fim. */
function textoDaVaga(o: OpcaoDeServico, maisDeUmaGuarnicao: boolean, maisDeUmaEscala: boolean): string {
  const base = maisDeUmaGuarnicao ? `${o.guarnicao} · ${o.funcao}` : (o.funcao ?? o.guarnicao ?? '');
  return maisDeUmaEscala ? `${base} (${o.escala})` : base;
}

/** A opção que a linha escolheu no turno: a vaga guardada se ela ainda existe, senão "Sem função". */
const opcaoDaLinha = (t: TurnoDoServico, vaga: string) => t.opcoes.find((o) => vaga !== '' && chaveDaVaga(o) === vaga) ?? semFuncaoDe(t);

const nomeDoTurno = (t: TurnoDoServico) => horarioDoTurno(t.inicio, t.fim);

/** O militar a quem o serviço é adicionado ("CB ALMEIDA"): entra no nome acessível do "Escalar", que sem ele seria igual para o dia todo. */
const Militar = createContext('');

/**
 * Um serviço: o nome e, embaixo, uma ou mais linhas com duas listas lado a lado, o turno ("Sem turno" de padrão) e a função ("Sem função", desligada até escolher o turno; mostra as vagas daquele turno).
 * O "+ turno" acrescenta outra linha para o mesmo serviço em mais de um turno do dia; some na diária (RN-36, um turno por dia) e quando já não há turno para acrescentar. O turno que outra linha do serviço
 * já escolheu não se repete na lista. Quem não marcou o voluntariado naquele turno não é bloqueado: a palavra "voluntário" aparece riscada.
 */
function GrupoDoServico({ servico, linhas, aoMudar }: { servico: ServicoDoDia; linhas: Linha[]; aoMudar: (linhas: Linha[]) => void }) {
  const militar = useContext(Militar);
  const rotulo = (i: number, o: string) => `${o} de ${servico.nome}${linhas.length > 1 ? ` (${i + 1})` : ''}`;
  const trocar = (i: number, nova: Linha) => aoMudar(linhas.map((l, j) => (j === i ? nova : l)));
  const podeAcrescentar = servico.tipo !== 'diaria' && linhas.length < servico.turnos.length;
  return (
    <section aria-label={servico.nome} className="grid gap-1.5 border-t border-linha pt-3 first:border-t-0 first:pt-0">
      <h3 className="font-cond text-sm font-semibold">{servico.nome}</h3>
      {linhas.map((l, i) => {
        const turno = servico.turnos.find((t) => t.turnoId === l.turno);
        const escolhida = turno ? opcaoDaLinha(turno, l.vaga) : null;
        const outrosTurnos = new Set(linhas.flatMap((x, j) => (j !== i && x.turno ? [x.turno] : [])));
        const maisDeUmaGuarnicao = turno ? new Set(turno.opcoes.flatMap((v) => (v.guarnicaoId ? [v.guarnicaoId] : []))).size > 1 : false;
        const maisDeUmaEscala = turno ? new Set(turno.opcoes.map((v) => v.escalaId)).size > 1 : false;
        return (
          <div key={i} className="grid gap-1">
            <div className="grid grid-cols-2 gap-2">
              <Selecao aria-label={rotulo(i, 'Turno')} value={l.turno} onChange={(e) => trocar(i, { turno: e.target.value, vaga: '' })}>
                <option value="">Sem turno</option>
                {servico.turnos.filter((t) => !outrosTurnos.has(t.turnoId)).map((t) => <option key={t.turnoId} value={t.turnoId}>{nomeDoTurno(t)}</option>)}
              </Selecao>
              <Selecao aria-label={rotulo(i, 'Função')} value={turno && escolhida ? chaveDaVaga(escolhida) : ''} disabled={!turno} onChange={(e) => trocar(i, { ...l, vaga: e.target.value })}>
                {turno && escolhida ? (
                  <>
                    {/* o turno que não tem a opção sem guarnição (as vagas todas com função) abre na primeira vaga */}
                    {turno.opcoes.some((v) => v.guarnicaoId === null) && <option value={chaveDaVaga(semFuncaoDe(turno))}>Sem função</option>}
                    {turno.opcoes.filter((v) => v.guarnicaoId !== null).map((v) => <option key={chaveDaVaga(v)} value={chaveDaVaga(v)}>{textoDaVaga(v, maisDeUmaGuarnicao, maisDeUmaEscala)}</option>)}
                  </>
                ) : (
                  <option value="">Sem função</option>
                )}
              </Selecao>
            </div>
            {/* quem não marcou o voluntariado nesse turno pode ser escalado mesmo assim: a palavra riscada só avisa, e o leitor de tela ouve a frase inteira */}
            {turno?.semVoluntariado && (
              <p className="text-xs text-pendencia">
                <s aria-hidden className="line-through">voluntário</s>
                <span className="sr-only">{militar ? `${militar} não marcou o voluntariado neste turno` : 'Não marcou o voluntariado neste turno'}</span>
              </p>
            )}
          </div>
        );
      })}
      {podeAcrescentar && (
        <Button type="button" variant="discreto" size="sm" className="justify-self-start" aria-label={`Acrescentar turno de ${servico.nome}`} onClick={() => aoMudar([...linhas, { turno: '', vaga: '' }])}>
          + turno
        </Button>
      )}
    </section>
  );
}

const UMA_LINHA: Linha[] = [{ turno: '', vaga: '' }];

/**
 * "Adicionar serviço neste dia": só onde o militar pode entrar, em duas abas, Ordinário (os serviços fixos) e Operações (o resto), cada uma com o número de serviços que têm opção. Dentro da aba, um grupo por serviço
 * (6.261), separados por um fio; um só "Escalar" por aba lança tudo o que está escolhido de uma vez, ou nada: as regras só são conferidas ao tocar nele, e se alguma não é cumprida a lista do que falhou aparece
 * com as escolhas como estavam. Depois de escalar, as listas da aba voltam ao padrão; as escolhas de uma aba ficam guardadas ao passar para a outra. A aba que abre é a primeira que tiver opções.
 */
export function AdicionarServico({ opcoes, salvando, aoEscalar, militar = '', afastadoDe = null }: { opcoes: OpcaoDeServico[]; salvando: boolean; aoEscalar: (itens: Itens) => Promise<ResultadoDoEscalar>; militar?: string; afastadoDe?: string | null }) {
  const [escolhida, setEscolhida] = useState<Aba>('ordinario');
  // as escolhas de todos os serviços, pelo serviço: ficam guardadas ao trocar de aba, e as listas de um serviço só crescem com o "+ turno"
  const [escolhas, setEscolhas] = useState<Record<string, Linha[]>>({});
  // o que o último "Escalar" de cada aba disse (a falta de turno ou a recusa, com a lista)
  const [dito, setDito] = useState<Partial<Record<Aba, { erro: string; falhas?: FalhaDoDia[] }>>>({});
  if (!opcoes.length) return <p className="text-sm text-apagado">Nenhum serviço disponível para ele neste dia.</p>;
  const ordinario = agrupar(opcoes.filter((o) => o.ordinario));
  const operacoes = agrupar(opcoes.filter((o) => !o.ordinario));
  // a aba aberta que fica sem opções (as opções são buscadas de novo depois de uma recusa) passa para a outra, que tem
  const aba: Aba = escolhida === 'ordinario' ? (ordinario.length ? 'ordinario' : 'operacoes') : operacoes.length ? 'operacoes' : 'ordinario';
  const linhasDe = (s: ServicoDoDia) => escolhas[s.chave] ?? UMA_LINHA;

  async function escalar(daAba: Aba, servicos: ServicoDoDia[]) {
    const itens: Itens = [];
    for (const s of servicos) {
      for (const l of linhasDe(s)) {
        const turno = s.turnos.find((t) => t.turnoId === l.turno);
        if (!turno) continue;
        const o = opcaoDaLinha(turno, l.vaga);
        itens.push({ escalaId: o.escalaId, turnoId: turno.turnoId, guarnicaoId: o.guarnicaoId, funcaoId: o.funcaoId, ...(o.unidadeId ? { unidadeId: o.unidadeId } : {}) });
      }
    }
    // a linha em "Sem turno" não entra; sem nenhum turno escolhido, nada é pedido
    if (!itens.length) {
      setDito((d) => ({ ...d, [daAba]: { erro: FRASE_SEM_TURNO } }));
      return;
    }
    setDito((d) => ({ ...d, [daAba]: undefined }));
    const r = await aoEscalar(itens);
    if (r.ok) {
      setEscolhas((e) => Object.fromEntries(Object.entries(e).filter(([chave]) => !servicos.some((s) => s.chave === chave))));
    } else if (r.erro || r.falhas) {
      setDito((d) => ({ ...d, [daAba]: { erro: r.erro, ...(r.falhas ? { falhas: r.falhas } : {}) } }));
    }
  }

  const painel = (daAba: Aba, servicos: ServicoDoDia[]) => (
    <div className="grid gap-3">
      {servicos.map((s) => <GrupoDoServico key={s.chave} servico={s} linhas={linhasDe(s)} aoMudar={(novas) => setEscolhas((e) => ({ ...e, [s.chave]: novas }))} />)}
      {dito[daAba] && (
        <div role="alert" className="grid gap-1 rounded-md bg-pendencia-fundo px-2.5 py-1.5 text-sm text-pendencia">
          <p className="font-medium">{dito[daAba]!.erro}</p>
          {dito[daAba]!.falhas && (
            <ul className="grid gap-0.5">
              {dito[daAba]!.falhas!.map((f) => (
                // a frase do choque já diz os dois serviços e as faixas; as outras vão com o serviço e o turno do item
                <li key={f.indice}>{f.motivo.includes(`${f.servico} ${f.faixa}`) ? f.motivo : `${f.servico} ${f.faixa}: ${f.motivo}`}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Button type="button" className="w-full" aria-label={`Escalar${militar ? ` ${militar}` : ''}`} disabled={salvando} onClick={() => void escalar(daAba, servicos)}>
        Escalar
      </Button>
    </div>
  );

  return (
    <Militar.Provider value={militar}>
    {/* quem está afastado pode ser escalado: o aviso fica fixo e nada é bloqueado (a decisão é do escalante) */}
    {afastadoDe && <p className="mb-2 rounded-md bg-pendencia-fundo px-2.5 py-1.5 text-sm text-pendencia">Ele está de {tipoNaFrase(afastadoDe)} neste dia. Dá para escalar mesmo assim: nada é bloqueado.</p>}
    <Tabs value={aba} onValueChange={(v) => setEscolhida(v === 'operacoes' ? 'operacoes' : 'ordinario')}>
      {/* as abas dividem a largura do painel; cada aba abre o seu painel, separado e com borda */}
      <TabsList className="w-full">
        <TabsTrigger value="ordinario" className="flex-1" disabled={!ordinario.length}>Ordinário ({ordinario.length})</TabsTrigger>
        <TabsTrigger value="operacoes" className="flex-1" disabled={!operacoes.length}>Operações ({operacoes.length})</TabsTrigger>
      </TabsList>
      <TabsContent value="ordinario" className="rounded-lg border border-linha p-2.5">{painel('ordinario', ordinario)}</TabsContent>
      <TabsContent value="operacoes" className="rounded-lg border border-linha p-2.5">{painel('operacoes', operacoes)}</TabsContent>
    </Tabs>
    </Militar.Provider>
  );
}
