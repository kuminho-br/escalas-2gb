import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AVISO_PERIODO_CRUZADO, EXTENSOES_DO_ARQUIVO, LIMITE_DO_ARQUIVO, MSG_ARQUIVO_GRANDE, MSG_ARQUIVO_TIPO, type Instrucao } from 'contratos';
import { CircleAlert, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { camposDe, foiCancelado, mensagemDe } from '@/api/cliente';
import { adicionarLink, alterarInstrucao, apagarInstrucao, consultaConfigDoAdjunto, consultaCronograma, criarInstrucao, enviarMaterial, escolherFuncaoDoAdjunto, tirarMaterial } from '@/api/instrucoes';
import { consultaFuncoes } from '@/api/guarnicoes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { ZeramentoDasFotos } from '@/componentes/instrucoes/ZeramentoDasFotos';
import { Campo } from '@/componentes/Campo';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { useTravadoPor } from '@/api/travas';
import { AreaTravada } from '@/componentes/AreaTravada';
import { AvisoDeTrava } from '@/componentes/AvisoDeTrava';
import { Button } from '@/componentes/ui/button';
import { EnvioDeArquivo } from '@/componentes/ui/envio-de-arquivo';
import { Input } from '@/componentes/ui/input';
import { Textarea } from '@/componentes/ui/textarea';
import { periodoCurto, somarDiasDe } from '@/lib/instrucoes';
import { hoje } from '@/lib/meses';
import { cn } from '@/lib/utils';

type Form = { titulo: string; inicio: string; fim: string; objetivo: string; quemMinistra: string };
const VAZIO: Form = { titulo: '', inicio: '', fim: '', objetivo: '', quemMinistra: '' };
const deInstrucao = (i: Instrucao): Form => ({ titulo: i.titulo, inicio: i.inicio, fim: i.fim, objetivo: i.objetivo, quemMinistra: i.quemMinistra });
const extensaoDe = (nome: string) => nome.toLowerCase().split('.').at(-1) ?? '';

/**
 * O cronograma (6.88, para a gestão da unidade): uma lista por período à esquerda e o formulário ao lado (no celular, em tela cheia com a volta). "Nova instrução", o material com "Enviar arquivo" ou "Adicionar link"
 * e o aviso, sem impedir de salvar, quando o período cruza com outra instrução da unidade. No alto, a "Função do adjunto de dia" da unidade (herdada da de cima).
 */
export function CronogramaDaUnidade({ unidadeId, sigla }: { unidadeId: string; sigla: string }) {
  // travado por uma unidade de cima (6.98.2): o cronograma só se lê
  const travado = useTravadoPor(unidadeId, 'cronograma') !== null;
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const dia = hoje();
  const lista = useQuery(consultaCronograma(unidadeId, somarDiasDe(dia, -90), somarDiasDe(dia, 365)));
  const [selecionada, setSelecionada] = useState<string | 'nova' | null>(null);
  const [f, setF] = useState<Form>(VAZIO);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const instrucoes = lista.data ?? [];
  // a instrução que acabou de ser gravada: até a lista ler de novo, ela vale (senão a tela voltaria a "Nova instrução" e um segundo Salvar criaria outra)
  const [recemGravada, setRecemGravada] = useState<Instrucao | null>(null);
  const atual = selecionada && selecionada !== 'nova' ? (instrucoes.find((i) => i.id === selecionada) ?? (recemGravada?.id === selecionada ? recemGravada : undefined)) : undefined;
  // o formulário vem preenchido com a instrução escolhida (e vazio na nova)
  useEffect(() => {
    setF(selecionada === 'nova' || !atual ? VAZIO : deInstrucao(atual));
    setCampos({});
    setErro(null);
    // só quando a escolha muda: gravar uma instrução relê a lista, e isso não pode apagar o que a pessoa digita
  }, [selecionada, atual?.id]);

  // o aviso ao vivo: o período do formulário cruza com outra instrução da unidade (a mesma não conta)
  const cruza = f.inicio !== '' && f.fim !== '' && f.fim >= f.inicio && instrucoes.some((i) => i.id !== atual?.id && i.inicio <= f.fim && i.fim >= f.inicio);
  const mudar = (k: keyof Form, v: string) => setF((antes) => ({ ...antes, [k]: v }));

  const salvar = travar(async () => {
    setCampos({});
    setErro(null);
    try {
      const gravada = atual ? await alterarInstrucao(queryClient, atual.id, f) : await criarInstrucao(queryClient, unidadeId, f);
      avisar({ texto: atual ? 'Instrução salva.' : 'Instrução criada. Agora dá para juntar o material.' });
      setRecemGravada(gravada);
      setSelecionada(gravada.id);
    } catch (e) {
      if (foiCancelado(e)) return;
      setCampos(camposDe(e));
      setErro(Object.keys(camposDe(e)).length ? null : mensagemDe(e));
    }
  });
  const apagar = travar(async () => {
    if (!atual) return;
    try {
      await apagarInstrucao(queryClient, atual.id);
      setSelecionada(null);
      avisar({ texto: 'Instrução apagada.' });
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });

  return (
    <div className="grid gap-4">
      <AvisoDeTrava assunto="cronograma" unidadeId={unidadeId} />
      <AreaTravada assunto="cronograma" unidadeId={unidadeId}><FuncaoDoAdjunto unidadeId={unidadeId} /></AreaTravada>
      <ZeramentoDasFotos unidadeId={unidadeId} sigla={sigla} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section aria-labelledby="cron-lista" className={cn('grid gap-3', selecionada !== null && 'max-lg:hidden')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="cron-lista" className="font-cond text-bloco font-semibold">Cronograma da {sigla}</h2>
            {!travado && <Button type="button" onClick={() => setSelecionada('nova')}><Plus aria-hidden />Nova instrução</Button>}
          </div>
          {lista.isPending && <Espera />}
          {lista.error && <p role="alert" className="text-alerta">{mensagemDe(lista.error)}</p>}
          {lista.data && instrucoes.length === 0 && <p className="text-apagado">Nenhuma instrução cadastrada ainda.</p>}
          <ul className="grid gap-2">
            {instrucoes.map((i) => (
              <li key={i.id}>
                <button type="button" aria-current={selecionada === i.id ? 'true' : undefined} onClick={() => setSelecionada(i.id)}
                  className="flex min-h-14 w-full items-start gap-3 rounded-controle border border-linha bg-superficie px-3 py-2 text-left transition-colors hover:border-encaixe aria-[current=true]:border-vinho-texto aria-[current=true]:bg-passa">
                  <span className="w-24 shrink-0 font-cond text-corpo font-semibold">{periodoCurto(i.inicio, i.fim)}<small className="block font-sans text-apoio font-normal text-apagado">{i.fim < dia ? 'Passada' : i.inicio <= dia ? 'Vigente' : 'Próxima'}</small></span>
                  <span className="grid min-w-0">
                    <b className="font-cond text-nome font-semibold">{i.titulo}</b>
                    <small className="text-apoio text-apagado">Ministra: {i.quemMinistra} · {i.materiais.length} {i.materiais.length === 1 ? 'material' : 'materiais'}</small>
                    {i.avisos.length > 0 && <small className="flex items-center gap-1 text-apoio text-pendencia"><CircleAlert aria-hidden className="size-3.5" />{i.avisos[0]}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <AreaTravada assunto="cronograma" unidadeId={unidadeId}>
        {selecionada !== null && (
          <div className="grid gap-3 rounded-xl border border-linha bg-superficie p-4">
          <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void salvar(); }} aria-label={atual ? 'Editar instrução' : 'Nova instrução'} className="grid gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-cond text-bloco font-semibold">{atual ? 'Editar instrução' : 'Nova instrução'}</h2>
              <Button type="button" variant="discreto" className="max-sm:min-h-11" onClick={() => setSelecionada(null)}>‹ Cronograma da {sigla}</Button>
            </div>
            <Campo id="cron-tema" rotulo="Tema" erro={campos.titulo}><Input id="cron-tema" value={f.titulo} onChange={(e) => mudar('titulo', e.target.value)} maxLength={200} placeholder="Ex.: Salvamento aquático" /></Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo id="cron-inicio" rotulo="Começa em" erro={campos.inicio}><Input id="cron-inicio" type="date" value={f.inicio} onChange={(e) => mudar('inicio', e.target.value)} /></Campo>
              <Campo id="cron-fim" rotulo="Termina em" erro={campos.fim}><Input id="cron-fim" type="date" value={f.fim} onChange={(e) => mudar('fim', e.target.value)} /></Campo>
            </div>
            {(cruza || atual?.avisos.length) ? (
              <p role="status" className="flex items-start gap-2 rounded-controle bg-pendencia-fundo px-3 py-2 text-sm text-pendencia"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{AVISO_PERIODO_CRUZADO} Dá para salvar assim.</p>
            ) : null}
            <Campo id="cron-objetivo" rotulo="Objetivo" erro={campos.objetivo}><Textarea id="cron-objetivo" rows={3} value={f.objetivo} onChange={(e) => mudar('objetivo', e.target.value)} maxLength={1000} placeholder="O que o militar deve saber ou saber fazer ao fim da semana." /></Campo>
            <Campo id="cron-quem" rotulo="Quem ministra" erro={campos.quemMinistra}><Input id="cron-quem" value={f.quemMinistra} onChange={(e) => mudar('quemMinistra', e.target.value)} maxLength={200} placeholder="Texto livre: um militar, o adjunto de dia, um técnico…" /></Campo>
            {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className="max-sm:min-h-11" disabled={salvando}>Salvar</Button>
              <Button type="button" variant="discreto" className="max-sm:min-h-11" onClick={() => setSelecionada(null)}>{atual ? 'Fechar' : 'Cancelar'}</Button>
              {atual && <Button type="button" variant="perigoso" className="max-sm:min-h-11 sm:ml-auto" disabled={salvando} onClick={() => void apagar()}>Apagar a instrução</Button>}
            </div>
          </form>
            {atual ? <MaterialDaInstrucaoNoForm key={atual.id} instrucao={atual} /> : <p className="text-apoio text-apagado">Salve a instrução para juntar o material (arquivo ou link).</p>}
          </div>
        )}
        </AreaTravada>
      </div>
    </div>
  );
}

/** "Função do adjunto de dia": escolhida entre as funções das guarnições da unidade; sem escolha, vale a da unidade de cima. */
function FuncaoDoAdjunto({ unidadeId }: { unidadeId: string }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const funcoes = useQuery(consultaFuncoes(unidadeId));
  const config = useQuery(consultaConfigDoAdjunto(unidadeId));
  const escolher = async (id: string) => {
    try {
      await escolherFuncaoDoAdjunto(queryClient, unidadeId, id || null);
      avisar({ texto: 'Função do adjunto de dia salva.' });
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  };
  const c = config.data;
  return (
    <div className="grid max-w-xl gap-1.5 rounded-xl border border-linha bg-superficie p-4">
      <label htmlFor="funcao-adjunto" className="text-corpo font-medium">Função do adjunto de dia</label>
      <Selecao id="funcao-adjunto" value={c?.propria ?? ''} disabled={!c || !funcoes.data} onChange={(e) => void escolher(e.target.value)}>
        <option value="">{c?.daUnidade && !c.propria ? `Usar a de cima (${c.daUnidade.sigla})` : 'Nenhuma escolhida'}</option>
        {(funcoes.data ?? []).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
      </Selecao>
      <p className="text-apoio text-apagado">
        O escalado nessa função vem pré-marcado como adjunto no registro do dia.
        {c && !c.propria && c.daUnidade && c.funcaoAdjuntoId ? ` Hoje vale a escolhida em ${c.daUnidade.sigla}.` : ''}
      </p>
    </div>
  );
}

/** O material de uma instrução já salva: a lista (com "Tirar"), "Enviar arquivo" e "Adicionar link". */
function MaterialDaInstrucaoNoForm({ instrucao }: { instrucao: Instrucao }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const [modo, setModo] = useState<'arquivo' | 'link'>('arquivo');
  const [titulo, setTitulo] = useState('');
  const [link, setLink] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const escolherArquivo = (a: File | null) => {
    setErro(null);
    setArquivo(a);
    // a conferência antes de enviar: o tamanho e o tipo (a API confere de novo)
    if (a && a.size > LIMITE_DO_ARQUIVO) setErro(MSG_ARQUIVO_GRANDE);
    else if (a && !(EXTENSOES_DO_ARQUIVO as readonly string[]).includes(extensaoDe(a.name))) setErro(MSG_ARQUIVO_TIPO);
  };
  const juntar = travar(async () => {
    setErro(null);
    try {
      if (modo === 'arquivo') {
        if (!arquivo || erro) return;
        await enviarMaterial(queryClient, instrucao.id, titulo.trim(), arquivo);
      } else {
        await adicionarLink(queryClient, instrucao.id, { titulo: titulo.trim(), link: link.trim() });
      }
      setTitulo('');
      setLink('');
      setArquivo(null);
      avisar({ texto: 'Material juntado.' });
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });
  const tirar = travar(async (id: string) => {
    try {
      await tirarMaterial(queryClient, id);
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });
  return (
    <fieldset className="grid gap-3 border-t border-linha pt-3">
      <legend className="mb-1 font-cond text-nome font-semibold">Material</legend>
      {instrucao.materiais.length === 0 && <p className="text-corpo text-apagado">Nenhum material ainda.</p>}
      <ul className="grid gap-2">
        {instrucao.materiais.map((m) => (
          <li key={m.id} className="flex items-center gap-2 rounded-controle border border-linha px-3 py-1.5">
            <span className="min-w-0 flex-1 text-corpo"><b className="font-semibold">{m.titulo}</b> <small className="text-apagado">{m.link ? 'Link' : m.arquivo ? `Arquivo: ${m.arquivo.nome}` : 'Arquivo removido'}</small></span>
            <Button type="button" variant="discreto" size="icon-sm" className="max-sm:size-11" aria-label={`Tirar o material ${m.titulo}`} disabled={salvando} onClick={() => void tirar(m.id)}><Trash2 aria-hidden /></Button>
          </li>
        ))}
      </ul>
      <div role="group" aria-label="Como juntar" className="inline-flex w-fit overflow-hidden rounded-controle border border-encaixe">
        {(['arquivo', 'link'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={modo === m} onClick={() => { setModo(m); setErro(null); }} className="h-9 bg-superficie px-3 text-corpo font-medium aria-pressed:bg-tinta aria-pressed:text-superficie max-sm:h-11">{m === 'arquivo' ? 'Enviar arquivo' : 'Adicionar link'}</button>
        ))}
      </div>
      <Campo id="mat-titulo" rotulo="Título do material"><Input id="mat-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} /></Campo>
      {modo === 'arquivo' ? (
        <EnvioDeArquivo id="mat-arquivo" rotulo="Arquivo (até 4 MB)" accept=".pdf,.docx,.xlsx,.pptx,.jpg,.jpeg,.png" arquivo={arquivo} aoEscolher={escolherArquivo} />
      ) : (
        <Campo id="mat-link" rotulo="Link"><Input id="mat-link" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" /></Campo>
      )}
      {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
      <div><Button type="button" variant="secundario" className="max-sm:min-h-11" disabled={salvando || !titulo.trim() || (modo === 'arquivo' ? !arquivo || !!erro : !link.trim())} onClick={() => void juntar()}>Juntar o material</Button></div>
    </fieldset>
  );
}
