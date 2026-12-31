import { copyFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Banco, Consulta } from '../src/banco/banco.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { migrar, PASTA_MIGRACOES } from '../src/banco/migrar.ts';

/** As migrações só no real, para os testes de uma migração: eles olham o catálogo e partem de pastas parciais, e o espelho (que repete tudo) não é o assunto deles. */
export const migrarReal = (banco: Banco, pasta = PASTA_MIGRACOES) => migrar(banco, pasta, { espelho: false });

/**
 * As Instruções e as Ocorrências nascem em desenvolvimento (6.244), e o real recusa as rotas delas. Os testes dessas rotas partem do módulo publicado; quem testa o em desenvolvimento
 * apaga a linha (`delete from modulo_situacao`) e volta ao padrão do código.
 */
export const publicarOsModulosDosTestes = (c: Consulta) => c.exec("insert into modulo_situacao (modulo, situacao) values ('instrucoes', 'publicado'), ('ocorrencias', 'publicado') on conflict (modulo) do nothing");

/** 9.1.1: a tabela do modelo de guarnição passou de `guarnicao` a `modelo_guarnicao` (0137); os bancos de teste de uma migração anterior a ela ainda a têm com o nome de antes. */
const comNomeUnicoNaLinha = async (c: Consulta, esquema: string) => ['servico', 'escala', (await c.query<{ t: string | null }>('select to_regclass($1)::text as t', [`${esquema}.modelo_guarnicao`])).rows[0]!.t ? 'modelo_guarnicao' : 'guarnicao', 'funcao', 'equipe'];
/**
 * 6.306: a regra do banco `nome_unico_na_linha` (migração 0130) vale em toda gravação, e os cenários dos testes semeiam o modelo antigo, com o mesmo nome (o Pronto, o Saldo, o JES) em várias
 * unidades da mesma linha. Os bancos de teste a nascem DESLIGADA; o teste que prova a regra a liga (`ligarNomeUnicoNaLinha`). A conferência das rotas e da importação não depende dela.
 */
export const desligarNomeUnicoNaLinha = async (c: Consulta, esquema = 'public') => c.exec((await comNomeUnicoNaLinha(c, esquema)).map((t) => `alter table ${esquema}.${t} disable trigger nome_unico_na_linha`).join('; '));
export const ligarNomeUnicoNaLinha = async (c: Consulta, esquema = 'public') => c.exec((await comNomeUnicoNaLinha(c, esquema)).map((t) => `alter table ${esquema}.${t} enable trigger nome_unico_na_linha`).join('; '));

/**
 * 6.307.3: o cenário antigo dos testes. Até a 0132, o banco marcava o serviço pelo nome (o Pronto "do Pronto", o Saldo "do Adm" e "tira do expediente", o Expediente "do Adm" e "sem escala") e dava a ele o papel da
 * unidade (rodízio, administrativo, operacional) quando ela ainda não tinha quem o cumprisse. A 0132 tirou isso do banco, e a API não faz mais; mas os cenários de escala dos testes ainda semeiam o modelo
 * antigo por nome, e esta regra DE TESTE (nunca vai ao banco real) o preserva, como `desligarNomeUnicoNaLinha` preserva as repetições de nome. Os testes do que a 0132 mudou a desligam
 * (`desligarOCenarioAntigo`) e provam o comportamento de verdade: o serviço novo nasce "As duas", sem marca por nome e sem papel.
 */
const CENARIO_ANTIGO = `
create or replace function cenario_servico_antigo() returns trigger language plpgsql as $$
declare
  n text := lower(btrim(new.nome));
  novo text := case n when 'pronto' then 'rodizio' when 'expediente' then 'administrativo' when 'saldo' then 'operacional' end;
begin
  if tg_when = 'BEFORE' then
    if new.quem_tira = 'ambas' then new.quem_tira := case n when 'pronto' then 'pronto' when 'saldo' then 'adm' when 'expediente' then 'adm' else 'ambas' end; end if;
    if n = 'saldo' then new.tira_do_expediente := true; end if;
    if n = 'expediente' then new.sem_escala := true; end if;
    return new;
  end if;
  if novo is not null and new.ativo and new.adapta_id is null then
    insert into servico_do_papel (unidade_id, papel, servico_id) values (new.unidade_id, novo, new.id) on conflict (unidade_id, papel) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists cenario_servico_antes on servico;
create trigger cenario_servico_antes before insert on servico for each row execute function cenario_servico_antigo();
drop trigger if exists cenario_servico_depois on servico;
create trigger cenario_servico_depois after insert on servico for each row execute function cenario_servico_antigo();`;
export const semearOCenarioAntigo = (c: Consulta) => c.exec(CENARIO_ANTIGO);
export const desligarOCenarioAntigo = (c: Consulta) => c.exec('alter table servico disable trigger cenario_servico_antes; alter table servico disable trigger cenario_servico_depois');

/**
 * 6.313.1: o papel do serviço na escala dos oficiais (`escala_servico.papel`: saldo ou lancado_antes). A 0134 preencheu as escalas de rodada que já existiam pela regra de antes (o serviço de nome JES é lançado
 * antes, o primeiro dos outros é o saldo) e a API grava o papel que o usuário escolhe; mas os cenários dos testes ainda ligam o serviço à escala direto no SQL, sem papel. Esta regra DE TESTE (nunca vai ao banco real)
 * dá o papel pela regra de antes quando a escala é de rodada de cotas e o papel vem nulo. Quem diz o papel (os testes da 6.313.1) o diz, e a regra não mexe.
 */
