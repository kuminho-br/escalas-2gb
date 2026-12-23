import { MSG_SEM_MUDANCA, MSG_SEM_PECULIO, MSG_SECAO_NAO_EDITAVEL, type PedidoDaFicha } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.272 (item 210): o militar pede, em "Minha ficha", entrar ou sair do voluntariado PJES (só sim ou não); a SP aprova e, para "sim", preenche o número do processo; o aprovado vale na hora e sai "Conferido" por quem
// aprovou. Cenário fictício (D7): o gestor do 2º GB decide pelo Pecúlio; DINA só tem a competência de Escalas (decide as Habilitações, e só elas).
let api: ApiDeTeste;
let sb: string;
let dina: Pessoa;
let seq = 0;
const PROCESSO = '0000000-00.2026.6.00.0272';

async function novoMilitar(extra: Record<string, unknown> = {}): Promise<Pessoa> {
  seq++;
  const p = await entrarComo(api, { matricula: `1027${String(10 + seq).padStart(2, '0')}-${seq % 10}`, nome: `VOLUNT${seq}`, posto: 'CB' });
  await api.banco.query('delete from rastreio where militar_id = $1', [p.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: sb, jornada: 'adm', desde: '2020-01-01' });
  if (Object.keys(extra).length) await api.banco.query(`update militar set ${Object.keys(extra).map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1`, [p.militarId, ...Object.values(extra)]);
  return p;
}
const pedir = (p: Pessoa, valor: boolean) => p.pedir('POST', '/api/eu/ficha/pedido', { campos: [{ secao: 'voluntariado', campo: 'voluntarioPjes', valor }] });
const doPedido = async (r: Response) => ((await r.json()) as PedidoDaFicha).campos.find((c) => c.campo === 'voluntarioPjes')!;
const aprovar = (quem: Pessoa | 'gestorGb', campoId: string, corpo: Record<string, unknown>) =>
  typeof quem === 'string' ? api.pedir(quem, 'POST', `/api/pedidos-da-ficha/campos/${campoId}/aprovar`, corpo) : quem.pedir('POST', `/api/pedidos-da-ficha/campos/${campoId}/aprovar`, corpo);
const ficha = async (p: Pessoa) =>
  (await api.banco.query<{ voluntario_pjes: boolean; processo: string | null; conferido: boolean; por: string | null; em: string | null }>(
    'select voluntario_pjes, voluntario_pjes_processo as processo, voluntario_pjes_conferido as conferido, voluntario_pjes_conferido_por as por, voluntario_pjes_conferido_em::text as em from militar where id = $1',
    [p.militarId],
  )).rows[0]!;
const situacaoDoCampo = async (id: string) => (await api.banco.query<{ situacao: string }>('select situacao from pedido_campo where id = $1', [id])).rows[0]!.situacao;

