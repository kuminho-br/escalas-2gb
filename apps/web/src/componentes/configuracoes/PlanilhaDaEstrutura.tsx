import { useQueryClient } from '@tanstack/react-query';
import type { AcaoDaLinhaDaEstrutura, LinhaDaPreviaDaEstrutura, NoDaArvore, PreviaDaEstrutura, ResultadoDaCargaDaEstrutura } from 'contratos';
import { Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { baixarPorGet, mensagemDe } from '@/api/cliente';
import { enviarPlanilhaDaEstrutura } from '@/api/estrutura';
import { fraseDaHeranca, Lista, quem } from '@/componentes/configuracoes/AcoesDaEstrutura';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Etiqueta } from '@/componentes/ui/etiqueta';

const ROTULO_DA_ACAO: Record<AcaoDaLinhaDaEstrutura, string> = { nova: 'Nova', mudar: 'Muda', mover: 'Muda de posição', extinguir: 'Extingue' };
const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);

/**
 * A planilha da Estrutura (6.124): uma planilha só, para baixar e carregar, é o formato oficial da árvore. Baixar a árvore que está na tela e o modelo em branco; carregar mostra antes a prévia linha a linha
 * (nova, muda, muda de posição com o efeito, extingue, e o erro de cada linha) e só grava sem erro: uma linha com erro e nada é gravado. Quem só consulta baixa, mas não carrega.
 */
export function PlanilhaDaEstrutura({ arvore }: { arvore: NoDaArvore }) {
  const queryClient = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<'planilha' | 'modelo' | 'previa' | null>(null);
  const [aberta, setAberta] = useState<{ arquivo: File; previa: PreviaDaEstrutura } | null>(null);

  async function baixar(qual: 'planilha' | 'modelo') {
    setErro(null);
    setAviso(null);
    setOcupado(qual);
    try {
      if (qual === 'planilha') await baixarPorGet(`/api/estrutura/planilha?raiz=${arvore.id}`, `estrutura-${arvore.sigla}.xlsx`);
      else await baixarPorGet('/api/estrutura/planilha/modelo', 'modelo-estrutura.xlsx');
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(null);
    }
  }

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    setAviso(null);
    setOcupado('previa');
    try {
      setAberta({ arquivo, previa: await enviarPlanilhaDaEstrutura<PreviaDaEstrutura>(arquivo, false) });
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secundario" size="sm" disabled={ocupado !== null} onClick={() => void baixar('planilha')}>
          <Download aria-hidden className="size-4" />
          Baixar planilha
        </Button>
        {arvore.podeEditar && (
          <>
            <Button type="button" variant="secundario" size="sm" disabled={ocupado !== null} onClick={() => entrada.current?.click()}>
              <Upload aria-hidden className="size-4" />
              Carregar planilha
            </Button>
            <input
              ref={entrada}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              aria-label="Arquivo da planilha"
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                void escolher(e.target.files?.[0]);
                // limpar o campo deixa escolher o mesmo arquivo de novo (depois de corrigi-lo)
                e.target.value = '';
              }}
            />
          </>
        )}
        <Button type="button" variant="discreto" size="sm" disabled={ocupado !== null} onClick={() => void baixar('modelo')}>
          Baixar modelo
        </Button>
      </div>
      {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}
      {aviso && <p role="status" className="text-apoio text-apagado">{aviso}</p>}
      {aberta && (
        <PreviaDaPlanilha
          arquivo={aberta.arquivo}
          previa={aberta.previa}
          aoFechar={() => setAberta(null)}
          aoGravar={(r) => {
            setAberta(null);
            setAviso(r.gravadas === 0 ? 'Planilha carregada: nenhuma unidade mudou.' : `Planilha carregada: ${plural(r.gravadas, 'unidade criada ou mudada', 'unidades criadas ou mudadas')}.`);
            // a árvore e o que depende das unidades (seletor, lotação, escalas) são buscados de novo
            void queryClient.invalidateQueries();
          }}
        />
      )}
    </div>
  );
}

