// A fila sem sinal do registro de ocorrências (6.210.5), a parte pura. Sem sinal, cada coisa que a pessoa faz vira um item guardado no aparelho, com a hora do toque; a tela mostra a última leitura do servidor
// com os itens ainda não enviados deitados por cima, na ordem, como o servidor faria (`aplicarFila`). Quando o servidor já tem o item (o mesmo id, ou o mesmo horário), a leitura vale e o item não se repete.
import type {
  AlteracaoDaOcorrencia, BaixaDaGuarnicao, CatalogosDeOcorrencias, EmpenhoDaOcorrencia, FinalizacaoDaOcorrencia, GuarnicaoDoDia, HorarioDaGuarnicao, NovaOcorrencia, NovoAndamento, NovoEmpenho, NovoHorario, Ocorrencia,
  ServicoDeOcorrencias,
} from 'contratos';
import { diaDeServico, horariosSeguintes, turnoDoMapa, ultimoHorario } from 'dominio';
import { ROTULO_DO_HORARIO, tituloDe } from '@/componentes/ocorrencias/formatos';

export type AcaoDaFila =
  | { tipo: 'acionar'; corpo: NovaOcorrencia & { id: string; acionadaEm: string } }
  | { tipo: 'alterar'; ocorrenciaId: string; corpo: AlteracaoDaOcorrencia }
  | { tipo: 'andamento'; ocorrenciaId: string; corpo: NovoAndamento & { id: string } }
  | { tipo: 'finalizar'; ocorrenciaId: string; corpo: FinalizacaoDaOcorrencia }
  | { tipo: 'reabrir'; ocorrenciaId: string }
  | { tipo: 'empenhar'; ocorrenciaId: string; corpo: NovoEmpenho & { id: string; empenhadaEm?: string } }
  | { tipo: 'horario'; empenhoId: string; corpo: NovoHorario }
  | { tipo: 'desfazer'; empenhoId: string; horario: HorarioDaGuarnicao }
  | { tipo: 'baixar'; modeloId: string; corpo: BaixaDaGuarnicao }
  | { tipo: 'voltou'; modeloId: string; /** a hora do toque: a volta vale a hora em que a pessoa tocou, e não a do envio */ em?: string };

/** Um item da fila: a chave do pedido (o uuid que a API reserva), a hora em que a pessoa fez, a ação e, se o servidor recusou na chegada, a frase dele. */
/** De que mundo é o item (6.244.2): o real, ou o espelho (o modo de teste de um módulo em desenvolvimento, ou o Laboratório). Um item só é enviado no mundo em que foi feito. */
export type MundoDoItem = 'real' | 'espelho';
export type ItemDaFila = { chave: string; feitoEm: string; acao: AcaoDaFila; recusa: string | null; /** o mundo em que a pessoa fez; o item guardado antes de existir este campo vale como `'real'` */ mundo?: MundoDoItem; /** quantas vezes o servidor respondeu com erro 5xx a este item (depois de algumas, vai para "Não entraram") */ falhas?: number };

/**
 * 9.1.1: a fila fica guardada no aparelho. O que foi guardado antes da troca de nomes tem `guarnicaoId` (o id do MODELO) na ação (baixar e voltou) e no corpo do empenho; hoje a chave é `modeloId`.
 * Lê o antigo como o novo, para o que já estava na fila seguir valendo; o item que não tem o nome antigo volta o mesmo objeto.
 */
export function comNomesNovos(item: ItemDaFila): ItemDaFila {
  const renomear = (o: Record<string, unknown>): Record<string, unknown> => {
    if (!('guarnicaoId' in o) || 'modeloId' in o) return o;
    const { guarnicaoId, ...resto } = o;
    return { ...resto, modeloId: guarnicaoId };
  };
  const acao = item.acao as unknown as Record<string, unknown>;
  const corpo = acao.corpo && typeof acao.corpo === 'object' ? (acao.corpo as Record<string, unknown>) : null;
  const acaoNova = renomear(acao);
  const corpoNovo = corpo ? renomear(corpo) : null;
  if (acaoNova === acao && corpoNovo === corpo) return item;
  return { ...item, acao: (corpoNovo ? { ...acaoNova, corpo: corpoNovo } : acaoNova) as unknown as AcaoDaFila };
}

