import { useQueryClient } from '@tanstack/react-query';
import type { Cota, DiaDaCota } from 'contratos';
import { useState } from 'react';
import { mensagemComCampo } from '@/api/cliente';
import { atualizarCotas, consultaCotas, trocarDiasDaCota } from '@/api/cotas';
import { useAviso } from '@/componentes/resposta/useAviso';

/** Um dia do rascunho: a meta (`minimo`) e o teto (`maximo`). O dia sem cota (6.296) tem meta 0 e máximo 0. */
export type DiaDoRascunho = { minimo: number; maximo: number | null };
export type Rascunho = Record<string, DiaDoRascunho>;

const doRascunho = (dias: DiaDaCota[]): Rascunho => Object.fromEntries(dias.map((d) => [d.data, { minimo: d.minimo, maximo: d.maximo }]));
const paraLista = (r: Rascunho): DiaDaCota[] => Object.keys(r).sort().map((data) => ({ data, minimo: r[data]!.minimo, maximo: r[data]!.maximo }));
/** Os dois dias são diferentes? Um dia que existe só de um lado também é. */
const diferente = (a: DiaDoRascunho | undefined, b: DiaDoRascunho | undefined) => a?.minimo !== b?.minimo || a?.maximo !== b?.maximo;

/**
 * O rascunho dos dias de uma cota (6.297, a lógica de meta e máximo que era do calendário flutuante da 6.81): o que se muda nos dias fica aqui e só grava no `salvar`; `descartar` volta ao
 * salvo. `mudancas` conta os dias diferentes do salvo (um dia que volta ao que estava deixa de contar). O hook mora no detalhe da cota, porque a barra "Salvar os dias" e a pergunta ao trocar
 * de cota ou de mês precisam dele. A meta nunca passa o máximo do dia: subir a meta por cima do máximo leva o máximo junto.
 *
 * Quando a lista da tela chega diferente (outro escalante gravou), o rascunho sem mudanças acompanha; com mudanças, fica como a pessoa deixou (o "salvo" que vale é o de quando ela começou).
 * Com erro ao gravar, o rascunho fica e `erro` traz a frase do servidor.
 */
export function useRascunhoDosDias(cota: Cota, unidadeId: string) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [salvo, setSalvo] = useState<Rascunho>(() => doRascunho(cota.dias));
  const [rascunho, setRascunho] = useState<Rascunho>(() => doRascunho(cota.dias));
  const [visto, setVisto] = useState<DiaDaCota[]>(cota.dias);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const datas = new Set([...Object.keys(salvo), ...Object.keys(rascunho)]);
  const mudancas = [...datas].filter((d) => diferente(salvo[d], rascunho[d])).length;

  if (cota.dias !== visto && JSON.stringify(cota.dias) !== JSON.stringify(visto)) {
    setVisto(cota.dias);
    if (mudancas === 0) {
      setSalvo(doRascunho(cota.dias));
      setRascunho(doRascunho(cota.dias));
    }
  }

  function mudarMeta(data: string, n: number) {
    setRascunho((atual) => {
      const { [data]: anterior, ...resto } = atual;
      if (n <= 0) return resto;
      // o máximo nunca fica abaixo da meta: subir a meta por cima dele leva o máximo junto
      const maximo = anterior?.maximo != null && anterior.maximo < n ? n : (anterior?.maximo ?? null);
      return { ...resto, [data]: { minimo: n, maximo } };
    });
  }

  function mudarMaximo(data: string, texto: string) {
    setRascunho((atual) => (atual[data] ? { ...atual, [data]: { ...atual[data]!, maximo: texto === '' ? null : Number(texto) } } : atual));
  }

  /** Ao sair do campo: o máximo que ficou abaixo da meta (ou fora do que o servidor aceita) volta a ser a meta. */
  function acertarMaximo(data: string) {
    setRascunho((atual) => {
      const d = atual[data];
      if (!d || d.maximo === null || (Number.isInteger(d.maximo) && d.maximo >= d.minimo)) return atual;
      return { ...atual, [data]: { ...d, maximo: d.minimo } };
    });
  }

  /** O dia sem cota (6.296): meta 0 e máximo 0. Desmarcar tira o dia (volta a valer a cota do mês). */
  function marcarSemCota(data: string, sim: boolean) {
    setRascunho((atual) => {
      const { [data]: _, ...resto } = atual;
      return sim ? { ...resto, [data]: { minimo: 0, maximo: 0 } } : resto;
    });
  }

  /** Os dias já trocados para este mês: leva os que o rascunho ainda não tem, sem trocar os que já têm. */
  function copiarDias(dias: DiaDaCota[]) {
    setRascunho((atual) => {
      const novos: Rascunho = {};
      for (const d of dias) if (!(d.data in atual)) novos[d.data] = { minimo: d.minimo, maximo: d.maximo };
      return { ...novos, ...atual };
    });
  }

  /** Volta aos dias que a lista da tela tem agora (e não aos de quando se começou: outro escalante pode ter gravado no meio). */
  function descartar() {
    const agora = doRascunho(cota.dias);
    setSalvo(agora);
    setRascunho(agora);
    setVisto(cota.dias);
    setErro(null);
  }

  async function salvar() {
    if (cota.id === null) return;
    setErro(null);
    setSalvando(true);
    try {
      const gravada = await trocarDiasDaCota(cota.id, paraLista(rascunho));
      // a lista da tela já recebe a cota gravada: o calendário mostra os dias novos sem esperar a lista voltar do servidor
      queryClient.setQueryData(consultaCotas(unidadeId, cota.mes).queryKey, (atual) => atual?.map((c) => (c.id === gravada.id ? gravada : c)));
      atualizarCotas(queryClient);
      avisar({ texto: `Dias da cota de ${cota.servico} salvos.` });
      setSalvo(doRascunho(gravada.dias));
      setRascunho(doRascunho(gravada.dias));
      setVisto(gravada.dias);
    } catch (err) {
      setErro(mensagemComCampo(err));
    } finally {
      setSalvando(false);
    }
  }

  return {
    rascunho,
    /** os dias do rascunho em lista, na ordem da data (a mesma que se grava) */
    lista: paraLista(rascunho),
    mudancas,
    /** este dia está diferente do salvo? */
    mudou: (data: string) => diferente(salvo[data], rascunho[data]),
    /** este dia está salvo como sem cota? (marcá-lo de novo não confere de novo quem está escalado: a alocação pode ter vindo antes da regra) */
    eraSemCota: (data: string) => salvo[data]?.maximo === 0,
    mudarMeta,
    mudarMaximo,
    acertarMaximo,
    marcarSemCota,
    copiarDias,
    descartar,
    salvar,
    salvando,
    erro,
  };
}

export type RascunhoDosDias = ReturnType<typeof useRascunhoDosDias>;
