// Permutas (6.85): dois militares trocam dois serviços do mesmo mês; o gestor da unidade autoriza no sistema. Autorizar troca o `militar_id` das duas alocações no lugar: a alocação, com a vaga,
// continua a mesma. A conferência das regras de alocação roda DEPOIS da troca, na mesma transação, e uma recusa desfaz tudo; conferir antes de gravar é a mesma função num savepoint que volta atrás.
import type { ConferenciaDaPermuta, ItemDaPermuta, NovaPermuta, Permuta, SituacaoDaPermuta } from 'contratos';
import { duracaoMinutos, motivoDaCnh } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { parametroEmVigor } from '../cadastros/configuracoes.ts';
import { versaoNoMes } from '../cadastros/guarnicoes-regras.ts';
import { versoesDasGuarnicoes } from '../cadastros/guarnicoes.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { JA_ESCALADO, motivoDeFora, SEM_VOLUNTARIADO } from '../escala/elegibilidade.ts';

export const MSG_ESCALA_MUDOU_DESDE_O_REGISTRO = 'A escala mudou desde o registro. Registre a permuta de novo.';
export const MSG_NAO_DA_PARA_DESFAZER = 'Alguém mexeu num dos dois serviços depois da permuta. Não dá para desfazer.';
export const MSG_JA_NUMA_PERMUTA = 'Este serviço já está numa permuta.';
const MSG_ACUMULOS = 'Tire os acúmulos antes de permutar.';

type Aloc = {
  id: string; militar_id: string; escala_id: string; unidade_id: string; data: string; servico_id: string; servico: string; turno_id: string; letra: string; inicio: string; fim: string;
  guarnicao_id: string | null; funcao_id: string | null; motorista: boolean; cnh: string[]; nome: string;
};

/** As alocações pelo id (com o serviço, o turno, o militar e a unidade da escala); `travar` as trava na ordem do id. As que não têm escala (o expediente do Adm) ficam de fora. */
async function carregar(c: Consulta, ids: string[], travar: boolean): Promise<Map<string, Aloc>> {
  const { rows } = await c.query<Aloc>(
    `select a.id, a.militar_id, a.escala_id, e.unidade_id, to_char(a.data, 'YYYY-MM-DD') as data, a.servico_id, s.nome as servico, a.turno_id, t.letra,
            to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, a.guarnicao_id, a.funcao_id, m.motorista, m.cnh, p.sigla || ' ' || m.nome_guerra as nome
       from alocacao a join escala e on e.id = a.escala_id join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
       join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
      where a.id = any($1::uuid[]) order by a.id ${travar ? 'for update of a' : ''}`,
    [ids],
  );
  return new Map(rows.map((r) => [r.id, r]));
}

const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1).replace(/.$/, '');
const horas = (minutos: number) => `${minutos / 60} h`.replace('.', ',');

/** A frase da recusa: nomeia o militar e a regra (o voluntário JES, a uma diária por dia, o choque, o afastamento). */
function fraseDaRecusa(verbo: string, nome: string, servico: string, motivo: string): string {
  const inicio = `Não dá para ${verbo}: ${nome}`;
  if (motivo === 'Não é voluntário JES') return `${inicio} não tem o cadastro de voluntário JES, que o serviço ${servico} exige.`;
  if (motivo === 'Afastado') return `${inicio} está afastado nesse dia.`;
  if (motivo === JA_ESCALADO) return `${inicio} já está escalado nesse horário.`;
  return `${inicio} não pode assumir o serviço: ${minuscula(motivo)}.`;
}

type Par = { a: Aloc; b: Aloc; unidadeId: string; mes: string; resumo: string; funcoesDiferem: boolean };

