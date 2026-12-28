import { MAX_TURNOS_DO_TRECHO, type FuncaoNoEfetivo, type GuarnicaoNoEfetivo, type TrechoNoEfetivo } from 'contratos';
import { useState } from 'react';
import { AlvoDaVaga, PlacaPegavel, useDarFuncao } from '@/componentes/dar-funcao/DarFuncao';
import { Plus } from 'lucide-react';
import { classeDoEncaixe } from '@/componentes/Encaixe';
import { Placa } from '@/componentes/Placa';
import { MSG_TIRE_O_ACUMULO, MSG_TURNOS_DEMAIS, type Alvo, type Pegavel } from '@/lib/dar-funcao';
import { amanhaDoCartao, madrugadaDoCartao, posicao, textoDaVinda, vaiParaAmanha, vemDeOntem, type Amanha, type Janela, type Madrugada } from '@/lib/efetivo';
import { ApagadoDeOntem } from './ApagadoDeOntem';
import type { CSSProperties, ReactNode } from 'react';
import { textoMinutos } from '@/lib/turnos';
import { cn } from '@/lib/utils';

export type AcoesDaLinha = {
  /** Numa unidade só de consulta: a vaga e o trecho ocupado são só para ver (nada para clicar). */
  soLeitura?: boolean;
  /** Quem pode escalar dá função arrastando (6.76): as vagas e os trechos viram alvos, e o trecho de uma alocação só se pega. O provedor `DarFuncao` fica em volta da tela. */
  dar?: { data: string };
  aoClicarVaga?: (funcao: FuncaoNoEfetivo, trecho: TrechoNoEfetivo) => void;
  aoClicarOcupado?: (funcao: FuncaoNoEfetivo, trecho: TrechoNoEfetivo) => void;
  /** 6.106 e 6.133: a linha apagada de quem vem do dia anterior não se pega nem abre as alocações: o clique leva ao dia em que o turno começa (também numa unidade só de consulta). */
  aoIrParaODia?: (data: string) => void;
};