/** O que a tela ainda não tem do servidor, para o selo "Não enviado". */
export type Pendentes = { ocorrencias: Set<string>; andamentos: Set<string>; empenhos: Set<string>; /** `${empenhoId}:${horario}` */ horarios: Set<string>; guarnicoes: Set<string> };
export type ServicoNaTela = ServicoDeOcorrencias & { pendentes: Pendentes };

const VOCE = 'Você';

/** O método, o caminho e o corpo do pedido de cada ação. */
/** O mundo do item; sem o campo (item antigo), `'real'`. */
export const mundoDoItem = (item: Pick<ItemDaFila, 'mundo'>): MundoDoItem => item.mundo ?? 'real';

export function rotaDoItem(a: AcaoDaFila): { metodo: 'POST' | 'PATCH' | 'DELETE'; caminho: string; corpo?: unknown } {
  switch (a.tipo) {
    case 'acionar': return { metodo: 'POST', caminho: '/api/ocorrencias', corpo: a.corpo };
    case 'alterar': return { metodo: 'PATCH', caminho: `/api/ocorrencias/${a.ocorrenciaId}`, corpo: a.corpo };
    case 'andamento': return { metodo: 'POST', caminho: `/api/ocorrencias/${a.ocorrenciaId}/andamentos`, corpo: a.corpo };
    case 'finalizar': return { metodo: 'POST', caminho: `/api/ocorrencias/${a.ocorrenciaId}/finalizar`, corpo: a.corpo };
    case 'reabrir': return { metodo: 'POST', caminho: `/api/ocorrencias/${a.ocorrenciaId}/reabrir` };
    case 'empenhar': return { metodo: 'POST', caminho: `/api/ocorrencias/${a.ocorrenciaId}/empenhos`, corpo: a.corpo };
    case 'horario': return { metodo: 'POST', caminho: `/api/empenhos/${a.empenhoId}/horarios`, corpo: a.corpo };
    case 'desfazer': return { metodo: 'DELETE', caminho: `/api/empenhos/${a.empenhoId}/horarios/${a.horario}` };
    case 'baixar': return { metodo: 'POST', caminho: `/api/guarnicoes/${a.modeloId}/baixa`, corpo: a.corpo };
    case 'voltou': return { metodo: 'POST', caminho: `/api/guarnicoes/${a.modeloId}/voltou`, ...(a.em ? { corpo: { em: a.em } } : {}) };
  }
}

/** A hora do toque (um instante ISO): a que o próprio item carrega; nas ações sem hora, a em que a pessoa as fez. */
export function horaDoItem(item: ItemDaFila): string {
  const a = item.acao;
  switch (a.tipo) {
    case 'acionar': return a.corpo.acionadaEm;
    case 'andamento': return a.corpo.quando!;
    case 'finalizar': return a.corpo.encerradaEm;
    case 'empenhar': return a.corpo.empenhadaEm ?? item.feitoEm;
    case 'horario': return a.corpo.em;
    case 'baixar': return a.corpo.em ?? item.feitoEm;
    case 'voltou': return a.em ?? item.feitoEm;
    default: return item.feitoEm;
  }
}

const semTempos = (): EmpenhoDaOcorrencia['tempos'] => ({ saiu_do_quartel: null, chegou_ao_local: null, saiu_do_local: null, chegou_ao_hospital: null, saiu_do_hospital: null, chegou_no_zero: null });
const guarnicaoDe = (g: GuarnicaoDoDia): EmpenhoDaOcorrencia['guarnicao'] => ({ id: g.id, nome: g.nome, unidadeId: g.unidadeId, unidadeSigla: g.unidadeSigla, viatura: g.viatura, tipoViatura: g.tipoViatura, telefoneFuncional: g.telefoneFuncional });
const nomeDaGuarnicao = (g: { viatura: string | null; nome: string }) => g.viatura ?? g.nome;

/** O que a tela mostra de cada ocorrência: o título e a cidade. */
const rotuloDaOcorrencia = (o: Ocorrencia) => `${tituloDe(o)}, ${o.municipio.nome}`;