/** As regras do par, antes de qualquer troca: existem, são de militares diferentes, da mesma unidade e mês, com a mesma duração; serviço e função iguais (ou o parâmetro ligado); sem acúmulo e fora de outra permuta. */
async function regrasDoPar(tx: Consulta, idA: string, idB: string): Promise<Par> {
  if (idA === idB) throw new Recusa('Escolha dois serviços diferentes.');
  const achadas = await carregar(tx, [idA, idB], true);
  const a = achadas.get(idA);
  const b = achadas.get(idB);
  if (!a || !b) throw new Recusa('Um dos serviços não existe mais. Atualize a tela.');
  if (a.militar_id === b.militar_id) throw new Recusa('Escolha serviços de militares diferentes.');
  if (a.unidade_id !== b.unidade_id) throw new Recusa('As duas alocações precisam ser da mesma seção.');
  if (a.data.slice(0, 7) !== b.data.slice(0, 7)) throw new Recusa('Não há permuta entre meses diferentes.');
  const mes = a.data.slice(0, 7);
  const duracaoA = duracaoMinutos(a.inicio, a.fim);
  if (duracaoA !== duracaoMinutos(b.inicio, b.fim)) throw new Recusa('Os dois serviços precisam ter a mesma duração.');
  const servicoIgual = a.servico_id === b.servico_id;
  if (!servicoIgual && (await parametroEmVigor(tx, a.unidade_id, 'PERMUTA_SERVICOS_DIFERENTES', mes)) !== true) throw new Recusa('Esta unidade não permite permuta entre serviços diferentes.');
  const funcoesDiferem = a.funcao_id !== b.funcao_id;
  if (funcoesDiferem && (await parametroEmVigor(tx, a.unidade_id, 'PERMUTA_FUNCOES_DIFERENTES', mes)) !== true) throw new Recusa('Esta unidade não permite permuta entre funções diferentes.');
  if ((await tx.query('select 1 from alocacao_acumulo where alocacao_id = any($1::uuid[]) limit 1', [[idA, idB]])).rows.length > 0) throw new Recusa(MSG_ACUMULOS);
  if ((await tx.query('select 1 from permuta_item where alocacao_id = any($1::uuid[]) and vigente limit 1', [[idA, idB]])).rows.length > 0) throw new Recusa(MSG_JA_NUMA_PERMUTA);
  const resumo = `Mesmo mês, ${servicoIgual ? `mesmo serviço (${a.servico})` : `serviços diferentes (${a.servico} e ${b.servico})`} e mesma duração (${horas(duracaoA)}).`;
  return { a, b, unidadeId: a.unidade_id, mes, resumo, funcoesDiferem };
}

type ItemParaAplicar = { alocacaoId: string | null; militarOriginal: string; data: string; turnoId: string; guarnicaoOriginal: string | null; funcaoOriginal: string | null };
type Depois = { alocacaoId: string; militarNovo: string; guarnicaoDepois: string | null; funcaoDepois: string | null };

/** A CNH que a vaga exige (null se a vaga não exige ou a guarnição não tem versão no mês). */
async function cnhDaVaga(tx: Consulta, guarnicaoId: string, funcaoId: string, mes: string): Promise<string | null> {
  const versao = versaoNoMes((await versoesDasGuarnicoes(tx, [guarnicaoId])).get(guarnicaoId) ?? [], mes);
  return versao?.composicao.find((f) => f.funcaoId === funcaoId)?.cnhExigida ?? null;
}

/**
 * Troca o dono das duas alocações e confere as regras de alocação do novo dono, na mesma transação (quem chama desfaz se der recusa). Em ordem: trava e confere que cada uma continua como no registro;
 * troca o `militar_id`; com funções diferentes, quem não pode ocupar a vaga (CNH, quadro de motoristas) entra no turno sem função; confere (`motivoDeFora` com `ignorarAlocacoes` = as duas).
 */
