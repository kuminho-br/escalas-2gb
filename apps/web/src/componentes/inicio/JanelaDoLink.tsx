import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CORES_DAS_INICIAIS, EnderecoDoLink, GALERIA, MSG_ESCOLHA_UM_PNG, MSG_PRECISA_SER_PNG, NomeDoLink, iniciaisDoNome, recusaDasMedidas, recusaDoPeso, type CorDasIniciais, type IconeDaGaleria, type IconeDoLinkUtil, type LinkDaUnidade, type LinkUtil, type MudarLinkDaUnidade, type NovoLink, type NovoLinkDaUnidade, type UnidadeParaLink } from 'contratos';
import { Plus } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { criarLinkDaUnidade, mudarLinkDaUnidade } from '@/api/links-da-unidade';
import { criarLink } from '@/api/links-uteis';
import { Campo } from '@/componentes/Campo';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { cn } from '@/lib/utils';
import { DESENHO_DA_GALERIA, IconeDoLink } from './IconeDoLink';

type Modo = IconeDoLinkUtil['tipo'];
const MODOS: { modo: Modo; rotulo: string }[] = [
  { modo: 'galeria', rotulo: 'Da galeria' },
  { modo: 'iniciais', rotulo: 'Iniciais' },
  { modo: 'imagem', rotulo: 'Enviar imagem' },
];
/** O nome de cada cor, na ordem do contrato: é o que a leitura de tela ouve. */
const NOMES_DAS_CORES = ['Vinho', 'Azul', 'Verde', 'Roxo', 'Âmbar', 'Grafite'];

/** O que a conferência do arquivo escolhido achou: o PNG que serve (com a prévia), ou a frase do que corrigir. */
type Conferido = { arquivo: File; src: string } | { recusa: string } | null;

/** Confere o PNG antes de enviar: o tipo, o peso e as medidas (abrindo a imagem no navegador). O servidor confere de novo. */
async function conferirPng(arquivo: File): Promise<Conferido> {
  if (arquivo.type !== 'image/png') return { recusa: MSG_PRECISA_SER_PNG };
  const peso = recusaDoPeso(arquivo.size);
  if (peso) return { recusa: peso };
  const src = await new Promise<string | null>((resolver) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(typeof leitor.result === 'string' ? leitor.result : null);
    leitor.onerror = () => resolver(null);
    leitor.readAsDataURL(arquivo);
  });
  const medidas = src && (await new Promise<{ largura: number; altura: number } | null>((resolver) => {
    const imagem = new Image();
    imagem.onload = () => resolver({ largura: imagem.naturalWidth, altura: imagem.naturalHeight });
    imagem.onerror = () => resolver(null);
    imagem.src = src;
  }));
  if (!src || !medidas) return { recusa: MSG_PRECISA_SER_PNG };
  const fora = recusaDasMedidas(medidas.largura, medidas.altura);
  return fora ? { recusa: fora } : { arquivo, src };
}

/**
 * A janela "Novo link" (6.102.3; 6.128: também o "Novo link da unidade", com a escolha da unidade entre as do alcance, e o "Editar link da unidade", já preenchido e com a unidade travada): o nome, o endereço e o ícone (um da galeria, as iniciais do nome sobre uma cor, ou um PNG), com a prévia ao lado do título. A recusa da API fica na janela, no campo
 * certo quando ela diz qual. Ao concluir, quem abriu recebe o link novo.
 */