/** O horário do trecho no formato do site, "8h às 20h" (6.315): 1440 é o "24h" do fim do dia, e 1920 (08h do dia seguinte) é "8h". */
const faixa = (t: TrechoNoEfetivo) => `${textoMinutos(t.inicio)} às ${textoMinutos(t.fim, true)}`;
/** Os minutos do dia de serviço como "08:00" (o que o dar função compara): 1920 (08h do dia seguinte) é "08:00". */
const relogio = (min: number) => `${String(Math.floor((min % 1440) / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/**
 * O nome acessível do trecho: "Motorista: SD ALFA, 8h às 8h, Pronto, matrícula 100001-1" ou "Motorista: vaga 0h às 24h". A vaga opcional (6.134) é "Auxiliar: vaga opcional 8h às 17h", e a linha fina da função
 * sem limite, "Auxiliar: solte aqui para pôr mais um".
 */
export function nomeDoTrecho(funcao: string, t: TrechoNoEfetivo): string {
  if (!t.ocupante && t.opcional === 'linha') return `${funcao}: solte aqui para pôr mais um`;
  if (!t.ocupante && t.opcional === 'vaga') return `${funcao}: vaga opcional ${faixa(t)}`;
  return t.ocupante ? `${funcao}: ${t.ocupante.posto} ${t.ocupante.nomeGuerra}, ${faixa(t)}, ${t.ocupante.servico.nome}${t.ocupante.permutaDe ? `, permuta de ${t.ocupante.permutaDe.posto} ${t.ocupante.permutaDe.nomeGuerra}` : ''}, matrícula ${t.ocupante.matricula}` : `${funcao}: vaga ${faixa(t)}`;
}

/** A dica da placa e o que aparece ao focar ou tocar (6.90): "JES · 20h às 8h" (o serviço e depois o horário do turno). */
const dicaDoTrecho = (t: TrechoNoEfetivo) => `${t.ocupante!.servico.nome} · ${faixa(t)}`;

/**
 * As colunas de uma linha da régua (6.97): o espaço antes, cada trecho e o espaço depois, em `fr` proporcionais aos minutos (a janela do dia inteira). O trecho ocupa a coluna dele, e a linha
 * tem a altura do que a placa mais alta precisa: o nome longo quebra e a matrícula e a permuta aparecem, sem cortar nada (o cartão cresce). `minmax(0, …)` deixa o texto quebrar em vez de alargar a coluna.
 */
export function colunasDaLinha(linha: TrechoNoEfetivo[], janela: Janela): { template: string; coluna: Map<TrechoNoEfetivo, number> } {
  const colunas: string[] = [];
  const coluna = new Map<TrechoNoEfetivo, number>();
  let cursor = janela.inicio;
  for (const t of [...linha].sort((a, b) => a.inicio - b.inicio)) {
    if (t.inicio > cursor) colunas.push(`minmax(0, ${t.inicio - cursor}fr)`);
    colunas.push(`minmax(0, ${Math.max(t.fim - t.inicio, 1)}fr)`);
    coluna.set(t, colunas.length);
    cursor = Math.max(cursor, t.fim);
  }
  if (cursor < janela.fim) colunas.push(`minmax(0, ${janela.fim - cursor}fr)`);
  return { template: colunas.join(' '), coluna };
}

/** O nome acessível e a dica da linha apagada de quem vem de ontem: o que ela não escreve, a função e "vem do dia 6, até 8h" (a matrícula fica na ficha). */
const vindaDe = (vem: string, t: TrechoNoEfetivo) => `${textoDaVinda(vem)}, até ${textoMinutos(t.fim, true)}`;

function Trecho({ g, funcao, t, coluna, acoes }: { g: GuarnicaoNoEfetivo; funcao: FuncaoNoEfetivo; t: TrechoNoEfetivo; coluna: number; acoes: AcoesDaLinha }) {
  const { pego } = useDarFuncao();
  const estilo = { gridColumn: String(coluna) };
  // 6.281: nada some em largura nenhuma: o painel ganha colunas (ou rola) até a placa caber, e a vaga quebra o texto em vez de cortá-lo
  const base = 'flex h-full w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-controle px-1.5 text-left focus-visible:z-20';
  // 6.134: a vaga opcional (do mínimo ao máximo) é tracejada e nunca é obrigatória; a linha fina da função sem limite só existe para quem solta ou clica (a unidade só de consulta nem a vê)
  const opcional = t.opcional;
  const obrigatoria = !opcional;
  const marca = { 'data-vaga': '', 'data-obrigatoria': obrigatoria ? '' : undefined, 'data-opcional': opcional ? '' : undefined, 'data-linha-fina': opcional === 'linha' ? '' : undefined };
  if (!t.ocupante && acoes.soLeitura) {
    return (
      <div role="group" aria-label={nomeDoTrecho(funcao.funcao, t)} {...marca} className={cn(base, classeDoEncaixe(obrigatoria), 'flex-wrap content-center py-0.5 pl-2 text-apoio hover:border-dashed')} style={estilo}>
        <span className="min-w-0 break-words">{opcional ? 'Vaga opcional' : 'vaga'}</span>
        <span className="text-apoio opacity-80">{faixa(t)}</span>
      </div>
    );
  }
  const lugar = { guarnicaoId: g.guarnicaoId, funcaoId: funcao.funcaoId, lugar: `${funcao.funcao} da ${g.nome}`, funcao: funcao.funcao, guarnicao: g.nome, cnhExigida: funcao.cnhExigida };
  if (!t.ocupante) {
    // com `dar`, a vaga é um alvo (precisa de uma escala e faixa por onde escalar); o que o pego quer é a opção da faixa dele, e sem ela a vaga apaga ("Outro turno")
    // quem emenda turnos (6.267) é pego com o bloco inteiro: a vaga que serve é a que cobre o bloco todo, e a faixa dela é a do trecho vago (o bloco pode ser maior que um vínculo só)
    const doBloco = !!pego?.alocacoes;
    const opcao = pego ? (t.opcoes.find((o) => o.escalaId === pego.escalaId && (doBloco || (o.inicio === pego.inicio && o.fim === pego.fim))) ?? t.opcoes[0]) : t.opcoes[0];
    const comoAlvo = !!acoes.dar && !!opcao;
    const botao = (
      <button
        type="button"
        aria-label={nomeDoTrecho(funcao.funcao, t)}
        onClick={() => acoes.aoClicarVaga?.(funcao, t)}
        {...marca}
        // a vaga obrigatória é a falta (até o mínimo); a opcional (6.134) e a linha fina da função sem limite não são falta
        // o mesmo desenho das vagas vazias da Escala do mês; sem estilo de cor: a cor de serviço é de quem já está escalado
        className={cn(base, classeDoEncaixe(obrigatoria), 'flex-wrap content-center py-0.5 pl-2 text-apoio')}
        style={comoAlvo ? undefined : estilo}
      >
        {opcional === 'linha' ? (
          <>
            <Plus aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0 break-words">solte aqui para pôr mais um</span>
          </>
        ) : (
          <>
            <span className="min-w-0 break-words">{opcional ? 'Vaga opcional' : 'vaga'}</span>
            <span className="text-apoio opacity-80">{faixa(t)}</span>
          </>
        )}
      </button>
    );
    if (!comoAlvo) return botao;
    return (
      <AlvoDaVaga alvo={{ ...lugar, escalaId: opcao!.escalaId, data: acoes.dar!.data, inicio: doBloco ? relogio(t.inicio) : opcao!.inicio, fim: doBloco ? relogio(t.fim) : opcao!.fim, ocupante: null, ...(doBloco ? { turnosDaVaga: t.opcoes } : {}) }} className="h-full min-w-0" style={estilo}>
        {botao}
      </AlvoDaVaga>
    );
  }
  const o = t.ocupante;
  // 6.280: quem é do dia seguinte (antes das 08h) é a mesma linha apagada, na ponta das 24h às 08h; só se vê, e o toque leva ao dia seguinte (também numa unidade só de consulta)
  const vai = vaiParaAmanha(t);
  if (vai) {
    const quando = `do dia ${vai.slice(8) === '01' ? '1º' : Number(vai.slice(8))}, desde ${textoMinutos(t.inicio)}`;
    const irParaODia = acoes.aoIrParaODia;
    return (
      <ApagadoDeOntem
        patente={o.posto}
        nome={o.nomeGuerra}
        matricula={o.matricula}
        rotuloAcessivel={`${funcao.funcao}: ${o.posto} ${o.nomeGuerra}, ${quando}, matrícula ${o.matricula}`}
        dica={`${o.posto} ${o.nomeGuerra}, ${quando}${irParaODia ? '. Toque para ver aquele dia.' : ''}`}
        aoClicar={irParaODia && (() => irParaODia(vai))}
        style={estilo}
      />
    );
  }
  // 6.133: quem vem de ontem é a linha apagada (só a patente e o nome); não se pega nem é alvo: se muda no dia em que o turno começa. O clique, quando há para onde ir, leva até lá (6.106).
  const vem = vemDeOntem(t);
  if (vem) {
    const vinda = vindaDe(vem, t);
    const irParaODia = acoes.aoIrParaODia;
    return (
      <ApagadoDeOntem
        patente={o.posto}
        nome={o.nomeGuerra}
        matricula={o.matricula}
        rotuloAcessivel={`${funcao.funcao}: ${o.posto} ${o.nomeGuerra}, ${vinda}, matrícula ${o.matricula}`}
        dica={`${o.posto} ${o.nomeGuerra}, ${vinda}${irParaODia ? '. Toque para ver aquele dia.' : ''}`}
        aoClicar={irParaODia && (() => irParaODia(vem))}
        style={estilo}
      />
    );
  }
  if (!acoes.dar || acoes.soLeitura) return <TrechoOcupado funcao={funcao} t={t} o={o} base={base} estilo={estilo} acoes={acoes} />;
  const a = o.alocacoes[0]!;
  const emenda = o.alocacoes.length > 1;
  const ultima = o.alocacoes.at(-1)!;
  const pegavel: Pegavel = {
    alocacaoId: a.alocacaoId, nome: `${o.posto} ${o.nomeGuerra}`, matricula: o.matricula, escalaId: a.escalaId, data: acoes.dar.data, inicio: a.inicio, fim: emenda ? ultima.fim : a.fim, motorista: o.motorista, cnh: o.cnh, de: { ...lugar },
    // quem emenda turnos (6.97) é pego pelas alocações dele todas, o bloco inteiro (6.267)
    ...(emenda ? { alocacoes: o.alocacoes.map((x) => ({ alocacaoId: x.alocacaoId, escalaId: x.escalaId, inicio: x.inicio, fim: x.fim })) } : {}),
  };
  // quem acumula (em qualquer das alocações) não se pega: se muda pela Escala do mês
  // o trecho com mais alocações do que a API aceita num pedido também não se pega (6.99), com a dica
  const parada = o.acumulo || o.alocacoes.some((x) => x.acumulaCom.length > 0 || x.acumuloId !== null) ? MSG_TIRE_O_ACUMULO : o.alocacoes.length > MAX_TURNOS_DO_TRECHO ? MSG_TURNOS_DEMAIS : undefined;
  if (parada) {
    return (
      <PlacaPegavel pegavel={pegavel} parada={parada} className="h-full min-w-0" style={estilo}>
        <TrechoOcupado funcao={funcao} t={t} o={o} base={base} acoes={acoes} dentro dica={`${dicaDoTrecho(t)}. ${parada}`} />
      </PlacaPegavel>
    );
  }
  // a faixa do alvo é a do trecho inteiro: a do turno, ou a do bloco de quem emenda (6.267)
  const alvo: Alvo = { ...lugar, escalaId: a.escalaId, data: acoes.dar.data, inicio: pegavel.inicio, fim: pegavel.fim, ocupante: pegavel };
  return (
    <AlvoDaVaga alvo={alvo} className="h-full min-w-0" style={estilo}>
      <PlacaPegavel pegavel={pegavel} className="h-full">
        <TrechoOcupado funcao={funcao} t={t} o={o} base={base} acoes={acoes} dentro pegavel />
      </PlacaPegavel>
    </AlvoDaVaga>
  );
}

/**
 * O trecho ocupado: o horário não fica no texto visível (informação mais leve). Está no `title` (mouse), aparece ao focar (teclado) e
 * ao tocar (celular, onde não há "passar o mouse"), e sempre no nome acessível.
 */
function TrechoOcupado({ funcao, t, o, base, estilo, acoes, dentro = false, pegavel = false, dica }: { funcao: FuncaoNoEfetivo; t: TrechoNoEfetivo; o: NonNullable<TrechoNoEfetivo['ocupante']>; base: string; estilo?: CSSProperties; acoes: AcoesDaLinha; /** dentro de um alvo ou de uma placa que se pega (6.76) */ dentro?: boolean; /** o trecho que se pega: o clique é do dar função, e o nome acessível é o da placa que se pega */ pegavel?: boolean; dica?: string }) {
  const [mostrarHorario, setMostrarHorario] = useState(false);
  const aoClicar = acoes.soLeitura || pegavel ? undefined : () => acoes.aoClicarOcupado?.(funcao, t);
  return (
    // o trecho é a placa do militar, no lugar e na largura do horário dele; sem o menu das ações: clicar abre as alocações do trecho
    <div
      onFocus={() => setMostrarHorario(true)}
      onBlur={() => setMostrarHorario(false)}
      onTouchStart={() => setMostrarHorario(true)}
      className={cn(base, 'overflow-visible p-0')}
      style={dentro ? undefined : estilo}
    >
      <Placa
        patente={o.posto}
        nome={o.nomeGuerra}
        servico={{ nome: o.servico.nome, cor: o.servico.cor }}
        matricula={o.matricula}
        horarioEmbaixo={mostrarHorario ? dicaDoTrecho(t) : undefined}
        aoClicar={aoClicar}
        role={acoes.soLeitura ? 'group' : undefined}
        rotuloAcessivel={pegavel ? undefined : nomeDoTrecho(funcao.funcao, t)}
        dica={dica ?? dicaDoTrecho(t)}
        extra={o.acumulo ? 'acumula' : undefined}
        // 6.85, 6.97 e 6.112: a permuta autorizada, numa linha da placa e em qualquer largura: o ⇄ e quem saiu, riscado
        permuta={o.permutaDe ? { deixou: `${o.permutaDe.posto} ${o.permutaDe.nomeGuerra}` } : undefined}
        className="h-full w-full"
      />
    </div>
  );
}

/**
 * Uma linha da régua: uma grade de colunas proporcionais ao tempo (`colunasDaLinha`), com no mínimo h-16. Num cartão com gente vinda de ontem (6.133), o pontilhado marca onde o serviço de hoje
 * começa, e a função sem ninguém de ontem tem a faixa vazia, ainda mais leve, até onde o serviço de hoje começa (a vaga de ontem não vira vaga de hoje).
 */
function LinhaDaRegua({ linha, janela, madrugada, amanha, children }: { linha: TrechoNoEfetivo[]; janela: Janela; madrugada: Madrugada | null; amanha: Amanha | null; children: (coluna: Map<TrechoNoEfetivo, number>) => ReactNode }) {
  const { template, coluna } = colunasDaLinha(linha, janela);
  // a linha só com a linha fina da função sem limite (6.134) é fina; as outras têm a altura da placa
  const fina = linha.every((t) => t.opcional === 'linha');
  // a vaga opcional e a linha fina (6.134) são lugares a mais, não "a função de ontem": nelas não há faixa vazia
  const soOpcionais = linha.length > 0 && linha.every((t) => t.opcional);
  // a faixa vazia vai do começo da janela até onde começa o que há na linha (ou o serviço de hoje, o que vier antes); só onde ninguém veio de ontem
  const primeiro = linha.length ? Math.min(...linha.map((t) => t.inicio)) : janela.inicio;
  const ate = Math.min(primeiro, madrugada?.hojeComeca ?? primeiro);
  const faixaVazia = madrugada && !soOpcionais && !linha.some((t) => vemDeOntem(t)) && ate > janela.inicio;
  // 6.280: a faixa vazia da ponta (mockup): das 24h (ou de onde acaba o serviço de hoje na linha, se passar) até o primeiro do dia seguinte na linha, ou até o fim da janela sem ninguém
  const depoisDeHoje = Math.max(amanha?.amanhaComeca ?? 0, ...linha.filter((t) => !vaiParaAmanha(t)).map((t) => t.fim));
  const primeiroDeAmanha = Math.min(janela.fim, ...linha.filter((t) => vaiParaAmanha(t)).map((t) => t.inicio));
  const faixaDeAmanha = amanha && !soOpcionais && primeiroDeAmanha > depoisDeHoje;
  return (
    <div data-linha-da-regua className={cn('relative grid rounded-controle bg-tinta/5', fina ? 'min-h-8' : 'min-h-16')} style={{ gridTemplateColumns: template }}>
      {faixaVazia && <span data-ninguem-de-ontem title={madrugada.semNinguem} className="hachura-ontem-vazia absolute inset-y-0 left-0 rounded-controle" style={{ width: posicao(janela, ate) }} />}
      {faixaDeAmanha && <span data-ninguem-de-amanha title={amanha.semNinguem} className="hachura-ontem-vazia absolute inset-y-0 rounded-controle" style={{ left: posicao(janela, depoisDeHoje), width: `${((primeiroDeAmanha - depoisDeHoje) / (janela.fim - janela.inicio || 1)) * 100}%` }} />}
      {children(coluna)}
      {amanha && <span aria-hidden data-comeca-amanha className="pointer-events-none absolute inset-y-0 -ml-px border-l-2 border-dotted border-encaixe" style={{ left: posicao(janela, amanha.amanhaComeca) }} />}
      {madrugada?.hojeComeca != null && <span aria-hidden data-comeca-hoje className="pointer-events-none absolute inset-y-0 -ml-px border-l-2 border-dotted border-encaixe" style={{ left: posicao(janela, madrugada.hojeComeca) }} />}
    </div>
  );
}

/**
 * A linha do rótulo da madrugada (6.133, mockup aprovado): acima das funções, "do dia 6, até 08h" em cinza claro sobre a faixa de quem vem de ontem e "o serviço de hoje" onde ele começa. As colunas
 * são as mesmas das linhas (proporcionais ao tempo), e o texto quebra em vez de ficar sobre o vizinho no celular. A tela não tem régua de horas: este rótulo fica sozinho em cima das funções.
 */
function RotuloDaMadrugada({ madrugada, amanha, janela }: { madrugada: Madrugada | null; amanha: Amanha | null; janela: Janela }) {
  // as colunas seguem as da régua: ontem (até onde hoje começa), o serviço de hoje e, na ponta, o dia seguinte (6.280, mockup da DESIGN: "o serviço de hoje" à esquerda e o rótulo à direita)
  const fimDeHoje = amanha?.amanhaComeca ?? janela.fim;
  const colunas: { de: number; ate: number; texto: string; classe: string }[] = [];
  if (madrugada) {
    const { hojeComeca } = madrugada;
    if (hojeComeca != null) {
      colunas.push({ de: janela.inicio, ate: hojeComeca, texto: madrugada.rotulo, classe: 'pr-1.5 text-ontem' });
      colunas.push({ de: hojeComeca, ate: fimDeHoje, texto: 'o serviço de hoje', classe: 'pl-1.5 text-tinta' });
    } else colunas.push({ de: janela.inicio, ate: fimDeHoje, texto: madrugada.rotulo, classe: 'pr-1.5 text-ontem' });
  } else if (amanha) colunas.push({ de: janela.inicio, ate: fimDeHoje, texto: 'o serviço de hoje', classe: 'px-1.5 text-tinta' });
  if (amanha) colunas.push({ de: amanha.amanhaComeca, ate: janela.fim, texto: amanha.rotulo, classe: 'pl-2 text-ontem' });
  const template = colunas.length > 1 ? colunas.map((c) => `minmax(0, ${c.ate - c.de}fr)`).join(' ') : undefined;
  return (
    <div className="grid gap-x-3 sm:grid-cols-[6rem_1fr]">
      <span aria-hidden className="hidden sm:block" />
      <div className="grid text-apoio leading-tight" style={{ gridTemplateColumns: template }}>
        {colunas.map((c) => (
          <span key={c.texto} className={cn('min-w-0 break-words', c.classe)}>{c.texto}</span>
        ))}
      </div>
    </div>
  );
}

/** "3 militares": quantos militares a função sem limite tem hoje (quem vem de ontem é só o trecho que continua e quem é do dia seguinte (6.280) é só a ponta; os dois não contam; quem emenda turnos conta uma vez). */
function contaDeMilitares(f: FuncaoNoEfetivo): string {
  const quem = new Set(f.linhas.flat().filter((t) => t.ocupante && !vemDeOntem(t) && !vaiParaAmanha(t)).map((t) => t.ocupante!.militarId));
  return `${quem.size} ${quem.size === 1 ? 'militar' : 'militares'}`;
}

/**
 * As funções da guarnição ao longo do dia: uma linha por vaga ocupada ou aberta, na régua comum da página. O nome da função fica só na
 * primeira linha dela; no celular, acima da barra. Com gente vinda de ontem, o rótulo da madrugada vem antes das funções (6.133).
 */
export function LinhaDoTempoDaGuarnicao({ g, janela, acoes = {} }: { g: GuarnicaoNoEfetivo; janela: Janela; acoes?: AcoesDaLinha }) {
  if (!g.funcoes.length) return null;
  const madrugada = madrugadaDoCartao(g);
  const amanha = amanhaDoCartao(g);
  return (
    <div className="grid gap-1">
      {(madrugada || amanha) && <RotuloDaMadrugada madrugada={madrugada} amanha={amanha} janela={janela} />}
      {g.funcoes.map((f) => {
        // a função sem limite (6.134) diz quantos militares tem hoje
        const conta = f.semLimite ? contaDeMilitares(f) : null;
        // a linha fina é só de quem solta ou clica: a unidade só de consulta não a vê
        const linhas = f.linhas.filter((linha) => !(acoes.soLeitura && linha.every((t) => t.opcional === 'linha')));
        return linhas.map((linha, i) => (
          <div key={`${f.funcaoId}|${i}`} className="grid gap-x-3 sm:grid-cols-[6rem_1fr] sm:items-center">
            {i === 0 ? (
              <div className="min-w-0 text-sm text-apagado">
                <span data-funcao className="block break-words [overflow-wrap:anywhere]">{f.funcao}</span>
                {conta && <span data-conta className="block text-apoio">{conta}</span>}
              </div>
            ) : (
              <span aria-hidden className="hidden sm:block" />
            )}
            {/* a placa tem três linhas (o nome, a matrícula e a permuta): a linha da régua tem, no mínimo, a altura delas em todas as linhas da guarnição, com ou sem ocupante, e cresce quando o nome
                longo quebra num trecho estreito (6.97: patente, nome e matrícula sempre inteiros) */}
            <LinhaDaRegua linha={linha} janela={janela} madrugada={madrugada} amanha={amanha}>
              {(coluna) => linha.map((t) => <Trecho key={`${t.inicio}|${t.fim}|${t.ocupante?.militarId ?? 'vaga'}`} g={g} funcao={f} t={t} coluna={coluna.get(t)!} acoes={acoes} />)}
            </LinhaDaRegua>
          </div>
        ));
      })}
    </div>
  );
}
