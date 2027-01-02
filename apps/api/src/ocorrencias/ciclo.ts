// A ocorrência (6.210.1): a leitura, já com o que quem abre pode fazer, e as ações do ciclo (acionar, andamento, finalizar, reabrir, empenhar, horários). Cada ação confere o "quem vê" e o "quem edita".
import type {
  AlteracaoDaOcorrencia, AndamentoDaOcorrencia, EmpenhoDaOcorrencia, EncerramentoDaOcorrencia, FinalizacaoDaOcorrencia, HorarioDaGuarnicao, MilitarNoEmpenho, MilitaresDoEmpenho, NovaOcorrencia,
  NovoAndamento, NovoEmpenho, NovoHorario, Ocorrencia,
} from 'contratos';
import { MSG_SEM_ACESSO_A_OCORRENCIA, MSG_SO_QUEM_DESPACHA } from 'contratos';
import { diaDeServico, horariosSeguintes, HORARIOS_DO_EMPENHO, recusaDoHorario, turnoDoMapa, ultimoHorario, validarEncerramento, type TemposDoEmpenho } from 'dominio';
import type { z } from 'zod';
import type { Consulta } from '../banco/banco.ts';
import {
  aindaNoDiaDaFinalizacao, despachaNa, editaOcorrencia, grupamentoDe, instanteNaEscala, NA_ESCALA_AGORA, leituraDa, porNivelOuCompetencia, veOcorrencia, type OcorrenciaNoAcesso, type Pessoa,
} from './acesso.ts';

/** Uma recusa com o status da resposta (400: o pedido; 403: quem pede; 404: não existe; 409: o estado não permite). */
export class Falha extends Error {
  constructor(mensagem: string, readonly status: 400 | 403 | 404 | 409 = 400) {
    super(mensagem);
  }
}
export const MSG_NAO_ENCONTRADA = 'Ocorrência não encontrada.';
const MSG_GUARNICAO_NAO_ENCONTRADA = 'Guarnição não encontrada.';
/** A folga do relógio do aparelho para o "não pode ser no futuro". */
export const FOLGA_DO_RELOGIO = 5 * 60_000;

const iso = (v: Date | string | null): string | null => (v === null ? null : new Date(v).toISOString());
const num = (v: string | number | null): number | null => (v === null ? null : Number(v));
const noFuturo = (instante: string, agora: Date) => Date.parse(instante) > agora.getTime() + FOLGA_DO_RELOGIO;

/** O nome de quem fez, como no resto do sistema: o posto e o nome de guerra (ou o nome da conta). */
const NOME_DA_CONTA = (u: string) =>
  `(select coalesce(po.sigla || ' ' || mm.nome_guerra, us.nome) from usuario us left join militar mm on mm.id = us.militar_id left join posto_grad po on po.id = mm.posto_grad_id where us.id = ${u})`;

export type Linha = {
  id: string; unidade_id: string; sigla: string; codigo_ibge: string; municipio: string; natureza_id: string; natureza: string; grupo_id: string | null; grupo: string | null; subgrupo_id: string | null;
  subgrupo: string | null; pede_area: boolean | null; outro: string | null; estado: Ocorrencia['estado']; acionada_em: Date | string; dia: string; turno_do_mapa: 1 | 2; endereco: string | null;
  latitude: string | null; longitude: string | null; relato: string | null; origem_do_chamado: string | null; protocolo_externo: string | null; numero_de_vitimas: number | null;
  estado_das_vitimas: string | null; oficial_acionado: boolean | null; registrada_por_nome: string; encerrada_em: Date | string | null; motivo_id: string | null; motivo: string | null;
  conta_no_mapa: EncerramentoDaOcorrencia['motivo']['contaNoMapa'] | null; resumo_final: string | null; danos_materiais: string | null; houve_apoio: boolean | null; apoio_quais: string | null;
  causa_provavel: string | null; situacao_do_local: string | null; avcb: EncerramentoDaOcorrencia['avcb']; area_atingida: string | null; area_unidade: 'm2' | 'ha' | null; finalizada_por_nome: string | null;
  atualizado_em: Date | string;
};

/** As ocorrências do trecho `onde` (sobre `o`), com os nomes. */
export async function linhas(c: Consulta, onde: string, params: unknown[]): Promise<Linha[]> {
  return (await c.query<Linha>(
    `select o.*, to_char(o.dia_de_servico, 'YYYY-MM-DD') as dia, u.sigla, mu.nome as municipio, n.nome as natureza, g.nome as grupo, sg.nome as subgrupo, sg.pede_area, mo.nome as motivo, mo.conta_no_mapa,
            ${NOME_DA_CONTA('o.registrada_por')} as registrada_por_nome, ${NOME_DA_CONTA('o.finalizada_por')} as finalizada_por_nome
       from ocorrencia o join unidade u on u.id = o.unidade_id join municipio mu on mu.codigo_ibge = o.codigo_ibge join ocorrencia_natureza n on n.id = o.natureza_id
       left join ocorrencia_grupo g on g.id = o.grupo_id left join ocorrencia_subgrupo sg on sg.id = o.subgrupo_id left join ocorrencia_motivo mo on mo.id = o.motivo_id
      where ${onde} order by o.acionada_em desc, o.id`,
    params,
  )).rows;
}

