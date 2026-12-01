import type { FuncaoNoEfetivo, GuarnicaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { useState } from 'react';
import { AlvoDaVaga, PlacaPegavel, useDarFuncao } from '@/componentes/dar-funcao/DarFuncao';
import { classeDoEncaixe } from '@/componentes/Encaixe';
import { Placa } from '@/componentes/Placa';
import { MSG_TIRE_O_ACUMULO, type Alvo, type Pegavel } from '@/lib/dar-funcao';
import { type Janela } from '@/lib/efetivo';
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
};

/** "08h", e "24h" para o fim do dia (1440), que o relógio escreveria "00h". */
const hora = (m: number) => (m === 1440 ? '24h' : textoMinutos(m));
const faixa = (t: TrechoNoEfetivo) => `${hora(t.inicio)}–${hora(t.fim)}`;

/** O nome acessível do trecho: "Motorista: SD ALFA, 08h–08h, Pronto, matrícula 100001-1" ou "Motorista: vaga 00h–24h". */
export function nomeDoTrecho(funcao: string, t: TrechoNoEfetivo): string {
  return t.ocupante ? `${funcao}: ${t.ocupante.posto} ${t.ocupante.nomeGuerra}, ${faixa(t)}, ${t.ocupante.servico.nome}${t.ocupante.permutaDe ? `, permuta de ${t.ocupante.permutaDe.posto} ${t.ocupante.permutaDe.nomeGuerra}` : ''}, matrícula ${t.ocupante.matricula}` : `${funcao}: vaga ${faixa(t)}`;
}

/** A dica da placa e o que aparece ao focar ou tocar (6.90): "JES · 20h–08h" (o serviço e depois o horário do turno). */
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

