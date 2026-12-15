// "Exportar planilha" do Espelho e dos Incêndios (6.210.4): baixa o arquivo do dia e avisa se a API recusar.
import { Download } from 'lucide-react';
import { useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';

export function BotaoExportar({ baixar }: { baixar: () => Promise<void> }) {
  const avisar = useAviso();
  const [baixando, setBaixando] = useState(false);
  return (
    <Button
      type="button"
      variant="secundario"
      className="max-sm:min-h-11"
      ocupado={baixando ? 'Baixando…' : undefined}
      onClick={() => {
        setBaixando(true);
        baixar()
          .catch((e: unknown) => !foiCancelado(e) && avisar({ texto: mensagemDe(e), erro: true }))
          .finally(() => setBaixando(false));
      }}
    >
      <Download aria-hidden />
      Exportar planilha
    </Button>
  );
}