export const noAcesso = (l: Linha): OcorrenciaNoAcesso => ({ id: l.id, unidadeId: l.unidade_id, diaDeServico: l.dia, estado: l.estado, encerradaEm: iso(l.encerrada_em) });

/** A ocorrência que a pessoa vê: 404 se não existe, 403 se ela não a vê. */
export async function ocorrenciaVista(c: Consulta, p: Pessoa, id: string): Promise<Linha> {
  const l = (await linhas(c, 'o.id = $1', [id]))[0];
  if (!l) throw new Falha(MSG_NAO_ENCONTRADA, 404);
  // quem só lê também passa: cada ação confere em seguida se a pessoa pode editar
  if (!(await leituraDa(c, p, noAcesso(l)))) throw new Falha(MSG_SEM_ACESSO_A_OCORRENCIA, 403);
  return l;
}

/** Prende a linha até o fim da transação: duas gravações ao mesmo tempo (dois despachantes, a fila de um celular) passam uma de cada vez e conferem o estado já gravado. */
export const travar = (c: Consulta, tabela: 'ocorrencia' | 'modelo_guarnicao', id: string) => c.query(`select 1 from ${tabela} where id = $1 for update`, [id]);

/**
 * Os empenhos da guarnição que ainda a ocupam: sem "chegou no zero" nem desvio, fora os de ocorrência anulada. O de ocorrência finalizada em dia de serviço anterior (o "chegou no zero" esquecido) não a
 * prende.
 */
export async function empenhosQueOcupam(c: Consulta, modeloId: string, agora: Date): Promise<{ id: string; ocorrencia_id: string }[]> {
  return (await c.query<{ id: string; ocorrencia_id: string }>(
    `select e.id, e.ocorrencia_id from ocorrencia_empenho e join ocorrencia o on o.id = e.ocorrencia_id left join ocorrencia_motivo mo on mo.id = o.motivo_id
      where e.modelo_id = $1 and e.chegou_no_zero is null and e.desviada_para is null and not (o.estado = 'finalizada' and mo.conta_no_mapa = 'nao_conta')
        and (o.estado <> 'finalizada' or ((e.empenhada_em at time zone 'America/Recife') - interval '8 hours')::date = $2::date)`,
    [modeloId, diaDeServico(agora)],
  )).rows;
}

// ---- quem marca os horários e quem ajusta a lista do empenho ----
const chefeAgora = (p: Pessoa, modeloId: string) => p.emServico.some((s) => s.modeloId === modeloId && s.chefe);

/**
 * Os horários são de quem despacha e do chefe da guarnição de serviço (decisão 10). Com o empenho aberto, a qualquer tempo; fechado, como o resto da ocorrência finalizada: até as 08h; depois, o nível de
 * acesso ou a competência.
 */
async function marcaHorario(c: Consulta, p: Pessoa, o: OcorrenciaNoAcesso, modeloId: string, aberto: boolean): Promise<boolean> {
  const passouOPrazo = o.estado === 'finalizada' && !aindaNoDiaDaFinalizacao(o, p.agora);
  if (passouOPrazo && (await porNivelOuCompetencia(c, p.usuarioId, o.unidadeId, p.agora))) return true;
  if (!chefeAgora(p, modeloId) && !(await despachaNa(c, p, o.unidadeId))) return false;
  return aberto || !passouOPrazo;
}
/** Quem estava no empenho se ajusta até as 8h por quem despacha (decisão 9); depois, o nível de acesso ou a competência. */
async function ajustaMilitares(c: Consulta, p: Pessoa, o: OcorrenciaNoAcesso, empenhadaEm: string): Promise<boolean> {
  if (diaDeServico(p.agora) === diaDeServico(new Date(empenhadaEm)) && (await despachaNa(c, p, o.unidadeId))) return true;
  return porNivelOuCompetencia(c, p.usuarioId, o.unidadeId, p.agora);
}

// ---- a montagem ----
type LinhaDoEmpenho = {
  id: string; ocorrencia_id: string; modelo_id: string; guarnicao: string; unidade_id: string; sigla: string; viatura: string | null; tipo_viatura: string | null; telefone_funcional: string | null;
  empenhada_em: Date | string; desviada_para: string | null; desvio_ocorrencia_id: string | null; desvio_natureza: string | null;
} & Record<HorarioDaGuarnicao, Date | string | null>;

const temposDe = (e: Record<HorarioDaGuarnicao, Date | string | null>) =>
  Object.fromEntries(HORARIOS_DO_EMPENHO.map((h) => [h, iso(e[h])])) as Record<HorarioDaGuarnicao, string | null>;

