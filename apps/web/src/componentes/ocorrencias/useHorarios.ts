// Os horários da guarnição (6.210.2): o toque grava a hora de agora, "Desfazer" tira o último e "Ajustar hora" muda a hora gravada (tira e grava de novo, porque a API só
// desfaz o último). A tela guarda só o último toque, que é o único que se desfaz, e só enquanto a ocorrência mostra o que ele gravou.
import type { EmpenhoDaOcorrencia, HorarioDaGuarnicao } from 'contratos';
import { recusaDoHorario } from 'dominio';
import { useEffect, useRef, useState } from 'react';
import { ErroApi, mensagemDe } from '@/api/cliente';
import { useFila } from '@/api/fila-sem-sinal';
import type { Acoes } from '@/api/ocorrencias';
import { useAviso } from '@/componentes/resposta/useAviso';
import { ajustarToque, tirarToque } from '@/lib/fila-sem-sinal';
import { ROTULO_DO_HORARIO, ultimoMarcado } from './formatos';

export type Toque = { empenhoId: string; horario: HorarioDaGuarnicao; em: string };

/** O toque ainda é o que está gravado: o horário dele é o último do empenho, com a mesma hora. Se outra pessoa mexeu, não se desfaz nem se ajusta por cima. */
export const toqueAindaVale = (e: EmpenhoDaOcorrencia, toque: Toque | null): boolean =>
  !!toque && toque.empenhoId === e.id && ultimoMarcado(e) === toque.horario && Date.parse(e.tempos[toque.horario]!) === Date.parse(toque.em);

/** Depois de um toque gravado o botão já é o próximo horário: fica desligado um instante, para o toque duplo não o gravar também. */
const PAUSA_DEPOIS_DO_TOQUE = 2000;
/** A recusa da API que diz que o horário continua gravado. */
const JA_REGISTRADO = 'Este horário já foi registrado.';

export function useHorarios(acoes: Acoes) {
  const avisar = useAviso();
  const fila = useFila();
  const [toque, setToque] = useState<Toque | null>(null);
  const [gravando, setGravando] = useState(false);
  const [emPausa, setEmPausa] = useState<string[]>([]);
  const relogios = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => relogios.current.forEach(clearTimeout), []);
  const pausar = (empenhoId: string) => {
    setEmPausa((ids) => [...ids, empenhoId]);
    relogios.current.push(setTimeout(() => setEmPausa((ids) => ids.filter((x) => x !== empenhoId)), PAUSA_DEPOIS_DO_TOQUE));
  };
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
    /** Os botões que marcam horário neste empenho estão desligados (gravando, ou logo depois de um toque). */
    desligado: (empenhoId: string) => gravando || emPausa.includes(empenhoId),
    marcar: (empenhoId: string, horario: HorarioDaGuarnicao) =>
      fazer(async () => {
        const em = new Date().toISOString();
        await acoes.marcarHorario(empenhoId, { horario, em });
        setToque({ empenhoId, horario, em });
        pausar(empenhoId);
      }),
    desfazer: () =>
      fazer(async () => {
        if (!toque) return;
        // o toque ainda não foi enviado (sem sinal): sai da fila, e nada vai para a API (decisão 6)
        if (!fila.trocarItens((itens) => tirarToque(itens, toque.empenhoId, toque.horario))) await acoes.desfazerHorario(toque.empenhoId, toque.horario);
        setToque(null);
      }),
    /** A frase da recusa (a janela a mostra), ou null se a hora foi trocada. */
    ajustar: async (empenho: EmpenhoDaOcorrencia, em: string): Promise<string | null> => {
      if (!toque) return null;
      if (!toqueAindaVale(empenho, toque)) return 'Este horário mudou depois do seu toque. Feche e confira.';
      const { empenhoId, horario } = toque;
      const recusa = recusaDoHorario({ ...empenho.tempos, [horario]: null }, empenho.empenhadaEm, horario, em);
      if (recusa) return recusa;
      // o toque ainda não foi enviado: só a hora do item muda (decisão 6)
      if (fila.trocarItens((itens) => ajustarToque(itens, empenhoId, horario, em))) {
        setToque({ empenhoId, horario, em });
        return null;
      }
      // a hora nova não entrou (ou não se sabe se a de antes saiu): a de antes volta, para o horário não se perder
      const voltar = async (falha: unknown): Promise<string> => {
        try {
          await acoes.marcarHorario(empenhoId, { horario, em: toque.em });
        } catch (e) {
          if (mensagemDe(e) !== JA_REGISTRADO) {
            setToque(null);
            avisar({ texto: `O horário de ${ROTULO_DO_HORARIO[horario]} foi apagado. Marque de novo e ajuste a hora.`, erro: true });
          }
        }
        return mensagemDe(falha);
      };
      try {
        await acoes.desfazerHorario(empenhoId, horario);
      } catch (e) {
        // recusado pela API, nada saiu; sem a resposta dela, pode ter saído
        const recusado = e instanceof ErroApi && e.status > 0 && e.status < 500;
        return recusado ? mensagemDe(e) : voltar(e);
      }
      try {
        await acoes.marcarHorario(empenhoId, { horario, em });
      } catch (e) {
        return voltar(e);
      }
      setToque({ empenhoId, horario, em });
      return null;
    },
  };
}
export type Horarios = ReturnType<typeof useHorarios>;
