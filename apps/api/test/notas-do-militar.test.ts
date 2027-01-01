import type { NotaDoMilitar } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.130, Task 1: as notas do militar no banco e na API. Cenário fictício (D7): o relógio é injetado, em 2027.
let api: ApiDeTeste;
const relogio = new Date('2027-03-10T15:00:00Z');
let alvo: string;
let propria: Pessoa;

const escrever = (corpo: Record<string, unknown>, quem: 'admin' | 'escalante' | 'gestorGb' | 'semPapel' = 'escalante') => api.pedir(quem, 'POST', `/api/militares/${alvo}/notas`, { modulo: 'peculio', texto: 'Pedir a cópia da certidão', prazo: '2027-03-20', lembrar: [], ...corpo });
const lista = async (quem: 'admin' | 'escalante' | 'gestorGb' | 'semPapel' = 'escalante') => (await (await api.pedir(quem, 'GET', `/api/militares/${alvo}/notas`)).json()) as NotaDoMilitar[];
const limpar = () => api.banco.exec('delete from nota_lembrete; delete from nota_do_militar');

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  alvo = await criarMilitar(api, { matricula: '100810-1', email: null, unidadeId: api.ids.secao });
  // a conta de um militar que também tem nível de acesso: as notas sobre ele não são dele
  propria = await entrarComo(api, { matricula: '100811-2', nome: 'PROPRIA', posto: 'CB', nivel: { papel: 'escalante', unidadeId: api.ids.secao } });
  await api.banco.query('delete from rastreio where militar_id = $1', [propria.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: propria.militarId, unidade_id: api.ids.secao, jornada: 'adm', desde: '2020-01-01' });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('as notas do militar (6.130)', () => {
  it('escreve uma nota no Pecúlio e outra nas Escalas, e as duas aparecem na mesma lista', async () => {
    await limpar();
    const primeira = await escrever({ modulo: 'peculio', texto: 'Pedir a cópia da certidão', prazo: '2027-03-20' });
    expect(primeira.status, await primeira.clone().text()).toBe(201);
    const segunda = await escrever({ modulo: 'escalas', texto: 'Conferir o atestado antes de escalar à noite', prazo: '2027-03-15' });
    expect(segunda.status, await segunda.clone().text()).toBe(201);
    const notas = await lista();
    // a lista é uma só: a de prazo mais perto vem primeiro, e cada nota diz onde foi escrita e por quem
    expect(notas.map((n) => [n.texto, n.modulo, n.prazo, n.encerrada])).toEqual([
      ['Conferir o atestado antes de escalar à noite', 'escalas', '2027-03-15', null],
      ['Pedir a cópia da certidão', 'peculio', '2027-03-20', null],
    ]);
    expect(notas[0]).toMatchObject({ autor: 'SD ESCALANTE', criadaEm: '2027-03-10', lembretes: [], podeEncerrar: true });
    expect(notas[0]!.autorId).toBe(api.usuarios.escalante);
    // as duas fichas leem a mesma lista: quem tem poder sobre o militar vê as duas
    expect((await lista('admin')).map((n) => n.modulo).sort()).toEqual(['escalas', 'peculio']);
    // cada gravação fica na auditoria
    expect((await api.banco.query<{ n: number }>("select count(*)::int as n from auditoria where tabela = 'nota_do_militar' and acao = 'insert'")).rows[0]!.n).toBe(2);
  });

  it('o texto com mais de 200 caracteres dá 400', async () => {
    await limpar();
    const r = await escrever({ texto: 'x'.repeat(201) });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { campos: Record<string, string> }).campos.texto).toBe('Use no máximo 200 caracteres.');
    expect((await escrever({ texto: 'x'.repeat(200) })).status).toBe(201);
    expect((await escrever({ texto: '   ' })).status).toBe(400);
    expect(await lista()).toHaveLength(1);
  });

  // o prazo é opcional (decisão do usuário de 06/12): a nota sem prazo fica só na ficha, ou lembra sem data
  it('sem prazo grava a nota, sem folha de prazo', async () => {
    await limpar();
    const semCampo = await api.pedir('escalante', 'POST', `/api/militares/${alvo}/notas`, { modulo: 'escalas', texto: 'Prefere ser chamado pelo telefone pessoal' });
    expect(semCampo.status, await semCampo.clone().text()).toBe(201);
    const nulo = await escrever({ prazo: null, texto: 'Outra, com o prazo em branco' });
    expect(nulo.status, await nulo.clone().text()).toBe(201);
    expect((await lista()).map((n) => n.prazo)).toEqual([null, null]);
  });

  it('um prazo que já passou dá 400, no campo', async () => {
    await limpar();
    const r = await escrever({ prazo: '2027-03-09' });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { campos: Record<string, string> }).campos.prazo).toBe('A data já passou.');
    // hoje ainda vale
    expect((await escrever({ prazo: '2027-03-10' })).status).toBe(201);
  });

  it('o módulo é obrigatório e só aceita Pecúlio ou Escalas', async () => {
    await limpar();
    expect((await escrever({ modulo: 'outro' })).status).toBe(400);
    expect((await api.pedir('escalante', 'POST', `/api/militares/${alvo}/notas`, { texto: 'Sem módulo' })).status).toBe(400);
  });

  // Review Focus 1: a conta do próprio militar não vê as notas dele, em nenhuma rota
  it('a conta do próprio militar recebe 403 nas notas dele, mesmo com nível de acesso', async () => {
    await limpar();
    const minha = `/api/militares/${propria.militarId}/notas`;
    for (const [metodo, caminho, corpo] of [
      ['GET', minha, undefined],
      ['POST', minha, { modulo: 'peculio', texto: 'Sobre mim mesma', prazo: null, lembrar: [] }],
    ] as const) {
      const r = await propria.pedir(metodo, caminho, corpo);
      expect(r.status, `${metodo} ${caminho}`).toBe(403);
      expect(((await r.json()) as { erro: string }).erro).toBe('As notas sobre você não aparecem para você.');
    }
    // nada foi gravado; e a mesma conta lê as notas dos outros normalmente
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from nota_do_militar where militar_id = $1', [propria.militarId])).rows[0]!.n).toBe(0);
    expect((await propria.pedir('GET', `/api/militares/${alvo}/notas`)).status).toBe(200);
  });

  it('quem não tem poder sobre o militar não lê nem escreve notas', async () => {
    await limpar();
    expect((await api.pedir('semPapel', 'GET', `/api/militares/${alvo}/notas`)).status).toBe(403);
    expect((await escrever({}, 'semPapel')).status).toBe(403);
    expect((await api.pedir('admin', 'GET', '/api/militares/00000000-0000-4000-8000-000000000000/notas')).status).toBe(404);
    expect(await lista()).toEqual([]);
  });
  // apagar um militar (6.13) leva as notas sobre ele; as que ele escreveu ficam, sem o nome de quem escreveu
  it('apagar o militar leva as notas sobre ele, e as que ele escreveu ficam sem autor', async () => {
    await limpar();
    const saida = await entrarComo(api, { matricula: '100812-3', nome: 'SAIDA', posto: 'CB', nivel: { papel: 'escalante', unidadeId: api.ids.secao } });
    await api.banco.query('delete from rastreio where militar_id = $1', [saida.militarId]);
    await inserir(api.banco, 'rastreio', { militar_id: saida.militarId, unidade_id: api.ids.secao, jornada: 'adm', desde: '2020-01-01' });
    expect((await saida.pedir('POST', `/api/militares/${alvo}/notas`, { modulo: 'escalas', texto: 'Escrita por quem vai sair', prazo: null, lembrar: [] })).status).toBe(201);
    expect((await api.pedir('escalante', 'POST', `/api/militares/${saida.militarId}/notas`, { modulo: 'escalas', texto: 'Sobre quem vai sair', prazo: null, lembrar: [] })).status).toBe(201);
    const apagou = await api.pedir('admin', 'DELETE', `/api/militares/${saida.militarId}`, { matricula: '100812-3' });
    expect(apagou.status, await apagou.clone().text()).toBe(204);
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from nota_do_militar where militar_id = $1', [saida.militarId])).rows[0]!.n).toBe(0);
    expect((await lista()).map((n) => [n.texto, n.autor, n.autorId])).toEqual([['Escrita por quem vai sair', null, null]]);
  });
});
