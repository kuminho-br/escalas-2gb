import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { MSG_DIA_FORA_DO_MES, MSG_ULTIMO_ANTES_DO_PRIMEIRO, TEXTO_DO_MOTIVO_DE_FORA, mesPorExtenso, type ConferenciaDoEse, type ExportacaoDoEse, type ItemDoHistoricoDoEse, type LinhaDoEse, type RecorteDoEse, type TipoDeExportacaoDoEse } from 'contratos';
import { diasDoMes, recortesSeCruzam } from 'dominio';
import { useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaConferenciaDoEse, consultaHistoricoDoEse, gerarExportacaoDoEse, lerExportacaoDoEse } from '@/api/ese';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Radio } from '@/componentes/ui/radio';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const NOME_DO_TIPO: Record<TipoDeExportacaoDoEse, string> = { completa: 'Completa', diferenca: 'Só a diferença' };
/** A data e a hora, no horário de Recife, como a tela mostra: "18/12/2026 14:05". */
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const dataCurta = (dia: string) => dia.slice(8, 10) + '/' + dia.slice(5, 7);
/** O recorte de uma exportação, como a tela o diz em todo lugar (conferência, resultado, última exportação e histórico): "só o dia 05/01", "de 05/01 a 12/01" ou "mês inteiro". */
const recorteDe = (r: RecorteDoEse | null) => (r === null ? 'mês inteiro' : r.de === r.ate ? `só o dia ${dataCurta(r.de)}` : `de ${dataCurta(r.de)} a ${dataCurta(r.ate)}`);
/** O dia escolhido vale quando é um dia do mês da escala (o campo limita a escolha, mas um valor digitado à mão passa por ele). */
const diaDoMes = (dia: string, mes: string) => /^\d{4}-\d{2}-\d{2}$/.test(dia) && diasDoMes(mes).includes(dia);
/** Alguma exportação do histórico já cobriu algum dia do recorte? O mês inteiro cruza com qualquer uma. */
const jaCobriu = (historico: ItemDoHistoricoDoEse[], recorte: RecorteDoEse | null) => historico.some((h) => recortesSeCruzam(h.recorte, recorte));

/**
 * "Exportar para o ESE" (6.264.2, RN-173): a janela da Escala do mês que gera o texto a colar no Console do ESE. Três passos: escolher (completa ou só a diferença; o mês inteiro ou alguns dias, de... até, 6.292 e 6.302), conferir (quanto
 * vai, o que fica de fora e por quê, o que falta marcar) e gerar o script, que a pessoa copia. O histórico fica na outra aba. Quem só consulta a escala abre só o histórico.
 */
