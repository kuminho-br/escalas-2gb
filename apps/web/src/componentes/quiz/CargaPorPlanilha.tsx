import { useQueryClient } from '@tanstack/react-query';
import { LIMITE_DA_IMPORTACAO_MB, MENSAGEM_ARQUIVO_GRANDE, type BaralhoDoQuiz, type PreviaDaPlanilha } from 'contratos';
import { Download } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { baixarModeloDoQuiz, gravarPlanilha, verPreviaDaPlanilha } from '@/api/quiz';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { EnvioDeArquivo } from '@/componentes/ui/envio-de-arquivo';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/componentes/ui/table';
import { cn } from '@/lib/utils';

/** "Carregar planilha" (6.118, decisão 1): o modelo fixo, a prévia linha a linha com o erro de cada uma e "Gravar as N prontas". */
export function CargaPorPlanilha({ baralho, aoFechar }: { baralho: Pick<BaralhoDoQuiz, 'id' | 'nome'>; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<PreviaDaPlanilha | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const chamar = async (fazer: () => Promise<void>) => {
    setErro(null);
    setEnviando(true);
    try {
      await fazer();
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    } finally {
      setEnviando(false);
    }
  };
  const verPrevia = (e: FormEvent) => {
    e.preventDefault();
    if (!arquivo) return;
    if (arquivo.size > LIMITE_DA_IMPORTACAO_MB * 1024 * 1024) return setErro(MENSAGEM_ARQUIVO_GRANDE);
    void chamar(async () => setPrevia(await verPreviaDaPlanilha(baralho.id, arquivo)));
  };
  const gravar = () =>
    chamar(async () => {
      const { gravados } = await gravarPlanilha(queryClient, baralho.id, arquivo!);
      avisar({ texto: gravados === 1 ? '1 pergunta gravada.' : `${gravados} perguntas gravadas.` });
      aoFechar();
    });
  return (
    <Dialog open onOpenChange={(v) => !v && !enviando && aoFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Carregar planilha</DialogTitle>
          <DialogDescription>{`As perguntas entram no baralho ${baralho.nome}. Nada é gravado antes de você conferir.`}</DialogDescription>
        </DialogHeader>
        {!previa ? (
          <form onSubmit={verPrevia} className="grid gap-3">
            <Button type="button" variant="link" className="justify-self-start" onClick={() => void chamar(baixarModeloDoQuiz)}>
              <Download aria-hidden />
              Baixar o modelo
            </Button>
            <EnvioDeArquivo id="arquivo-perguntas" rotulo="Arquivo da planilha (.xlsx)" accept=".xlsx" arquivo={arquivo} aoEscolher={setArquivo} />
            {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
            <DialogFooter>
              <Button type="submit" disabled={!arquivo || enviando}>Ver a prévia</Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="grid gap-3">
            <p className="text-corpo text-apagado">{`${previa.linhas.length} ${previa.linhas.length === 1 ? 'linha' : 'linhas'}: ${previa.prontas} ${previa.prontas === 1 ? 'pronta' : 'prontas'}, ${previa.comErro} com erro.`}</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Linha</TableHead>
                  <TableHead>Pergunta</TableHead>
                  <TableHead>Certa</TableHead>
                  <TableHead>Tempo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {previa.linhas.map((l) => (
                  <TableRow key={l.linha} className={cn(l.erro && 'bg-alerta-fundo')}>
                    <TableCell>{l.linha}</TableCell>
                    <TableCell className="whitespace-normal">
                      {l.pergunta}
                      {l.erro && <b className="block font-semibold text-alerta">{l.erro}</b>}
                    </TableCell>
                    <TableCell>{l.certa}</TableCell>
                    <TableCell>{l.tempo ? `${l.tempo} s` : ''}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
            <DialogFooter>
              <Button type="button" variant="discreto" disabled={enviando} onClick={() => setPrevia(null)}>Escolher outro arquivo</Button>
              <Button type="button" disabled={!previa.prontas || enviando} onClick={() => void gravar()}>{previa.prontas === 1 ? 'Gravar a 1 pronta' : `Gravar as ${previa.prontas} prontas`}</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
