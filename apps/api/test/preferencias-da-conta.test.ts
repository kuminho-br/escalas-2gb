import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.102.9, Tarefa 1: "Som e vibração" na conta (a escolha vale em todo aparelho). Contas de teste do apoio (militares fictícios); a coluna nasce desligada.
let api: ApiDeTeste;
beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

const somDe = async (quem: Quem) => ((await (await api.pedir(quem, 'GET', '/api/eu')).json()) as { somEVibracao?: boolean }).somEVibracao;
const gravar = (quem: Quem, corpo: unknown) => api.pedir(quem, 'PUT', '/api/eu/preferencias', corpo);

describe('as preferências da conta (6.102.9)', () => {
  it('Review Focus 1: a conta que nunca ligou, e a conta nova, vêm desligadas', async () => {
    for (const quem of ['admin', 'escalante', 'gestorGb', 'semPapel'] as const) expect(await somDe(quem), quem).toBe(false);
  });

  it('gravar liga e desliga, e o /api/eu devolve o que foi gravado', async () => {
    expect((await gravar('escalante', { somEVibracao: true })).status).toBe(204);
    expect(await somDe('escalante')).toBe(true);
    expect((await gravar('escalante', { somEVibracao: true })).status).toBe(204);
    expect(await somDe('escalante')).toBe(true);
    expect((await gravar('escalante', { somEVibracao: false })).status).toBe(204);
    expect(await somDe('escalante')).toBe(false);
  });

  it('gravar na própria conta não muda a de outra pessoa', async () => {
    expect((await gravar('gestorGb', { somEVibracao: true })).status).toBe(204);
    expect(await somDe('gestorGb')).toBe(true);
    for (const outra of ['admin', 'escalante', 'semPapel'] as const) expect(await somDe(outra), outra).toBe(false);
    await gravar('gestorGb', { somEVibracao: false });
  });

  it('um corpo que não é { somEVibracao: boolean } é 400, e nada é gravado', async () => {
    for (const corpo of [{}, { somEVibracao: 'sim' }, { somEVibracao: 1 }, { somEVibracao: null }, [], 'ligado']) {
      const r = await gravar('semPapel', corpo);
      expect(r.status, JSON.stringify(corpo)).toBe(400);
    }
    expect(await somDe('semPapel')).toBe(false);
  });

  it('sem sessão, 401', async () => {
    const r = await api.app.request('/api/eu/preferencias', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ somEVibracao: true }) });
    expect(r.status).toBe(401);
  });

  it('a gravação é auditada como as outras da conta: fica quem mudou e o que mudou', async () => {
    await gravar('admin', { somEVibracao: true });
    const { rows } = await api.banco.query<{ usuario_id: string; antes: { som_e_vibracao: boolean }; depois: { som_e_vibracao: boolean } }>(
      "select usuario_id, antes, depois from auditoria where tabela = 'usuario' and registro_id = $1 and (depois ->> 'som_e_vibracao') = 'true' order by em desc limit 1",
      [api.usuarios.admin],
    );
    expect(rows[0]).toMatchObject({ usuario_id: api.usuarios.admin, antes: { som_e_vibracao: false }, depois: { som_e_vibracao: true } });
    await gravar('admin', { somEVibracao: false });
  });
});