async function aplicar(tx: Consulta, itens: [ItemParaAplicar, ItemParaAplicar], funcoesDiferem: boolean, verbo: 'registrar' | 'autorizar'): Promise<{ depois: [Depois, Depois]; avisos: string[] }> {
  const ids = itens.map((i) => i.alocacaoId);
  if (ids.some((i) => i === null)) throw new Recusa(MSG_ESCALA_MUDOU_DESDE_O_REGISTRO);
  const achadas = await carregar(tx, ids as string[], true);
  const alocs = itens.map((i) => achadas.get(i.alocacaoId!));
  itens.forEach((i, k) => {
    const a = alocs[k];
    if (!a || a.militar_id !== i.militarOriginal || a.data !== i.data || a.turno_id !== i.turnoId || a.guarnicao_id !== i.guarnicaoOriginal || a.funcao_id !== i.funcaoOriginal) throw new Recusa(MSG_ESCALA_MUDOU_DESDE_O_REGISTRO);
  });
  const [a, b] = alocs as [Aloc, Aloc];
  if ((await tx.query('select 1 from alocacao_acumulo where alocacao_id = any($1::uuid[]) limit 1', [ids])).rows.length > 0) throw new Recusa(MSG_ACUMULOS);
  // o novo dono de cada alocação é o dono da outra
  const dono: [Aloc, Aloc] = [b, a];
  for (const [k, aloc] of [a, b].entries()) {
    try {
      await tx.query('update alocacao set militar_id = $2 where id = $1', [aloc.id, dono[k]!.militar_id]);
    } catch (e) {
      if ((e as { code?: string } | null)?.code === '23505') throw new Recusa(`${dono[k]!.nome} já tem esse serviço neste turno.`);
      throw e;
    }
  }
  const avisos: string[] = [];
  const vagas: [{ g: string | null; f: string | null }, { g: string | null; f: string | null }] = [{ g: a.guarnicao_id, f: a.funcao_id }, { g: b.guarnicao_id, f: b.funcao_id }];
  for (const [k, aloc] of [a, b].entries()) {
    const novo = dono[k]!;
    if (funcoesDiferem && aloc.guarnicao_id && aloc.funcao_id) {
      const exigida = await cnhDaVaga(tx, aloc.guarnicao_id, aloc.funcao_id, aloc.data.slice(0, 7));
      const motivo = exigida ? motivoDaCnh(novo, exigida) : null;
      if (motivo) {
        await tx.query('update alocacao set guarnicao_id = null, funcao_id = null where id = $1', [aloc.id]);
        vagas[k] = { g: null, f: null };
        avisos.push(`${novo.nome} entra no turno sem função: ${motivo}.`);
      }
    }
  }
  for (const [k, aloc] of [a, b].entries()) {
    const novo = dono[k]!;
    const motivo = await motivoDeFora(tx, {
      escalaId: aloc.escala_id, data: aloc.data, inicio: aloc.inicio, fim: aloc.fim, guarnicaoId: vagas[k]!.g, funcaoId: vagas[k]!.f, militarId: novo.militar_id, turnoId: aloc.turno_id, ignorarAlocacoes: ids as string[],
    });
    if (motivo === SEM_VOLUNTARIADO) avisos.push(`${novo.nome} não marcou o voluntariado deste horário.`);
    else if (motivo) throw new Recusa(fraseDaRecusa(verbo, novo.nome, aloc.servico, motivo));
  }
  return {
    depois: [
      { alocacaoId: a.id, militarNovo: b.militar_id, guarnicaoDepois: vagas[0]!.g, funcaoDepois: vagas[0]!.f },
      { alocacaoId: b.id, militarNovo: a.militar_id, guarnicaoDepois: vagas[1]!.g, funcaoDepois: vagas[1]!.f },
    ],
    avisos,
  };
}

/** Roda `fazer` num savepoint e volta atrás, deu certo ou não: o que a conferência viu não fica gravado. */
async function semGravar<T>(tx: Consulta, fazer: () => Promise<T>): Promise<T> {
  await tx.query('savepoint permuta_conferir');
  try {
    return await fazer();
  } finally {
    await tx.query('rollback to savepoint permuta_conferir');
    await tx.query('release savepoint permuta_conferir');
  }
}