function Trecho({ g, funcao, t, coluna, acoes }: { g: GuarnicaoNoEfetivo; funcao: FuncaoNoEfetivo; t: TrechoNoEfetivo; coluna: number; acoes: AcoesDaLinha }) {
  const { pego } = useDarFuncao();
  const estilo = { gridColumn: String(coluna) };
  // o trecho mede a própria largura (container query): o horário e a etiqueta só aparecem quando cabem ao lado do nome, que nunca cede lugar a eles
  const base = '@container flex h-full w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-controle px-1.5 text-left focus-visible:z-20';
  if (!t.ocupante && acoes.soLeitura) {
    return (
      <div
        role="group"
        aria-label={nomeDoTrecho(funcao.funcao, t)}
        data-vaga
        data-obrigatoria
        className={cn(base, classeDoEncaixe(true), 'pl-2 text-apoio hover:border-dashed')}
        style={estilo}
      >
        <span className="truncate">vaga</span>
        <span className="hidden shrink-0 text-apoio opacity-80 @min-[8rem]:inline">{faixa(t)}</span>
      </div>
    );
  }
  const lugar = { guarnicaoId: g.guarnicaoId, funcaoId: funcao.funcaoId, lugar: `${funcao.funcao} da ${g.nome}`, cnhExigida: funcao.cnhExigida };
  if (!t.ocupante) {
    // com `dar`, a vaga é um alvo (precisa de uma escala e faixa por onde escalar); o que o pego quer é a opção da faixa dele, e sem ela a vaga apaga ("Outro turno")
    const opcao = pego ? (t.opcoes.find((o) => o.escalaId === pego.escalaId && o.inicio === pego.inicio && o.fim === pego.fim) ?? t.opcoes[0]) : t.opcoes[0];
    const comoAlvo = !!acoes.dar && !!opcao;
    const botao = (
      <button
        type="button"
        aria-label={nomeDoTrecho(funcao.funcao, t)}
        onClick={() => acoes.aoClicarVaga?.(funcao, t)}
        data-vaga
        // a faixa só traz vagas até o mínimo da função: toda vaga aqui é obrigatória (a extra só existe na Escala do mês)
        data-obrigatoria
        // o mesmo desenho das vagas vazias da Escala do mês; sem estilo de cor: a cor de serviço é de quem já está escalado
        className={cn(comoAlvo ? semPosicao(base) : base, classeDoEncaixe(true), 'pl-2 text-apoio')}
        style={comoAlvo ? undefined : estilo}
      >
        <span className="truncate">vaga</span>
        <span className="hidden shrink-0 text-apoio opacity-80 @min-[8rem]:inline">{faixa(t)}</span>
      </button>
    );
    if (!comoAlvo) return botao;
    return (
      <AlvoDaVaga alvo={{ ...lugar, escalaId: opcao!.escalaId, data: acoes.dar!.data, inicio: opcao!.inicio, fim: opcao!.fim, ocupante: null }} className="h-full min-w-0" style={estilo}>
        {botao}
      </AlvoDaVaga>
    );
  }
  const o = t.ocupante;
  if (!acoes.dar || acoes.soLeitura) return <TrechoOcupado funcao={funcao} t={t} o={o} base={base} estilo={estilo} acoes={acoes} />;
  const a = o.alocacoes[0]!;
  const emenda = o.alocacoes.length > 1;
  const ultima = o.alocacoes.at(-1)!;
  const pegavel: Pegavel = {
    alocacaoId: a.alocacaoId, nome: `${o.posto} ${o.nomeGuerra}`, matricula: o.matricula, escalaId: a.escalaId, data: acoes.dar.data, inicio: a.inicio, fim: emenda ? ultima.fim : a.fim, motorista: o.motorista, cnh: o.cnh, de: { ...lugar },
    // quem emenda turnos (6.97) é pego pelas alocações dele todas e só se solta em "Alocados sem função"
    ...(emenda ? { alocacoes: o.alocacoes.map((x) => ({ alocacaoId: x.alocacaoId, escalaId: x.escalaId, inicio: x.inicio, fim: x.fim })), soSemFuncao: true } : {}),
  };
  // quem acumula (em qualquer das alocações) não se pega: se muda pela Escala do mês
  const parada = o.acumulo || o.alocacoes.some((x) => x.acumulaCom.length > 0 || x.acumuloId !== null) ? MSG_TIRE_O_ACUMULO : undefined;
  if (parada) {
    return (
      <PlacaPegavel pegavel={pegavel} parada={parada} className="h-full min-w-0" style={estilo}>
        <TrechoOcupado funcao={funcao} t={t} o={o} base={base} acoes={acoes} dentro dica={`${dicaDoTrecho(t)}. ${parada}`} />
      </PlacaPegavel>
    );
  }
  if (emenda) {
    // sem alvo de vaga em volta: nenhuma vaga o aceita (só "Alocados sem função")
    return (
      <PlacaPegavel pegavel={pegavel} className="h-full min-w-0" style={estilo}>
        <TrechoOcupado funcao={funcao} t={t} o={o} base={base} acoes={acoes} dentro pegavel />
      </PlacaPegavel>
    );
  }
  const alvo: Alvo = { ...lugar, escalaId: a.escalaId, data: acoes.dar.data, inicio: a.inicio, fim: a.fim, ocupante: pegavel };
  return (
    <AlvoDaVaga alvo={alvo} className="h-full min-w-0" style={estilo}>
      <PlacaPegavel pegavel={pegavel} className="h-full">
        <TrechoOcupado funcao={funcao} t={t} o={o} base={base} acoes={acoes} dentro pegavel />
      </PlacaPegavel>
    </AlvoDaVaga>
  );
}

/** O trecho dentro de um alvo ou de uma placa que se pega: quem posiciona é o envoltório, e o trecho só o preenche. */
const semPosicao = (base: string) => base.replace('absolute inset-y-0', 'h-full w-full');

/**
 * O trecho ocupado: o horário não fica no texto visível (informação mais leve). Está no `title` (mouse), aparece ao focar (teclado) e
 * ao tocar (celular, onde não há "passar o mouse"), e sempre no nome acessível.
 */
