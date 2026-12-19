import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { bancoDeTeste, inserir } from './banco-teste.ts';

// 6.273, Task 1: a migração 0120 (a remessa da escala). Dados fictícios: uma seção, um usuário e uma escala só para os testes.
let banco: Banco;
let usuario: string;
let unidade: string;
let escala: string;

beforeAll(async () => {
  banco = await bancoDeTeste();
  const raiz = (await banco.query<{ id: string }>('select id from unidade where mae_id is null')).rows[0]!.id;
  unidade = await inserir(banco, 'unidade', { tipo: 'secao', sigla: 'SEC-120', nome: 'Seção 120', mae_id: raiz, desde: '2026-11-01' });
  const posto = await inserir(banco, 'posto_grad', { sigla: 'SD-120', nome: 'Soldado 120', ordem: 9120 });
  const militar = await inserir(banco, 'militar', { matricula: '100120-0', posto_grad_id: posto, nome_guerra: 'REMESSA' });
  usuario = await inserir(banco, 'usuario', { nome: 'Remessa', email: 'remessa120@exemplo.test', militar_id: militar });
  escala = await inserir(banco, 'escala', { unidade_id: unidade, nome: 'Ordinário', titulo: 'Escala', militares_doc: 'todos', dias_doc: 'todos' });
});
afterAll(async () => {
  await banco.fechar();
});

const remessa = (extra: Record<string, unknown> = {}) =>
  inserir(banco, 'escala_remessa', { escala_id: escala, unidade_id: unidade, mes: '2026-12-01', estado_antes: 'publicada', remessada_por: usuario, ...extra });
const registro = (extra: Record<string, unknown>) =>
  inserir(banco, 'registro_de_alteracao', { usuario_id: usuario, unidade_id: unidade, mes: '2026-12-01', antes: '[]', depois: '[]', ...extra });

describe('migração 0120: a remessa da escala', () => {
  it('escala_remessa aceita uma linha viva por escala, unidade e mês', async () => {
    const primeira = await remessa();
    await expect(remessa()).rejects.toMatchObject({ code: '23505' });
    // com a primeira desfeita, a segunda entra
    await banco.query('update escala_remessa set desfeita_em = now(), desfeita_por = $2 where id = $1', [primeira, usuario]);
    await remessa({ sei: '0000000-00.2026.6.00.0000' });
    // outro mês tem a sua
    await remessa({ mes: '2027-01-01' });
  });

  it('desfeita_em e desfeita_por andam juntos, e o SEI vazio ou comprido demais é recusado', async () => {
    await expect(remessa({ mes: '2027-02-01', desfeita_em: new Date().toISOString() })).rejects.toMatchObject({ code: '23514' });
    await expect(remessa({ mes: '2027-02-01', sei: '   ' })).rejects.toMatchObject({ code: '23514' });
    await expect(remessa({ mes: '2027-02-01', sei: 'x'.repeat(61) })).rejects.toMatchObject({ code: '23514' });
    await expect(remessa({ mes: '2027-02-15' })).rejects.toMatchObject({ code: '23514' });
  });

  it('estado_antes só aceita publicada ou retificada', async () => {
    await expect(remessa({ mes: '2027-03-01', estado_antes: 'previa' })).rejects.toMatchObject({ code: '23514' });
    await remessa({ mes: '2027-03-01', estado_antes: 'retificada' });
  });

  it('registro_de_alteracao aceita remessa_desfeita com escala e justificativa de 10 letras', async () => {
    await expect(registro({ tipo: 'remessa_desfeita', justificativa: 'Faltava um serviço do dia 31' })).rejects.toMatchObject({ code: '23514' });
    await expect(registro({ tipo: 'remessa_desfeita', escala_id: escala, justificativa: 'curta' })).rejects.toMatchObject({ code: '23514' });
    await registro({ tipo: 'remessa_desfeita', escala_id: escala, justificativa: 'Faltava um serviço do dia 31' });
  });

  it('os tipos de antes continuam valendo', async () => {
    await registro({ tipo: 'escala_no_passado', escala_id: escala, data: '2026-12-02', justificativa: 'Trocou por motivo de saúde' });
    await expect(registro({ tipo: 'qualquer_outro' })).rejects.toMatchObject({ code: '23514' });
  });
});
