import { Download } from 'lucide-react';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { baixarPlanilhaDaGrade } from '@/api/grade';
import { Button } from '@/componentes/ui/button';

/**
 * "Baixar planilha" (6.275): as alocações do mês aberto, em .xlsx, para backup. `abaixo` leva junto as unidades de baixo, como o botão "Unidades subordinadas". Enquanto baixa fica desligado, com
 * "Baixando…"; o erro vai a quem chamou (`aoFalhar`), que o mostra no lugar dos avisos da tela, e some quando o pedido recomeça. Só exporta: não há importação.
 */
export function BotaoDaPlanilha({ unidadeId, sigla, mes, abaixo, aoFalhar }: { unidadeId: string; sigla: string; mes: string; abaixo: boolean; aoFalhar: (erro: string | null) => void }) {
  const [baixando, setBaixando] = useState(false);
  async function baixar() {
    setBaixando(true);
    aoFalhar(null);
    try {
      await baixarPlanilhaDaGrade(unidadeId, sigla, mes, abaixo);
    } catch (e) {
      aoFalhar(mensagemDe(e));
    } finally {
      setBaixando(false);
    }
  }
  return (
    <Button type="button" variant="discreto" disabled={baixando} onClick={() => void baixar()} className="self-end max-md:h-11">
      <Download aria-hidden />
      {baixando ? 'Baixando…' : 'Baixar planilha'}
    </Button>
  );
}
