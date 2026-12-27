import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LIMITE_DO_TEXTO_DE_AJUDA, type TextoDeAjuda } from 'contratos';
import { useState, type FormEvent } from 'react';
import { gravarTextoDeAjuda, consultaAjuda, voltarAoTextoDeCima } from '@/api/ajuda';
import { mensagemComCampo, mensagemDe } from '@/api/cliente';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Label } from '@/componentes/ui/label';
import { Textarea } from '@/componentes/ui/textarea';
import { Espera } from '@/componentes/resposta/Espera';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';

const origemDoTexto = (t: TextoDeAjuda) => (t.origem === 'inicial' ? 'Texto inicial do sistema' : t.origem === 'herdada' ? `Vem do ${t.deQuem?.sigla ?? 'nível de cima'}` : 'Desta unidade');

/**
 * A seção "Ajuda" das Configurações da escala (6.91): os 14 textos com a origem de cada um (o inicial do sistema, o que vem de uma unidade de cima ou o desta unidade). O gestor muda o texto
 * da unidade (vale para as de baixo) e, onde há texto próprio, volta ao texto de cima. Quem não tem gestão vê a lista sem os botões.
 */
export function TextosDeAjuda({ unidadeId, podeMudar }: { unidadeId: string; podeMudar: boolean }) {
  const { data, error, isPending } = useQuery(consultaAjuda(unidadeId));
  const queryClient = useQueryClient();
  const confirmar = useConfirmar();
  const [mudando, setMudando] = useState<TextoDeAjuda | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function voltar(t: TextoDeAjuda) {
    setErro(null);
    // apagar o texto da unidade não tem volta: pergunta antes
    if (!(await confirmar({ titulo: 'Voltar ao texto de cima?', texto: `O texto de ${t.rotulo} desta unidade será apagado, e passa a valer o de cima.`, verbo: 'Voltar ao texto de cima', perigoso: true }))) return;
    try {
      await voltarAoTextoDeCima(queryClient, unidadeId, t.chave);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  if (isPending) return <Espera className="py-6" />;
  if (error) return <p role="alert" className="py-6 text-alerta">{mensagemDe(error)}</p>;
  return (
    <div className="rounded-xl border border-linha bg-superficie">
      <p className="border-b border-linha px-4 py-3 text-sm text-apagado">
        O texto que aparece no botão "?" de cada tela. O que se muda aqui vale para esta unidade e para as de baixo.{podeMudar ? '' : ' Só o gestor ou o administrador muda.'}
      </p>
      <ul className="divide-y divide-linha">
        {data.map((t) => (
          <li key={t.chave} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
            <span className="min-w-0">
              <span data-rotulo-da-ajuda className="font-medium">{t.rotulo}</span>
              <span className="block text-sm text-apagado">{origemDoTexto(t)}</span>
            </span>
            {podeMudar && (
              <span className="flex flex-wrap gap-2">
                <Button type="button" variant="secundario" size="sm" aria-label={`Mudar: ${t.rotulo}`} className="max-md:h-11" onClick={() => setMudando(t)}>Mudar</Button>
                {t.origem === 'propria' && (
                  <Button type="button" variant="discreto" size="sm" aria-label={`Voltar ao texto de cima: ${t.rotulo}`} className="max-md:h-11" onClick={() => void voltar(t)}>Voltar ao texto de cima</Button>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {erro && <p role="alert" className="border-t border-linha px-4 py-3 text-sm text-alerta">{erro}</p>}
      {mudando && <MudarTexto unidadeId={unidadeId} texto={mudando} aoFechar={() => setMudando(null)} />}
    </div>
  );
}

function MudarTexto({ unidadeId, texto, aoFechar }: { unidadeId: string; texto: TextoDeAjuda; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const [valor, setValor] = useState(texto.texto);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      await gravarTextoDeAjuda(queryClient, unidadeId, texto.chave, valor);
      aoFechar();
    } catch (err) {
      setErro(mensagemComCampo(err));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{`Mudar a ajuda: ${texto.rotulo}`}</DialogTitle>
          <DialogDescription>
            Texto simples. Uma linha em branco separa os parágrafos, e cada linha que começa com "1." ou "- " é um item.
            {/* 6.203: a ajuda é lida por qualquer conta */}
            <span className="mt-1 block">Todos podem ler este texto. Não ponha dados confidenciais.</span>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="texto-da-ajuda">Texto da ajuda</Label>
            <Textarea id="texto-da-ajuda" value={valor} maxLength={LIMITE_DO_TEXTO_DE_AJUDA} rows={10} onChange={(e) => setValor(e.target.value)} />
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
              <p className="text-apoio text-apagado">Use "1." ou "- " no começo da linha para listas e **assim** para negrito.</p>
              <p className="ml-auto text-apoio text-apagado">{`${valor.length} de ${LIMITE_DO_TEXTO_DE_AJUDA}`}</p>
            </div>
          </div>
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="submit" disabled={salvando || valor.trim().length === 0}>Salvar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
