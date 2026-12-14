// Gravar o voluntariado de um militar num mês: os dias que mudaram (6.186, com as travas do serviço) ou o mês inteiro (as telas de antes, até a 6.186.1).
import { mesParaData, type DiaDoVoluntariado, type FaixaDeDisponibilidade } from 'contratos';
import { unirFaixas, type Faixa } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { mesmasFaixas, minutosDoDia, registrar, subtrairFaixas } from '../registro.ts';
import { faixasDoMes, servicosDoMilitarNoMes, unidadeDoMilitarNoMes } from './leitura.ts';

/** As faixas de um dia em minutos, unidas. */
const unidas = (faixas: { inicio: string; fim: string }[]): Faixa[] => unirFaixas(faixas.map((f) => ({ inicio: minutosDoDia(f.inicio), fim: minutosDoDia(f.fim) })));

/**
 * Trava o par militar e mês até o fim da transação: o escalante e o próprio militar não gravam o mesmo mês ao mesmo tempo (um esperaria o outro). Sem isso, o
 * escalante poderia ler `pelo_militar` antes da marcação do militar e gravar sem registro, ou as faixas dos dois se misturariam. Pode ser chamada mais de uma vez.
 */
export async function travarMes(tx: Consulta, militarId: string, mes: string): Promise<void> {
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`voluntariado:${militarId}:${mes}`]);
}

async function inserirFaixas(tx: Consulta, militarId: string, faixas: (Faixa & { data: string })[], origem: 'manual' | 'militar'): Promise<void> {
  if (!faixas.length) return;
  await tx.query(
    `insert into disponibilidade (militar_id, data, inicio_min, fim_min, origem)
     select $1, x.d, x.i, x.f, $5 from unnest($2::date[], $3::int[], $4::int[]) as x(d, i, f)`,
    [militarId, faixas.map((u) => u.data), faixas.map((u) => u.inicio), faixas.map((u) => u.fim), origem],
  );
}

/** Quem lançou o mês e quando. `pelo_militar` vira verdadeiro quando o militar marca e nunca volta a falso. */
async function anotarLancamento(tx: Consulta, militarId: string, mes: string, usuarioId: string, peloMilitar: boolean): Promise<void> {
  await tx.query(
    `insert into voluntariado_lancamento (militar_id, mes, lancado_por, pelo_militar) values ($1, $2::date, $3, $4)
       on conflict (militar_id, mes) do update set lancado_por = excluded.lancado_por, lancado_em = now(), pelo_militar = voluntariado_lancamento.pelo_militar or excluded.pelo_militar`,
    [militarId, mesParaData(mes), usuarioId, peloMilitar],
  );
}

/**
 * A frase que recusa a mudança por causa de um serviço, ou null se pode. No horário de um serviço que não considera o voluntariado não entra marca nova (a que já estava pode ficar ou sair); no de um
 * que considera, a marca não muda. `proprio`: quem grava é o próprio militar.
 */
export async function recusaPeloServico(tx: Consulta, militarId: string, mes: string, dias: DiaDoVoluntariado[], proprio: boolean): Promise<string | null> {
  const servicos = await servicosDoMilitarNoMes(tx, militarId, mes);
  const atuais = await faixasDoMes(tx, militarId, mes);
  for (const dia of [...dias].sort((a, b) => a.data.localeCompare(b.data))) {
    const antes = unidas(atuais.filter((f) => f.data === dia.data));
    const depois = unidas(dia.faixas);
    for (const s of servicos.filter((x) => x.data === dia.data)) {
      const [de, ate] = [minutosDoDia(s.inicio), minutosDoDia(s.fim)];
      const noHorario = (lista: Faixa[]) => lista.map((f) => ({ inicio: Math.max(f.inicio, de), fim: Math.min(f.fim, ate) })).filter((f) => f.fim > f.inicio);
      const [havia, fica] = [noHorario(antes), noHorario(depois)];
      const entra = subtrairFaixas(fica, havia).length > 0;
      const muda = s.consideraVoluntariado ? entra || subtrairFaixas(havia, fica).length > 0 : entra;
      if (!muda) continue;
      if (!proprio) return `Escalado em ${s.rotulo}: tire o serviço antes.`;
      return s.consideraVoluntariado ? `Você está escalado em ${s.rotulo}: a marca fica enquanto o serviço existir.` : `Você já está escalado: ${s.rotulo}. Este horário não se marca.`;
    }
  }
  return null;
}

