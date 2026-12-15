// O Espelho do Mapa (6.210.4, RN-162): a matriz que o despachante passa para a planilha oficial da DInter/1, como foi desenhada (decisão de 15/12/2026): as naturezas nas linhas, depois as linhas próprias
// dos motivos; as SBs nas colunas, cada uma com o 1º e o 2º turno; os totais. Ninguém preenche: os números saem das ocorrências finalizadas. Cada número é um botão que lista as ocorrências que soma.
import { useQuery } from '@tanstack/react-query';
import { LAYOUT_DO_ESPELHO, somadasNoEspelho, type EspelhoDoMapa as Espelho, type NumeroDoTurno } from 'contratos';
import { X } from 'lucide-react';
import { useState } from 'react';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { baixarEspelho, consultaEspelho } from '@/api/ocorrencias-consultas';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Vazio } from '@/componentes/resposta/Vazio';
import { Button } from '@/componentes/ui/button';
import { cn } from '@/lib/utils';
import { BotaoExportar } from './BotaoExportar';
import { diaCompleto, hora } from './formatos';
import { SeletorDeDia, useHojeDeServico } from './SeletorDeDia';
import { FalhaDoServico } from './TelaDeOcorrencias';

type Alvo = { linha: string; sbId?: string; turno?: NumeroDoTurno };
const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
const CELULA = 'h-10 min-w-11 border-l border-linha p-0 text-center font-cond text-bloco font-semibold tabular-nums';

function Faixas({ e }: { e: Espelho }) {
  const contam = e.somadas.length;
  return (
    <>
      {e.emAndamento ? (
        <p role="status" className="rounded-controle bg-pendencia-fundo px-3 py-2 text-apoio font-medium text-pendencia">
          Serviço em andamento: os números ainda mudam. {e.abertas === 1 ? '1 ocorrência aberta não entra' : `${e.abertas} ocorrências abertas não entram`} até {e.abertas === 1 ? 'ser finalizada' : 'serem finalizadas'}.
        </p>
      ) : (
        <p className="rounded-controle border border-linha bg-passa px-3 py-2 text-apoio">
          {plural(contam, 'ocorrência conta', 'ocorrências contam')} neste dia.{e.anuladas ? ` ${e.anuladas === 1 ? '1 anulada não conta.' : `${e.anuladas} anuladas não contam.`}` : ''}
        </p>
      )}
      {e.parcial && (
        <p role="note" className="rounded-controle border border-linha bg-passa px-3 py-2 text-apoio">
          Você vê só as ocorrências a que tem acesso, por estar numa guarnição que atendeu: os números podem ficar abaixo dos do dia.
        </p>
      )}
    </>
  );
}

