// Os horários da guarnição (6.210.2): o toque grava a hora de agora, "Desfazer" tira o último e "Ajustar hora" muda a hora gravada (tira e grava de novo, porque a API só
// desfaz o último). A tela guarda só o último toque, que é o único que se desfaz.
import type { EmpenhoDaOcorrencia, HorarioDaGuarnicao } from 'contratos';
import { recusaDoHorario } from 'dominio';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import type { Acoes } from '@/api/ocorrencias';
import { useAviso } from '@/componentes/resposta/useAviso';

export type Toque = { empenhoId: string; horario: HorarioDaGuarnicao; em: string };

export function useHorarios(acoes: Acoes) {
  const avisar = useAviso();
  const [toque, setToque] = useState<Toque | null>(null);
  const [gravando, setGravando] = useState(false);
  const fazer = async (f: () => Promise<void>) => {
    if (gravando) return;
    setGravando(true);
    try {
      await f();
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    } finally {
      setGravando(false);
    }
  };

  return {
    toque,
    gravando,
    marcar: (empenhoId: string, horario: HorarioDaGuarnicao) =>
      fazer(async () => {
        const em = new Date().toISOString();
        await acoes.marcarHorario(empenhoId, { horario, em });
        setToque({ empenhoId, horario, em });
      }),
    desfazer: () =>
      fazer(async () => {
        if (!toque) return;
        await acoes.desfazerHorario(toque.empenhoId, toque.horario);
        setToque(null);
      }),
    /** A frase da recusa (a janela a mostra), ou null se a hora foi trocada. */
    ajustar: async (empenho: EmpenhoDaOcorrencia, em: string): Promise<string | null> => {
      if (!toque) return null;
      const recusa = recusaDoHorario({ ...empenho.tempos, [toque.horario]: null }, empenho.empenhadaEm, toque.horario, em);
      if (recusa) return recusa;
      try {
        await acoes.desfazerHorario(toque.empenhoId, toque.horario);
        try {
          await acoes.marcarHorario(toque.empenhoId, { horario: toque.horario, em });
        } catch (e) {
          // a hora nova não entrou: a de antes volta, para o horário não se perder
          await acoes.marcarHorario(toque.empenhoId, { horario: toque.horario, em: toque.em });
          throw e;
        }
        setToque({ ...toque, em });
        return null;
      } catch (e) {
        return mensagemDe(e);
      }
    },
  };
}
export type Horarios = ReturnType<typeof useHorarios>;
