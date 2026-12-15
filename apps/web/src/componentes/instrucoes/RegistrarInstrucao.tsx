import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { motivoDoAfastamento, MSG_SEM_FOTO, type SaiuPorAfastamento } from 'contratos';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaAplicacao, enviarRegistro } from '@/api/instrucoes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { FotosDoRegistro, useFotosNovas } from '@/componentes/instrucoes/Fotos';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Textarea } from '@/componentes/ui/textarea';
import { SetaDeSaida } from '@/componentes/visualizacao/IconesDaLinhaQueSaiu';
import { diaEMes, periodoCurto } from '@/lib/instrucoes';
import { hoje } from '@/lib/meses';
import { cn } from '@/lib/utils';

type Fora = Record<string, { fora: boolean; motivo: string }>;

/**
 * Quem saiu da função por afastamento (6.181, mockup `.vz-af-saiu`): no fim da lista de presença, num quadro tracejado, sem caixa de marcar e fora das contas. Em cima, "(vago)", a guarnição e a função
 * (só quando há as duas: sem posto, o quadro mostra só a linha de quem saiu); embaixo, a seta vermelha e "saiu <posto> <nome> (<tipo>)", com o nome riscado em vinho. O nome acessível diz o que a vista diz.
 */
function QuemSaiu({ s }: { s: SaiuPorAfastamento }) {
  const vaga = s.guarnicao && s.funcao ? { guarnicao: s.guarnicao, funcao: s.funcao } : null;
  const rotulo = vaga ? `${vaga.funcao} de ${vaga.guarnicao} vago: saiu ${s.posto} ${s.nomeGuerra}, ${s.afastamento}` : `Saiu ${s.posto} ${s.nomeGuerra}, ${s.afastamento}`;
  return (
    <li aria-label={rotulo} className="grid gap-0.5 rounded-controle border border-dashed border-encaixe bg-passa px-2.5 pt-1.5 pb-2">
      {vaga && (
        <span className="flex flex-wrap items-baseline gap-x-1.5 text-apoio font-medium text-pendencia">
          <i className="font-semibold italic">(vago)</i>
          <span>{vaga.guarnicao} · {vaga.funcao}</span>
        </span>
      )}
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-apoio text-apagado">
        <SetaDeSaida />
        <span>
          saiu {s.posto} <b className="font-cond text-corpo leading-[18px] font-semibold line-through decoration-vinho-texto decoration-[1.5px]">{s.nomeGuerra}</b> <span>{motivoDoAfastamento(s.afastamento)}</span>
        </span>
      </span>
    </li>
  );
}

/**
 * "Registrar a instrução de hoje" (6.88): tudo numa tela só. Em cima, a instrução da semana, o horário, quem ministrou e o adjunto de dia (pré-marcado com o escalado, e dá para trocar por outro militar de serviço no dia).
 * Embaixo, quem estava de serviço no horário, pela escala do dia: todos começam marcados, e desmarcar abre o motivo. Mudar o horário recarrega a lista, e quem já foi desmarcado e continua nela fica desmarcado.
 * O registro pode ser corrigido até o fim do dia de serviço (das 8h às 8h) e só é enviado com pelo menos uma foto (6.204).
 */