async function empenhosDe(c: Consulta, ocorrenciaIds: string[]): Promise<LinhaDoEmpenho[]> {
  return (await c.query<LinhaDoEmpenho>(
    `select e.*, g.nome as guarnicao, g.unidade_id, u.sigla, v.viatura, v.tipo_viatura, v.telefone_funcional, d.ocorrencia_id as desvio_ocorrencia_id, dn.nome as desvio_natureza
       from ocorrencia_empenho e join modelo_guarnicao g on g.id = e.modelo_id join unidade u on u.id = g.unidade_id
       left join lateral (select viatura, tipo_viatura, telefone_funcional from modelo_guarnicao_versao v where v.modelo_id = g.id and v.vigencia_desde <= (e.empenhada_em at time zone 'America/Recife')::date order by v.vigencia_desde desc limit 1) v on true
       left join ocorrencia_empenho d on d.id = e.desviada_para left join ocorrencia dx on dx.id = d.ocorrencia_id left join ocorrencia_natureza dn on dn.id = dx.natureza_id
      where e.ocorrencia_id = any($1::uuid[]) order by e.empenhada_em, e.id`,
    [ocorrenciaIds],
  )).rows;
}

async function militaresDe(c: Consulta, empenhoIds: string[]): Promise<Map<string, MilitarNoEmpenho[]>> {
  const { rows } = await c.query<{ empenho_id: string; militar_id: string; nome: string; funcao_id: string | null; funcao: string | null; chefe: boolean }>(
    `select x.empenho_id, x.militar_id, po.sigla || ' ' || m.nome_guerra as nome, x.funcao_id, f.nome as funcao, coalesce(f.chefe_da_guarnicao, false) as chefe
       from ocorrencia_empenho_militar x join militar m on m.id = x.militar_id join posto_grad po on po.id = m.posto_grad_id left join funcao f on f.id = x.funcao_id
      where x.empenho_id = any($1::uuid[]) order by chefe desc, po.ordem desc, m.antiguidade nulls last, m.nome_guerra`,
    [empenhoIds],
  );
  const mapa = new Map<string, MilitarNoEmpenho[]>();
  for (const r of rows) {
    const lista = mapa.get(r.empenho_id) ?? [];
    lista.push({ militarId: r.militar_id, nome: r.nome, funcaoId: r.funcao_id, funcao: r.funcao, chefe: r.chefe });
    mapa.set(r.empenho_id, lista);
  }
  return mapa;
}

async function andamentosDe(c: Consulta, ocorrenciaIds: string[]): Promise<Map<string, AndamentoDaOcorrencia[]>> {
  const { rows } = await c.query<{ id: string; ocorrencia_id: string; quando: Date | string; registrado_por_nome: string; situacao: string | null; acoes: string | null; riscos: string | null; precisa_reforco: boolean | null; apoio: string | null; previsao: string | null }>(
    `select a.*, ${NOME_DA_CONTA('a.registrado_por')} as registrado_por_nome from ocorrencia_andamento a where a.ocorrencia_id = any($1::uuid[]) order by a.quando, a.registrado_em, a.id`,
    [ocorrenciaIds],
  );
  const mapa = new Map<string, AndamentoDaOcorrencia[]>();
  for (const r of rows) {
    const lista = mapa.get(r.ocorrencia_id) ?? [];
    lista.push({ id: r.id, quando: iso(r.quando)!, registradoPor: r.registrado_por_nome, situacao: r.situacao, acoes: r.acoes, riscos: r.riscos, precisaReforco: r.precisa_reforco, apoio: r.apoio, previsao: r.previsao });
    mapa.set(r.ocorrencia_id, lista);
  }
  return mapa;
}

const encerramentoDe = (l: Linha): EncerramentoDaOcorrencia | null =>
  l.encerrada_em === null || l.motivo_id === null
    ? null
    : {
        encerradaEm: iso(l.encerrada_em)!, motivo: { id: l.motivo_id, nome: l.motivo!, contaNoMapa: l.conta_no_mapa! }, resumoFinal: l.resumo_final, danosMateriais: l.danos_materiais, houveApoio: l.houve_apoio,
        apoioQuais: l.apoio_quais, causaProvavel: l.causa_provavel, situacaoDoLocal: l.situacao_do_local, avcb: l.avcb, areaAtingida: num(l.area_atingida), areaUnidade: l.area_unidade, finalizadaPor: l.finalizada_por_nome,
      };