function TrechoOcupado({ funcao, t, o, base, estilo, acoes, dentro = false, pegavel = false, dica }: { funcao: FuncaoNoEfetivo; t: TrechoNoEfetivo; o: NonNullable<TrechoNoEfetivo['ocupante']>; base: string; estilo?: CSSProperties; acoes: AcoesDaLinha; /** dentro de um alvo ou de uma placa que se pega (6.76) */ dentro?: boolean; /** o trecho que se pega: o clique é do dar função, e o nome acessível é o da placa que se pega */ pegavel?: boolean; dica?: string }) {
  const [mostrarHorario, setMostrarHorario] = useState(false);
  return (
    // o trecho é a placa do militar, no lugar e na largura do horário dele; sem o menu das ações: clicar abre as alocações do trecho
    <div
      onFocus={() => setMostrarHorario(true)}
      onBlur={() => setMostrarHorario(false)}
      onTouchStart={() => setMostrarHorario(true)}
      className={cn(dentro ? semPosicao(base) : base, 'overflow-visible p-0')}
      style={dentro ? undefined : estilo}
    >
      <Placa
        patente={o.posto}
        nome={o.nomeGuerra}
        servico={{ nome: o.servico.nome, cor: o.servico.cor }}
        matricula={o.matricula}
        empilhada
        horarioEmbaixo={mostrarHorario ? dicaDoTrecho(t) : undefined}
        servicoSoSeAmplo
        aoClicar={acoes.soLeitura || pegavel ? undefined : () => acoes.aoClicarOcupado?.(funcao, t)}
        role={acoes.soLeitura ? 'group' : undefined}
        rotuloAcessivel={pegavel ? undefined : nomeDoTrecho(funcao.funcao, t)}
        dica={dica ?? dicaDoTrecho(t)}
        extra={o.acumulo ? <span className="shrink-0 text-apoio text-apagado">acumula</span> : undefined}
        // 6.85 e 6.97: a permuta autorizada, na terceira linha da placa e em qualquer largura: o ⇄, quem saiu riscado e quem entrou
        permuta={o.permutaDe ? { deixou: `${o.permutaDe.posto} ${o.permutaDe.nomeGuerra}` } : undefined}
        className="h-full w-full"
      />
    </div>
  );
}

/** Uma linha da régua: uma grade de colunas proporcionais ao tempo (`colunasDaLinha`), com no mínimo h-16. */
function LinhaDaRegua({ linha, janela, children }: { linha: TrechoNoEfetivo[]; janela: Janela; children: (coluna: Map<TrechoNoEfetivo, number>) => ReactNode }) {
  const { template, coluna } = colunasDaLinha(linha, janela);
  return (
    <div className="grid min-h-16 rounded-controle bg-tinta/5" style={{ gridTemplateColumns: template }}>
      {children(coluna)}
    </div>
  );
}

/**
 * As funções da guarnição ao longo do dia: uma linha por vaga ocupada ou aberta, na régua comum da página. O nome da função fica só na
 * primeira linha dela; no celular, acima da barra.
 */
export function LinhaDoTempoDaGuarnicao({ g, janela, acoes = {} }: { g: GuarnicaoNoEfetivo; janela: Janela; acoes?: AcoesDaLinha }) {
  if (!g.funcoes.length) return null;
  return (
    <div className="grid gap-1">
      {g.funcoes.map((f) =>
        f.linhas.map((linha, i) => (
          <div key={`${f.funcaoId}|${i}`} className="grid gap-x-3 sm:grid-cols-[6rem_1fr] sm:items-center">
            {i === 0 ? (
              <span data-funcao className="truncate text-sm text-apagado">{f.funcao}</span>
            ) : (
              <span aria-hidden className="hidden sm:block" />
            )}
            {/* a placa tem três linhas (o nome, a matrícula e a permuta): a linha da régua tem, no mínimo, a altura delas em todas as linhas da guarnição, com ou sem ocupante, e cresce quando o nome
                longo quebra num trecho estreito (6.97: patente, nome e matrícula sempre inteiros) */}
            <LinhaDaRegua linha={linha} janela={janela}>
              {(coluna) => linha.map((t) => <Trecho key={`${t.inicio}|${t.fim}|${t.ocupante?.militarId ?? 'vaga'}`} g={g} funcao={f} t={t} coluna={coluna.get(t)!} acoes={acoes} />)}
            </LinhaDaRegua>
          </div>
        )),
      )}
    </div>
  );
}