function Origem({ e, alvo, aoFechar }: { e: Espelho; alvo: Alvo; aoFechar: () => void }) {
  const lista = somadasNoEspelho(e, alvo);
  const linha = e.linhas.find((l) => l.chave === alvo.linha)!;
  const sb = e.sbs.find((s) => s.id === alvo.sbId);
  const turno = LAYOUT_DO_ESPELHO.turnos.find((t) => t.numero === alvo.turno);
  return (
    <section aria-label="Ocorrências somadas" className="overflow-hidden rounded-xl border border-tinta bg-superficie">
      <header className="flex items-center gap-2 bg-tinta py-1.5 pr-1.5 pl-3.5 text-superficie">
        <h2 className="flex-1 font-cond text-nome font-semibold">
          {plural(lista.length, 'ocorrência', 'ocorrências')} em {linha.nome}
          {sb && turno ? `, ${sb.sigla}, ${turno.nome}` : ', no dia todo'}
        </h2>
        <Button type="button" variant="discreto" size="icon" className="text-superficie hover:text-superficie max-sm:size-11" aria-label="Fechar a lista" onClick={aoFechar}>
          <X aria-hidden />
        </Button>
      </header>
      <ul>
        {lista.map((o) => (
          <li key={o.id} className="grid grid-cols-[4rem_minmax(0,1.4fr)_minmax(0,1fr)] items-baseline gap-x-2.5 border-t border-linha px-3.5 py-2 max-sm:grid-cols-[4rem_minmax(0,1fr)]">
            <b className="font-cond text-nome font-bold">{hora(o.acionadaEm)}</b>
            <span>
              {o.titulo}, {o.municipio}
            </span>
            <small className="text-apoio text-apagado max-sm:col-start-2">
              {o.motivo}
              {o.guarnicoes.length ? `, ${o.guarnicoes.join(', ')}` : ''}
            </small>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Matriz({ e, alvo, aoEscolher }: { e: Espelho; alvo: Alvo | null; aoEscolher: (a: Alvo | null) => void }) {
  const turnos = LAYOUT_DO_ESPELHO.turnos;
  const primeiraPropria = e.linhas.findIndex((l) => l.propria);
  const igual = (a: Alvo | null, b: Alvo) => !!a && a.linha === b.linha && a.sbId === b.sbId && a.turno === b.turno;
  const celula = (nome: string, a: Alvo, rotulo: string, total?: boolean) => {
    const n = somadasNoEspelho(e, a).length;
    return (
      <td key={`${a.sbId ?? 'total'}-${a.turno ?? 0}`} className={cn(CELULA, total && 'w-16 border-l-encaixe bg-passa', !n && 'font-normal text-encaixe')}>
        {n ? (
          <button
            type="button"
            aria-pressed={igual(alvo, a)}
            aria-label={`${nome}, ${rotulo}: ${plural(n, 'ocorrência', 'ocorrências')}`}
            onClick={() => aoEscolher(igual(alvo, a) ? null : a)}
            className="size-full min-h-10 hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-superficie pointer-coarse:min-h-11"
          >
            {n}
          </button>
        ) : (
          <span aria-label={`${nome}, ${rotulo}: nenhuma`}>0</span>
        )}
      </td>
    );
  };
  const soma = (sbId?: string, turno?: NumeroDoTurno) => somadasNoEspelho(e, { sbId, turno }).length;
  return (
    <div className="relative overflow-x-auto rounded-xl border border-linha bg-superficie">
      <table className="w-full min-w-225 border-collapse">
        <caption className="sr-only">Espelho do Mapa do dia de serviço de {diaCompleto(e.dia)}</caption>
        <thead>
          <tr>
            <th scope="col" rowSpan={2} className="px-3.5 pb-1 text-left align-bottom text-apoio font-semibold text-apagado">
              {LAYOUT_DO_ESPELHO.canto}
            </th>
            {e.sbs.map((s) => (
              <th key={s.id} scope="colgroup" colSpan={turnos.length} className="border-l border-linha px-1 pt-1.5 pb-1 font-cond text-corpo font-semibold">
                {s.sigla}
              </th>
            ))}
            <th scope="col" rowSpan={2} className="w-16 border-l border-encaixe px-2 align-bottom font-cond text-corpo font-semibold">
              {LAYOUT_DO_ESPELHO.total}
            </th>
          </tr>
          <tr>
            {e.sbs.flatMap((s) =>
              turnos.map((t) => (
                <th key={`${s.id}-${t.numero}`} scope="col" title={`${t.nome}, ${t.horas}`} className={cn('pb-1 text-apoio leading-3.5 font-medium text-apagado', t.numero === turnos[0].numero && 'border-l border-linha')}>
                  {t.curto}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {e.linhas.map((l, i) => (
            <tr key={l.chave} className={cn('border-t border-linha', i === primeiraPropria - 1 && 'border-b-3 border-b-encaixe')}>
              <th scope="row" className={cn('px-3.5 text-left text-corpo font-medium whitespace-nowrap', l.propria && 'text-apagado')}>
                {l.nome}
              </th>
              {e.sbs.flatMap((s) => turnos.map((t) => celula(l.nome, { linha: l.chave, sbId: s.id, turno: t.numero }, `${s.sigla}, ${t.nome}`)))}
              {celula(l.nome, { linha: l.chave }, 'dia todo', true)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-t-tinta bg-passa font-bold">
            <th scope="row" className="px-3.5 text-left text-corpo whitespace-nowrap">
              {LAYOUT_DO_ESPELHO.total}
            </th>
            {e.sbs.flatMap((s) => turnos.map((t) => <td key={`${s.id}-${t.numero}`} className={cn(CELULA, !soma(s.id, t.numero) && 'font-normal text-encaixe')}>{soma(s.id, t.numero)}</td>))}
            <td className={cn(CELULA, 'w-16 border-l-encaixe')}>{soma()}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function EspelhoDoMapa({ busca, aoMudar }: { busca: { dia?: string }; aoMudar: (dia: string) => void }) {
  const hoje = useHojeDeServico();
  const dia = busca.dia ?? hoje;
  const consulta = useQuery(consultaEspelho(dia, hoje));
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const e = consulta.data;
  return (
    <Moldura
      titulo="Espelho do Mapa"
      ajuda="ocorrencias"
      subtitulo={`Dia de serviço de ${diaCompleto(dia)}. As finalizadas, por natureza, SB e turno, como no Mapa de Ocorrências da DInter/1.`}
      contexto={
        <>
          <SeletorDeDia dia={dia} aoEscolher={(d) => { setAlvo(null); aoMudar(d); }} />
          <BotaoExportar baixar={() => baixarEspelho(dia)} />
        </>
      }
    >
      {!e ? (
        consulta.isError ? (
          consulta.error instanceof ErroApi && consulta.error.status === 403 ? (
            <Vazio titulo="Você não vê o Espelho do Mapa." frase={mensagemDe(consulta.error)} />
          ) : (
            <FalhaDoServico erro={mensagemDe(consulta.error)} tentar={() => void consulta.refetch()} />
          )
        ) : (
          <Espera altura={360} />
        )
      ) : (
        <div className="grid gap-3">
          <Faixas e={e} />
          <Matriz e={e} alvo={alvo} aoEscolher={setAlvo} />
          <p className="max-w-prose text-apoio text-apagado">
            {LAYOUT_DO_ESPELHO.turnos.map((t) => `${t.nome}: ${t.horas}.`).join(' ')} A ocorrência conta no turno do acionamento. "Atendida" conta na linha da natureza; os outros motivos têm linha própria; "Anulada" não conta.
          </p>
          {alvo && <Origem e={e} alvo={alvo} aoFechar={() => setAlvo(null)} />}
          {e.paralelo && (
            <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 rounded-xl border border-dashed border-encaixe px-3.5 py-2.5 text-apoio">
              <b className="font-cond text-corpo font-semibold">Em paralelo com o AppSheet</b>
              <span className="text-apagado">
                {e.paralelo.diasSeguidosSemDiferenca} de {e.paralelo.meta} dias de serviço seguidos sem diferença.
                {e.paralelo.ultimaDiferenca ? ` Última diferença: ${e.paralelo.ultimaDiferenca}.` : ''}
              </span>
            </p>
          )}
        </div>
      )}
    </Moldura>
  );
}