/** As ocorrências como a tela as lê, com o que a pessoa pode fazer em cada uma e em cada empenho. Quem chama já conferiu que ela as vê. */
export async function montar(c: Consulta, p: Pessoa, ls: Linha[]): Promise<Ocorrencia[]> {
  if (!ls.length) return [];
  const ids = ls.map((l) => l.id);
  const empenhos = await empenhosDe(c, ids);
  const militares = await militaresDe(c, empenhos.map((e) => e.id));
  const andamentos = await andamentosDe(c, ids);
  const saida: Ocorrencia[] = [];
  for (const l of ls) {
    const o = noAcesso(l);
    const pode = async (parte: Parameters<typeof editaOcorrencia>[3]) => editaOcorrencia(c, p, o, parte);
    const doEmpenho: EmpenhoDaOcorrencia[] = [];
    for (const e of empenhos.filter((x) => x.ocorrencia_id === l.id)) {
      const tempos = temposDe(e);
      const empenhadaEm = iso(e.empenhada_em)!;
      const aberto = !tempos.chegou_no_zero && !e.desviada_para;
      doEmpenho.push({
        id: e.id,
        guarnicao: { id: e.modelo_id, nome: e.guarnicao, unidadeId: e.unidade_id, unidadeSigla: e.sigla, viatura: e.viatura, tipoViatura: e.tipo_viatura, telefoneFuncional: e.telefone_funcional },
        empenhadaEm, tempos, proximos: e.desviada_para ? [] : horariosSeguintes(tempos),
        desviadaPara: e.desvio_ocorrencia_id ? { ocorrenciaId: e.desvio_ocorrencia_id, natureza: e.desvio_natureza! } : null,
        militares: militares.get(e.id) ?? [],
        podeMarcar: !e.desviada_para && (await marcaHorario(c, p, o, e.modelo_id, aberto)),
        podeAjustar: await ajustaMilitares(c, p, o, empenhadaEm),
      });
    }
    const encerramento = encerramentoDe(l);
    // o estado das vítimas é dado de saúde: quem só lê por estar numa guarnição não o recebe
    const completa = await veOcorrencia(c, p, o);
    saida.push({
      id: l.id, unidade: { id: l.unidade_id, sigla: l.sigla }, municipio: { codigoIbge: l.codigo_ibge, nome: l.municipio }, natureza: { id: l.natureza_id, nome: l.natureza },
      grupo: l.grupo_id ? { id: l.grupo_id, nome: l.grupo! } : null, subgrupo: l.subgrupo_id ? { id: l.subgrupo_id, nome: l.subgrupo!, pedeArea: l.pede_area! } : null, outro: l.outro,
      estado: l.estado, acionadaEm: iso(l.acionada_em)!, diaDeServico: l.dia, turnoDoMapa: l.turno_do_mapa, endereco: l.endereco, latitude: num(l.latitude), longitude: num(l.longitude), relato: l.relato,
      origemDoChamado: l.origem_do_chamado, protocoloExterno: l.protocolo_externo, numeroDeVitimas: completa ? l.numero_de_vitimas : null, estadoDasVitimas: completa ? l.estado_das_vitimas : null, vitimasOmitidas: !completa, oficialAcionado: l.oficial_acionado,
      registradaPor: l.registrada_por_nome, encerramento: l.estado === 'finalizada' ? encerramento : null, encerramentoAnterior: l.estado === 'finalizada' ? null : encerramento,
      andamentos: andamentos.get(l.id) ?? [], empenhos: doEmpenho,
      pode: {
        acionamento: await pode('acionamento'), andamento: await pode('andamento'), encerramento: await pode('encerramento'), reabrir: await pode('reabrir'), anular: await pode('anular'),
        empenhar: l.estado !== 'finalizada' && (await despachaNa(c, p, l.unidade_id)),
      },
      atualizadoEm: iso(l.atualizado_em)!,
    });
  }
  return saida;
}

export const lerOcorrencia = async (c: Consulta, p: Pessoa, id: string): Promise<Ocorrencia> => (await montar(c, p, await linhas(c, 'o.id = $1', [id])))[0]!;

const tocar = (c: Consulta, id: string, agora: Date) => c.query('update ocorrencia set atualizado_em = $2 where id = $1', [id, agora.toISOString()]);

// ---- a classificação e o município ----
type Classificacao = { naturezaId: string; grupoId: string | null; subgrupoId: string | null; outro: string | null };
/** Os três níveis casam entre si; devolve o subgrupo (para saber se pede área). */
async function conferirClassificacao(c: Consulta, k: Classificacao): Promise<{ pedeArea: boolean } | null> {
  if (!(await c.query('select 1 from ocorrencia_natureza where id = $1', [k.naturezaId])).rows.length) throw new Falha('Escolha a natureza.');
  if (k.grupoId) {
    const g = (await c.query<{ natureza_id: string }>('select natureza_id from ocorrencia_grupo where id = $1', [k.grupoId])).rows[0];
    if (g?.natureza_id !== k.naturezaId) throw new Falha('O grupo não é desta natureza.');
  }
  if (k.subgrupoId && k.outro) throw new Falha('Escolha o subgrupo ou escreva em "Outro", não os dois.');
  if (k.outro && !k.grupoId) throw new Falha('Escolha o grupo antes de escrever em "Outro".');
  if (!k.subgrupoId) return null;
  const s = (await c.query<{ grupo_id: string; pede_area: boolean }>('select grupo_id, pede_area from ocorrencia_subgrupo where id = $1', [k.subgrupoId])).rows[0];
  if (!s || s.grupo_id !== k.grupoId) throw new Falha('O subgrupo não é deste grupo.');
  return { pedeArea: s.pede_area };
}
async function conferirMunicipio(c: Consulta, codigo: string): Promise<void> {
  if (!(await c.query('select 1 from municipio where codigo_ibge = $1', [codigo])).rows.length) throw new Falha('Escolha o município.');
}