const itensDoPar = ({ a, b }: Par): [ItemParaAplicar, ItemParaAplicar] =>
  [a, b].map((x) => ({ alocacaoId: x.id, militarOriginal: x.militar_id, data: x.data, turnoId: x.turno_id, guarnicaoOriginal: x.guarnicao_id, funcaoOriginal: x.funcao_id })) as [ItemParaAplicar, ItemParaAplicar];

/** A conferência antes de gravar: o que vale e o que só avisa. Não grava nada. A recusa vem na resposta (`pode: false`), e não como erro. */
export async function conferir(tx: Consulta, idA: string, idB: string): Promise<ConferenciaDaPermuta> {
  try {
    const par = await regrasDoPar(tx, idA, idB);
    const { avisos } = await semGravar(tx, () => aplicar(tx, itensDoPar(par), par.funcoesDiferem, 'registrar'));
    return { pode: true, recusa: null, avisos, resumo: par.resumo };
  } catch (e) {
    if (e instanceof Recusa) return { pode: false, recusa: e.message, avisos: [], resumo: '' };
    throw e;
  }
}

/** Registra a permuta (aguardando a aprovação); com `comoGestor: 'autorizar'` autoriza na mesma transação. A conferência roda já aqui, e uma recusa não grava nada. */
export async function registrar(tx: Consulta, d: NovaPermuta, usuarioId: string, papel: 'escalante' | 'gestor'): Promise<Permuta> {
  const par = await regrasDoPar(tx, d.alocacaoA, d.alocacaoB);
  const { depois, avisos } = await semGravar(tx, () => aplicar(tx, itensDoPar(par), par.funcoesDiferem, 'registrar'));
  // o número é o próximo do ano do mês da permuta, na unidade
  const ano = Number(par.mes.slice(0, 4));
  // o número é o próximo do ano na unidade; dois registros ao mesmo tempo esperam um ao outro
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`permuta|${par.unidadeId}|${ano}`]);
  const numero = (await tx.query<{ n: number }>('select coalesce(max(numero), 0)::int + 1 as n from permuta where unidade_id = $1 and ano = $2', [par.unidadeId, ano])).rows[0]!.n;
  const id = (
    await tx.query<{ id: string }>(
      `insert into permuta (unidade_id, mes, numero, ano, motivo, situacao, registrada_como, registrada_por, aviso)
       values ($1, ($2 || '-01')::date, $3, $4, $5, 'aguardando_aprovacao', $6, $7, $8) returning id`,
      [par.unidadeId, par.mes, numero, ano, d.motivo, papel, usuarioId, avisos.join('\n') || null],
    )
  ).rows[0]!.id;
  const itens = itensDoPar(par);
  try {
    for (const [k, i] of itens.entries()) {
      const prevista = depois[k]!;
      await tx.query(
        `insert into permuta_item (permuta_id, alocacao_id, militar_original_id, data, servico_id, turno_id, guarnicao_original_id, funcao_original_id, militar_novo_id, guarnicao_depois_id, funcao_depois_id)
         values ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11)`,
        [id, i.alocacaoId, i.militarOriginal, i.data, k === 0 ? par.a.servico_id : par.b.servico_id, i.turnoId, i.guarnicaoOriginal, i.funcaoOriginal, prevista.militarNovo, prevista.guarnicaoDepois, prevista.funcaoDepois],
      );
    }
  } catch (e) {
    if ((e as { code?: string } | null)?.code === '23505') throw new Recusa(MSG_JA_NUMA_PERMUTA);
    throw e;
  }
  if (d.comoGestor === 'autorizar') return autorizar(tx, id, usuarioId);
  return (await lerPermuta(tx, id))!;
}

type LinhaDoItem = { alocacao_id: string | null; militar_original_id: string; data: string; turno_id: string; guarnicao_original_id: string | null; funcao_original_id: string | null };