export function JanelaDoLink({ aoFechar, aoAdicionar, unidade }: { aoFechar: () => void; aoAdicionar?: (link: LinkUtil) => void; unidade?: { unidades: UnidadeParaLink[]; link?: LinkDaUnidade } }) {
  const queryClient = useQueryClient();
  const todas = useQuery({ ...consultaUnidadesDaBusca, enabled: Boolean(unidade) });
  const editando = unidade?.link;
  const ids = useId();
  // de onde a janela foi aberta: o foco volta para lá ao fechar
  const [origem] = useState(() => document.activeElement as HTMLElement | null);
  const [nome, setNome] = useState(editando?.nome ?? '');
  const [endereco, setEndereco] = useState(editando?.endereco ?? '');
  const [modo, setModo] = useState<Modo>(editando?.icone.tipo ?? 'galeria');
  const [galeria, setGaleria] = useState<IconeDaGaleria>(editando?.icone.tipo === 'galeria' ? editando.icone.galeria : GALERIA[0]);
  const [cor, setCor] = useState<CorDasIniciais>(editando?.icone.tipo === 'iniciais' ? (editando.icone.cor as CorDasIniciais) : CORES_DAS_INICIAIS[0]);
  const [unidadeId, setUnidadeId] = useState(editando?.unidadeId ?? (unidade?.unidades.length === 1 ? unidade.unidades[0]!.unidadeId : ''));
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [conferido, setConferido] = useState<Conferido>(null);
  const conferencia = useRef<Promise<Conferido>>(Promise.resolve(null));
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  // trava o segundo envio antes mesmo de a tela redesenhar o botão ocupado
  const enviando = useRef(false);

  function escolher(f: File | undefined) {
    if (!f) return;
    setArquivo(f.name);
    setConferido(null);
    setCampos(({ imagem: _, ...resto }) => resto);
    const minha = conferirPng(f);
    conferencia.current = minha;
    // escolher outro enquanto este era conferido: só o último vale
    void minha.then((r) => conferencia.current === minha && setConferido(r));
  }

  async function gravar(e: FormEvent) {
    e.preventDefault();
    if (enviando.current) return;
    enviando.current = true;
    try {
      setErro(null);
      const oNome = NomeDoLink.safeParse(nome);
      const oEndereco = EnderecoDoLink.safeParse(endereco);
      const png = modo === 'imagem' ? await conferencia.current : null;
      // editando um link de PNG sem escolher outro: o PNG que está lá fica
      const mantemOPng = Boolean(editando && modo === 'imagem' && editando.icone.tipo === 'imagem' && !arquivo);
      const recusados: Record<string, string> = {};
      if (unidade && !unidadeId) recusados.unidade = 'Escolha a unidade.';
      if (!oNome.success) recusados.nome = oNome.error.issues[0]!.message;
      if (!oEndereco.success) recusados.endereco = endereco.trim() ? oEndereco.error.issues[0]!.message : 'Informe o endereço.';
      if (modo === 'imagem' && !mantemOPng && (!png || 'recusa' in png)) recusados.imagem = png ? png.recusa : MSG_ESCOLHA_UM_PNG;
      setCampos(recusados);
      if (!oNome.success || !oEndereco.success || recusados.imagem || recusados.unidade) return;
      let dados: NovoLink | FormData;
      if (png && 'arquivo' in png) {
        dados = new FormData();
        if (unidade && !editando) dados.append('unidadeId', unidadeId);
        dados.append('nome', oNome.data);
        dados.append('endereco', oEndereco.data);
        dados.append('imagem', png.arquivo);
      } else {
        dados = { nome: oNome.data, endereco: oEndereco.data, icone: modo === 'iniciais' ? { tipo: 'iniciais', cor } : { tipo: 'galeria', galeria } };
      }
      setGravando(true);
      let novo: LinkUtil;
      if (!unidade) novo = await criarLink(queryClient, dados);
      else if (editando) novo = await mudarLinkDaUnidade(queryClient, editando.id, mantemOPng ? ({ nome: oNome.data, endereco: oEndereco.data } satisfies MudarLinkDaUnidade) : dados instanceof FormData ? dados : (dados satisfies MudarLinkDaUnidade));
      else novo = await criarLinkDaUnidade(queryClient, dados instanceof FormData ? dados : ({ unidadeId, ...dados } satisfies NovoLinkDaUnidade));
      aoAdicionar?.(novo);
      aoFechar();
    } catch (err) {
      const recusados = camposDe(err);
      const mensagem = mensagemDe(err);
      // a recusa do PNG vem como mensagem e no campo: dita uma vez, no campo
      setErro(Object.values(recusados).includes(mensagem) ? null : mensagem);
      setCampos(recusados);
    } finally {
      enviando.current = false;
      setGravando(false);
    }
  }

  const png = conferido && 'arquivo' in conferido ? conferido : null;
  const erroDaImagem = campos.imagem ?? (conferido && 'recusa' in conferido ? conferido.recusa : undefined);
  const doServidor = editando && modo === 'imagem' && editando.icone.tipo === 'imagem' && !arquivo ? `/api/links-da-unidade/${editando.id}/imagem${editando.versaoDaImagem ? `?v=${editando.versaoDaImagem}` : ''}` : null;
  const previa: IconeDoLinkUtil = modo === 'galeria' ? { tipo: 'galeria', galeria } : modo === 'iniciais' ? { tipo: 'iniciais', iniciais: nome.trim() ? iniciaisDoNome(nome) : '?', cor } : { tipo: 'imagem' };

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent
        aria-describedby={undefined}
        onCloseAutoFocus={(e) => { e.preventDefault(); origem?.focus(); }}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
      >
        <div className="flex items-center gap-3 pr-8">
          <span data-previa className="flex-none">
            <IconeDoLink link={{ id: 'previa', icone: previa }} src={png?.src ?? doServidor} />
          </span>
          <DialogTitle>{!unidade ? 'Novo link' : editando ? 'Editar link da unidade' : 'Novo link da unidade'}</DialogTitle>
        </div>
        <form noValidate onSubmit={(e) => void gravar(e)} className="grid gap-3">
          {unidade && (
            <Campo id={`${ids}-unidade`} rotulo="Unidade" erro={campos.unidade}>
              <EscolherUnidade
                id={`${ids}-unidade`}
                rotulo="Unidade"
                unidades={unidade.unidades.map((u) => ({ id: u.unidadeId, sigla: u.sigla, maeId: u.maeId, nome: u.nome }))}
                todas={todas.data}
                valor={unidadeId}
                aoEscolher={setUnidadeId}
                disabled={Boolean(editando)}
                textoDoValor={editando?.unidadeSigla}
              />
            </Campo>
          )}
          <Campo id={`${ids}-nome`} rotulo="Nome" erro={campos.nome}>
            <Input id={`${ids}-nome`} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} placeholder="Ex.: Diário Oficial" autoComplete="off" />
          </Campo>
          <Campo id={`${ids}-endereco`} rotulo="Endereço" erro={campos.endereco}>
            <Input id={`${ids}-endereco`} value={endereco} onChange={(e) => setEndereco(e.target.value)} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="https://…" autoComplete="off" />
          </Campo>
          <div className="grid gap-2">
            <span id={`${ids}-icone`} className="text-corpo font-medium">Ícone</span>
            <div role="group" aria-labelledby={`${ids}-icone`} className="grid grid-cols-3 overflow-hidden rounded-controle border border-encaixe">
              {MODOS.map((m) => (
                <button key={m.modo} type="button" aria-pressed={modo === m.modo} onClick={() => setModo(m.modo)} className="min-h-[var(--altura-controle)] border-l border-encaixe px-1 text-apoio font-semibold text-apagado -outline-offset-2 first:border-l-0 hover:text-tinta aria-pressed:bg-casco3 aria-pressed:text-tinta">
                  {m.rotulo}
                </button>
              ))}
            </div>
            {modo === 'galeria' && (
              <div role="group" aria-label="Galeria de ícones" className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1 sm:grid-cols-7">
                {GALERIA.map((g) => {
                  const { Icone, nome: dito } = DESENHO_DA_GALERIA[g];
                  return (
                    <Escolha key={g} rotulo={dito} marcada={galeria === g} aoClicar={() => setGaleria(g)}>
                      <span aria-hidden className="chanfrado-menor grid size-full place-items-center bg-casco2 group-aria-pressed:bg-vinho group-aria-pressed:text-white">
                        <Icone className="size-5" />
                      </span>
                    </Escolha>
                  );
                })}
              </div>
            )}
            {modo === 'iniciais' && (
              <div role="group" aria-label="Cor das iniciais" className="grid grid-cols-6 gap-1">
                {CORES_DAS_INICIAIS.map((c, i) => (
                  <Escolha key={c} rotulo={NOMES_DAS_CORES[i]!} marcada={cor === c} aoClicar={() => setCor(c)}>
                    <span aria-hidden className="chanfrado-menor block size-full" style={{ background: c }} />
                  </Escolha>
                ))}
              </div>
            )}
            {modo === 'imagem' && (
              <div className="grid gap-1.5">
                <div className="flex min-w-0 items-center gap-3">
                  <label className="flex min-h-11 flex-none cursor-pointer items-center gap-2 rounded-controle border border-dashed border-encaixe px-3 text-corpo font-medium hover:border-tinta has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
                    <input
                      type="file"
                      accept="image/png"
                      className="sr-only"
                      aria-describedby={`${ids}-apoio`}
                      onChange={(e) => {
                        escolher(e.target.files?.[0]);
                        // limpar o campo deixa escolher o mesmo arquivo de novo (depois de corrigi-lo)
                        e.target.value = '';
                      }}
                    />
                    <Plus aria-hidden className="size-4" />
                    {arquivo || doServidor ? 'Trocar o PNG' : 'Escolher um PNG'}
                  </label>
                  {(arquivo || doServidor) && <span className="min-w-0 truncate text-apoio text-apagado" title={arquivo ?? undefined}>{arquivo ?? 'Imagem atual'}</span>}
                </div>
                <p id={`${ids}-apoio`} className="text-apoio text-apagado">Quadrado, de 32 a 256 px, até 100 KB. O sistema ajusta ao tamanho do ícone.</p>
                {erroDaImagem && <p role="alert" className="text-apoio font-medium text-alerta">{erroDaImagem}</p>}
              </div>
            )}
          </div>
          {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="secundario" onClick={aoFechar} disabled={gravando}>Cancelar</Button>
            <Button type="submit" ocupado={gravando ? (editando ? 'Salvando…' : 'Adicionando…') : undefined}>{editando ? 'Salvar link' : 'Adicionar link'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Um quadrado de escolher (ícone ou cor): o marcado ganha a moldura. A moldura fica no botão, que não é recortado. */
function Escolha({ rotulo, marcada, aoClicar, children }: { rotulo: string; marcada: boolean; aoClicar: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={rotulo} title={rotulo} aria-pressed={marcada} onClick={aoClicar} className={cn('group size-11 justify-self-center rounded-controle border-2 border-transparent p-0.5 aria-pressed:border-tinta')}>
      {children}
    </button>
  );
}