// ---- o acionamento ----
export async function acionar(c: Consulta, p: Pessoa, d: z.output<typeof NovaOcorrencia>): Promise<string> {
  if (!(await despachaNa(c, p, d.unidadeId))) throw new Falha(MSG_SO_QUEM_DESPACHA, 403);
  const k: Classificacao = { naturezaId: d.naturezaId, grupoId: d.grupoId ?? null, subgrupoId: d.subgrupoId ?? null, outro: d.outro ?? null };
  await conferirClassificacao(c, k);
  await conferirMunicipio(c, d.codigoIbge);
  if ((d.latitude == null) !== (d.longitude == null)) throw new Falha('Informe a latitude e a longitude juntas.');
  const acionadaEm = d.acionadaEm ?? p.agora.toISOString();
  if (noFuturo(acionadaEm, p.agora)) throw new Falha('O acionamento não pode ser no futuro.');
  const quando = new Date(acionadaEm);
  const { rows } = await c.query<{ id: string }>(
    `insert into ocorrencia (id, unidade_id, codigo_ibge, natureza_id, grupo_id, subgrupo_id, outro, acionada_em, dia_de_servico, turno_do_mapa, endereco, latitude, longitude, relato, origem_do_chamado,
                             protocolo_externo, numero_de_vitimas, estado_das_vitimas, oficial_acionado, registrada_por, atualizado_em)
     values (coalesce($21::uuid, gen_random_uuid()), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20) returning id`,
    [d.unidadeId, d.codigoIbge, k.naturezaId, k.grupoId, k.subgrupoId, k.outro, acionadaEm, diaDeServico(quando), turnoDoMapa(quando), d.endereco ?? null, d.latitude ?? null, d.longitude ?? null,
      d.relato ?? null, d.origemDoChamado ?? null, d.protocoloExterno ?? null, d.numeroDeVitimas ?? null, d.estadoDasVitimas ?? null, d.oficialAcionado ?? null, p.usuarioId, p.agora.toISOString(), d.id ?? null],
  );
  return rows[0]!.id;
}

export async function alterar(c: Consulta, p: Pessoa, id: string, d: z.output<typeof AlteracaoDaOcorrencia>): Promise<void> {
  await travar(c, 'ocorrencia', id);
  const l = await ocorrenciaVista(c, p, id);
  const o = noAcesso(l);
  if (!(await editaOcorrencia(c, p, o, 'acionamento'))) throw new Falha(MSG_SO_QUEM_DESPACHA, 403);
  const novo = <T>(v: T | undefined, atual: T): T => (v === undefined ? atual : v);
  const unidadeId = novo(d.unidadeId, l.unidade_id);
  // passar a ocorrência a outra SB pede o mesmo poder sobre ela
  if (unidadeId !== l.unidade_id && !(await editaOcorrencia(c, p, { ...o, unidadeId }, 'acionamento'))) throw new Falha(MSG_SO_QUEM_DESPACHA, 403);
  const k: Classificacao = { naturezaId: novo(d.naturezaId, l.natureza_id), grupoId: novo(d.grupoId, l.grupo_id), subgrupoId: novo(d.subgrupoId, l.subgrupo_id), outro: novo(d.outro, l.outro) };
  const subgrupo = await conferirClassificacao(c, k);
  const codigoIbge = novo(d.codigoIbge, l.codigo_ibge);
  await conferirMunicipio(c, codigoIbge);
  const latitude = novo(d.latitude, num(l.latitude));
  const longitude = novo(d.longitude, num(l.longitude));
  if ((latitude === null) !== (longitude === null)) throw new Falha('Informe a latitude e a longitude juntas.');
  const acionadaEm = novo(d.acionadaEm, iso(l.acionada_em)!);
  if (noFuturo(acionadaEm, p.agora)) throw new Falha('O acionamento não pode ser no futuro.');
  // a finalizada continua obedecendo às regras do motivo dela
  if (l.estado === 'finalizada') {
    const motivo = (await c.query<{ exige_classificacao: boolean }>('select exige_classificacao from ocorrencia_motivo where id = $1', [l.motivo_id])).rows[0]!;
    const falta = validarEncerramento({ acionadaEm, encerradaEm: iso(l.encerrada_em)!, grupoId: k.grupoId, subgrupoId: k.subgrupoId, outro: k.outro, area: num(l.area_atingida), areaUnidade: l.area_unidade }, { exigeClassificacao: motivo.exige_classificacao }, subgrupo);
    if (falta.length) throw new Falha(falta.join(' '));
  } else if (l.encerrada_em !== null && Date.parse(iso(l.encerrada_em)!) < Date.parse(acionadaEm)) {
    // reaberta: o encerramento anterior não serve mais a um acionamento posterior a ele
    await c.query('update ocorrencia set encerrada_em = null, motivo_id = null where id = $1', [id]);
  }
  const quando = new Date(acionadaEm);
  await c.query(
    `update ocorrencia set unidade_id = $2, codigo_ibge = $3, natureza_id = $4, grupo_id = $5, subgrupo_id = $6, outro = $7, acionada_em = $8, dia_de_servico = $9, turno_do_mapa = $10, endereco = $11,
            latitude = $12, longitude = $13, relato = $14, origem_do_chamado = $15, protocolo_externo = $16, numero_de_vitimas = $17, estado_das_vitimas = $18, oficial_acionado = $19, atualizado_em = $20 where id = $1`,
    [id, unidadeId, codigoIbge, k.naturezaId, k.grupoId, k.subgrupoId, k.outro, acionadaEm, diaDeServico(quando), turnoDoMapa(quando), novo(d.endereco, l.endereco), latitude, longitude,
      novo(d.relato, l.relato), novo(d.origemDoChamado, l.origem_do_chamado), novo(d.protocoloExterno, l.protocolo_externo), novo(d.numeroDeVitimas, l.numero_de_vitimas),
      novo(d.estadoDasVitimas, l.estado_das_vitimas), novo(d.oficialAcionado, l.oficial_acionado), p.agora.toISOString()],
  );
}

