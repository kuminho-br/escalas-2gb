import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { TEXTO_DO_MOTIVO_DE_FORA, type ConferenciaDoEse, type ExportacaoDoEse, type ItemDoHistoricoDoEse, type LinhaDoEse, type TipoDeExportacaoDoEse } from 'contratos';
import { useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaConferenciaDoEse, consultaHistoricoDoEse, gerarExportacaoDoEse, lerExportacaoDoEse } from '@/api/ese';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Radio } from '@/componentes/ui/radio';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const NOME_DO_TIPO: Record<TipoDeExportacaoDoEse, string> = { completa: 'Completa', diferenca: 'Só a diferença' };
/** A data e a hora, no horário de Recife, como a tela mostra: "18/12/2026 14:05". */
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const dataCurta = (dia: string) => dia.slice(8, 10) + '/' + dia.slice(5, 7);

/**
 * "Exportar para o ESE" (6.264.2, RN-173): a janela da Escala do mês que gera o texto a colar no Console do ESE. Três passos: escolher (completa ou só a diferença, com o modo ensaio ligado), conferir (quanto vai, o que
 * fica de fora e por quê, o que falta marcar) e gerar o script, que a pessoa copia. O histórico fica na outra aba. Quem só consulta a escala abre só o histórico.
 */