export function RegistrarInstrucao({ unidadeId, data }: { unidadeId: string; data: string }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const [horario, setHorario] = useState('');
  const [quem, setQuem] = useState('');
  const [adjunto, setAdjunto] = useState('');
  const [observacao, setObservacao] = useState('');
  const [fora, setFora] = useState<Fora>({});
  // a instrução escolhida no seletor (quando há mais de uma vigente); sem escolha, a primeira que a API devolve
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [corrigindo, setCorrigindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [carregado, setCarregado] = useState(false);
  const fotos = useFotosNovas();
  const dados = useQuery({ ...consultaAplicacao(unidadeId, data, horario, escolhida ?? ''), placeholderData: keepPreviousData });
  const d = dados.data;

  // ao abrir: o registro que já foi enviado (horário, quem ministrou, adjunto, observação, desmarcados) ou, sem ele, o adjunto escalado
  useEffect(() => {
    // com a lista antiga ainda na tela (a nova está chegando), nada é preenchido
    if (!d || carregado || dados.isPlaceholderData) return;
    setCarregado(true);
    if (d.registro) {
      setHorario(d.registro.horario);
      setQuem(d.registro.quemMinistrou);
      // o adjunto guardado que saiu por afastamento não está nas opções: o campo fica em "Escolha o adjunto", e a frase abaixo pede outro
      setAdjunto(d.adjuntoQueSaiu ? '' : (d.registro.adjuntoId ?? ''));
      setObservacao(d.registro.observacao ?? '');
      setFora(Object.fromEntries(d.lista.filter((x) => !x.presente).map((x) => [x.militarId, { fora: true, motivo: x.motivo ?? '' }])));
    } else {
      setAdjunto(d.adjuntoEscalado?.militarId ?? '');
    }
  }, [d, carregado, dados.isPlaceholderData]);

  if (dados.isPending) return <Espera />;
  if (dados.error || !d) return <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>;
  const instrucao = d.instrucoes.find((i) => i.id === (escolhida ?? d.instrucaoId));
  if (!instrucao) return <p className="max-w-xl text-apagado">Não há instrução vigente nesta unidade hoje.</p>;

  const estaFora = (id: string) => fora[id]?.fora ?? false;
  const ausentes = d.lista.filter((x) => estaFora(x.militarId)).length;
  const presentes = d.lista.length - ausentes;
  // o adjunto guardado no registro saiu por afastamento: a frase fica até escolherem outro
  const fraseDoAdjunto = d.adjuntoQueSaiu && !adjunto ? `O adjunto do registro, ${d.adjuntoQueSaiu.posto} ${d.adjuntoQueSaiu.nomeGuerra}, saiu por afastamento. Escolha outro.` : null;
  const adjuntos = [...(d.adjuntoEscalado && !d.deServicoNoDia.some((p) => p.militarId === d.adjuntoEscalado!.militarId) ? [d.adjuntoEscalado] : []), ...d.deServicoNoDia];

  // a foto apagada continua contando: o registro que já teve foto pode ser corrigido sem outra
  const guardadas = d.registro?.fotos ?? [];
  const semFoto = guardadas.length === 0 && fotos.novas.length === 0;

  const enviar = travar(async () => {
    setErro(null);
    try {
      const ids = await fotos.subir(unidadeId, data);
      await enviarRegistro(queryClient, unidadeId, {
        instrucaoId: instrucao.id, data, horario, quemMinistrou: quem.trim(), adjuntoId: adjunto || null, observacao: observacao.trim() || undefined,
        participacao: d.lista.map((x) => ({ militarId: x.militarId, presente: !estaFora(x.militarId), ...(estaFora(x.militarId) && fora[x.militarId]?.motivo.trim() ? { motivo: fora[x.militarId]!.motivo.trim() } : {}) })),
        fotos: ids,
      });
      fotos.limpar();
      setCorrigindo(false);
      avisar({ texto: 'Registro enviado.' });
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });

  // o registro já enviado: o resumo, e "Corrigir o registro" enquanto vale (até o fim do dia; o gestor sempre)
  if (d.registro && !corrigindo) {
    const ausentesGuardados = d.lista.filter((x) => !x.presente).length;
    return (
      <div role="status" className="flex max-w-3xl flex-wrap items-start gap-3 rounded-xl border border-linha bg-superficie p-4">
        <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-tinta" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Registro enviado{d.registro.registradaPor ? ` por ${d.registro.registradaPor}` : ''}.</p>
          <p className="text-corpo text-apagado">
            Instrução às {d.registro.horario}, ministrada por {d.registro.quemMinistrou || 'não informado'}. {d.lista.length - ausentesGuardados} presentes e {ausentesGuardados} {ausentesGuardados === 1 ? 'ausente' : 'ausentes'}.
          </p>
        </div>
        {d.podeCorrigir ? <Button type="button" variant="secundario" className="max-sm:min-h-11" onClick={() => setCorrigindo(true)}>Corrigir o registro</Button> : <p className="basis-full text-apoio text-apagado">O registro só pode ser corrigido até o fim do dia.</p>}
        {guardadas.length > 0 && <div className="basis-full"><FotosDoRegistro unidadeId={unidadeId} guardadas={guardadas} podeApagar={d.podeApagarFoto} /></div>}
      </div>
    );
  }

  return (
    <div className="grid max-w-3xl gap-4">
      <section aria-label="A instrução da semana" className="grid gap-3 rounded-xl border border-linha bg-superficie p-4">
        <div className="flex flex-wrap items-center gap-2 text-corpo text-apagado">
          <span className="rounded-controle bg-passa px-2 py-0.5 text-apoio font-medium text-tinta">Instrução da semana</span>
          <span>{periodoCurto(instrucao.inicio, instrucao.fim)}</span>
          {/* de madrugada a tela é a do serviço que começou ontem (6.204) */}
          {data < hoje() && <span className="basis-full text-apoio text-pendencia">Serviço de {diaEMes(data)}, que vai até as 8h.</span>}
        </div>
        {d.instrucoes.length > 1 ? (
          <div className="grid gap-1.5">
            <Label htmlFor="registro-qual">Instrução</Label>
            <Selecao id="registro-qual" value={instrucao.id} onChange={(e) => { setEscolhida(e.target.value); setCarregado(false); setFora({}); setQuem(''); setObservacao(''); setCorrigindo(false); fotos.limpar(); }}>
              {d.instrucoes.map((i) => <option key={i.id} value={i.id}>{i.titulo}</option>)}
            </Selecao>
          </div>
        ) : (
          <h2 id="registro-instrucao" className="font-cond text-bloco leading-tight font-semibold">{instrucao.titulo}</h2>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="registro-horario">Horário da instrução</Label>
            <Input id="registro-horario" type="time" value={horario} onChange={(e) => setHorario(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="registro-quem">Quem ministrou</Label>
            <Input id="registro-quem" value={quem} onChange={(e) => setQuem(e.target.value)} maxLength={200} placeholder="Ex.: o adjunto de dia, o mais antigo do dia, um técnico" />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="registro-adjunto">Adjunto de dia</Label>
            <Selecao id="registro-adjunto" value={adjunto} aria-describedby={fraseDoAdjunto ? 'registro-adjunto-saiu' : undefined} onChange={(e) => setAdjunto(e.target.value)}>
              <option value="">Escolha o adjunto</option>
              {adjuntos.map((p) => <option key={p.militarId} value={p.militarId}>{p.nome}</option>)}
            </Selecao>
            {fraseDoAdjunto && <p id="registro-adjunto-saiu" className="text-apoio text-pendencia">{fraseDoAdjunto}</p>}
          </div>
        </div>
      </section>

      <section aria-labelledby="registro-presenca" className="grid gap-2 rounded-xl border border-linha bg-superficie p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="registro-presenca" className="font-cond text-nome font-semibold">De serviço às {horario || '—'}{d.diaDoHorario && horario < '08:00' ? ` de ${diaEMes(d.diaDoHorario)}` : ''} <small className="font-sans text-apoio font-normal text-apagado">{d.lista.length} militares, pela escala do dia</small></h3>
          <span className="text-corpo"><b>{presentes}</b> presentes · <b>{ausentes}</b> {ausentes === 1 ? 'ausente' : 'ausentes'}</span>
        </div>
        {d.lista.length === 0 && <p className="text-corpo text-apagado">{horario ? 'Ninguém estava de serviço neste horário.' : 'Escreva o horário da instrução para ver quem estava de serviço.'}</p>}
        {d.lista.length > 0 && <p className="text-apoio text-apagado">Todos começam marcados. Desmarque quem não participou.</p>}
        {(d.lista.length > 0 || d.sairamPorAfastamento.length > 0) && (
          <>
            <ul aria-label="Quem estava de serviço" className="grid gap-1">
              {d.lista.map((x) => (
                <li key={x.militarId} className={cn('grid gap-1.5 rounded-controle px-2 py-1.5', estaFora(x.militarId) && 'bg-pendencia-fundo/50')}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 md:min-h-9">
                    <Checkbox checked={!estaFora(x.militarId)} onChange={(e) => setFora((antes) => ({ ...antes, [x.militarId]: { fora: !e.target.checked, motivo: antes[x.militarId]?.motivo ?? '' } }))} />
                    <span className="grid"><b className="font-cond text-nome font-semibold">{x.nome}</b>{x.servico && <small className="text-apoio text-apagado">{x.servico}</small>}</span>
                  </label>
                  {estaFora(x.militarId) && (
                    <Input aria-label={`Motivo da ausência de ${x.nome}`} placeholder="Motivo (opcional)" value={fora[x.militarId]?.motivo ?? ''} maxLength={300} onChange={(e) => setFora((antes) => ({ ...antes, [x.militarId]: { fora: true, motivo: e.target.value } }))} />
                  )}
                </li>
              ))}
              {d.sairamPorAfastamento.map((s) => <QuemSaiu key={s.militarId} s={s} />)}
            </ul>
          </>
        )}
      </section>

      <div className="grid gap-3 rounded-xl border border-linha bg-superficie p-4">
        <div className="grid gap-1.5">
          <Label htmlFor="registro-obs">Observação (opcional)</Label>
          <Textarea id="registro-obs" value={observacao} onChange={(e) => setObservacao(e.target.value)} rows={2} maxLength={500} placeholder="Ex.: a instrução foi no pátio, por causa da chuva." />
        </div>
        <FotosDoRegistro unidadeId={unidadeId} guardadas={guardadas} podeApagar={d.podeApagarFoto} novas={fotos} />
        {semFoto && <p id="registro-sem-foto" className="text-apoio text-pendencia">{MSG_SEM_FOTO}</p>}
        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* fora da gestão, só no próprio dia (6.117): a API é quem diz */}
          <p className="text-apoio text-apagado">{d.podeCorrigir ? 'Você pode corrigir o registro até o fim do dia.' : 'Fora da gestão, a instrução só é registrada no próprio dia.'}</p>
          <Button type="button" className="max-sm:min-h-11 max-sm:w-full" disabled={salvando || !d.podeCorrigir || !horario || d.lista.length === 0 || semFoto || fotos.preparando || dados.isPlaceholderData} aria-describedby={semFoto ? 'registro-sem-foto' : undefined} onClick={() => void enviar()}>{fotos.preparando ? 'Preparando as fotos…' : 'Enviar o registro'}</Button>
        </div>
      </div>
    </div>
  );
}
