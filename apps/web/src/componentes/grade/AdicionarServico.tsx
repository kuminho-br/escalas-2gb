import { textoFaixa, type OpcaoDeServico } from 'contratos';
import { createContext, useContext, useState } from 'react';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { tipoNaFrase } from '@/lib/afastamento-na-grade';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';

/** Um turno de uma escala: as vagas em que o militar pode entrar nele, na ordem em que a API as manda ("Sem guarnição" por último). No serviço sem escala (6.106), cada serviço é um turno. */
type Turno = { chave: string; faixa: string; vagas: OpcaoDeServico[] };
type GrupoDaEscala = { chave: string; escala: string; turnos: Turno[] };

/** A mesma escala pode vir da linha e da unidade da Grade de cima (6.121): são grupos e turnos separados, cada um lançando na sua unidade. */
const chaveDaEscala = (o: OpcaoDeServico) => `${o.unidadeId ?? ''}|${o.escalaId ?? 'sem-escala'}`;
const chaveDoTurno = (o: OpcaoDeServico) => (o.semEscala ? `${o.unidadeId ?? ''}|sem|${o.servicos[0]!.turnoId}` : `${chaveDaEscala(o)}|${o.inicio}|${o.fim}`);
const nomeDoServico = (s: OpcaoDeServico['servicos'][number]) => (s.letra ? `${s.nome} ${s.letra}` : s.nome);

/** Agrupa as opções por escala e, dentro dela, por turno (a faixa de horário). */
function agrupar(opcoes: OpcaoDeServico[]): GrupoDaEscala[] {
  const grupos: GrupoDaEscala[] = [];
  for (const o of opcoes) {
    let grupo = grupos.find((g) => g.chave === chaveDaEscala(o));
    if (!grupo) grupos.push((grupo = { chave: chaveDaEscala(o), escala: o.escala, turnos: [] }));
    const chave = chaveDoTurno(o);
    let turno = grupo.turnos.find((t) => t.chave === chave);
    if (!turno) grupo.turnos.push((turno = { chave, faixa: textoFaixa(o.inicio, o.fim), vagas: [] }));
    turno.vagas.push(o);
  }
  // "Sem guarnição" fica por último em cada turno (a ordem do resto é a da API)
  for (const g of grupos) for (const t of g.turnos) t.vagas.sort((a, b) => Number(a.guarnicaoId === null) - Number(b.guarnicaoId === null));
  return grupos;
}

const quantosTurnos = (opcoes: OpcaoDeServico[]) => new Set(opcoes.map(chaveDoTurno)).size;

/** A vaga pela guarnição e pela função (6.82.1): é o que a lista guarda, e não a posição dela, que muda quando alguém ocupa uma vaga e a tela relê. */
const chaveDaVaga = (o: OpcaoDeServico) => `${o.guarnicaoId ?? ''}|${o.funcaoId ?? ''}`;

/** O texto da vaga na lista: "Guarnição · Função" quando o turno tem mais de uma guarnição, só a função quando tem uma só. */
function textoDaVaga(o: OpcaoDeServico, maisDeUmaGuarnicao: boolean): string {
  if (!o.guarnicaoId) return 'Sem guarnição';
  return maisDeUmaGuarnicao ? `${o.guarnicao} · ${o.funcao}` : (o.funcao ?? o.guarnicao ?? '');
}

/**
 * Um turno: a vaga numa lista, o serviço (quando a vaga aceita mais de um) e o botão "Escalar". Ao abrir, a vaga marcada é "Sem guarnição"
 * (quando o turno a tem; senão a primeira) e o serviço marcado é o primeiro. Ao trocar a vaga, o serviço escolhido fica (6.201); se a vaga nova não o aceita, vale o primeiro dela, e o escolhido
 * reaparece na volta a uma vaga que o aceita. A etiqueta "não marcou" segue o serviço marcado.
 * A vaga escolhida fica guardada pela guarnição e pela função (6.82.1): se a lista muda (outra pessoa ocupa uma vaga), o "Escalar" segue na vaga escolhida; se ela própria some, volta à vaga de
 * quando abre, e o serviço, ao primeiro dela.
 */