export function ExportarParaOEse({ escalaId, unidadeId, mes, soConsulta, aoFechar }: { escalaId: string; unidadeId: string; mes: string; soConsulta: boolean; aoFechar: () => void }) {
  const historico = useQuery(consultaHistoricoDoEse(escalaId, unidadeId, mes));
  const [ensaio, setEnsaio] = useState(true);
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{soConsulta ? 'Exportações para o ESE' : 'Exportar para o ESE'}</DialogTitle>
          <DialogDescription>
            {soConsulta ? 'O que já foi gerado para o ESE nesta escala.' : 'Gera um texto para colar no Console do ESE. Ele lança a escala na tela de Inclusão e nunca exclui nada.'}
          </DialogDescription>
        </DialogHeader>
        {soConsulta ? (
          <ListaDoHistorico historico={historico.data} erro={historico.error} somenteLeitura ensaio={ensaio} aoMudarEnsaio={setEnsaio} />
        ) : (
          <Tabs defaultValue="exportar">
            <TabsList>
              <TabsTrigger value="exportar">Exportar</TabsTrigger>
              <TabsTrigger value="historico">Histórico{historico.data?.length ? ` (${historico.data.length})` : ''}</TabsTrigger>
            </TabsList>
            <TabsContent value="exportar">
              <Exportar escalaId={escalaId} unidadeId={unidadeId} mes={mes} jaExportou={historico.data ? historico.data.length > 0 : null} ensaio={ensaio} aoMudarEnsaio={setEnsaio} />
            </TabsContent>
            <TabsContent value="historico">
              <ListaDoHistorico historico={historico.data} erro={historico.error} ensaio={ensaio} aoMudarEnsaio={setEnsaio} />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Exportar({ escalaId, unidadeId, mes, jaExportou, ensaio, aoMudarEnsaio }: { escalaId: string; unidadeId: string; mes: string; jaExportou: boolean | null; ensaio: boolean; aoMudarEnsaio: (v: boolean) => void }) {
  const queryClient = useQueryClient();
  const [escolhido, setEscolhido] = useState<TipoDeExportacaoDoEse | null>(null);
  const [resultado, setResultado] = useState<ExportacaoDoEse | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();
  // sem escolha da pessoa: a diferença quando o ESE já recebeu a escala, a completa na primeira vez
  const tipo: TipoDeExportacaoDoEse | null = escolhido ?? (jaExportou === null ? null : jaExportou ? 'diferenca' : 'completa');
  const conferencia = useQuery({ ...consultaConferenciaDoEse(escalaId, unidadeId, mes, tipo ?? 'completa'), enabled: tipo !== null && resultado === null });

  const gerar = travar(async () => {
    if (!tipo) return;
    setErro(null);
    try {
      setResultado(await gerarExportacaoDoEse(queryClient, escalaId, unidadeId, mes, { tipo, ensaio }));
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  if (resultado) return <ScriptGerado resultado={resultado} ensaio={ensaio} aoVoltar={() => setResultado(null)} />;
  const c = conferencia.data;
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
      <label className="flex items-start gap-2 text-sm">
        <Checkbox checked={ensaio} onChange={(e) => aoMudarEnsaio(e.target.checked)} className="mt-0.5" />
        <span>
          <span className="font-medium">Modo ensaio</span>
          <span className="block text-apoio text-apagado">Preenche o primeiro bloco e para antes de gravar. Nada é gravado no ESE, nem nesta lista de exportações.</span>
        </span>
      </label>

      {conferencia.isPending && tipo !== null && <Espera className="py-2" />}
      {conferencia.error && <p role="alert" className="text-sm text-alerta">{mensagemDe(conferencia.error)}</p>}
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
        {c.tipo === 'completa' ? `Vão ao ESE: ${plural(c.incluir, 'militar', 'militares')} em ${plural(c.blocos, 'bloco', 'blocos')}` : `Incluir: ${c.incluir} · Tirar à mão: ${c.tirar}`}
      </p>
      {c.tipo === 'diferenca' && c.incluir > 0 && <p className="-mt-2 text-apoio text-apagado">Os {plural(c.incluir, 'militar', 'militares')} a incluir ficam em {plural(c.blocos, 'bloco', 'blocos')}. A diferença supõe que o que a exportação anterior mandou tirar já foi tirado à mão no ESE.</p>}
      {c.anterior && (
        <p className="text-apagado">
          Última exportação: {quando(c.anterior.em)}{c.anterior.por ? `, por ${c.anterior.por}` : ''} ({NOME_DO_TIPO[c.anterior.tipo].toLowerCase()}). Se o script dela parou no meio, copie o mesmo script no Histórico: gerar de novo não lança o que faltou.
        </p>
      )}
      {c.avisoDaCompleta && <p role="status" className="rounded-md bg-pendencia-fundo px-3 py-2 text-pendencia">{c.avisoDaCompleta}</p>}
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
                <span>{f.nome}: {f.campo}</span>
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
function ScriptGerado({ resultado, ensaio, aoVoltar }: { resultado: ExportacaoDoEse; ensaio: boolean; aoVoltar: () => void }) {
  const script = resultado.script;
  const area = useRef<HTMLTextAreaElement>(null);
  const copiar = useCopiarScript(area);
  return (
    <div className="grid gap-4 pt-2">
      <p className="text-sm">
        {resultado.gravada ? `Exportação ${NOME_DO_TIPO[resultado.tipo].toLowerCase()} gravada: ${plural(resultado.incluir.length, 'militar', 'militares')} a incluir.` : `Ensaio: ${plural(resultado.incluir.length, 'militar', 'militares')} no script. Nada foi gravado.`}
      </p>
      <ol className="grid list-decimal gap-0.5 pl-5 text-sm">
        <li>Abra a tela de Inclusão do ESE, já com a sua conta.</li>
        <li>Aperte F12 e abra a aba Console.</li>
        <li>Na primeira vez, digite “permitir colar” e aperte Enter.</li>
        <li>Cole o script e aperte Enter.</li>
      </ol>
      <div className="grid gap-1.5">
        <label htmlFor="ese-script" className="text-sm font-medium">Script</label>
        <textarea ref={area} id="ese-script" readOnly value={script} rows={6} onFocus={(e) => e.currentTarget.select()} className="w-full rounded-controle border border-encaixe bg-superficie p-2 font-mono text-apoio" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={() => void copiar(script)}>Copiar o script</Button>
        {!resultado.gravada && ensaio && <p className="text-apoio text-apagado">Depois do ensaio, desligue o modo ensaio e gere de novo para lançar.</p>}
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

/** O histórico das exportações do mês. Quem altera a escala copia o script de novo (com ou sem o ensaio); quem só consulta só lê. */
function ListaDoHistorico({ historico, erro, somenteLeitura = false, ensaio, aoMudarEnsaio }: { historico: ItemDoHistoricoDoEse[] | undefined; erro: unknown; somenteLeitura?: boolean; ensaio: boolean; aoMudarEnsaio: (v: boolean) => void }) {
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
      script = (await lerExportacaoDoEse(id, ensaio)).script;
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
      setCopiando(null);
      return;
    }
    try {
      await navigator.clipboard.writeText(script);
      avisar({ texto: ensaio ? 'Script copiado, com o modo ensaio ligado.' : 'Script copiado, sem o modo ensaio.' });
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
      {!somenteLeitura && (
        <label className="mb-2 flex items-center gap-2 text-sm">
          <Checkbox checked={ensaio} onChange={(e) => aoMudarEnsaio(e.target.checked)} />
          Copiar com o modo ensaio ligado
        </label>
      )}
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
              <td className="px-2 py-1.5">{NOME_DO_TIPO[h.tipo]}</td>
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