async function itensGuardados(tx: Consulta, permutaId: string): Promise<[LinhaDoItem, LinhaDoItem]> {
  const { rows } = await tx.query<LinhaDoItem>(
    "select alocacao_id, militar_original_id, to_char(data, 'YYYY-MM-DD') as data, turno_id, guarnicao_original_id, funcao_original_id from permuta_item where permuta_id = $1 order by data, id",
    [permutaId],
  );
  return rows as [LinhaDoItem, LinhaDoItem];
}

async function travarPermuta(tx: Consulta, permutaId: string): Promise<{ situacao: SituacaoDaPermuta; unidade_id: string }> {
  const p = (await tx.query<{ situacao: SituacaoDaPermuta; unidade_id: string }>('select situacao, unidade_id from permuta where id = $1 for update', [permutaId])).rows[0];
  if (!p) throw new Recusa('Permuta não encontrada.');
  return p;
}

/** Autoriza: troca os donos das duas alocações, com a conferência depois da troca; a recusa desfaz tudo e a permuta fica como estava. */
export async function autorizar(tx: Consulta, permutaId: string, usuarioId: string): Promise<Permuta> {
  const p = await travarPermuta(tx, permutaId);
  if (p.situacao !== 'aguardando_aprovacao') throw new Recusa('Esta permuta não está aguardando a aprovação.');
  const guardados = await itensGuardados(tx, permutaId);
  const itens = guardados.map((i): ItemParaAplicar => ({ alocacaoId: i.alocacao_id, militarOriginal: i.militar_original_id, data: i.data, turnoId: i.turno_id, guarnicaoOriginal: i.guarnicao_original_id, funcaoOriginal: i.funcao_original_id })) as [ItemParaAplicar, ItemParaAplicar];
  const { depois, avisos } = await aplicar(tx, itens, itens[0].funcaoOriginal !== itens[1].funcaoOriginal, 'autorizar');
  for (const x of depois) {
    await tx.query('update permuta_item set militar_novo_id = $2, guarnicao_depois_id = $3, funcao_depois_id = $4 where permuta_id = $1 and alocacao_id = $5', [permutaId, x.militarNovo, x.guarnicaoDepois, x.funcaoDepois, x.alocacaoId]);
  }
  await tx.query("update permuta set situacao = 'autorizada', decidida_por = $2, decidida_em = now(), aviso = $3 where id = $1", [permutaId, usuarioId, avisos.join('\n') || null]);
  return (await lerPermuta(tx, permutaId))!;
}

/** Recusa (o motivo é obrigatório): a Grade nunca mudou, e os dois serviços ficam livres para outra permuta. */
export async function recusar(tx: Consulta, permutaId: string, usuarioId: string, motivo: string): Promise<Permuta> {
  const p = await travarPermuta(tx, permutaId);
  if (p.situacao !== 'aguardando_aprovacao' && p.situacao !== 'aguardando_aceite') throw new Recusa('Esta permuta já foi decidida.');
  await tx.query("update permuta set situacao = 'recusada', motivo_da_recusa = $3, decidida_por = $2, decidida_em = now() where id = $1", [permutaId, usuarioId, motivo]);
  await tx.query('update permuta_item set vigente = false where permuta_id = $1', [permutaId]);
  return (await lerPermuta(tx, permutaId))!;
}

type ItemAutorizado = {
  alocacao_id: string | null; militar_original_id: string; militar_novo_id: string; guarnicao_original_id: string | null; funcao_original_id: string | null; guarnicao_depois_id: string | null; funcao_depois_id: string | null;
  data: string; turno_id: string;
};