/** A prévia: o resumo, só as linhas que fazem algo (ou têm erro) e o "Gravar planilha", que só vale sem erro. */
function PreviaDaPlanilha({ arquivo, previa, aoFechar, aoGravar }: { arquivo: File; previa: PreviaDaEstrutura; aoFechar: () => void; aoGravar: (r: ResultadoDaCargaDaEstrutura) => void }) {
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const { resumo } = previa;
  const linhas = previa.linhas.filter((l) => l.acoes.length > 0 || l.erro);
  const nada = linhas.length === 0;

  async function gravar() {
    if (gravando || !previa.podeGravar) return;
    setErro(null);
    setGravando(true);
    try {
      aoGravar(await enviarPlanilhaDaEstrutura<ResultadoDaCargaDaEstrutura>(arquivo, true));
    } catch (e) {
      setErro(mensagemDe(e));
      setGravando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !gravando && aoFechar()}>
      <DialogContent aria-describedby="previa-da-planilha" className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Prévia da planilha</DialogTitle>
          <DialogDescription id="previa-da-planilha">O que vai mudar na estrutura. Nada foi gravado ainda.</DialogDescription>
        </DialogHeader>
        {nada ? (
          <p className="text-corpo text-apagado">A planilha não muda nada na estrutura.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {resumo.novas > 0 && <Etiqueta tipo="neutra">{plural(resumo.novas, 'nova', 'novas')}</Etiqueta>}
              {resumo.movidas > 0 && <Etiqueta tipo="neutra">{plural(resumo.movidas, 'muda de posição', 'mudam de posição')}</Etiqueta>}
              {resumo.mudadas > 0 && <Etiqueta tipo="neutra">{plural(resumo.mudadas, 'muda', 'mudam')}</Etiqueta>}
              {resumo.extintas > 0 && <Etiqueta tipo="neutra">{plural(resumo.extintas, 'extinta', 'extintas')}</Etiqueta>}
              {resumo.comErro > 0 && <Etiqueta tipo="erro">{`${resumo.comErro} com erro`}</Etiqueta>}
              {resumo.iguais > 0 && <span className="text-apoio text-apagado">{plural(resumo.iguais, 'unidade sem mudança', 'unidades sem mudança')}</span>}
            </div>
            <ul aria-label="Linhas da planilha" className="max-h-[50dvh] overflow-y-auto rounded-controle border border-linha">
              {linhas.map((l) => <LinhaDaPrevia key={l.linha} l={l} />)}
            </ul>
          </>
        )}
        {!previa.podeGravar && <p className="text-apoio text-apagado">Corrija as linhas com erro e carregue o arquivo de novo. Nada é gravado enquanto houver erro.</p>}
        {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
        <DialogFooter>
          <Button type="button" variant="discreto" onClick={aoFechar} disabled={gravando}>{nada ? 'Fechar' : 'Cancelar'}</Button>
          {!nada && <Button type="button" onClick={() => void gravar()} disabled={!previa.podeGravar} ocupado={gravando ? 'Gravando…' : undefined}>Gravar planilha</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinhaDaPrevia({ l }: { l: LinhaDaPreviaDaEstrutura }) {
  const e = l.efeito;
  const semEfeito = e && [e.passamAAlcancar, e.deixamDeAlcancar, e.passaAHerdar, e.deixaDeHerdar, e.irmasNovas].every((x) => x.length === 0);
  return (
    <li data-sigla={l.sigla} aria-label={`${l.sigla}, linha ${l.linha}`} className="grid gap-1 border-b border-linha px-3 py-2 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-cond text-nome font-semibold">{l.sigla}</span>
        <span className="text-apoio text-apagado">{`Linha ${l.linha}`}</span>
        {l.acoes.map((a) => <Etiqueta key={a} tipo="neutra">{ROTULO_DA_ACAO[a]}</Etiqueta>)}
      </div>
      {l.mudancas.map((m) => <p key={m} className="text-sm text-apagado">{m}</p>)}
      {l.erro && <p role="alert" className="text-sm text-alerta">{l.erro}</p>}
      {e && (
        <details className="rounded-controle border border-linha bg-fundo/60 px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium">{`O que muda ao mover ${l.sigla}`}</summary>
          <div className="mt-2 grid gap-2">
            <Lista titulo="Passam a alcançar a unidade" itens={e.passamAAlcancar.map(quem)} />
            <Lista titulo="Deixam de alcançar a unidade" itens={e.deixamDeAlcancar.map(quem)} />
            <Lista titulo="Passa a herdar" itens={e.passaAHerdar.map(fraseDaHeranca)} />
            <Lista titulo="Deixa de herdar" itens={e.deixaDeHerdar.map(fraseDaHeranca)} />
            <Lista titulo="Passam a ser irmãs dela" itens={e.irmasNovas} />
            {semEfeito && <p className="text-sm text-apagado">Ninguém muda de alcance e nada muda no que a unidade herda.</p>}
          </div>
        </details>
      )}
    </li>
  );
}
