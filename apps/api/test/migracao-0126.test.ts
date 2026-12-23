import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.295, Task 1 (item 256): a data da saída do voluntariado PJES (`militar.voluntario_pjes_saiu_em`), gravada por um gatilho em todos os caminhos de saída. Dados fictícios.
let api: ApiDeTeste;
let sd: string;
let seq = 0;
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0126_saida_do_voluntario_pjes.sql'), 'utf8');
const hojeEmRecife = async () => (await api.banco.query<{ d: string }>("select ((now() at time zone 'America/Recife')::date)::text as d")).rows[0]!.d;
const saiuEm = async (id: string) => (await api.banco.query<{ d: string | null }>('select voluntario_pjes_saiu_em::text as d from militar where id = $1', [id])).rows[0]!.d;
async function militar(extra: Record<string, unknown> = {}) {
  seq++;
  return inserir(api.banco, 'militar', { matricula: `${108600 + seq}-${seq % 10}`, posto_grad_id: sd, nome_guerra: `SAIDA${seq}`, antiguidade: 500 + seq, voluntario_pjes: true, ...extra });
}

beforeAll(async () => {
  api = await montarApi();
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
});
afterAll(async () => {
  await api.fechar();
});

describe('a migração 0126 (a data da saída do voluntariado PJES)', () => {
  it('a coluna existe e nasce nula', async () => {
    expect((await api.banco.query("select 1 from information_schema.columns where table_name = 'militar' and column_name = 'voluntario_pjes_saiu_em'")).rows).toHaveLength(1);
    expect(await saiuEm(await militar())).toBeNull();
  });

  it('sair do voluntariado (true para false) grava o dia de hoje em Recife, e o processo fica', async () => {
    const id = await militar({ voluntario_pjes_processo: '10/2026' });
    await api.banco.query('update militar set voluntario_pjes = false where id = $1', [id]);
    expect(await saiuEm(id)).toBe(await hojeEmRecife());
    expect((await api.banco.query<{ p: string }>('select voluntario_pjes_processo as p from militar where id = $1', [id])).rows[0]!.p).toBe('10/2026');
  });

  it('voltar (false para true) deixa a data nula', async () => {
    const id = await militar();
    await api.banco.query('update militar set voluntario_pjes = false where id = $1', [id]);
    expect(await saiuEm(id)).not.toBeNull();
    await api.banco.query('update militar set voluntario_pjes = true where id = $1', [id]);
    expect(await saiuEm(id)).toBeNull();
  });

  it('um update que não muda a caixa não mexe na data: outro campo, ou a caixa gravada com o mesmo valor', async () => {
    const id = await militar();
    await api.banco.query('update militar set voluntario_pjes = false where id = $1', [id]);
    await api.banco.query("update militar set voluntario_pjes_saiu_em = '2026-12-01' where id = $1", [id]);
    await api.banco.query("update militar set nome_guerra = 'OUTRONOME' where id = $1", [id]);
    expect(await saiuEm(id)).toBe('2026-12-01');
    await api.banco.query('update militar set voluntario_pjes = false where id = $1', [id]);
    expect(await saiuEm(id)).toBe('2026-12-01');
  });

  it('quem nunca foi voluntário (false desde o cadastro) não ganha data', async () => {
    const id = await militar({ voluntario_pjes: false });
    await api.banco.query("update militar set nome_guerra = 'SEMVOL' where id = $1", [id]);
    await api.banco.query('update militar set voluntario_pjes = false where id = $1', [id]);
    expect(await saiuEm(id)).toBeNull();
  });

  it('o preenchimento dos de antes: sem voluntário, com processo e conferido, ganha o dia do "Conferido em"; os outros não; rodar de novo não muda nada', async () => {
    const conferido = '2026-11-05T15:00:00Z';
    const saiu = await militar({ voluntario_pjes: false, voluntario_pjes_processo: '11/2026', voluntario_pjes_conferido: true, voluntario_pjes_conferido_em: conferido });
    const semConferido = await militar({ voluntario_pjes: false, voluntario_pjes_processo: '12/2026' });
    const semProcesso = await militar({ voluntario_pjes: false, voluntario_pjes_conferido: true, voluntario_pjes_conferido_em: conferido });
    const voluntario = await militar({ voluntario_pjes: true, voluntario_pjes_processo: '13/2026', voluntario_pjes_conferido: true, voluntario_pjes_conferido_em: conferido });
    const jaTinha = await militar({ voluntario_pjes: false, voluntario_pjes_processo: '14/2026', voluntario_pjes_conferido: true, voluntario_pjes_conferido_em: conferido, voluntario_pjes_saiu_em: '2026-10-10' });
    await api.banco.exec(sql());
    expect(await saiuEm(saiu)).toBe('2026-11-05');
    expect(await saiuEm(semConferido)).toBeNull();
    expect(await saiuEm(semProcesso)).toBeNull();
    expect(await saiuEm(voluntario)).toBeNull();
    expect(await saiuEm(jaTinha)).toBe('2026-10-10');
    await api.banco.exec(sql());
    expect(await saiuEm(saiu)).toBe('2026-11-05');
    expect((await api.banco.query("select 1 from pg_trigger where tgname = 'militar_data_da_saida_do_voluntariado'")).rows).toHaveLength(1);
  });

  it('o preenchimento pela auditoria: vale o dia da última passagem de sim para não, antes do "Conferido em" (o dia do Conferido pode ser de uma conferência à mão, depois da saída)', async () => {
    const passagem = (id: string, em: string, de: boolean, para: boolean) =>
      api.banco.query("insert into auditoria (em, tabela, registro_id, acao, antes, depois) values ($1, 'militar', $2, 'update', $3::jsonb, $4::jsonb)", [em, id, JSON.stringify({ voluntario_pjes: de }), JSON.stringify({ voluntario_pjes: para })]);
    const conferido = { voluntario_pjes_conferido: true, voluntario_pjes_conferido_em: '2026-11-05T15:00:00Z' };
    // saiu em 01/09, voltou em 20/09 e saiu de novo em 15/10; a SP o conferiu à mão em 05/11
    const saiuDuasVezes = await militar({ voluntario_pjes: false, voluntario_pjes_processo: '15/2026', ...conferido });
    await passagem(saiuDuasVezes, '2026-09-01T15:00:00Z', true, false);
    await passagem(saiuDuasVezes, '2026-09-20T15:00:00Z', false, true);
    await passagem(saiuDuasVezes, '2026-10-15T15:00:00Z', true, false);
    // sem processo, mas a auditoria sabe quando saiu
    const semProcesso = await militar({ voluntario_pjes: false });
    await passagem(semProcesso, '2026-10-20T15:00:00Z', true, false);
    // a auditoria de quem hoje é voluntário não conta
    const voltou = await militar({ voluntario_pjes: true });
    await passagem(voltou, '2026-10-01T15:00:00Z', true, false);
    await passagem(voltou, '2026-10-02T15:00:00Z', false, true);
    // sem auditoria da saída, vale o "Conferido em"
    const semAuditoria = await militar({ voluntario_pjes: false, voluntario_pjes_processo: '16/2026', ...conferido });
    await api.banco.exec(sql());
    expect(await saiuEm(saiuDuasVezes)).toBe('2026-10-15');
    expect(await saiuEm(semProcesso)).toBe('2026-10-20');
    expect(await saiuEm(voltou)).toBeNull();
    expect(await saiuEm(semAuditoria)).toBe('2026-11-05');
  });
});