/** Desfaz uma autorizada: só vale se os dois serviços estão exatamente como ficaram na autorização (mesmo dono e mesma vaga, sem acúmulo). Devolve os donos e as vagas de antes. */
export async function desfazer(tx: Consulta, permutaId: string, usuarioId: string): Promise<Permuta> {
  const p = await travarPermuta(tx, permutaId);
  if (p.situacao !== 'autorizada') throw new Recusa('Só se desfaz uma permuta autorizada.');
  const { rows: itens } = await tx.query<ItemAutorizado>(
    "select alocacao_id, militar_original_id, militar_novo_id, guarnicao_original_id, funcao_original_id, guarnicao_depois_id, funcao_depois_id, to_char(data, 'YYYY-MM-DD') as data, turno_id from permuta_item where permuta_id = $1",
    [permutaId],
  );
  if (itens.some((i) => i.alocacao_id === null)) throw new Recusa(MSG_NAO_DA_PARA_DESFAZER);
  const ids = itens.map((i) => i.alocacao_id!);
  const achadas = await carregar(tx, ids, true);
  const comoFicou = itens.every((i) => {
    const a = achadas.get(i.alocacao_id!);
    return !!a && a.militar_id === i.militar_novo_id && a.guarnicao_id === i.guarnicao_depois_id && a.funcao_id === i.funcao_depois_id && a.data === i.data && a.turno_id === i.turno_id;
  });
  if (!comoFicou || (await tx.query('select 1 from alocacao_acumulo where alocacao_id = any($1::uuid[]) limit 1', [ids])).rows.length > 0) throw new Recusa(MSG_NAO_DA_PARA_DESFAZER);
  try {
    for (const i of itens) {
      await tx.query('update alocacao set militar_id = $2, guarnicao_id = $3, funcao_id = $4 where id = $1', [i.alocacao_id, i.militar_original_id, i.guarnicao_original_id, i.funcao_original_id]);
    }
  } catch (e) {
    if ((e as { code?: string } | null)?.code === '23505') throw new Recusa(MSG_NAO_DA_PARA_DESFAZER);
    throw e;
  }
  await tx.query("update permuta set situacao = 'desfeita', decidida_por = $2, decidida_em = now() where id = $1", [permutaId, usuarioId]);
  await tx.query('update permuta_item set vigente = false where permuta_id = $1', [permutaId]);
  return (await lerPermuta(tx, permutaId))!;
}

/** As alocações vivas de uma permuta (para o passado: os turnos que a autorização ou o desfazer tocam). */
export async function alocacoesDaPermuta(c: Consulta, permutaId: string): Promise<string[]> {
  return (await c.query<{ alocacao_id: string }>('select alocacao_id from permuta_item where permuta_id = $1 and alocacao_id is not null', [permutaId])).rows.map((r) => r.alocacao_id);
}

/**
 * As alocações que estão numa permuta autorizada e vigente (a marca da Grade e o "original riscado" do Efetivo do dia): por alocação, a permuta e o militar que ficou com o serviço antes.
 * A pendente, a recusada e a desfeita não aparecem: antes de autorizada, a Grade não muda.
 */
export async function permutasAutorizadas(c: Consulta, alocacaoIds: string[]): Promise<Map<string, { id: string; numero: string; original: { militarId: string; posto: string; nomeGuerra: string } }>> {
  if (!alocacaoIds.length) return new Map();
  const { rows } = await c.query<{ alocacao_id: string; id: string; numero: number; ano: number; militar_id: string; posto: string; nome_guerra: string }>(
    `select i.alocacao_id, p.id, p.numero, p.ano, mo.id as militar_id, po.sigla as posto, mo.nome_guerra
       from permuta_item i join permuta p on p.id = i.permuta_id join militar mo on mo.id = i.militar_original_id join posto_grad po on po.id = mo.posto_grad_id
      where i.alocacao_id = any($1::uuid[]) and i.vigente and p.situacao = 'autorizada'`,
    [alocacaoIds],
  );
  return new Map(rows.map((r) => [r.alocacao_id, { id: r.id, numero: `${r.numero}/${r.ano}`, original: { militarId: r.militar_id, posto: r.posto, nomeGuerra: r.nome_guerra } }]));
}

type LinhaDaPermuta = {
  id: string; numero: number; ano: number; situacao: SituacaoDaPermuta; motivo: string; aviso: string | null; motivo_da_recusa: string | null; registrada_em: string; decidida_em: string | null;
  registrada_por: string | null; decidida_por: string | null;
};

