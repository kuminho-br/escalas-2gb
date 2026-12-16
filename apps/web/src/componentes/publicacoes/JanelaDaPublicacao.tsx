import { useQueryClient } from '@tanstack/react-query';
import {
  AnexoPorLink, LIMITE_DO_ARQUIVO, LIMITE_DO_RESUMO, LIMITE_DO_TEXTO_DA_PUBLICACAO, LIMITE_DO_TITULO_DA_PUBLICACAO, MSG_ARQUIVO_GRANDE, type ListaDePublicacoes, type MudarPublicacao, type PublicacaoAberta,
} from 'contratos';
import { useId, useRef, useState, type FormEvent } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import type { Eu } from '@/api/eu';
import { atualizarPublicacoes, enviarAnexo, enviarCapa, mudarPublicacao, publicar } from '@/api/publicacoes';
import { Campo } from '@/componentes/Campo';
import { Selecao } from '@/componentes/Selecao';
import { ChegaAN } from '@/componentes/inicio/ChegaAN';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { EnvioDeArquivo } from '@/componentes/ui/envio-de-arquivo';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Radio } from '@/componentes/ui/radio';
import { Textarea } from '@/componentes/ui/textarea';

type Publicada = Extract<PublicacaoAberta, { retirada: false }>;
type TipoDeAnexo = 'nenhum' | 'arquivo' | 'link';
const TIPOS: { tipo: TipoDeAnexo; rotulo: string }[] = [
  { tipo: 'nenhum', rotulo: 'Nenhum' },
  { tipo: 'arquivo', rotulo: 'Arquivo' },
  { tipo: 'link', rotulo: 'Link' },
];
const ACEITOS_NO_ANEXO = '.pdf,.docx,.xlsx,.pptx,.jpg,.jpeg,.png';

/**
 * "Publicar" e "Editar publicação" (6.102.5): a unidade (parada na edição), o título, o resumo, o texto, a capa e o anexo (nenhum, um arquivo ou um link). Os arquivos vão em dois passos: primeiro a
 * publicação, depois a capa e o anexo; se um não subir, a publicação fica no ar, a janela continua aberta em edição e diz o que faltou.
 */