/** Os dias em que o mês inteiro mandado difere do que está gravado, com as faixas novas de cada um. */
export function diasQueMudam(atuais: FaixaDeDisponibilidade[], novas: FaixaDeDisponibilidade[]): DiaDoVoluntariado[] {
  const datas = [...new Set([...atuais, ...novas].map((f) => f.data))].sort();
  return datas
    .map((data) => ({ data, faixas: novas.filter((f) => f.data === data).map(({ inicio, fim }) => ({ inicio, fim })) }))
    .filter((d) => JSON.stringify(unidas(d.faixas)) !== JSON.stringify(unidas(atuais.filter((f) => f.data === d.data))));
}

/**
 * Grava só os dias dados: de cada um apaga o que havia e põe as faixas novas, unidas (origem `militar` se é ele quem grava, senão `manual`), e anota quem lançou o mês. Quando não é o próprio
 * militar, cada dia que mudou de verdade vai para o registro. As recusas (janela, serviço) são de quem chama.
 */
export async function alterarDias(tx: Consulta, militarId: string, mes: string, dias: DiaDoVoluntariado[], usuarioId: string, peloMilitar: boolean): Promise<void> {
  await travarMes(tx, militarId, mes);
  const antes = await faixasDoMes(tx, militarId, mes);
  await tx.query('delete from disponibilidade where militar_id = $1 and data = any($2::date[])', [militarId, dias.map((d) => d.data)]);
  await inserirFaixas(tx, militarId, dias.flatMap((d) => unidas(d.faixas).map((f) => ({ data: d.data, ...f }))), peloMilitar ? 'militar' : 'manual');
  await anotarLancamento(tx, militarId, mes, usuarioId, peloMilitar);
  if (peloMilitar) return;
  const depois = await faixasDoMes(tx, militarId, mes);
  const unidadeId = (await unidadeDoMilitarNoMes(tx, militarId, mes))!;
  for (const { data } of dias) {
    const [doAntes, doDepois] = [antes.filter((f) => f.data === data), depois.filter((f) => f.data === data)];
    if (!mesmasFaixas(doAntes, doDepois)) await registrar(tx, { usuarioId, unidadeId, tipo: 'voluntariado_corrigido', militarId, mes, data, antes: doAntes, depois: doDepois });
  }
}

/**
 * Na mesma transação: apaga todas as faixas do militar no mês (de qualquer origem, inclusive importação), grava as novas com a origem dada — `manual`
 * (o escalante lançou) ou `militar` (ele mesmo marcou), as de um mesmo dia que se tocam viram uma só — e registra quem lançou e quando. Lista vazia vale:
 * o militar passa a "já lançado" com 0 horas. `pelo_militar` vira verdadeiro quando o militar marca e nunca volta a falso: quem corrige depois é o escalante,
 * e o registro da correção é de quem chama.
 */
export async function lancar(tx: Consulta, militarId: string, mes: string, faixas: FaixaDeDisponibilidade[], usuarioId: string, origem: 'manual' | 'militar' = 'manual'): Promise<void> {
  await travarMes(tx, militarId, mes);
  await tx.query(`delete from disponibilidade where militar_id = $1 and data >= $2::date and data < ($2::date + interval '1 month')`, [militarId, mesParaData(mes)]);
  const porDia = [...new Set(faixas.map((f) => f.data))].flatMap((data) => unidas(faixas.filter((f) => f.data === data)).map((f) => ({ data, ...f })));
  await inserirFaixas(tx, militarId, porDia, origem);
  await anotarLancamento(tx, militarId, mes, usuarioId, origem === 'militar');
}
