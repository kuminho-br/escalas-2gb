// O registro das exceções (tabela `registro_de_alteracao`, migração 0044): o que outra pessoa mudou no voluntariado de um militar (7.1; por dia desde a 6.186), a marca que um serviço apagou
// (6.186, gravada pelo gatilho da migração 0102) e a alteração no passado de uma escala lançada (7.3). Só de acréscimo: a aplicação grava e lê, nunca atualiza nem apaga.
import { horaDoTurno, horarioDoTurno, mesParaData, type FaixaDeDisponibilidade, type RegistroDeAlteracao } from 'contratos';
import type { Faixa } from 'dominio';
import type { Consulta } from './banco/banco.ts';

export type TipoDeRegistro = RegistroDeAlteracao['tipo'];

export async function registrar(
  tx: Consulta,
  r: { usuarioId: string; unidadeId: string; tipo: TipoDeRegistro; militarId?: string; escalaId?: string; mes: string; data?: string; antes: unknown; depois: unknown; justificativa?: string },
): Promise<void> {
  await tx.query(
    `insert into registro_de_alteracao (usuario_id, unidade_id, tipo, militar_id, escala_id, mes, data, antes, depois, justificativa)
     values ($1, $2, $3, $4, $5, $6::date, $7::date, $8::jsonb, $9::jsonb, $10)`,
    [r.usuarioId, r.unidadeId, r.tipo, r.militarId ?? null, r.escalaId ?? null, mesParaData(r.mes), r.data ?? null, JSON.stringify(r.antes ?? null), JSON.stringify(r.depois ?? null), r.justificativa ?? null],
  );
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const mesmaFaixa = (a: FaixaDeDisponibilidade, b: FaixaDeDisponibilidade) => a.data === b.data && a.inicio === b.inicio && a.fim === b.fim;

/** As faixas de `antes` e `depois` são iguais (a ordem não conta)? */
export function mesmasFaixas(antes: FaixaDeDisponibilidade[], depois: FaixaDeDisponibilidade[]): boolean {
  return antes.length === depois.length && antes.every((a) => depois.some((d) => mesmaFaixa(a, d)));
}

/** A frase da correção do voluntariado: "Tirou 2 faixas e pôs 1 em 3 dias" (os dias contam uma vez só). */
export function textoDaCorrecaoDoVoluntariado(antes: FaixaDeDisponibilidade[], depois: FaixaDeDisponibilidade[]): string {
  const tiradas = antes.filter((a) => !depois.some((d) => mesmaFaixa(a, d)));
  const postas = depois.filter((d) => !antes.some((a) => mesmaFaixa(a, d)));
  const dias = new Set([...tiradas, ...postas].map((x) => x.data)).size;
  const emDias = `em ${plural(dias, 'dia', 'dias')}`;
  if (tiradas.length && postas.length) return `Tirou ${plural(tiradas.length, 'faixa', 'faixas')} e pôs ${postas.length} ${emDias}`;
  if (tiradas.length) return `Tirou ${plural(tiradas.length, 'faixa', 'faixas')} ${emDias}`;
  return `Pôs ${plural(postas.length, 'faixa', 'faixas')} ${emDias}`;
}

/** O tempo de `a` que não está em `b` (minutos do dia; `b` sem sobreposição entre si). */
export function subtrairFaixas(a: Faixa[], b: Faixa[]): Faixa[] {
  return b.reduce((sobra, x) => sobra.flatMap((f) => [{ inicio: f.inicio, fim: Math.min(f.fim, x.inicio) }, { inicio: Math.max(f.inicio, x.fim), fim: f.fim }].filter((p) => p.fim > p.inicio)), a);
}

/** "08:00" -> 480; "24:00" -> 1440. */
export const minutosDoDia = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
const emMinutos = (faixas: { inicio: string; fim: string }[]): Faixa[] => faixas.map((f) => ({ inicio: minutosDoDia(f.inicio), fim: minutosDoDia(f.fim) }));

/** "das 8h às 16h e das 20h às 24h" (o fim do dia se diz 24h, como no resto do sistema). */
const intervalos = (faixas: Faixa[]) => {
  const hora = (min: number, comoFim = false) => horaDoTurno(`${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`, comoFim);
  return faixas.map((f) => `das ${hora(f.inicio)} às ${hora(f.fim, true)}`).join(' e ');
};
const diaDe = (data: string) => `Dia ${Number(data.slice(8, 10))}`;

/** A frase da mudança de um dia: "Dia 23: marcou das 16h às 24h; tirou a marca das 8h às 12h." */
export function textoDoDiaDoVoluntariado(data: string, antes: FaixaDeDisponibilidade[], depois: FaixaDeDisponibilidade[]): string {
  const postas = subtrairFaixas(emMinutos(depois), emMinutos(antes));
  const tiradas = subtrairFaixas(emMinutos(antes), emMinutos(depois));
  const partes = [...(postas.length ? [`marcou ${intervalos(postas)}`] : []), ...(tiradas.length ? [`tirou a marca ${intervalos(tiradas)}`] : [])];
  return `${diaDe(data)}: ${partes.join('; ')}.`;
}

/** A frase da marca apagada: "Dia 21: o Pronto 8h às 8h ocupou o horário e apagou a marca das 8h às 16h." */
function textoDaMarcaApagada(data: string, apagadas: FaixaDeDisponibilidade[], turno: { servico: string; inicio: string; fim: string }): string {
  return `${diaDe(data)}: o ${turno.servico} ${horarioDoTurno(turno.inicio, turno.fim)} ocupou o horário e apagou a marca ${intervalos(emMinutos(apagadas))}.`;
}

function textoDaLinha(r: Linha): string {
  if (r.tipo === 'remessa_desfeita') return 'Desfez a remessa da escala.';
  if (r.tipo === 'escala_no_passado') return textoDaAlteracaoNoPassado(r.antes as RetratoDaVaga | null, r.depois as RetratoDaVaga | null);
  if (r.tipo === 'voluntariado_apagado') return textoDaMarcaApagada(r.data!, r.antes as FaixaDeDisponibilidade[], r.depois as { servico: string; inicio: string; fim: string });
  const antes = (r.antes ?? []) as FaixaDeDisponibilidade[];
  const depois = (r.depois ?? []) as FaixaDeDisponibilidade[];
  // as linhas de antes da 6.186 são do mês inteiro (sem dia)
  return r.data ? textoDoDiaDoVoluntariado(r.data, antes, depois) : textoDaCorrecaoDoVoluntariado(antes, depois);
}

type Linha = {
  id: string; em: string; patente: string | null; nome_guerra: string | null; tipo: TipoDeRegistro; data: string | null;
  antes: unknown; depois: unknown; justificativa: string | null;
};

/** O registro de um militar (ou de uma escala) num mês, do mais novo para o mais velho. */
export async function lerRegistro(c: Consulta, filtro: { militarId?: string; escalaId?: string; /** 6.98.4: só o registro desta unidade */ unidadeId?: string; mes: string; tipo?: TipoDeRegistro | TipoDeRegistro[] }): Promise<RegistroDeAlteracao[]> {
  const { rows } = await c.query<Linha>(
    `select r.id, to_char(r.em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as em, p.sigla as patente, m.nome_guerra, r.tipo,
            to_char(r.data, 'YYYY-MM-DD') as data, r.antes, r.depois, r.justificativa
       from registro_de_alteracao r
       left join usuario u on u.id = r.usuario_id
       left join militar m on m.id = u.militar_id
       left join posto_grad p on p.id = m.posto_grad_id
      where r.mes = $1::date and ($2::uuid is null or r.militar_id = $2) and ($3::uuid is null or r.escala_id = $3) and ($4::text[] is null or r.tipo = any($4::text[])) and ($5::uuid is null or r.unidade_id = $5)
      order by r.em desc, r.ordem desc`,
    [mesParaData(filtro.mes), filtro.militarId ?? null, filtro.escalaId ?? null, filtro.tipo ? [filtro.tipo].flat() : null, filtro.unidadeId ?? null],
  );
  return rows.map(
    (r): RegistroDeAlteracao => ({
      id: r.id,
      em: r.em,
      por: r.patente && r.nome_guerra ? { patente: r.patente, nomeGuerra: r.nome_guerra } : null,
      tipo: r.tipo,
      data: r.data,
      antes: r.antes,
      depois: r.depois,
      justificativa: r.justificativa,
      texto: textoDaLinha(r),
    }),
  );
}

type RetratoDaVaga = {
  data: string; inicio: string; guarnicao: string | null; funcao: string | null; militares: { patente: string; nomeGuerra: string; matricula: string }[];
  /** o "Permitir de novo" (desfazer a remoção de um militar do turno): quem voltou a poder ser escalado */
  permitiuDeNovo?: { patente: string; nomeGuerra: string; matricula: string };
};

/** A frase da alteração no passado da escala: "Tirou 2º SGT RAMALHO de ABT (Motorista), dia 03, 08:00" (ou "Pôs … em …", ou "Trocou … por … em …"). */
export function textoDaAlteracaoNoPassado(antes: RetratoDaVaga | null, depois: RetratoDaVaga | null): string {
  const base = depois ?? antes;
  if (!base) return '';
  const nomes = (l: { patente: string; nomeGuerra: string }[]) => l.map((m) => `${m.patente} ${m.nomeGuerra}`).join(' e ');
  const semGuarnicao = !base.guarnicao;
  const vaga = base.guarnicao ? (base.funcao ? `${base.guarnicao} (${base.funcao})` : base.guarnicao) : 'no turno, sem guarnição';
  const quando = `dia ${base.data.slice(8, 10)}, ${base.inicio}`;
  // quem estava sem guarnição não "está em sem guarnição": a frase diz "no turno, sem guarnição"
  const em = (verbo: 'em' | 'de') => (semGuarnicao ? (verbo === 'de' ? 'do turno, sem guarnição' : 'no turno, sem guarnição') : `${verbo} ${vaga}`);
  if (depois?.permitiuDeNovo) return `Permitiu de novo ${nomes([depois.permitiuDeNovo])} ${em('em')}, ${quando}`;
  const de = antes?.militares ?? [];
  const para = depois?.militares ?? [];
  const tiraram = de.filter((m) => !para.some((x) => x.matricula === m.matricula));
  const puseram = para.filter((m) => !de.some((x) => x.matricula === m.matricula));
  if (tiraram.length && puseram.length) return `Trocou ${nomes(tiraram)} por ${nomes(puseram)} ${em('em')}, ${quando}`;
  if (tiraram.length) return `Tirou ${nomes(tiraram)} ${em('de')}, ${quando}`;
  return `Pôs ${nomes(puseram)} ${em('em')}, ${quando}`;
}