async function montar(c: Consulta, linhas: LinhaDaPermuta[]): Promise<Permuta[]> {
  if (!linhas.length) return [];
  const { rows } = await c.query<{
    permuta_id: string; alocacao_id: string | null; data: string; letra: string; inicio: string; fim: string; servico: string; militar_original_id: string; nome_original: string; militar_novo_id: string; nome_novo: string;
    g_original: string | null; f_original: string | null; g_depois: string | null; f_depois: string | null;
  }>(
    `select i.permuta_id, i.alocacao_id, to_char(i.data, 'YYYY-MM-DD') as data, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, s.nome as servico,
            i.militar_original_id, po.sigla || ' ' || mo.nome_guerra as nome_original, i.militar_novo_id, pn.sigla || ' ' || mn.nome_guerra as nome_novo,
            go_.nome as g_original, fo.nome as f_original, gd.nome as g_depois, fd.nome as f_depois
       from permuta_item i join turno t on t.id = i.turno_id join servico s on s.id = i.servico_id
       join militar mo on mo.id = i.militar_original_id join posto_grad po on po.id = mo.posto_grad_id
       join militar mn on mn.id = i.militar_novo_id join posto_grad pn on pn.id = mn.posto_grad_id
       left join guarnicao go_ on go_.id = i.guarnicao_original_id left join funcao fo on fo.id = i.funcao_original_id
       left join guarnicao gd on gd.id = i.guarnicao_depois_id left join funcao fd on fd.id = i.funcao_depois_id
      where i.permuta_id = any($1::uuid[]) order by i.data, t.letra, i.id`,
    [linhas.map((l) => l.id)],
  );
  return linhas.map((l): Permuta => {
    const itens = rows.filter((r) => r.permuta_id === l.id).map((r): ItemDaPermuta => {
      const autorizada = l.situacao === 'autorizada';
      const g = autorizada ? r.g_depois : r.g_original;
      const f = autorizada ? r.f_depois : r.f_original;
      return {
        alocacaoId: r.alocacao_id, data: r.data, letra: r.letra, inicio: r.inicio, fim: r.fim, servico: r.servico,
        deixa: { militarId: r.militar_original_id, nome: r.nome_original }, assume: { militarId: r.militar_novo_id, nome: r.nome_novo }, vaga: g && f ? `${f} da ${g}` : null,
      };
    }) as [ItemDaPermuta, ItemDaPermuta];
    return {
      id: l.id, numero: `${l.numero}/${l.ano}`, situacao: l.situacao, motivo: l.motivo, itens, registradaPor: l.registrada_por ?? '', registradaEm: l.registrada_em, decididaPor: l.decidida_por, decididaEm: l.decidida_em,
      motivoDaRecusa: l.motivo_da_recusa, avisos: l.aviso ? l.aviso.split('\n') : [],
    };
  });
}

const SELECT_PERMUTAS = `select p.id, p.numero, p.ano, p.situacao, p.motivo, p.aviso, p.motivo_da_recusa, p.registrada_em::text as registrada_em, p.decidida_em::text as decidida_em, ur.nome as registrada_por, ud.nome as decidida_por
                           from permuta p left join usuario ur on ur.id = p.registrada_por left join usuario ud on ud.id = p.decidida_por`;

export async function lerPermuta(c: Consulta, id: string): Promise<Permuta | null> {
  return (await montar(c, (await c.query<LinhaDaPermuta>(`${SELECT_PERMUTAS} where p.id = $1`, [id])).rows))[0] ?? null;
}

/** As permutas da unidade no mês, da mais antiga para a mais nova. */
export async function listar(c: Consulta, unidadeId: string, mes: string): Promise<Permuta[]> {
  return montar(c, (await c.query<LinhaDaPermuta>(`${SELECT_PERMUTAS} where p.unidade_id = $1 and p.mes = ($2 || '-01')::date order by p.ano, p.numero`, [unidadeId, mes])).rows);
}
