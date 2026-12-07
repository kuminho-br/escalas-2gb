import type { NoDaArvore } from 'contratos';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { baixarPorGet, mensagemDe } from '@/api/cliente';
import { Button } from '@/componentes/ui/button';

/**
 * A planilha da Estrutura (6.124): uma planilha só, para baixar e carregar, é o formato oficial da árvore. Aqui, os botões de baixar a árvore que está na tela e o modelo em branco; a carga (com a prévia)
 * entra na entrega seguinte. Quem só consulta também baixa: a planilha é a árvore que a pessoa já vê.
 */
export function PlanilhaDaEstrutura({ arvore }: { arvore: NoDaArvore }) {
  const [erro, setErro] = useState<string | null>(null);
  const [baixando, setBaixando] = useState<'planilha' | 'modelo' | null>(null);
  async function baixar(qual: 'planilha' | 'modelo') {
    setErro(null);
    setBaixando(qual);
    try {
      if (qual === 'planilha') await baixarPorGet(`/api/estrutura/planilha?raiz=${arvore.id}`, `estrutura-${arvore.sigla}.xlsx`);
      else await baixarPorGet('/api/estrutura/planilha/modelo', 'modelo-estrutura.xlsx');
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setBaixando(null);
    }
  }
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secundario" size="sm" disabled={baixando !== null} onClick={() => void baixar('planilha')}>
          <Download aria-hidden className="size-4" />
          Baixar planilha
        </Button>
        <Button type="button" variant="discreto" size="sm" disabled={baixando !== null} onClick={() => void baixar('modelo')}>
          Baixar modelo
        </Button>
      </div>
      {erro && <p role="alert" className="text-apoio text-alerta">{erro}</p>}
    </div>
  );
}