/** O texto do item na lista "o que falta enviar", como no mockup. `catalogos` dá o nome do motivo da finalização. */
export function descricaoDoItem(item: ItemDaFila, servico: ServicoDeOcorrencias | undefined, catalogos?: CatalogosDeOcorrencias): string {
  const a = item.acao;
  const ocorrencias = servico?.ocorrencias ?? [];
  const achar = (id: string) => ocorrencias.find((o) => o.id === id);
  const rotulo = (id: string) => { const o = achar(id); return o ? rotuloDaOcorrencia(o) : null; };
  switch (a.tipo) {
    case 'acionar': { const r = rotulo(a.corpo.id); return r ? `Ocorrência nova: ${r}` : 'Ocorrência nova'; }
    case 'alterar': { const r = rotulo(a.ocorrenciaId); return r ? `Acionamento corrigido na ocorrência ${r}` : 'Acionamento corrigido numa ocorrência'; }
    case 'andamento': { const r = rotulo(a.ocorrenciaId); return r ? `Andamento na ocorrência ${r}` : 'Andamento numa ocorrência'; }
    case 'finalizar': {
      const r = rotulo(a.ocorrenciaId);
      const motivo = catalogos?.motivos.find((m) => m.id === a.corpo.motivoId)?.nome;
      return `${r ? `Ocorrência ${r}` : 'Uma ocorrência'} finalizada${motivo ? ` como ${motivo}` : ''}`;
    }
    case 'reabrir': { const r = rotulo(a.ocorrenciaId); return r ? `Ocorrência ${r} reaberta` : 'Uma ocorrência reaberta'; }
    case 'empenhar': {
      const g = servico?.guarnicoes.find((x) => x.id === a.corpo.modeloId);
      const r = rotulo(a.ocorrenciaId);
      return `${g ? nomeDaGuarnicao(g) : 'Uma guarnição'} empenhada${r ? ` na ocorrência ${r}` : ' numa ocorrência'}`;
    }
    case 'horario':
    case 'desfazer': {
      const h = a.tipo === 'horario' ? a.corpo.horario : a.horario;
      const dono = ocorrencias.flatMap((o) => o.empenhos.map((e) => ({ o, e }))).find((x) => x.e.id === a.empenhoId);
      const quem = dono ? `${nomeDaGuarnicao(dono.e.guarnicao)}: ` : '';
      const onde = dono ? ` na ocorrência ${rotuloDaOcorrencia(dono.o)}` : '';
      return a.tipo === 'horario' ? `${quem}"${ROTULO_DO_HORARIO[h]}"${onde}` : `${quem}"${ROTULO_DO_HORARIO[h]}" desfeito${onde}`;
    }
    case 'baixar': { const g = servico?.guarnicoes.find((x) => x.id === a.modeloId); return `${g ? nomeDaGuarnicao(g) : 'Uma guarnição'} baixada: ${a.corpo.motivo}`; }
    case 'voltou': { const g = servico?.guarnicoes.find((x) => x.id === a.modeloId); return `${g ? nomeDaGuarnicao(g) : 'Uma guarnição'} voltou ao serviço`; }
  }
}

/** Tira da fila o item do toque (o "Desfazer" de um horário ainda não enviado). `null`: o toque não está na fila. */
export function tirarToque(itens: ItemDaFila[], empenhoId: string, horario: HorarioDaGuarnicao): ItemDaFila[] | null {
  const i = itens.findIndex((x) => x.acao.tipo === 'horario' && x.acao.empenhoId === empenhoId && x.acao.corpo.horario === horario && !x.recusa);
  return i < 0 ? null : itens.filter((_, j) => j !== i);
}

/** Troca a hora do toque ainda não enviado. `null`: o toque não está na fila. */
export function ajustarToque(itens: ItemDaFila[], empenhoId: string, horario: HorarioDaGuarnicao, em: string): ItemDaFila[] | null {
  const i = itens.findIndex((x) => x.acao.tipo === 'horario' && x.acao.empenhoId === empenhoId && x.acao.corpo.horario === horario && !x.recusa);
  if (i < 0) return null;
  return itens.map((x, j) => (j === i && x.acao.tipo === 'horario' ? { ...x, acao: { ...x.acao, corpo: { ...x.acao.corpo, em } } } : x));
}