// ---- o andamento, o encerramento e a reabertura ----
export async function registrarAndamento(c: Consulta, p: Pessoa, id: string, d: z.output<typeof NovoAndamento>): Promise<void> {
  await travar(c, 'ocorrencia', id);
  const l = await ocorrenciaVista(c, p, id);
  if (l.estado === 'finalizada') throw new Falha('Reabra a ocorrência para atualizar o andamento.', 409);
  if (!(await editaOcorrencia(c, p, noAcesso(l), 'andamento'))) throw new Falha(MSG_SEM_ACESSO_A_OCORRENCIA, 403);
  if (noFuturo(d.quando, p.agora)) throw new Falha('O andamento não pode ser no futuro.');
  await c.query(
    'insert into ocorrencia_andamento (id, ocorrencia_id, quando, registrado_por, registrado_em, situacao, acoes, riscos, precisa_reforco, apoio, previsao) values (coalesce($11::uuid, gen_random_uuid()), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [id, d.quando, p.usuarioId, p.agora.toISOString(), d.situacao ?? null, d.acoes ?? null, d.riscos ?? null, d.precisaReforco ?? null, d.apoio ?? null, d.previsao ?? null, d.id ?? null],
  );
  await c.query("update ocorrencia set estado = 'em_andamento', atualizado_em = $2 where id = $1", [id, p.agora.toISOString()]);
}

export async function finalizar(c: Consulta, p: Pessoa, id: string, d: z.output<typeof FinalizacaoDaOcorrencia>): Promise<void> {
  await travar(c, 'ocorrencia', id);
  const l = await ocorrenciaVista(c, p, id);
  const motivo = (await c.query<{ conta_no_mapa: string; exige_classificacao: boolean }>('select conta_no_mapa, exige_classificacao from ocorrencia_motivo where id = $1', [d.motivoId])).rows[0];
  if (!(await editaOcorrencia(c, p, noAcesso(l), motivo?.conta_no_mapa === 'nao_conta' ? 'anular' : 'encerramento'))) throw new Falha(MSG_SEM_ACESSO_A_OCORRENCIA, 403);
  if (!motivo) throw new Falha('Escolha o motivo.');
  const novo = <T>(v: T | undefined, atual: T): T => (v === undefined ? atual : v);
  const k: Classificacao = { naturezaId: novo(d.naturezaId, l.natureza_id), grupoId: novo(d.grupoId, l.grupo_id), subgrupoId: novo(d.subgrupoId, l.subgrupo_id), outro: novo(d.outro, l.outro) };
  const subgrupo = await conferirClassificacao(c, k);
  const area = novo(d.areaAtingida, num(l.area_atingida));
  const areaUnidade = novo(d.areaUnidade, l.area_unidade);
  const acionadaEm = iso(l.acionada_em)!;
  if (noFuturo(d.encerradaEm, p.agora)) throw new Falha('O encerramento não pode ser no futuro.');
  // o relógio do aparelho uns minutos à frente vale como agora: a hora do encerramento é o prazo da correção, e não pode cair no dia de serviço seguinte
  const encerradaEm = Date.parse(d.encerradaEm) > p.agora.getTime() ? p.agora.toISOString() : d.encerradaEm;
  const falta = validarEncerramento({ acionadaEm, encerradaEm, grupoId: k.grupoId, subgrupoId: k.subgrupoId, outro: k.outro, area, areaUnidade }, { exigeClassificacao: motivo.exige_classificacao }, subgrupo);
  if (falta.length) throw new Falha(falta.join(' '));
  await c.query(
    `update ocorrencia set estado = 'finalizada', motivo_id = $2, encerrada_em = $3, natureza_id = $4, grupo_id = $5, subgrupo_id = $6, outro = $7, resumo_final = $8, danos_materiais = $9, houve_apoio = $10,
            apoio_quais = $11, causa_provavel = $12, situacao_do_local = $13, avcb = $14, area_atingida = $15, area_unidade = $16, finalizada_por = $17, atualizado_em = $18 where id = $1`,
    [id, d.motivoId, encerradaEm, k.naturezaId, k.grupoId, k.subgrupoId, k.outro, novo(d.resumoFinal, l.resumo_final), novo(d.danosMateriais, l.danos_materiais), novo(d.houveApoio, l.houve_apoio),
      novo(d.apoioQuais, l.apoio_quais), novo(d.causaProvavel, l.causa_provavel), novo(d.situacaoDoLocal, l.situacao_do_local), novo(d.avcb, l.avcb), area, areaUnidade, p.usuarioId, p.agora.toISOString()],
  );
}