export function ExportarParaOEse({ escalaId, unidadeId, mes, soConsulta, aoFechar }: { escalaId: string; unidadeId: string; mes: string; soConsulta: boolean; aoFechar: () => void }) {
  const historico = useQuery(consultaHistoricoDoEse(escalaId, unidadeId, mes));
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{soConsulta ? 'Exportações para o ESE' : 'Exportar para o ESE'}</DialogTitle>
          <DialogDescription>
            {soConsulta ? 'O que já foi gerado para o ESE nesta escala.' : 'Gera um texto para colar no Console do ESE. Ele lança a escala na grade de escalas, confirma bloco a bloco e nunca exclui nada.'}
          </DialogDescription>
        </DialogHeader>
        {soConsulta ? (
          <ListaDoHistorico historico={historico.data} erro={historico.error} somenteLeitura />
        ) : (
          <Tabs defaultValue="exportar">
            <TabsList>
              <TabsTrigger value="exportar">Exportar</TabsTrigger>
              <TabsTrigger value="historico">Histórico{historico.data?.length ? ` (${historico.data.length})` : ''}</TabsTrigger>
            </TabsList>
            <TabsContent value="exportar">
              <Exportar escalaId={escalaId} unidadeId={unidadeId} mes={mes} historico={historico.data} />
            </TabsContent>
            <TabsContent value="historico">
              <ListaDoHistorico historico={historico.data} erro={historico.error} />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Exportar({ escalaId, unidadeId, mes, historico }: { escalaId: string; unidadeId: string; mes: string; historico: ItemDoHistoricoDoEse[] | undefined }) {
  const queryClient = useQueryClient();
  const [escolhido, setEscolhido] = useState<TipoDeExportacaoDoEse | null>(null);
  const [algunsDias, setAlgunsDias] = useState(false);
  const [deDigitado, setDeDigitado] = useState('');
  const [ateDigitado, setAteDigitado] = useState('');
  const [resultado, setResultado] = useState<ExportacaoDoEse | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  // o recorte: o mês inteiro, ou os dias escolhidos (do mês, e o último não antes do primeiro); com um campo inválido, não há o que conferir
  const deValido = diaDoMes(deDigitado, mes);
  const ateValido = diaDoMes(ateDigitado, mes);
  const ordemInvertida = algunsDias && deValido && ateValido && ateDigitado < deDigitado;
  const recorte: RecorteDoEse | null = algunsDias && deValido && ateValido && !ordemInvertida ? { de: deDigitado, ate: ateDigitado } : null;
  const faltaODia = algunsDias && recorte === null;
  const aviso = !faltaODia ? null : ordemInvertida ? MSG_ULTIMO_ANTES_DO_PRIMEIRO : MSG_DIA_FORA_DO_MES;
  const escolherAlgunsDias = () => {
    // os dois campos vêm com o mês todo; a pessoa fecha o intervalo
    setDeDigitado(`${mes}-01`);
    setAteDigitado(diasDoMes(mes).at(-1)!);
    setAlgunsDias(true);
  };
  // sem escolha da pessoa: a diferença quando o ESE já recebeu o que se vai lançar, a completa na primeira vez
  const tipo: TipoDeExportacaoDoEse | null = escolhido ?? (historico === undefined ? null : jaCobriu(historico, recorte) ? 'diferenca' : 'completa');
  const conferencia = useQuery({ ...consultaConferenciaDoEse(escalaId, unidadeId, mes, tipo ?? 'completa', recorte), enabled: tipo !== null && resultado === null && !faltaODia });

  const gerar = travar(async () => {
    if (!tipo || faltaODia) return;
    setErro(null);
    try {
      setResultado(await gerarExportacaoDoEse(queryClient, escalaId, unidadeId, mes, { tipo, de: recorte?.de ?? null, ate: recorte?.ate ?? null }));
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  if (resultado) return <ScriptGerado resultado={resultado} aoVoltar={() => setResultado(null)} />;
  const c = faltaODia ? undefined : conferencia.data;
  const nadaAFazer = c ? c.incluir === 0 && c.tirar === 0 : true;
  return (
    <div className="grid gap-4 pt-2">
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">O que exportar</legend>
        {(['diferenca', 'completa'] as const).map((t) => (
          <label key={t} className="flex items-start gap-2 text-sm">
            <Radio name="tipo-da-exportacao" checked={tipo === t} onChange={() => setEscolhido(t)} className="mt-0.5" />
            <span>
              <span className="font-medium">{NOME_DO_TIPO[t]}</span>
              <span className="block text-apoio text-apagado">{t === 'diferenca' ? 'Só o que mudou desde a última exportação. É o que se usa depois da primeira.' : 'A escala inteira, com tudo o que tem equivalência no ESE.'}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Lançar</legend>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <label className="flex items-center gap-2 text-sm">
            <Radio name="recorte-da-exportacao" checked={!algunsDias} onChange={() => setAlgunsDias(false)} />
            <span className="font-medium">O mês inteiro</span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Radio name="recorte-da-exportacao" checked={algunsDias} onChange={escolherAlgunsDias} />
            <span className="font-medium">Alguns dias</span>
          </label>
        </div>
        {algunsDias && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pl-6">
            <label className="flex items-center gap-2 text-sm">
              de
              <Input type="date" aria-label="Primeiro dia a lançar" autoFocus min={`${mes}-01`} max={diasDoMes(mes).at(-1)} value={deDigitado} onChange={(e) => setDeDigitado(e.target.value)} aria-invalid={!deValido || ordemInvertida || undefined} className="w-44 max-w-full" />
            </label>
            <label className="flex items-center gap-2 text-sm">
              até
              <Input type="date" aria-label="Último dia a lançar" min={`${mes}-01`} max={diasDoMes(mes).at(-1)} value={ateDigitado} onChange={(e) => setAteDigitado(e.target.value)} aria-invalid={!ateValido || ordemInvertida || undefined} className="w-44 max-w-full" />
            </label>
          </div>
        )}
        {algunsDias && (aviso ? <p className="pl-6 text-sm text-alerta">{aviso}</p> : <p className="pl-6 text-apoio text-apagado">Escolha dias de {mesPorExtenso(mes)}.</p>)}
      </fieldset>

      {conferencia.isPending && tipo !== null && !faltaODia && <Espera className="py-2" />}
      {!faltaODia && conferencia.error && <p role="alert" className="text-sm text-alerta">{mensagemDe(conferencia.error)}</p>}
      {c && <Conferencia c={c} />}
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
      <div className="flex justify-end">
        <Button type="button" disabled={!c || nadaAFazer || salvando} onClick={() => void gerar()}>Gerar o script</Button>
      </div>
      {c && nadaAFazer && <p className="-mt-2 text-right text-apoio text-apagado">{c.tipo === 'diferenca' && c.anterior ? 'Nada mudou desde a última exportação.' : 'Nenhuma linha da escala vai ao ESE. Veja o que falta marcar.'}</p>}
    </div>
  );
}

/** O que a conferência diz: quanto vai, o que fica de fora (por motivo) e o que falta marcar, com o caminho para cada cadastro. */
function Conferencia({ c }: { c: ConferenciaDoEse }) {
  const foraTotal = c.deFora.reduce((n, f) => n + f.quantidade, 0);
  return (
    <section aria-label="Conferência" className="grid gap-3 rounded-lg border border-linha px-4 py-3 text-sm">
      <p className="font-medium">
        {c.tipo === 'completa' ? `Vão ao ESE: ${plural(c.incluir, 'militar', 'militares')} em ${plural(c.blocos, 'bloco', 'blocos')}${c.recorte ? `, ${recorteDe(c.recorte)}` : ''}` : `Incluir: ${c.incluir} · Tirar à mão: ${c.tirar}${c.recorte ? ` · ${recorteDe(c.recorte)}` : ''}`}
      </p>
      {c.tipo === 'diferenca' && c.incluir > 0 && <p className="-mt-2 text-apoio text-apagado">{plural(c.incluir, 'militar', 'militares')} a incluir {c.incluir === 1 ? 'fica' : 'ficam'} em {plural(c.blocos, 'bloco', 'blocos')}. A diferença supõe que o que a exportação anterior mandou tirar já foi tirado à mão no ESE.</p>}
      {c.anterior && (
        <p className="text-apagado">
          Última exportação: {quando(c.anterior.em)}{c.anterior.por ? `, por ${c.anterior.por}` : ''} ({NOME_DO_TIPO[c.anterior.tipo].toLowerCase()}{c.anterior.recorte ? `, ${recorteDe(c.anterior.recorte)}` : ''}). Se o script dela parou no meio, copie o mesmo script no Histórico: gerar de novo não lança o que faltou.
        </p>
      )}
      {c.avisoDaCompleta && <p role="status" className="rounded-md bg-pendencia-fundo px-3 py-2 text-pendencia">{c.avisoDaCompleta}</p>}
      {(c.combinadas > 0 || c.acumuladas.length > 0) && (
        <div className="-mt-1 grid gap-0.5 text-apagado">
          {c.combinadas > 0 && <p>Com função combinada: {c.combinadas}</p>}
          {c.acumuladas.length > 0 && <p>Na exportação acumulada: {c.acumuladas.map((a) => `${a.guarnicao} (${plural(a.dias, 'dia', 'dias')})`).join(', ')}</p>}
        </div>
      )}
      {c.avisos.map((a) => <p key={a} role="status" className="rounded-md bg-pendencia-fundo px-3 py-2 text-pendencia">{a}</p>)}
      {foraTotal > 0 && (
        <div>
          <p className="font-medium">Ficam de fora: {foraTotal}</p>
          <ul className="mt-1 grid gap-0.5 text-apagado">
            {c.deFora.map((f) => <li key={f.motivo}>{f.quantidade} {TEXTO_DO_MOTIVO_DE_FORA[f.motivo]}</li>)}
          </ul>
        </div>
      )}
      {c.faltando.length > 0 && (
        <div>
          <p className="font-medium">Falta marcar</p>
          <ul className="mt-1 grid gap-0.5">
            {c.faltando.map((f) => (
              <li key={`${f.cadastro}-${f.id}-${f.campo}`} className="flex flex-wrap gap-x-2">
                <span>{f.texto ?? `${f.nome}: ${f.campo}`}</span>
                <Link to={f.onde as never} className="font-medium text-vinho-texto hover:underline" aria-label={`Marcar ${f.campo} de ${f.nome}`}>Marcar</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** O script gerado: o texto para copiar, os passos curtos e, na diferença, a lista do que o escalante tira à mão no ESE. */
function ScriptGerado({ resultado, aoVoltar }: { resultado: ExportacaoDoEse; aoVoltar: () => void }) {
  const script = resultado.script;
  const area = useRef<HTMLTextAreaElement>(null);
  const copiar = useCopiarScript(area);
  return (
    <div className="grid gap-4 pt-2">
      <p className="text-sm">
        {`Exportação ${NOME_DO_TIPO[resultado.tipo].toLowerCase()} gravada: ${plural(resultado.incluir.length, 'militar', 'militares')} a incluir, ${resultado.recorte ? recorteDe(resultado.recorte) : 'o mês inteiro'}.`}
      </p>
      <ol className="grid list-decimal gap-0.5 pl-5 text-sm">
        <li>No ESE, abra a grade de escalas.</li>
        <li>Abra o Console (F12).</li>
        <li>Na primeira vez, digite allow pasting (Firefox) ou permitir colar (Chrome).</li>
        <li>Cole o script e aperte Enter.</li>
      </ol>
      <div className="grid gap-1.5">
        <label htmlFor="ese-script" className="text-sm font-medium">Script</label>
        <textarea ref={area} id="ese-script" readOnly value={script} rows={6} onFocus={(e) => e.currentTarget.select()} className="w-full rounded-controle border border-encaixe bg-superficie p-2 font-mono text-apoio" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={() => void copiar(script)}>Copiar o script</Button>
        <Button type="button" variant="discreto" className="ml-auto" onClick={aoVoltar}>Voltar</Button>
      </div>
      {resultado.tirar.length > 0 && <TirarAMao linhas={resultado.tirar} />}
    </div>
  );
}

/** O que o escalante tira à mão no ESE: o script nunca exclui. */
function TirarAMao({ linhas }: { linhas: LinhaDoEse[] }) {
  const ordenadas = [...linhas].sort((a, b) => a.dia.localeCompare(b.dia) || a.turno.localeCompare(b.turno) || a.grupo.localeCompare(b.grupo) || a.funcao.localeCompare(b.funcao) || a.matricula.localeCompare(b.matricula));
  return (
    <section aria-label="Tirar à mão no ESE" className="grid gap-2">
      <h3 className="font-cond text-base font-semibold">Tirar à mão no ESE</h3>
      <p className="text-apoio text-apagado">O script nunca exclui nada. Tire estas linhas no ESE. A próxima diferença conta que elas foram tiradas.</p>
      <div className="overflow-x-auto rounded-lg border border-linha">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-linha text-left text-apagado">
              <th className="px-3 py-1.5 font-medium">Dia</th>
              <th className="px-3 py-1.5 font-medium">Turno</th>
              <th className="px-3 py-1.5 font-medium">Guarnição</th>
              <th className="px-3 py-1.5 font-medium">Função</th>
              <th className="px-3 py-1.5 font-medium">Matrícula</th>
            </tr>
          </thead>
          <tbody>
            {ordenadas.map((l, i) => (
              <tr key={i} className="border-b border-linha last:border-0">
                <td className="px-3 py-1.5">{dataCurta(l.dia)}</td>
                <td className="px-3 py-1.5">{l.turno}</td>
                <td className="px-3 py-1.5">{l.grupo} › {l.lancamento}</td>
                <td className="px-3 py-1.5">{l.funcao}</td>
                <td className="px-3 py-1.5">{l.matricula}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Copia o texto; se o navegador não deixar, seleciona o texto da caixa para a pessoa copiar com Ctrl+C. */
function useCopiarScript(area: React.RefObject<HTMLTextAreaElement | null>) {
  const avisar = useAviso();
  return async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      avisar({ texto: 'Script copiado.' });
    } catch {
      area.current?.focus();
      area.current?.select();
      avisar({ texto: 'O navegador não deixou copiar sozinho. O texto está selecionado: use Ctrl+C.', erro: true });
    }
  };
}

/** O histórico das exportações do mês, cada uma com o seu recorte. Quem altera a escala copia o script de novo; quem só consulta só lê. */
function ListaDoHistorico({ historico, erro, somenteLeitura = false }: { historico: ItemDoHistoricoDoEse[] | undefined; erro: unknown; somenteLeitura?: boolean }) {
  const avisar = useAviso();
  const [copiando, setCopiando] = useState<string | null>(null);
  // o script que o navegador não deixou copiar sozinho: fica numa caixa para a pessoa copiar (gerar de novo não serve: grava outra exportação)
  const [aMostrar, setAMostrar] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  async function copiarDeNovo(id: string) {
    setCopiando(id);
    setAMostrar(null);
    let script: string;
    try {
      script = (await lerExportacaoDoEse(id)).script;
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
      setCopiando(null);
      return;
    }
    try {
      await navigator.clipboard.writeText(script);
      avisar({ texto: 'Script copiado.' });
    } catch {
      setAMostrar(script);
      avisar({ texto: 'O navegador não deixou copiar sozinho. O script está na caixa abaixo: use Ctrl+C.', erro: true });
    } finally {
      setCopiando(null);
    }
  }
  if (erro) return <p role="alert" className="py-2 text-sm text-alerta">{mensagemDe(erro)}</p>;
  if (!historico) return <Espera className="py-4" />;
  if (historico.length === 0) return <p className="py-3 text-sm text-apagado">Nenhuma exportação para o ESE neste mês.</p>;
  return (
    <div className="overflow-x-auto pt-2">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-linha text-left text-apagado">
            <th className="px-2 py-1.5 font-medium">Quando</th>
            <th className="px-2 py-1.5 font-medium">Quem</th>
            <th className="px-2 py-1.5 font-medium">Tipo</th>
            <th className="px-2 py-1.5 font-medium">Escala</th>
            <th className="px-2 py-1.5 text-right font-medium">Incluídos</th>
            <th className="px-2 py-1.5 text-right font-medium">Tirados</th>
            {!somenteLeitura && <th className="px-2 py-1.5"><span className="sr-only">Ações</span></th>}
          </tr>
        </thead>
        <tbody>
          {historico.map((h) => (
            <tr key={h.id} className="border-b border-linha last:border-0">
              <td className="px-2 py-1.5">{quando(h.em)}</td>
              <td className="px-2 py-1.5">{h.por ?? '—'}</td>
              <td className="px-2 py-1.5">
                <span>{NOME_DO_TIPO[h.tipo]}</span>
                <span className="block text-apoio text-apagado">{recorteDe(h.recorte)}</span>
              </td>
              <td className="px-2 py-1.5">{h.estadoDaEscala}</td>
              <td className="px-2 py-1.5 text-right">{h.incluir}</td>
              <td className="px-2 py-1.5 text-right">{h.tirar}</td>
              {!somenteLeitura && (
                <td className="px-2 py-1.5 text-right">
                  <Button type="button" size="sm" variant="discreto" disabled={copiando === h.id} onClick={() => void copiarDeNovo(h.id)}>Copiar o script de novo</Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {aMostrar !== null && (
        <div className="mt-3 grid gap-1.5">
          <label htmlFor="ese-script-copia" className="text-sm font-medium">Script</label>
          <textarea ref={area} id="ese-script-copia" readOnly autoFocus value={aMostrar} rows={5} onFocus={(e) => e.currentTarget.select()} className="w-full rounded-controle border border-encaixe bg-superficie p-2 font-mono text-apoio" />
        </div>
      )}
    </div>
  );
}