export function JanelaDaPublicacao({ eu, ondePublicar, publicacao, aoFechar, aoPublicar }: { eu: Eu; ondePublicar: ListaDePublicacoes['ondePublicar']; publicacao?: Publicada; aoFechar: () => void; aoPublicar?: (endereco: string) => void }) {
  const queryClient = useQueryClient();
  const ids = useId();
  const [unidade, setUnidade] = useState(publicacao?.unidadeId ?? (ondePublicar.find((u) => u.id === eu.unidade.id) ?? ondePublicar[0])?.id ?? '');
  const [titulo, setTitulo] = useState(publicacao?.titulo ?? '');
  const [resumo, setResumo] = useState(publicacao?.resumo ?? '');
  const [texto, setTexto] = useState(publicacao?.texto ?? '');
  const antes = publicacao?.anexo ?? null;
  const [tipo, setTipo] = useState<TipoDeAnexo>(!antes ? 'nenhum' : antes.tipo === 'link' ? 'link' : 'arquivo');
  const [nomeDoLink, setNomeDoLink] = useState(antes?.tipo === 'link' ? antes.nome : '');
  const [link, setLink] = useState(antes?.tipo === 'link' ? antes.link : '');
  const [capa, setCapa] = useState<File | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [tirarCapa, setTirarCapa] = useState(false);
  // publicada agora, com um arquivo que não subiu: daqui em diante é edição
  const [criada, setCriada] = useState<{ id: string; endereco: string; comLink: boolean } | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const enviando = useRef(false);
  const editando = Boolean(publicacao || criada);

  function conferir(): Record<string, string> {
    const r: Record<string, string> = {};
    if (!titulo.trim()) r.titulo = 'Dê um título à publicação.';
    if (!resumo.trim()) r.resumo = 'Escreva o resumo.';
    if (!texto.trim()) r.texto = 'Escreva o texto.';
    if (tipo === 'link') {
      const x = AnexoPorLink.safeParse({ nome: nomeDoLink, link });
      if (!x.success) for (const i of x.error.issues) r[i.path[0] === 'nome' ? 'nomeDoLink' : 'link'] ??= i.message;
    }
    if (tipo === 'arquivo' && !arquivo && antes?.tipo !== 'arquivo') r.arquivo = 'Escolha o arquivo.';
    if (arquivo && tipo === 'arquivo' && arquivo.size > LIMITE_DO_ARQUIVO) r.arquivo = MSG_ARQUIVO_GRANDE;
    if (capa && capa.size > LIMITE_DO_ARQUIVO) r.capa = MSG_ARQUIVO_GRANDE;
    return r;
  }

  async function gravar(e: FormEvent) {
    e.preventDefault();
    if (enviando.current) return;
    const recusados = conferir();
    setCampos(recusados);
    setErro(null);
    if (Object.keys(recusados).length) return;
    enviando.current = true;
    setGravando(true);
    try {
      const anexoLink = tipo === 'link' ? { nome: nomeDoLink.trim(), link: link.trim() } : null;
      let alvo = publicacao ? { id: publicacao.id, endereco: publicacao.endereco } : criada;
      if (!alvo) {
        alvo = await publicar({ unidadeId: unidade, titulo, resumo, texto, anexoLink });
        setCriada({ ...alvo, comLink: anexoLink !== null });
      } else {
        const tinha = Boolean(antes) || Boolean(criada?.comLink);
        const mudanca: MudarPublicacao = { titulo, resumo, texto, ...(anexoLink ? { anexoLink } : {}), ...(tipo === 'nenhum' && tinha ? { tirarAnexo: true as const } : {}), ...(tirarCapa && !capa ? { tirarCapa: true as const } : {}) };
        await mudarPublicacao(alvo.id, mudanca);
      }
      const faltou: string[] = [];
      const subir = async (que: string, enviar: () => Promise<void>, aoSubir: () => void) => {
        try {
          await enviar();
          aoSubir();
        } catch (x) {
          faltou.push(`${que} não subiu: ${mensagemDe(x)}`);
        }
      };
      const id = alvo.id;
      if (capa) await subir('a capa', () => enviarCapa(id, capa), () => setCapa(null));
      if (arquivo && tipo === 'arquivo') await subir('o anexo', () => enviarAnexo(id, arquivo), () => setArquivo(null));
      await atualizarPublicacoes(queryClient);
      if (faltou.length) {
        setErro(`A publicação está no ar, mas ${faltou.join(' E ')}`);
        return;
      }
      if (!publicacao) aoPublicar?.(alvo.endereco);
      aoFechar();
    } catch (x) {
      setCampos(camposDe(x));
      setErro(mensagemDe(x));
    } finally {
      enviando.current = false;
      setGravando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editando ? 'Editar publicação' : 'Publicar'}</DialogTitle>
          <DialogDescription>Os lotados na unidade e nas de baixo veem a publicação na tela inicial. Não há notificação nem e-mail.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(e) => void gravar(e)} className="grid gap-4">
          <Campo id={`${ids}-unidade`} rotulo="Unidade" erro={campos.unidadeId}>
            <Selecao id={`${ids}-unidade`} value={unidade} disabled={editando} onChange={(e) => setUnidade(e.target.value)}>
              {ondePublicar.map((u) => <option key={u.id} value={u.id}>{u.rotulo}</option>)}
            </Selecao>
          </Campo>
          {!editando && <ChegaAN unidadeId={unidade} sigla={(ondePublicar.find((u) => u.id === unidade)?.rotulo ?? '').split(' / ').pop() ?? ''} />}
          <Campo id={`${ids}-titulo`} rotulo="Título" erro={campos.titulo}>
            <Input id={`${ids}-titulo`} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={LIMITE_DO_TITULO_DA_PUBLICACAO} />
          </Campo>
          <Campo id={`${ids}-resumo`} rotulo="Resumo" ajuda="Aparece na lista, em até duas linhas." erro={campos.resumo}>
            <Textarea id={`${ids}-resumo`} value={resumo} onChange={(e) => setResumo(e.target.value)} rows={2} maxLength={LIMITE_DO_RESUMO} />
          </Campo>
          <Campo id={`${ids}-texto`} rotulo="Texto" erro={campos.texto}>
            <Textarea id={`${ids}-texto`} value={texto} onChange={(e) => setTexto(e.target.value)} rows={9} maxLength={LIMITE_DO_TEXTO_DA_PUBLICACAO} />
          </Campo>
          <div className="grid gap-1.5">
            <EnvioDeArquivo botao="default" id={`${ids}-capa`} rotulo="Capa (opcional)" accept="image/png,image/jpeg" arquivo={capa} aoEscolher={setCapa} />
            {campos.capa && <p role="alert" className="text-apoio font-medium text-alerta">{campos.capa}</p>}
            {publicacao?.temCapa && !capa && (
              <div className="flex min-h-[var(--altura-controle)] items-center gap-2">
                <Checkbox id={`${ids}-tirar-capa`} checked={tirarCapa} onChange={(e) => setTirarCapa(e.target.checked)} />
                <Label htmlFor={`${ids}-tirar-capa`}>Tirar a capa atual</Label>
              </div>
            )}
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-corpo font-medium">Anexo</legend>
            <div className="flex flex-wrap gap-x-4">
              {TIPOS.map((t) => (
                <label key={t.tipo} className="flex min-h-[var(--altura-controle)] cursor-pointer items-center gap-2 text-corpo">
                  <Radio name={`${ids}-anexo`} checked={tipo === t.tipo} onChange={() => { setTipo(t.tipo); setCampos(({ arquivo: _a, link: _l, nomeDoLink: _n, ...resto }) => resto); }} />
                  {t.rotulo}
                </label>
              ))}
            </div>
            {tipo === 'arquivo' && (
              <div className="grid gap-1.5">
                <EnvioDeArquivo botao="default" id={`${ids}-arquivo`} rotulo="Arquivo do anexo" accept={ACEITOS_NO_ANEXO} arquivo={arquivo} aoEscolher={setArquivo} />
                {antes?.tipo === 'arquivo' && !arquivo && <p className="text-apoio text-apagado">{`Arquivo atual: ${antes.nome}. Escolha outro para trocar.`}</p>}
                {campos.arquivo && <p role="alert" className="text-apoio font-medium text-alerta">{campos.arquivo}</p>}
              </div>
            )}
            {tipo === 'link' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo id={`${ids}-nome-do-link`} rotulo="Nome do link" erro={campos.nomeDoLink ?? campos['anexoLink.nome']}>
                  <Input id={`${ids}-nome-do-link`} value={nomeDoLink} onChange={(e) => setNomeDoLink(e.target.value)} maxLength={120} />
                </Campo>
                <Campo id={`${ids}-link`} rotulo="Endereço do link" erro={campos.link ?? campos['anexoLink.link']}>
                  <Input id={`${ids}-link`} value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="https://…" />
                </Campo>
              </div>
            )}
          </fieldset>
          {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="secundario" onClick={aoFechar} disabled={gravando}>{criada ? 'Fechar' : 'Cancelar'}</Button>
            <Button type="submit" ocupado={gravando ? (editando ? 'Salvando…' : 'Publicando…') : undefined} disabled={!unidade}>{editando ? 'Salvar' : 'Publicar'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