export async function reabrir(c: Consulta, p: Pessoa, id: string): Promise<void> {
  await travar(c, 'ocorrencia', id);
  const l = await ocorrenciaVista(c, p, id);
  if (l.estado !== 'finalizada') throw new Falha('Só a ocorrência finalizada se reabre.', 409);
  if (!(await editaOcorrencia(c, p, noAcesso(l), 'reabrir'))) throw new Falha(MSG_SEM_ACESSO_A_OCORRENCIA, 403);
  await c.query("update ocorrencia set estado = 'em_andamento', atualizado_em = $2 where id = $1", [id, p.agora.toISOString()]);
}

// ---- o empenho e os horários ----
export async function empenhar(c: Consulta, p: Pessoa, id: string, d: z.output<typeof NovoEmpenho>): Promise<void> {
  await travar(c, 'ocorrencia', id);
  // e a guarnição: dois despachantes não a põem em duas ocorrências ao mesmo tempo
  await travar(c, 'modelo_guarnicao', d.modeloId);
  const l = await ocorrenciaVista(c, p, id);
  if (l.estado === 'finalizada') throw new Falha('Reabra a ocorrência para empenhar outra guarnição.', 409);
  if (!(await despachaNa(c, p, l.unidade_id))) throw new Falha(MSG_SO_QUEM_DESPACHA, 403);
  const g = (await c.query<{ unidade_id: string; qualquer: boolean }>('select g.unidade_id, u.atua_em_qualquer_lugar as qualquer from modelo_guarnicao g join unidade u on u.id = g.unidade_id where g.id = $1', [d.modeloId])).rows[0];
  const gbDaGuarnicao = g ? await grupamentoDe(c, g.unidade_id) : null;
  if (!g || !(g.qualquer || (gbDaGuarnicao && gbDaGuarnicao === (await grupamentoDe(c, l.unidade_id))))) throw new Falha(MSG_GUARNICAO_NAO_ENCONTRADA);
  // 9.1.2: a guarnição dada é do modelo empenhado (ou de uma adaptação dele)
  if (d.guarnicaoId && !(await c.query('select 1 from guarnicao g where g.id = $1 and g.modelo_id = any (cadeia_do_modelo($2))', [d.guarnicaoId, d.modeloId])).rows.length) throw new Falha('Esta guarnição não é deste modelo.', 409);
  if ((await c.query('select 1 from guarnicao_baixa where modelo_id = $1 and voltou_em is null', [d.modeloId])).rows.length) throw new Falha('A guarnição está baixada: marque a volta antes.', 409);
  if ((await c.query('select 1 from ocorrencia_empenho where ocorrencia_id = $1 and modelo_id = $2', [id, d.modeloId])).rows.length) throw new Falha('Esta guarnição já está nesta ocorrência.', 409);
  const abertos = await empenhosQueOcupam(c, d.modeloId, p.agora);
  if (abertos.some((a) => a.id !== d.desviarDe)) throw new Falha('A guarnição está em outra ocorrência: confirme o desvio.', 409);
  if (d.desviarDe && !abertos.length) throw new Falha('Não há empenho aberto desta guarnição para desviar.', 409);
  const empenhadaEm = d.empenhadaEm ?? p.agora.toISOString();
  if (noFuturo(empenhadaEm, p.agora)) throw new Falha('O empenho não pode ser no futuro.');
  const empenhoId = (await c.query<{ id: string }>('insert into ocorrencia_empenho (id, ocorrencia_id, modelo_id, guarnicao_id, empenhada_em, empenhada_por) values (coalesce($5::uuid, gen_random_uuid()), $1, $2, $6, $3, $4) returning id', [id, d.modeloId, empenhadaEm, p.usuarioId, d.id ?? null, d.guarnicaoId ?? null])).rows[0]!.id;
  // quem estava na guarnição naquela hora fica gravado (decisão 9)
  await c.query(
    `insert into ocorrencia_empenho_militar (empenho_id, militar_id, funcao_id) select distinct $4::uuid, s.militar_id, s.funcao_id from ${NA_ESCALA_AGORA} s where s.modelo_id = $3`,
    [...instanteNaEscala(new Date(empenhadaEm)), d.modeloId, empenhoId],
  );
  if (d.desviarDe) {
    await c.query('update ocorrencia_empenho set desviada_para = $2 where id = $1', [d.desviarDe, empenhoId]);
    await tocar(c, abertos[0]!.ocorrencia_id, p.agora);
  }
  await tocar(c, id, p.agora);
}

