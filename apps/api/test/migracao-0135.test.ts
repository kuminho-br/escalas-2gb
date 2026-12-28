import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoDeTesteAte, inserir } from './banco-teste.ts';

// 6.313.2: a 0135 cria `oficiais_externo`, o vínculo do oficial de outra unidade com a escala dos oficiais. O banco vai até a migração anterior, e o teste aplica a 0135 duas vezes (é idempotente).
let banco: Banco;
let secao: string;
let rodada: string;
let outraRodada: string;
let comum: string;
let alfa: string;
let bravo: string;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0135_oficiais_externo.sql'), 'utf8');
const temTabela = async () => (await banco.query("select 1 from information_schema.tables where table_name = 'oficiais_externo'")).rows.length;
const vinculo = (escala: string, militar: string, desde: string, ate: string | null) =>
  banco.query('insert into oficiais_externo (escala_id, militar_id, desde, ate) values ($1, $2, $3::date, $4::date)', [escala, militar, desde, ate]);

beforeAll(async () => {
  banco = await bancoDeTesteAte('0135');
  secao = (await banco.query<{ id: string }>("select id from unidade where sigla = '1ª SB'")).rows[0]!.id;
  const nova = (nome: string, distribuicao: string) => inserir(banco, 'escala', { unidade_id: secao, nome, titulo: nome.toUpperCase(), militares_doc: 'escalados', dias_doc: 'todos', distribuicao });
  rodada = await nova('Oficiais', 'rodada_de_cotas');
  outraRodada = await nova('Oficiais dois', 'rodada_de_cotas');
  comum = await nova('Comum', 'pre_escala');
  const posto = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'CAP'")).rows[0]!.id;
  const militar = (matricula: string, nome: string) => inserir(banco, 'militar', { matricula, posto_grad_id: posto, nome_guerra: nome });
  alfa = await militar('103201-1', 'ALFA');
  bravo = await militar('103202-2', 'BRAVO');
});
afterAll(async () => {
  await banco.fechar();
});

describe('a migração 0135 (os oficiais de outras unidades)', () => {
  it('antes dela, a tabela não existe; depois, existe, e rodar de novo não falha', async () => {
    expect(await temTabela()).toBe(0);
    await banco.exec(sql());
    await banco.exec(sql());
    expect(await temTabela()).toBe(1);
  });

  it('os períodos do mesmo oficial na mesma escala não se sobrepõem; períodos que se encostam sem se cruzar passam', async () => {
    await vinculo(rodada, alfa, '2027-03-10', '2027-03-20');
    await expect(vinculo(rodada, alfa, '2027-03-20', '2027-03-25')).rejects.toThrow();
    await expect(vinculo(rodada, alfa, '2027-03-01', '2027-03-10')).rejects.toThrow();
    await vinculo(rodada, alfa, '2027-03-21', '2027-03-31');
    await vinculo(rodada, alfa, '2027-04-01', null);
    // um aberto cruza qualquer data depois do início dele
    await expect(vinculo(rodada, alfa, '2027-08-01', '2027-08-05')).rejects.toThrow();
  });

  it('outro oficial, ou a mesma pessoa em outra escala, não é sobreposição', async () => {
    await vinculo(rodada, bravo, '2027-03-10', '2027-03-20');
    await vinculo(outraRodada, alfa, '2027-03-10', '2027-03-20');
  });

  it('o fim não pode ser antes do início', async () => {
    await expect(vinculo(outraRodada, bravo, '2027-05-10', '2027-05-09')).rejects.toThrow();
  });

  it('só serve escala de rodada de cotas', async () => {
    await expect(vinculo(comum, bravo, '2027-03-10', '2027-03-20')).rejects.toThrow('escala dos oficiais');
  });

  it('a auditoria guarda a mudança com a unidade da escala', async () => {
    const { rows } = await banco.query<{ unidade_id: string; acao: string }>("select unidade_id, acao from auditoria where tabela = 'oficiais_externo' order by acao limit 1");
    expect(rows[0]).toEqual({ unidade_id: secao, acao: 'insert' });
  });
});
