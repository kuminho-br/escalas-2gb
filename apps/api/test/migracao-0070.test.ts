import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CORES_DAS_INICIAIS, GALERIA } from 'contratos';
import { describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { bancoPglite } from '../src/banco/pglite.ts';
import { inserir, migrarReal } from './banco-teste.ts';

// 6.102.3, Tarefa 1: a tabela dos links úteis da pessoa. Dados fictícios (D7).
describe('a migração 0070', () => {
  it('a migração 0070 roda duas vezes', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'migracoes-'));
    for (const f of readdirSync(PASTA_MIGRACOES).filter((f) => f.endsWith('.sql') && f < '0070')) copyFileSync(join(PASTA_MIGRACOES, f), join(pasta, f));
    const banco = await bancoPglite();
    try {
      await migrarReal(banco, pasta);
      const sql = readFileSync(join(PASTA_MIGRACOES, '0070_link_util.sql'), 'utf8');
      await banco.exec(sql);
      await banco.exec(sql);
      expect(sql).not.toMatch(/public\./);

      const sd = (await banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
      const militar = await inserir(banco, 'militar', { matricula: '100700-1', posto_grad_id: sd, nome_guerra: 'M70' });
      const usuario = await inserir(banco, 'usuario', { nome: 'Conta da migração', email: 'm0070@exemplo.test', militar_id: militar });
      const link = (extra: Record<string, unknown>) => inserir(banco, 'link_util', { usuario_id: usuario, ordem: 1, nome: 'Portal', endereco: 'https://exemplo.test/', ...extra });
      // cada tipo de ícone guarda só o que é dele
      for (const galeria of GALERIA) await link({ icone: 'galeria', galeria });
      for (const cor of CORES_DAS_INICIAIS) await link({ icone: 'iniciais', iniciais: 'PT', cor });
      await link({ icone: 'imagem', imagem: new Uint8Array(102400) });
      await expect(link({ icone: 'galeria' })).rejects.toThrow();
      await expect(link({ icone: 'galeria', galeria: 'documento', cor: '#8E1B1B' })).rejects.toThrow();
      await expect(link({ icone: 'iniciais', iniciais: 'PT' })).rejects.toThrow();
      await expect(link({ icone: 'iniciais', iniciais: 'ABC', cor: '#8E1B1B' })).rejects.toThrow();
      await expect(link({ icone: 'imagem' })).rejects.toThrow();
      await expect(link({ icone: 'imagem', imagem: new Uint8Array(102401) })).rejects.toThrow();
      await expect(link({ icone: 'galeria', galeria: 'documento', nome: '' })).rejects.toThrow();
      await expect(link({ icone: 'galeria', galeria: 'documento', nome: 'N'.repeat(41) })).rejects.toThrow();
      await expect(link({ icone: 'galeria', galeria: 'documento', endereco: `https://exemplo.test/${'a'.repeat(500)}` })).rejects.toThrow();
      // preferência da pessoa, como o acesso a módulo: sem auditoria
      expect((await banco.query("select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'auditoria_registro' and c.relname = 'link_util'")).rows).toHaveLength(0);
    } finally {
      await banco.fechar();
    }
  }, 120000);
});