type Empenho = { id: string; ocorrencia_id: string; modelo_id: string; empenhada_em: Date | string; desviada_para: string | null } & Record<HorarioDaGuarnicao, Date | string | null>;
/** O empenho e a ocorrência dele, que a pessoa vê. */
async function empenhoVisto(c: Consulta, p: Pessoa, empenhoId: string): Promise<{ e: Empenho; o: OcorrenciaNoAcesso }> {
  const de = (await c.query<{ ocorrencia_id: string; modelo_id: string }>('select ocorrencia_id, modelo_id from ocorrencia_empenho where id = $1', [empenhoId])).rows[0];
  if (!de) throw new Falha('Empenho não encontrado.', 404);
  await travar(c, 'ocorrencia', de.ocorrencia_id);
  await travar(c, 'modelo_guarnicao', de.modelo_id);
  const e = (await c.query<Empenho>('select * from ocorrencia_empenho where id = $1', [empenhoId])).rows[0]!;
  return { e, o: noAcesso(await ocorrenciaVista(c, p, e.ocorrencia_id)) };
}
async function conferirHorario(c: Consulta, p: Pessoa, e: Empenho, o: OcorrenciaNoAcesso): Promise<TemposDoEmpenho> {
  if (e.desviada_para) throw new Falha('Este empenho foi desviado para outra ocorrência.', 409);
  if (!(await marcaHorario(c, p, o, e.modelo_id, !e.chegou_no_zero))) throw new Falha('Os horários são do despachante e do chefe da guarnição.', 403);
  return temposDe(e);
}

export async function registrarHorario(c: Consulta, p: Pessoa, empenhoId: string, d: z.output<typeof NovoHorario>): Promise<string> {
  const { e, o } = await empenhoVisto(c, p, empenhoId);
  const tempos = await conferirHorario(c, p, e, o);
  if (noFuturo(d.em, p.agora)) throw new Falha('O horário não pode ser no futuro.');
  const recusa = recusaDoHorario(tempos, iso(e.empenhada_em)!, d.horario, d.em);
  if (recusa) throw new Falha(recusa);
  // o nome da coluna vem da lista fechada do contrato
  await c.query(`update ocorrencia_empenho set ${d.horario} = $2 where id = $1`, [empenhoId, d.em]);
  await tocar(c, o.id, p.agora);
  return o.id;
}

export async function desfazerHorario(c: Consulta, p: Pessoa, empenhoId: string, horario: string): Promise<string> {
  const { e, o } = await empenhoVisto(c, p, empenhoId);
  const tempos = await conferirHorario(c, p, e, o);
  const ultimo = ultimoHorario(tempos);
  if (ultimo !== horario) throw new Falha('Só o último horário se desfaz.', 409);
  if (ultimo === 'chegou_no_zero' && (await empenhosQueOcupam(c, e.modelo_id, p.agora)).length) throw new Falha('A guarnição já está em outra ocorrência: não dá para desfazer.', 409);
  // desfazer devolve o empenho aberto: com a guarnição baixada ela ficaria baixada e empenhada ao mesmo tempo (RN-158)
  if (ultimo === 'chegou_no_zero' && (await c.query('select 1 from guarnicao_baixa where modelo_id = $1 and voltou_em is null', [e.modelo_id])).rows.length) throw new Falha('A guarnição está baixada: marque a volta antes de desfazer.', 409);
  await c.query(`update ocorrencia_empenho set ${ultimo} = null where id = $1`, [empenhoId]);
  await tocar(c, o.id, p.agora);
  return o.id;
}

export async function ajustarMilitares(c: Consulta, p: Pessoa, empenhoId: string, d: z.output<typeof MilitaresDoEmpenho>): Promise<string> {
  const { e, o } = await empenhoVisto(c, p, empenhoId);
  if (!(await ajustaMilitares(c, p, o, iso(e.empenhada_em)!))) throw new Falha('Quem estava na guarnição se ajusta até as 8h por quem despacha.', 403);
  const militares = d.militares.map((m) => m.militarId);
  const achados = (await c.query<{ n: number }>('select count(*)::int as n from militar where id = any($1::uuid[])', [militares])).rows[0]!.n;
  if (achados !== new Set(militares).size) throw new Falha('Militar não encontrado.');
  const funcoes = d.militares.map((m) => m.funcaoId).filter((f): f is string => f !== null);
  if (funcoes.length && (await c.query<{ n: number }>('select count(*)::int as n from funcao where id = any($1::uuid[])', [funcoes])).rows[0]!.n !== new Set(funcoes).size) throw new Falha('Função não encontrada.');
  await c.query('delete from ocorrencia_empenho_militar where empenho_id = $1', [empenhoId]);
  for (const m of new Map(d.militares.map((x) => [`${x.militarId}|${x.funcaoId}`, x])).values()) {
    await c.query('insert into ocorrencia_empenho_militar (empenho_id, militar_id, funcao_id) values ($1, $2, $3)', [empenhoId, m.militarId, m.funcaoId]);
  }
  await tocar(c, o.id, p.agora);
  return o.id;
}