function LinhaDoTurno({ turno, salvando, aoEscolher }: { turno: Turno; salvando: boolean; aoEscolher: (o: OpcaoDeServico, turnoId: string) => void }) {
  const militar = useContext(Militar);
  // 6.73: a vaga marcada ao abrir é "Sem guarnição", em todo turno que a tem (ela é a última da lista); sem ela, a primeira
  const padrao = turno.vagas.find((v) => v.guarnicaoId === null) ?? turno.vagas[0]!;
  // 6.82.1: o que a pessoa escolheu (a vaga pela chave e o serviço dela); nada, enquanto vale o padrão
  const [escolha, setEscolha] = useState<{ vaga: string; servico: string | null } | null>(null);
  const escolhida = escolha ? turno.vagas.find((v) => chaveDaVaga(v) === escolha.vaga) : undefined;
  const opcao = escolhida ?? padrao;
  // a vaga escolhida que sumiu leva junto o serviço escolhido nela: volta ao primeiro
  const turnoEscolhido = escolhida ? escolha!.servico : null;
  const turnoId = opcao.servicos.some((s) => s.turnoId === turnoEscolhido) ? turnoEscolhido! : opcao.servicos[0]!.turnoId;
  const servico = opcao.servicos.find((s) => s.turnoId === turnoId) ?? opcao.servicos[0]!;
  const maisDeUmaGuarnicao = new Set(turno.vagas.flatMap((v) => (v.guarnicaoId ? [v.guarnicaoId] : []))).size > 1;
  return (
    <li aria-label={turno.faixa} className="grid gap-1.5">
      {/* o painel é estreito (380px): em cima a faixa, o serviço e o botão; a vaga, que tem o texto mais longo, ocupa a linha de baixo inteira */}
      <div className="flex items-center gap-2">
        <span className="font-cond text-sm font-semibold">{turno.faixa}</span>
        {/* 6.97: o nome do serviço aparece sempre; com mais de um, é o seletor, e com um só, o nome em texto, no mesmo lugar */}
        {opcao.servicos.length > 1 ? (
          <Selecao aria-label={`Serviço de ${turno.faixa}`} value={turnoId} onChange={(e) => setEscolha({ vaga: chaveDaVaga(opcao), servico: e.target.value })} className="w-28 shrink-0">
            {opcao.servicos.map((s) => <option key={s.turnoId} value={s.turnoId}>{s.nome}</option>)}
          </Selecao>
        ) : (
          <span data-nome-do-servico className="min-w-0 truncate text-sm">{nomeDoServico(servico)}</span>
        )}
        {servico.semVoluntariado && <span className="text-xs text-pendencia">não marcou</span>}
        <Button type="button" size="sm" className="ml-auto" aria-label={`Escalar${militar ? ` ${militar}` : ''} às ${turno.faixa}`} disabled={salvando} onClick={() => aoEscolher(opcao, turnoId)}>Escalar</Button>
      </div>
      {/* o serviço sem escala (6.106) não tem vaga para escolher */}
      {!opcao.semEscala && <Selecao
        aria-label={`Vaga de ${turno.faixa}`}
        value={chaveDaVaga(opcao)}
        onChange={(e) => setEscolha({ vaga: e.target.value, servico: turnoEscolhido })}
        className="w-full"
      >
        {turno.vagas.map((v) => <option key={chaveDaVaga(v)} value={chaveDaVaga(v)}>{textoDaVaga(v, maisDeUmaGuarnicao)}</option>)}
      </Selecao>}
    </li>
  );
}

function Grupos({ opcoes, salvando, aoEscolher }: { opcoes: OpcaoDeServico[]; salvando: boolean; aoEscolher: (o: OpcaoDeServico, turnoId: string) => void }) {
  return (
    <div className="grid gap-3">
      {agrupar(opcoes).map((g) => (
        <section key={g.chave} className="grid gap-1.5">
          <h3 className="font-cond text-sm font-semibold text-apagado">{g.escala}</h3>
          <ul className="grid gap-2">
            {g.turnos.map((t) => <LinhaDoTurno key={t.chave} turno={t} salvando={salvando} aoEscolher={aoEscolher} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * "Adicionar serviço neste dia": só onde o militar pode entrar, em duas abas, Ordinário (os serviços fixos) e Operações (o resto), cada uma
 * com o número de turnos que têm opção. Dentro da aba, um grupo por escala e uma linha por turno; quem só não marcou o horário no
 * voluntariado aparece com a etiqueta "não marcou" e pode ser escalado mesmo assim. A aba que abre é a primeira que tiver opções.
 */
/** O militar a quem o serviço é adicionado ("CB ALMEIDA"): entra no nome acessível de cada "Escalar", que sem ele seria igual para o dia todo. */
const Militar = createContext('');

export function AdicionarServico({ opcoes, salvando, aoEscolher, militar = '', afastadoDe = null }: { opcoes: OpcaoDeServico[]; salvando: boolean; aoEscolher: (o: OpcaoDeServico, turnoId: string) => void; militar?: string; afastadoDe?: string | null }) {
  const [escolhida, setEscolhida] = useState<'ordinario' | 'operacoes'>('ordinario');
  if (!opcoes.length) return <p className="text-sm text-apagado">Nenhum serviço disponível para ele neste dia.</p>;
  const ordinario = opcoes.filter((o) => o.ordinario);
  const operacoes = opcoes.filter((o) => !o.ordinario);
  // a aba aberta que fica sem opções (as opções são buscadas de novo depois de uma recusa) passa para a outra, que tem
  const aba = escolhida === 'ordinario' ? (ordinario.length ? 'ordinario' : 'operacoes') : operacoes.length ? 'operacoes' : 'ordinario';
  return (
    <Militar.Provider value={militar}>
    {/* quem está afastado pode ser escalado: o aviso fica fixo e nada é bloqueado (a decisão é do escalante) */}
    {afastadoDe && <p className="mb-2 rounded-md bg-pendencia-fundo px-2.5 py-1.5 text-sm text-pendencia">Ele está de {tipoNaFrase(afastadoDe)} neste dia. Dá para escalar mesmo assim: nada é bloqueado.</p>}
    <Tabs value={aba} onValueChange={(v) => setEscolhida(v === 'operacoes' ? 'operacoes' : 'ordinario')}>
      {/* as abas dividem a largura do painel; cada aba abre o seu painel, separado e com borda */}
      <TabsList className="w-full">
        <TabsTrigger value="ordinario" className="flex-1" disabled={!ordinario.length}>Ordinário ({quantosTurnos(ordinario)})</TabsTrigger>
        <TabsTrigger value="operacoes" className="flex-1" disabled={!operacoes.length}>Operações ({quantosTurnos(operacoes)})</TabsTrigger>
      </TabsList>
      <TabsContent value="ordinario" className="rounded-lg border border-linha p-2.5"><Grupos opcoes={ordinario} salvando={salvando} aoEscolher={aoEscolher} /></TabsContent>
      <TabsContent value="operacoes" className="rounded-lg border border-linha p-2.5"><Grupos opcoes={operacoes} salvando={salvando} aoEscolher={aoEscolher} /></TabsContent>
    </Tabs>
    </Militar.Provider>
  );
}