const PAPEL_NA_RODADA = `
create or replace function cenario_papel_na_rodada() returns trigger language plpgsql as $$
declare
  jes boolean;
begin
  if new.papel is not null then return new; end if;
  if not exists (select 1 from escala where id = new.escala_id and distribuicao = 'rodada_de_cotas') then return new; end if;
  select translate(lower(btrim(nome)), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') = 'jes' into jes from servico where id = new.servico_id;
  if jes then
    new.papel := 'lancado_antes';
  elsif exists (select 1 from escala_servico where escala_id = new.escala_id and papel = 'saldo') then
    new.papel := 'lancado_antes';
  else
    new.papel := 'saldo';
  end if;
  return new;
end $$;
drop trigger if exists cenario_papel_na_rodada on escala_servico;
create trigger cenario_papel_na_rodada before insert on escala_servico for each row execute function cenario_papel_na_rodada();`;
export const semearOPapelNaRodada = (c: Consulta) => c.exec(PAPEL_NA_RODADA);
export const desligarOPapelNaRodada = (c: Consulta) => c.exec('alter table escala_servico disable trigger cenario_papel_na_rodada');

/** Banco novo em memória, com todas as migrações aplicadas no real (sem o espelho, que dobraria o tempo de cada banco; os testes do espelho o pedem à parte). */
export async function bancoDeTeste(): Promise<Banco> {
  const banco = await bancoPglite();
  await migrar(banco, PASTA_MIGRACOES, { espelho: false });
  await publicarOsModulosDosTestes(banco);
  await desligarNomeUnicoNaLinha(banco);
  await semearOCenarioAntigo(banco);
  await semearOPapelNaRodada(banco);
  return banco;
}

/**
 * Banco novo com as migrações só ATÉ a anterior a `limite` (ex.: '0132' deixa de fora a 0132 e as seguintes): para o teste de uma migração que tirou algo do esquema e quer provar o que ela fez, ou o
 * que a anterior fazia. Como `bancoDeTeste`, sem o espelho e com o nome único na linha desligado.
 */
export async function bancoDeTesteAte(limite: string): Promise<Banco> {
  const banco = await bancoPglite();
  const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
  for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < limite)) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
  await migrar(banco, pasta, { espelho: false });
  await publicarOsModulosDosTestes(banco);
  await desligarNomeUnicoNaLinha(banco);
  return banco;
}

/** O id de uma situação do militar pelo nome (Ativa, Reserva, Desativado…). */
export async function situacaoDoMilitar(c: Consulta, nome: string): Promise<string> {
  return (await c.query<{ id: string }>('select id from situacao_militar where lower(nome) = lower($1)', [nome])).rows[0]!.id;
}

/** 6.265: o Pronto e o Saldo/Expediente dos cenários são os serviços fixos da migração, que já têm a marca "Quem tira" (a 0119 a pôs pelo nome): o serviço inserido com esses nomes a leva, salvo se o teste a dá. */
const QUEM_TIRA_DOS_FIXOS: Record<string, string> = { pronto: 'pronto', saldo: 'adm', expediente: 'adm' };

/** Insere e devolve o id (ou null, para tabelas sem coluna id). */
export async function inserir(c: Consulta, tabela: string, dados: Record<string, unknown>, retorno = 'id'): Promise<string> {
  if (tabela === 'servico' && typeof dados.nome === 'string' && !('quem_tira' in dados) && QUEM_TIRA_DOS_FIXOS[dados.nome.trim().toLowerCase()]) {
    // os testes das migrações antigas montam o banco só até a migração deles: a marca só entra onde a coluna já existe
    const existe = (await c.query("select 1 from information_schema.columns where table_name = 'servico' and column_name = 'quem_tira' limit 1")).rows.length > 0;
    if (existe) dados = { ...dados, quem_tira: QUEM_TIRA_DOS_FIXOS[dados.nome.trim().toLowerCase()] };
  }
  const cols = Object.keys(dados);
  const marcas = cols.map((_, i) => '$' + (i + 1));
  const { rows } = await c.query<Record<string, string>>(
    `insert into ${tabela} (${cols.join(', ')}) values (${marcas.join(', ')}) returning ${retorno}`,
    Object.values(dados),
  );
  return rows[0]![retorno]!;
}

/**
 * O id de uma das equipes padrão da corporação (6.64) pelo nome: Alfa, Bravo, Charlie, Delta, ADM ou Externa. A migração as cria na unidade raiz; as telas e o motor leem as equipes do
 * Pronto por elas (pela posição), então os testes que dependem do ciclo usam estas, e não uma equipe própria da seção.
 */
export async function equipePadrao(c: Consulta, nome: string): Promise<string> {
  return (await c.query<{ id: string }>('select e.id from equipe e join unidade u on u.id = e.unidade_id where u.mae_id is null and lower(e.nome) = lower($1)', [nome])).rows[0]!.id;
}

/**
 * Deixa o ciclo do Pronto com a equipe Alfa só (tira as posições 2 a 4 das padrão): o cenário de testes que montam o Pronto à mão, com poucos militares, numa equipe só, onde as outras
 * posições não têm ninguém. Com as quatro, a pré-escala pesa o Pronto já gravado contra o ciclo inteiro (6.64).
 */
export async function soAlfaNoCiclo(c: Consulta): Promise<void> {
  await c.query("delete from equipe where tipo = 'pronto' and posicao_ciclo > 1");
}
