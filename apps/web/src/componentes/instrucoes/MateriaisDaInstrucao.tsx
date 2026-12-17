import { tipoDoLink, type MaterialDaInstrucao } from 'contratos';
import { FileText, Link2 } from 'lucide-react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { baixarMaterial } from '@/api/instrucoes';
import { useState } from 'react';
import { JanelaDoVisor } from '@/componentes/acervo/VisorDoMaterial';
import { useAviso } from '@/componentes/resposta/useAviso';
import { linkLegivel, tamanhoLegivel } from '@/lib/instrucoes';

/** O material de uma instrução: arquivo (baixa) ou link (abre noutra aba), cada um dizendo o que é. */
export function MateriaisDaInstrucao({ materiais }: { materiais: MaterialDaInstrucao[] }) {
  const avisar = useAviso();
  const [vendo, setVendo] = useState<MaterialDaInstrucao | null>(null);
  if (!materiais.length) return <p className="text-corpo text-apagado">Esta instrução ainda não tem material.</p>;
  const baixar = async (m: MaterialDaInstrucao) => {
    try {
      await baixarMaterial(m.arquivo!.id, m.arquivo!.nome);
    } catch (e) {
      if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
    }
  };
  const linha = 'flex min-h-11 w-full items-center gap-3 rounded-controle border border-linha bg-superficie px-3 py-2 text-left transition-colors hover:border-encaixe hover:bg-passa';
  return (
    <>
    <ul aria-label="Material" className="grid gap-2">
      {materiais.map((m) => (
        <li key={m.id}>
          {m.link && tipoDoLink(m.link).tipo !== 'outro' ? (
            // o tipo reconhecido (vídeo, Drive, imagem, PDF) abre na tela; a janela tem o "Abrir em nova aba"
            <button type="button" onClick={() => setVendo(m)} className={linha}>
              <Link2 aria-hidden className="size-5 shrink-0 text-vinho-texto" />
              <span className="grid min-w-0"><b className="font-cond text-nome font-semibold">{m.titulo}</b><small className="truncate text-apoio text-apagado">Link: {linkLegivel(m.link)}</small></span>
            </button>
          ) : m.link ? (
            <a href={m.link} target="_blank" rel="noopener noreferrer" className={linha}>
              <Link2 aria-hidden className="size-5 shrink-0 text-vinho-texto" />
              <span className="grid min-w-0"><b className="font-cond text-nome font-semibold">{m.titulo}</b><small className="truncate text-apoio text-apagado">Link: {linkLegivel(m.link)}</small></span>
            </a>
          ) : m.arquivo ? (
            <button type="button" onClick={() => void baixar(m)} className={linha}>
              <FileText aria-hidden className="size-5 shrink-0 text-vinho-texto" />
              <span className="grid min-w-0"><b className="font-cond text-nome font-semibold">{m.titulo}</b><small className="truncate text-apoio text-apagado">Arquivo: {m.arquivo.nome} · {tamanhoLegivel(m.arquivo.tamanho)}</small></span>
            </button>
          ) : (
            <div className={`${linha} cursor-default text-apagado hover:border-linha hover:bg-superficie`}>
              <FileText aria-hidden className="size-5 shrink-0" />
              <span className="grid min-w-0"><b className="font-cond text-nome font-semibold">{m.titulo}</b><small className="text-apoio">{m.materialApagado ? 'Material apagado.' : 'O arquivo foi removido.'}</small></span>
            </div>
          )}
        </li>
      ))}
    </ul>
    {vendo?.link && <JanelaDoVisor titulo={vendo.titulo} link={vendo.link} aoFechar={() => setVendo(null)} />}
    </>
  );
}

