import { useQueryClient } from '@tanstack/react-query';
import { mesPorExtenso, somarMeses, type Parametro } from 'contratos';
import { useState, type FormEvent } from 'react';
import { salvarParametro } from '@/api/configuracoes';
import { mensagemDe } from '@/api/cliente';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { Selecao } from '@/componentes/Selecao';
import { mesAtual } from '@/lib/meses';

/** O valor de um parâmetro como a tela o escreve: Sim e Não para os de sim ou não. */
export const textoDoValor = (p: Parametro) => (typeof p.valor === 'boolean' ? (p.valor ? 'Sim' : 'Não') : String(p.valor));

/** "Mudar a partir de…": o novo valor, o mês em que passa a valer e a norma de referência. Serve à tabela de Regras do processo e à janela das permutas (6.324). */
export function MudarParametro({ unidadeId, parametro, aoFechar }: { unidadeId: string; parametro: Parametro; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const [valor, setValor] = useState(textoDoValor(parametro));
  const [vigencia, setVigencia] = useState(somarMeses(mesAtual(), 1));
  const [norma, setNorma] = useState(parametro.normaReferencia ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      await salvarParametro(unidadeId, { chave: parametro.chave, valor, vigencia, normaReferencia: norma.trim() || undefined });
      await queryClient.invalidateQueries({ queryKey: ['parametros'] });
      aoFechar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{parametro.rotulo}</DialogTitle>
          <DialogDescription>O valor atual continua valendo até o mês anterior ao escolhido.</DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="param-valor">Novo valor</Label>
            {parametro.tipo === 'simnao' ? (
              <Selecao id="param-valor" value={valor} onChange={(e) => setValor(e.target.value)}>
                <option value="Sim">Sim</option>
                <option value="Não">Não</option>
              </Selecao>
            ) : (
              <Input
                id="param-valor"
                type={parametro.tipo === 'inteiro' || parametro.tipo === 'decimal' ? 'number' : 'text'}
                step={parametro.tipo === 'inteiro' ? 1 : parametro.tipo === 'decimal' ? 'any' : undefined}
                value={valor}
                onChange={(e) => setValor(e.target.value)}
              />
            )}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="param-mes">A partir de</Label>
            <Input id="param-mes" type="month" value={vigencia} min={mesAtual()} onChange={(e) => setVigencia(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="param-norma">Norma de referência</Label>
            <Input id="param-norma" value={norma} placeholder="Ex.: Portaria 12/2026" onChange={(e) => setNorma(e.target.value)} />
          </div>
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="submit" disabled={salvando || !vigencia}>
              Salvar a partir de {vigencia ? mesPorExtenso(vigencia) : '…'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
