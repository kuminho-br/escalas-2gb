// Baixar a guarnição (6.210.2), por quem despacha ou pelo chefe: ela fica indisponível até alguém marcar "Voltou ao serviço". A escala não muda.
import type { GuarnicaoDoDia } from 'contratos';
import { useState } from 'react';
import { mensagemComCampo } from '@/api/cliente';
import type { Acoes } from '@/api/ocorrencias';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { hora, instanteDaHora, useAgora } from './formatos';
import { nomeDaGuarnicao } from './GuarnicoesDoDia';
import { Janela } from './Janela';

export function BaixarGuarnicao({ guarnicao: g, quem, acoes, aoFechar }: { guarnicao: GuarnicaoDoDia; /** quem abre a tela, no rodapé */ quem: string; acoes: Acoes; aoFechar: () => void }) {
  const avisar = useAviso();
  const agora = useAgora();
  const [motivo, setMotivo] = useState('');
  const [volta, setVolta] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const viatura = nomeDaGuarnicao(g);

  async function salvar() {
    if (!motivo.trim()) return setErro('Diga o motivo.');
    setSalvando(true);
    setErro(null);
    try {
      await acoes.baixar(g.id, { motivo: motivo.trim(), previsaoDeVolta: volta ? instanteDaHora(volta, new Date(), { de: new Date() }) : null });
      avisar({ texto: `${viatura} baixada.` });
      aoFechar();
    } catch (e) {
      setErro(mensagemComCampo(e));
      setSalvando(false);
    }
  }

  return (
    <Janela
      titulo={`Baixar a ${viatura}`}
      descricao={'A guarnição fica indisponível até alguém marcar "Voltou ao serviço". A escala não muda.'}
      aoFechar={aoFechar}
      aoEnviar={() => void salvar()}
      erro={erro}
      nota={`Marcada por ${quem}, às ${hora(agora)}`}
      rodape={
        <>
          <Button type="button" variant="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" ocupado={salvando ? 'Baixando…' : undefined}>
            Baixar guarnição
          </Button>
        </>
      }
    >
      <div className="grid gap-1.5">
        <Label htmlFor="oc-baixa-motivo">Motivo</Label>
        <Input id="oc-baixa-motivo" value={motivo} maxLength={300} placeholder="Pane, abastecimento, falta de material…" onChange={(e) => setMotivo(e.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="oc-baixa-volta">Previsão de volta (opcional)</Label>
        <Input id="oc-baixa-volta" type="time" value={volta} onChange={(e) => setVolta(e.target.value)} />
      </div>
    </Janela>
  );
}