/** Os itens que dependem de um acionamento que o sistema recusou: os da mesma ocorrência (pelo `ocorrenciaId`) e os dos empenhos criados nela (pelo `empenhoId`). Sem a ocorrência, nenhum deles entra. */
export function dependentesDoAcionamento(itens: ItemDaFila[], acionamento: ItemDaFila): string[] {
  if (acionamento.acao.tipo !== 'acionar') return [];
  const ocorrenciaId = acionamento.acao.corpo.id;
  const empenhos = new Set(itens.flatMap((i) => (i.acao.tipo === 'empenhar' && i.acao.ocorrenciaId === ocorrenciaId ? [i.acao.corpo.id] : [])));
  return itens
    .filter((i) => i.chave !== acionamento.chave && !i.recusa)
    .filter((i) => {
      const a = i.acao;
      if ('ocorrenciaId' in a) return a.ocorrenciaId === ocorrenciaId;
      if ('empenhoId' in a) return empenhos.has(a.empenhoId);
      return false;
    })
    .map((i) => i.chave);
}

const pendentesVazios = (): Pendentes => ({ ocorrencias: new Set(), andamentos: new Set(), empenhos: new Set(), horarios: new Set(), guarnicoes: new Set() });

/** Deita os itens ainda não enviados (e não recusados) sobre a leitura, na ordem. O item cujo alvo não está na leitura é pulado (fica na fila); o que a leitura já tem não se repete. */
export function aplicarFila(servico: ServicoDeOcorrencias, itens: ItemDaFila[], catalogos: CatalogosDeOcorrencias | undefined): ServicoNaTela {
  const pendentes = pendentesVazios();
  let ocorrencias = [...servico.ocorrencias];
  let guarnicoes = [...servico.guarnicoes];
  const nomeado = <T extends { id: string; nome: string }>(lista: T[] | undefined, id: string | null | undefined): { id: string; nome: string } | null => {
    const x = id ? lista?.find((y) => y.id === id) : undefined;
    return x ? { id: x.id, nome: x.nome } : id ? { id, nome: '' } : null;
  };
  const trocar = (id: string, f: (o: Ocorrencia) => Ocorrencia) => {
    ocorrencias = ocorrencias.map((o) => (o.id === id ? f(o) : o));
    pendentes.ocorrencias.add(id);
  };
  const trocarGuarnicao = (id: string, f: (g: GuarnicaoDoDia) => GuarnicaoDoDia) => {
    guarnicoes = guarnicoes.map((g) => (g.id === id ? f(g) : g));
  };
  const dono = (empenhoId: string) => ocorrencias.find((o) => o.empenhos.some((e) => e.id === empenhoId));
  const trocarEmpenho = (empenhoId: string, f: (e: EmpenhoDaOcorrencia) => EmpenhoDaOcorrencia) => {
    const o = dono(empenhoId)!;
    trocar(o.id, (x) => ({ ...x, empenhos: x.empenhos.map((e) => (e.id === empenhoId ? f(e) : e)) }));
  };
  const classificacao = (naturezaId: string, grupoId: string | null | undefined, subgrupoId: string | null | undefined) => {
    const natureza = catalogos?.naturezas.find((n) => n.id === naturezaId);
    const grupo = natureza?.grupos.find((g) => g.id === grupoId);
    const sub = grupo?.subgrupos.find((s) => s.id === subgrupoId);
    return {
      natureza: nomeado(catalogos?.naturezas, naturezaId)!,
      grupo: grupoId ? { id: grupoId, nome: grupo?.nome ?? '' } : null,
      subgrupo: subgrupoId ? { id: subgrupoId, nome: sub?.nome ?? '', pedeArea: sub?.pedeArea ?? false } : null,
    };
  };
  /** O estado do painel de uma guarnição pelo empenho aberto dela. */
  const fasePeloEmpenho = (g: GuarnicaoDoDia, o: Ocorrencia, e: EmpenhoDaOcorrencia): GuarnicaoDoDia => {
    const ultimo = ultimoHorario(e.tempos);
    if (e.tempos.chegou_no_zero) return { ...g, situacao: { tipo: 'disponivel' }, empenhoAbertoId: null };
    return { ...g, empenhoAbertoId: e.id, situacao: { tipo: 'empenhada', ocorrenciaId: o.id, natureza: o.natureza.nome, fase: ultimo ?? 'empenhada', desde: ultimo ? e.tempos[ultimo]! : e.empenhadaEm } };
  };

  for (const item of itens) {
    if (item.recusa) continue;
    const a = item.acao;
    switch (a.tipo) {
      case 'acionar': {
        if (ocorrencias.some((o) => o.id === a.corpo.id)) break;
        const d = a.corpo;
        const instante = new Date(d.acionadaEm);
        const c = classificacao(d.naturezaId, d.grupoId, d.subgrupoId);
        const unidade = catalogos?.unidades.find((u) => u.id === d.unidadeId) ?? catalogos?.arvore.find((u) => u.id === d.unidadeId);
        const nova: Ocorrencia = {
          id: d.id, unidade: { id: d.unidadeId, sigla: unidade?.sigla ?? '' }, municipio: { codigoIbge: d.codigoIbge, nome: catalogos?.municipios.find((m) => m.codigoIbge === d.codigoIbge)?.nome ?? '' },
          ...c, outro: d.outro ?? null, estado: 'acionada', acionadaEm: d.acionadaEm, diaDeServico: diaDeServico(instante), turnoDoMapa: turnoDoMapa(instante),
          endereco: d.endereco ?? null, latitude: d.latitude ?? null, longitude: d.longitude ?? null, relato: d.relato ?? null, origemDoChamado: d.origemDoChamado ?? null, protocoloExterno: d.protocoloExterno ?? null,
          numeroDeVitimas: d.numeroDeVitimas ?? null, estadoDasVitimas: d.estadoDasVitimas ?? null, vitimasOmitidas: false, oficialAcionado: d.oficialAcionado ?? null, registradaPor: VOCE,
          encerramento: null, encerramentoAnterior: null, andamentos: [], empenhos: [],
          pode: { acionamento: true, andamento: true, encerramento: true, reabrir: false, anular: false, empenhar: true }, atualizadoEm: item.feitoEm,
        };
        ocorrencias = [nova, ...ocorrencias];
        pendentes.ocorrencias.add(d.id);
        break;
      }
      case 'alterar': {
        if (!ocorrencias.some((o) => o.id === a.ocorrenciaId)) break;
        const d = a.corpo;
        trocar(a.ocorrenciaId, (o) => {
          const c = d.naturezaId || d.grupoId !== undefined || d.subgrupoId !== undefined
            ? classificacao(d.naturezaId ?? o.natureza.id, d.grupoId === undefined ? o.grupo?.id : d.grupoId, d.subgrupoId === undefined ? o.subgrupo?.id : d.subgrupoId)
            : {};
          return {
            ...o, ...c,
            ...(d.codigoIbge ? { municipio: { codigoIbge: d.codigoIbge, nome: catalogos?.municipios.find((m) => m.codigoIbge === d.codigoIbge)?.nome ?? '' } } : {}),
            ...(d.unidadeId ? { unidade: { id: d.unidadeId, sigla: catalogos?.unidades.find((u) => u.id === d.unidadeId)?.sigla ?? o.unidade.sigla } } : {}),
            ...(d.outro !== undefined ? { outro: d.outro } : {}), ...(d.acionadaEm ? { acionadaEm: d.acionadaEm, diaDeServico: diaDeServico(new Date(d.acionadaEm)), turnoDoMapa: turnoDoMapa(new Date(d.acionadaEm)) } : {}),
            ...(d.endereco !== undefined ? { endereco: d.endereco } : {}), ...(d.latitude !== undefined ? { latitude: d.latitude } : {}), ...(d.longitude !== undefined ? { longitude: d.longitude } : {}),
            ...(d.relato !== undefined ? { relato: d.relato } : {}), ...(d.origemDoChamado !== undefined ? { origemDoChamado: d.origemDoChamado } : {}), ...(d.protocoloExterno !== undefined ? { protocoloExterno: d.protocoloExterno } : {}),
            ...(d.numeroDeVitimas !== undefined ? { numeroDeVitimas: d.numeroDeVitimas } : {}), ...(d.estadoDasVitimas !== undefined ? { estadoDasVitimas: d.estadoDasVitimas } : {}),
            ...(d.oficialAcionado !== undefined ? { oficialAcionado: d.oficialAcionado } : {}),
          };
        });
        break;
      }
      case 'andamento': {
        const o = ocorrencias.find((x) => x.id === a.ocorrenciaId);
        if (!o || o.andamentos.some((x) => x.id === a.corpo.id)) break;
        const c = a.corpo;
        trocar(o.id, (x) => ({
          ...x, estado: x.estado === 'finalizada' ? x.estado : 'em_andamento',
          andamentos: [...x.andamentos, { id: c.id, quando: c.quando!, registradoPor: VOCE, situacao: c.situacao ?? null, acoes: c.acoes ?? null, riscos: c.riscos ?? null, precisaReforco: c.precisaReforco ?? null, apoio: c.apoio ?? null, previsao: c.previsao ?? null }],
        }));
        pendentes.andamentos.add(c.id);
        break;
      }
      case 'finalizar': {
        const o = ocorrencias.find((x) => x.id === a.ocorrenciaId);
        // o servidor já a finalizou nesse instante: a leitura vale
        if (!o || (o.estado === 'finalizada' && o.encerramento?.encerradaEm === a.corpo.encerradaEm)) break;
        const d = a.corpo;
        const motivo = catalogos?.motivos.find((m) => m.id === d.motivoId);
        trocar(o.id, (x) => ({
          ...x, ...(d.naturezaId ? classificacao(d.naturezaId, d.grupoId, d.subgrupoId) : {}), ...(d.outro !== undefined ? { outro: d.outro } : {}), estado: 'finalizada',
          encerramento: {
            encerradaEm: d.encerradaEm, motivo: { id: d.motivoId, nome: motivo?.nome ?? '', contaNoMapa: motivo?.contaNoMapa ?? 'pela_natureza' }, resumoFinal: d.resumoFinal ?? null, danosMateriais: d.danosMateriais ?? null,
            houveApoio: d.houveApoio ?? null, apoioQuais: d.apoioQuais ?? null, causaProvavel: d.causaProvavel ?? null, situacaoDoLocal: d.situacaoDoLocal ?? null, avcb: d.avcb ?? null,
            areaAtingida: d.areaAtingida ?? null, areaUnidade: d.areaUnidade ?? null, finalizadaPor: VOCE,
          },
          pode: { ...x.pode, andamento: false, empenhar: false, reabrir: true },
        }));
        break;
      }
      case 'reabrir': {
        const o = ocorrencias.find((x) => x.id === a.ocorrenciaId);
        if (!o || o.estado !== 'finalizada') break;
        trocar(o.id, (x) => ({ ...x, estado: 'em_andamento', encerramentoAnterior: x.encerramento, encerramento: null, pode: { ...x.pode, andamento: true, empenhar: true, reabrir: false } }));
        break;
      }
      case 'empenhar': {
        const o = ocorrencias.find((x) => x.id === a.ocorrenciaId);
        const g = guarnicoes.find((x) => x.id === a.corpo.modeloId);
        if (!o || !g || dono(a.corpo.id)) break;
        const empenhadaEm = a.corpo.empenhadaEm ?? item.feitoEm;
        const novo: EmpenhoDaOcorrencia = {
          id: a.corpo.id, guarnicao: guarnicaoDe(g), empenhadaEm, tempos: semTempos(), proximos: horariosSeguintes({}), desviadaPara: null, militares: g.escalados, podeMarcar: true, podeAjustar: false,
        };
        if (a.corpo.desviarDe && dono(a.corpo.desviarDe)) {
          const de = a.corpo.desviarDe;
          trocarEmpenho(de, (e) => ({ ...e, desviadaPara: { ocorrenciaId: o.id, natureza: o.natureza.nome } }));
        }
        trocar(o.id, (x) => ({ ...x, empenhos: [...x.empenhos, novo] }));
        trocarGuarnicao(g.id, (x) => fasePeloEmpenho(x, o, novo));
        pendentes.empenhos.add(novo.id);
        pendentes.guarnicoes.add(g.id);
        break;
      }
      case 'horario': {
        const o = dono(a.empenhoId);
        const e = o?.empenhos.find((x) => x.id === a.empenhoId);
        // o servidor já tem esse horário (o mesmo instante): a leitura vale
        if (!o || !e || e.tempos[a.corpo.horario] === a.corpo.em) break;
        const atualizado: EmpenhoDaOcorrencia = { ...e, tempos: { ...e.tempos, [a.corpo.horario]: a.corpo.em } };
        atualizado.proximos = horariosSeguintes(atualizado.tempos);
        trocarEmpenho(e.id, () => atualizado);
        trocarGuarnicao(e.guarnicao.id, (g) => (g.empenhoAbertoId === e.id || !g.empenhoAbertoId ? fasePeloEmpenho(g, o, atualizado) : g));
        pendentes.horarios.add(`${e.id}:${a.corpo.horario}`);
        pendentes.guarnicoes.add(e.guarnicao.id);
        break;
      }
      case 'desfazer': {
        const o = dono(a.empenhoId);
        const e = o?.empenhos.find((x) => x.id === a.empenhoId);
        if (!o || !e || !e.tempos[a.horario]) break;
        const atualizado: EmpenhoDaOcorrencia = { ...e, tempos: { ...e.tempos, [a.horario]: null } };
        atualizado.proximos = horariosSeguintes(atualizado.tempos);
        trocarEmpenho(e.id, () => atualizado);
        trocarGuarnicao(e.guarnicao.id, (g) => fasePeloEmpenho(g, o, atualizado));
        pendentes.guarnicoes.add(e.guarnicao.id);
        break;
      }
      case 'baixar': {
        const g = guarnicoes.find((x) => x.id === a.modeloId);
        if (!g || g.baixa) break;
        trocarGuarnicao(g.id, (x) => ({
          ...x, baixa: { motivo: a.corpo.motivo, desde: a.corpo.em ?? item.feitoEm, previsaoDeVolta: a.corpo.previsaoDeVolta ?? null },
          situacao: { tipo: 'indisponivel', motivo: `Baixada: ${a.corpo.motivo}` },
        }));
        pendentes.guarnicoes.add(g.id);
        break;
      }
      case 'voltou': {
        const g = guarnicoes.find((x) => x.id === a.modeloId);
        if (!g || !g.baixa) break;
        trocarGuarnicao(g.id, (x) => ({ ...x, baixa: null, situacao: { tipo: 'disponivel' } }));
        pendentes.guarnicoes.add(g.id);
        break;
      }
    }
  }
  return { ...servico, ocorrencias, guarnicoes, pendentes };
}

const SEM_PENDENTES: Pendentes = Object.freeze(pendentesVazios()) as Pendentes;
let ultimo: { servico: ServicoDeOcorrencias; itens: ItemDaFila[]; catalogos: CatalogosDeOcorrencias | undefined; resultado: ServicoNaTela } | null = null;

/**
 * `aplicarFila` com uma memória de uma entrada: as peças da tela (o cartão, o detalhe, a linha do tempo) perguntam o que falta enviar ao mesmo tempo, e o cálculo é um só por leitura e por fila.
 * Sem itens, devolve a leitura com os pendentes vazios, sem refazer nada.
 */
export function aplicarFilaEmCache(servico: ServicoDeOcorrencias, itens: ItemDaFila[], catalogos: CatalogosDeOcorrencias | undefined): ServicoNaTela {
  if (ultimo && ultimo.servico === servico && ultimo.itens === itens && ultimo.catalogos === catalogos) return ultimo.resultado;
  const resultado = itens.some((i) => !i.recusa) ? aplicarFila(servico, itens, catalogos) : { ...servico, pendentes: SEM_PENDENTES };
  ultimo = { servico, itens, catalogos, resultado };
  return resultado;
}
export { SEM_PENDENTES };