beforeAll(async () => {
  api = await montarApi();
  sb = api.ids.secao;
  const { divOp } = await divisoesDoGb(api);
  await inserir(api.banco, 'competencia', { unidade_id: divOp, assunto: 'escalas', alcance_unidade_id: sb, inclui_abaixo: false, desde: '2026-01-01' });
  dina = await entrarComo(api, { matricula: '100272-2', nome: 'DINA', posto: 'CB', nivel: { papel: 'escalante', unidadeId: divOp } });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('o pedido do voluntariado PJES (6.272)', () => {
  it('o militar pede para entrar: o campo é da seção Voluntariado, com o valor de hoje e a ficha sem mudar', async () => {
    const p = await novoMilitar();
    const r = await pedir(p, true);
    expect(r.status, await r.clone().text()).toBe(201);
    expect(await doPedido(r)).toMatchObject({ secao: 'voluntariado', campo: 'voluntarioPjes', pedido: true, atual: false, noPedido: false, situacao: 'pendente', processoAtual: null });
    expect((await ficha(p)).voluntario_pjes).toBe(false);
  });

  it('pedir o mesmo valor que a ficha já tem é "Nenhuma mudança para pedir."', async () => {
    const p = await novoMilitar({ voluntario_pjes: true });
    const r = await pedir(p, true);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe(MSG_SEM_MUDANCA);
  });

  it('a SP aprova com o processo: a ficha fica Sim, com o processo, e Conferida por ela', async () => {
    const p = await novoMilitar();
    const campo = await doPedido(await pedir(p, true));
    const r = await aprovar('gestorGb', campo.id, { valor: true, processo: `  ${PROCESSO}  ` });
    expect(r.status, await r.clone().text()).toBe(200);
    const f = await ficha(p);
    expect(f).toMatchObject({ voluntario_pjes: true, processo: PROCESSO, conferido: true, por: api.usuarios.gestorGb });
    expect(f.em).not.toBeNull();
    expect(await situacaoDoCampo(campo.id)).toBe('aprovado');
  });

  it('aprovar "sim" sem o processo é 400, e o campo segue pendente com a ficha sem mudar', async () => {
    const p = await novoMilitar();
    const campo = await doPedido(await pedir(p, true));
    for (const corpo of [{ valor: true }, { valor: true, processo: null }, { valor: true, processo: '   ' }]) {
      const r = await aprovar('gestorGb', campo.id, corpo);
      expect(r.status, JSON.stringify(corpo)).toBe(400);
      expect(await r.json()).toEqual({ erro: 'Escreva o número do processo.', campos: { processo: 'Escreva o número do processo.' } });
    }
    expect(await situacaoDoCampo(campo.id)).toBe('pendente');
    expect(await ficha(p)).toMatchObject({ voluntario_pjes: false, processo: null, conferido: false });
  });

  it('o militar pede para sair: aprovado, a ficha fica Não e Conferida, e o processo fica como estava', async () => {
    const p = await novoMilitar({ voluntario_pjes: true, voluntario_pjes_processo: PROCESSO });
    const campo = await doPedido(await pedir(p, false));
    expect(campo).toMatchObject({ pedido: false, atual: true, processoAtual: PROCESSO });
    const r = await aprovar('gestorGb', campo.id, { valor: false });
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await ficha(p)).toMatchObject({ voluntario_pjes: false, processo: PROCESSO, conferido: true, por: api.usuarios.gestorGb });
  });

  // 6.295 (item 256): quem sai mantém o processo de entrada, e a ficha (a própria e a do Pecúlio) traz o dia da saída; ao voltar, o processo novo vale e o dia some
  it('a saída guarda o dia: a Minha ficha e a ficha do Pecúlio trazem o processo e "saiuEm"; voltar com um processo novo apaga o dia', async () => {
    const p = await novoMilitar({ voluntario_pjes: true, voluntario_pjes_processo: PROCESSO });
    const minha = async () => (await (await p.pedir('GET', '/api/eu/ficha')).json()) as { voluntarioPjes: boolean; voluntarioPjesProcesso: string | null; voluntarioPjesSaiuEm: string | null };
    const doPeculio = async () => ((await (await api.pedir('gestorGb', 'GET', `/api/militares/${p.militarId}`)).json()) as { voluntariado: { pjes: boolean; processo: string | null; saiuEm?: string | null } }).voluntariado;
    expect(await minha()).toMatchObject({ voluntarioPjes: true, voluntarioPjesProcesso: PROCESSO, voluntarioPjesSaiuEm: null });
    const saida = await doPedido(await pedir(p, false));
    expect((await aprovar('gestorGb', saida.id, { valor: false })).status).toBe(200);
    expect(await minha()).toMatchObject({ voluntarioPjes: false, voluntarioPjesProcesso: PROCESSO, voluntarioPjesSaiuEm: hojeRecife() });
    expect(await doPeculio()).toMatchObject({ pjes: false, processo: PROCESSO, saiuEm: hojeRecife() });
    const volta = await doPedido(await pedir(p, true));
    expect((await aprovar('gestorGb', volta.id, { valor: true, processo: '0000001-00.2026.6.00.0295' })).status).toBe(200);
    expect(await minha()).toMatchObject({ voluntarioPjes: true, voluntarioPjesProcesso: '0000001-00.2026.6.00.0295', voluntarioPjesSaiuEm: null });
    expect(await doPeculio()).toMatchObject({ pjes: true, processo: '0000001-00.2026.6.00.0295', saiuEm: null });
  });

  it('quem nunca foi voluntário não tem processo nem dia de saída', async () => {
    const p = await novoMilitar();
    const r = (await (await p.pedir('GET', '/api/eu/ficha')).json()) as { voluntarioPjes: boolean; voluntarioPjesProcesso: string | null; voluntarioPjesSaiuEm: string | null };
    expect(r).toMatchObject({ voluntarioPjes: false, voluntarioPjesProcesso: null, voluntarioPjesSaiuEm: null });
  });

  it('aprovar recalcula o Conferido, mesmo quando a SP já tinha conferido antes: quem e quando passam a ser os da aprovação', async () => {
    const p = await novoMilitar({ voluntario_pjes: true, voluntario_pjes_processo: PROCESSO, voluntario_pjes_conferido: true, voluntario_pjes_conferido_por: api.usuarios.admin, voluntario_pjes_conferido_em: '2020-01-01T12:00:00Z' });
    const campo = await doPedido(await pedir(p, false));
    expect((await aprovar('gestorGb', campo.id, { valor: false })).status).toBe(200);
    const f = await ficha(p);
    expect(f.por).toBe(api.usuarios.gestorGb);
    expect(new Date(f.em!).getFullYear()).toBeGreaterThan(2020);
  });

  it('recusar não muda a ficha', async () => {
    const p = await novoMilitar();
    const campo = await doPedido(await pedir(p, true));
    const r = await api.pedir('gestorGb', 'POST', `/api/pedidos-da-ficha/campos/${campo.id}/recusar`, { valor: true, motivo: 'Falta o documento.' });
    expect(r.status).toBe(200);
    expect(await ficha(p)).toMatchObject({ voluntario_pjes: false, conferido: false });
  });

  it('quem só decide as Habilitações (as Escalas) não aprova nem recusa o voluntariado', async () => {
    const p = await novoMilitar();
    const campo = await doPedido(await pedir(p, true));
    const r = await aprovar(dina, campo.id, { valor: true, processo: PROCESSO });
    expect(r.status).toBe(403);
    expect(((await r.json()) as { erro: string }).erro).toBe(MSG_SEM_PECULIO);
    expect((await dina.pedir('POST', `/api/pedidos-da-ficha/campos/${campo.id}/recusar`, { valor: true, motivo: 'x' })).status).toBe(403);
    expect(await situacaoDoCampo(campo.id)).toBe('pendente');
  });

  it('a unidade que desligou a seção Voluntariado recusa o pedido', async () => {
    const p = await novoMilitar();
    expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${sb}/secoes-editaveis`, { secao: 'voluntariado', editavel: false })).status).toBe(200);
    const r = await pedir(p, true);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe(MSG_SECAO_NAO_EDITAVEL);
    expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${sb}/secoes-editaveis`, { secao: 'voluntariado', editavel: true })).status).toBe(200);
    expect((await pedir(p, true)).status).toBe(201);
  });
});
