import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MSG_PUBLICACAO_RETIRADA, type PublicacaoAberta as DaApi } from 'contratos';
import { FileText, Link2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { baixarPorGet, mensagemDe } from '@/api/cliente';
import type { Eu } from '@/api/eu';
import { atualizarPublicacoes, consultaPublicacao, marcarAberta, retirarPublicacao } from '@/api/publicacoes';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { caminhoDaPublicacao, diaDaPublicacao, tipoETamanho } from '@/lib/publicacoes';
import { CapaDaPublicacao } from './CapaDaPublicacao';
import { JanelaDaPublicacao } from './JanelaDaPublicacao';

type Publicada = Extract<DaApi, { retirada: false }>;

/**
 * A publicação aberta (6.102.5): um diálogo grande, de cantos arredondados, por cima da tela inicial. A capa, quem publicou e para quem, o título, o texto corrido e o anexo; "Copiar o endereço" e "Voltar à
 * tela inicial"; para quem pode, quantos abriram, "Editar" e "Retirar". Fecha com Esc e com o clique fora, e o foco volta ao item da lista. Abrir marca como aberta.
 */
export function PublicacaoAberta({ eu, endereco, aoFechar }: { eu: Eu; endereco: string; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const consulta = useQuery(consultaPublicacao(endereco));
  const p = consulta.data;
  const id = p && !p.retirada ? p.id : null;
  useEffect(() => {
    if (!id) return;
    // a lista perde o "Nova"; se não gravar, ela só continua "Nova"
    marcarAberta(id).then(() => queryClient.invalidateQueries({ queryKey: ['publicacoes', 'lista'] }), () => {});
  }, [id, queryClient]);
  const voltarFoco = (e: Event) => {
    e.preventDefault();
    document.querySelector<HTMLElement>(`a[href="${caminhoDaPublicacao(endereco)}"]`)?.focus({ preventScroll: true });
  };
  const voltar = <Button type="button" variant="secundario" className="justify-self-start" onClick={aoFechar}>Voltar à tela inicial</Button>;

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent aria-describedby={undefined} onCloseAutoFocus={voltarFoco} className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] content-start overflow-y-auto sm:max-w-3xl">
        {consulta.isPending ? (
          <>
            <DialogTitle className="sr-only">Publicação</DialogTitle>
            <Espera />
          </>
        ) : !p ? (
          <>
            <DialogTitle className="pr-8">{mensagemDe(consulta.error)}</DialogTitle>
            {voltar}
          </>
        ) : p.retirada ? (
          <>
            <DialogTitle className="pr-8">{MSG_PUBLICACAO_RETIRADA}</DialogTitle>
            {voltar}
          </>
        ) : (
          <Conteudo eu={eu} publicacao={p} aoFechar={aoFechar} voltar={voltar} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Conteudo({ eu, publicacao: p, aoFechar, voltar }: { eu: Eu; publicacao: Publicada; aoFechar: () => void; voltar: React.ReactNode }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [editando, setEditando] = useState(false);
  const [retirando, setRetirando] = useState(false);
  const [copia, setCopia] = useState<'feita' | 'manual' | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const url = `${window.location.origin}${caminhoDaPublicacao(p.endereco)}`;
  useEffect(() => {
    if (copia === 'manual') campo.current?.select();
  }, [copia]);

  async function copiar() {
    setCopia(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopia('feita');
    } catch {
      // a área de transferência recusou (ou não existe): o endereço aparece selecionado, para copiar à mão
      setCopia('manual');
    }
  }
  async function retirar() {
    if (!(await confirmar({ titulo: 'Retirar publicação', texto: 'Ela sai da tela inicial de todos. O endereço passa a dizer que foi retirada.', verbo: 'Retirar', perigoso: true }))) return;
    setRetirando(true);
    try {
      await retirarPublicacao(p.id);
      await atualizarPublicacoes(queryClient);
      aoFechar();
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
      setRetirando(false);
    }
  }

  return (
    <>
      {p.temCapa && (
        // a margem de cima deixa o "Fechar" do diálogo fora da imagem
        <span data-capa-da-aberta className="relative mt-4 block overflow-hidden rounded-controle bg-passa">
          <CapaDaPublicacao id={p.id} className="max-h-72 w-full object-cover" />
        </span>
      )}
      <div className="grid gap-1 pr-8">
        <p className="text-apoio text-apagado">{`Publicação de ${p.autor.posto} ${p.autor.nomeGuerra}, em ${diaDaPublicacao(p.publicadaEm)}, para ${p.unidadeSigla} e abaixo`}</p>
        <DialogTitle className="text-titulo leading-tight [overflow-wrap:anywhere]">{p.titulo}</DialogTitle>
        {p.atualizadaEm && <p className="text-apoio text-apagado">{`atualizada em ${diaDaPublicacao(p.atualizadaEm)}`}</p>}
      </div>
      <p className="max-w-prose text-corpo leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{p.texto}</p>
      {p.anexo && <Anexo publicacao={p} />}
      <div className="grid gap-2 border-t border-linha pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {voltar}
          <Button type="button" variant="secundario" onClick={() => void copiar()}>Copiar o endereço</Button>
          {p.podeAlterar && (
            <span className="ml-auto flex flex-wrap items-center gap-2">
              <span className="text-apoio text-apagado">{p.abertaPor === 1 ? 'Aberta por 1 militar' : `Aberta por ${p.abertaPor ?? 0} militares`}</span>
              <Button type="button" variant="secundario" onClick={() => setEditando(true)}>Editar</Button>
              <Button type="button" variant="perigoso" disabled={retirando} onClick={() => void retirar()}>Retirar</Button>
            </span>
          )}
        </div>
        {copia === 'feita' && <p role="status" className="text-apoio text-apagado">Endereço copiado.</p>}
        {copia === 'manual' && <Input ref={campo} readOnly value={url} aria-label="Endereço da publicação" onFocus={(e) => e.target.select()} />}
      </div>
      {editando && <JanelaDaPublicacao eu={eu} ondePublicar={[{ id: p.unidadeId, rotulo: p.unidadeSigla }]} publicacao={p} aoFechar={() => setEditando(false)} />}
    </>
  );
}

/** O anexo, no bloco com o filete: o link abre em aba nova; o arquivo se baixa pela rota da publicação; o apagado só se diz. */
function Anexo({ publicacao: p }: { publicacao: Publicada }) {
  const avisar = useAviso();
  const a = p.anexo!;
  const Icone = a.tipo === 'link' ? Link2 : FileText;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-controle border-l-4 border-vinho-texto bg-passa px-3.5 py-3">
      <Icone aria-hidden className="size-6 flex-none" />
      <span className="grid min-w-0 flex-1">
        <b className="text-corpo font-semibold [overflow-wrap:anywhere]">{a.nome}</b>
        <small className="text-apoio text-apagado">{a.tipo === 'arquivo' ? tipoETamanho(a.mime, a.tamanho) : a.tipo === 'link' ? 'Link' : 'Arquivo apagado'}</small>
      </span>
      {a.tipo === 'link' && (
        <Button asChild variant="secundario">
          <a href={a.link} target="_blank" rel="noopener noreferrer">Abrir</a>
        </Button>
      )}
      {a.tipo === 'arquivo' && (
        <Button type="button" variant="secundario" onClick={() => void baixarPorGet(`/api/publicacoes/${p.id}/anexo`, a.nome).catch((e) => avisar({ texto: mensagemDe(e), erro: true }))}>Abrir</Button>
      )}
    </div>
  );
}
