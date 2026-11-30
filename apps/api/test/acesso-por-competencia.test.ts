import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CADASTRO, ehAdministrador, papeisVigentes, podeNoAssunto, temPapel, temPapelAcima } from '../src/acesso.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.93, Tarefa 4: uma função de acesso só (a linha mais a competência) e o Pecúlio por ela. Dados fictícios (D7).
let api: ApiDeTeste;
const hoje = hojeRecife();
const FRASE = 'Você não cuida do Pecúlio deste militar.';
let sb2: string;
let da: string;
let divOp: string;
const u = {} as Record<'comum' | 'escSb2' | 'lateralSb1' | 'gestorRaiz' | 'escRaiz', Pessoa>;
let militarSb1: string;
let militarSb2: string;
let seq = 0;
const novoMilitar = (unidadeId: string) => {
  seq++;
  return criarMilitar(api, { matricula: `10072${seq}-${seq}`, email: `acesso${seq}@bombeiros.pe.gov.br`, unidadeId });
};
const corpoDoCampo = { nomeCompleto: 'Fulano de Teste Completo' };

/** A regra de antes da 6.93, para comparar: administrador; na raiz, o papel nela; nas outras, o papel numa unidade ACIMA da unidade. */
async function regraAntiga(usuarioId: string, unidadeId: string): Promise<boolean> {
  if (await ehAdministrador(api.banco, usuarioId, hoje)) return true;
  const mae = (await api.banco.query<{ mae_id: string | null }>('select mae_id from unidade where id = $1', [unidadeId])).rows[0]!.mae_id;
  return mae === null ? temPapel(api.banco, usuarioId, unidadeId, CADASTRO, hoje) : temPapelAcima(api.banco, usuarioId, unidadeId, CADASTRO, hoje);
}

beforeAll(async () => {
  api = await montarApi();
  ({ da, divOp } = await divisoesDoGb(api));
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  u.comum = await entrarComo(api, { matricula: '100711-1', nome: 'COMUMX' });
  u.escSb2 = await entrarComo(api, { matricula: '100712-2', nome: 'ESCSB2', nivel: { papel: 'escalante', unidadeId: sb2 } });
  u.lateralSb1 = await entrarComo(api, { matricula: '100713-3', nome: 'LATERALSB1', nivel: { papel: 'gestor_lateral', unidadeId: api.ids.secao } });
  u.gestorRaiz = await entrarComo(api, { matricula: '100714-4', nome: 'GESTORRAIZ', nivel: { papel: 'gestor', unidadeId: api.ids.raiz } });
  u.escRaiz = await entrarComo(api, { matricula: '100715-5', nome: 'ESCRAIZ', nivel: { papel: 'escalante', unidadeId: api.ids.raiz } });
  militarSb1 = await novoMilitar(api.ids.secao);
  militarSb2 = await novoMilitar(sb2);
});
afterAll(async () => {
  await api.fechar();
});

describe('o acesso ao Pecúlio pela competência', () => {
  it('ninguém dos perfis perde acesso que tinha: a tabela da regra antiga cabe na nova, e a única diferença é o nível na própria unidade (decisão 5)', async () => {
    const pessoas: [string, string][] = [
      ['administrador', api.usuarios.admin], ['gestor do 2º GB', api.usuarios.gestorGb], ['escalante da 1ª SB', api.usuarios.escalante], ['sem nível', api.usuarios.semPapel],
      ['sem nível (b)', u.comum.usuarioId], ['escalante da 2ª SB', u.escSb2.usuarioId], ['quinto nível da 1ª SB', u.lateralSb1.usuarioId], ['gestor da raiz', u.gestorRaiz.usuarioId], ['escalante da raiz', u.escRaiz.usuarioId],
    ];
    const unidades = [api.ids.raiz, api.ids.gb, api.ids.secao, sb2, da, divOp];
    let ganhos = 0;
    for (const [nome, usuarioId] of pessoas) {
      const proprios = new Set((await papeisVigentes(api.banco, usuarioId, hoje)).filter((p) => CADASTRO.includes(p.papel)).map((p) => p.unidade_id));
      for (const unidadeId of unidades) {
        const antes = await regraAntiga(usuarioId, unidadeId);
        const agora = await podeNoAssunto(api.banco, usuarioId, 'peculio', { unidadeId }, hoje);
        const rotulo = `${nome} em ${unidadeId}`;
        // quem podia continua podendo
        if (antes) expect(agora, rotulo).toBe(true);
        // e quem não podia só passa a poder na unidade em que tem o nível (a árvore dela é o alcance)
        else {
          expect(agora, rotulo).toBe(proprios.has(unidadeId));
          if (agora) ganhos++;
        }
      }
    }
    // ganham a própria unidade: o gestor do 2º GB (o 2º GB), o escalante da 1ª SB e o quinto nível dela (a 1ª SB) e o escalante da 2ª SB (a 2ª SB); na raiz o nível já valia
    expect(ganhos).toBe(4);
  });

  it('o militar vale pela unidade da lotação dele; sem lotação, só o administrador', async () => {
    expect(await podeNoAssunto(api.banco, api.usuarios.gestorGb, 'peculio', { militarId: militarSb1 }, hoje)).toBe(true);
    expect(await podeNoAssunto(api.banco, api.usuarios.escalante, 'peculio', { militarId: militarSb1 }, hoje)).toBe(true);
    expect(await podeNoAssunto(api.banco, api.usuarios.escalante, 'peculio', { militarId: militarSb2 }, hoje)).toBe(false);
    const semLotacao = u.comum.militarId;
    expect(await podeNoAssunto(api.banco, api.usuarios.gestorGb, 'peculio', { militarId: semLotacao }, hoje)).toBe(false);
    expect(await podeNoAssunto(api.banco, api.usuarios.admin, 'peculio', { militarId: semLotacao }, hoje)).toBe(true);
    expect(await podeNoAssunto(api.banco, api.usuarios.admin, 'peculio', { militarId: '00000000-0000-4000-8000-000000000000' }, hoje)).toBe(true);
    expect(await podeNoAssunto(api.banco, api.usuarios.gestorGb, 'peculio', { militarId: '00000000-0000-4000-8000-000000000000' }, hoje)).toBe(false);
  });

  it('o gestor do 2º GB edita o Pecúlio de um militar da 1ª SB, como hoje', async () => {
    const r = await api.pedir('gestorGb', 'PATCH', `/api/militares/${militarSb1}`, corpoDoCampo);
    expect(r.status).toBe(200);
  });

  it('o escalante da 1ª SB passa a editar o Pecúlio da 1ª SB (decisão 5)', async () => {
    const r = await api.pedir('escalante', 'PATCH', `/api/militares/${militarSb1}`, { nomeCompleto: 'Nome Pelo Escalante' });
    expect(r.status).toBe(200);
    expect((await r.json()).nomeCompleto).toBe('Nome Pelo Escalante');
  });

  it('o escalante da 1ª SB não edita o Pecúlio da 2ª SB', async () => {
    const r = await api.pedir('escalante', 'PATCH', `/api/militares/${militarSb2}`, corpoDoCampo);
    expect(r.status).toBe(403);
  });

  it('com a competência de alcance fixo "2º GB" numa seção, a função de acesso dá o GB inteiro a quem tem nível nela; as rotas da ficha ainda pedem o nível na lotação (6.95)', async () => {
    // a Seção de Pessoal de teste, debaixo da DA, com o Pecúlio de alcance fixo no 2º GB
    const spt = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPA', nome: 'Seção de Pessoal de teste', mae_id: da, desde: '2020-01-01' });
    const doSpt = await entrarComo(api, { matricula: '100716-6', nome: 'ESCSPA', nivel: { papel: 'escalante', unidadeId: spt } });
    // antes da competência: o nível na SPA cuida do Pecúlio da própria árvore, e só
    expect(await podeNoAssunto(api.banco, doSpt.usuarioId, 'peculio', { militarId: militarSb1 }, hoje)).toBe(false);
    const comp = await inserir(api.banco, 'competencia', { unidade_id: spt, assunto: 'peculio', alcance: 'unidade_fixa', alcance_unidade_id: api.ids.gb, desde: '2026-01-01' });
    try {
      for (const militar of [militarSb1, militarSb2]) {
        expect(await podeNoAssunto(api.banco, doSpt.usuarioId, 'peculio', { militarId: militar }, hoje)).toBe(true);
        // as rotas da ficha pedem antes o nível de acesso na lotação do militar (a linha): a Seção de Pessoal ainda não edita o GB inteiro por elas. Fica para a entrega que mexe no efetivo (6.95)
        const r = await doSpt.pedir('PATCH', `/api/militares/${militar}`, { nomeCompleto: 'Nome Pela Seção de Pessoal' });
        expect(r.status).toBe(403);
        expect((await r.json()).erro).not.toBe(FRASE);
      }
      // fora do 2º GB, não
      expect(await podeNoAssunto(api.banco, doSpt.usuarioId, 'peculio', { unidadeId: api.ids.raiz }, hoje)).toBe(false);
    } finally {
      await api.banco.query('delete from competencia where id = $1', [comp]);
    }
  });

  it('a recusa diz "Você não cuida do Pecúlio deste militar."', async () => {
    // sem nenhum Pecúlio em vigor, quem tem o nível de cadastro na lotação (a linha) fica sem o assunto
    await api.banco.query("update competencia set ate = '2026-01-02' where unidade_id = $1 and assunto = 'peculio'", [api.ids.raiz]);
    try {
      const r = await api.pedir('escalante', 'PATCH', `/api/militares/${militarSb1}`, corpoDoCampo);
      expect(r.status).toBe(403);
      expect((await r.json()).erro).toBe(FRASE);
      const gestor = await api.pedir('gestorGb', 'PATCH', `/api/militares/${militarSb1}`, corpoDoCampo);
      expect(gestor.status).toBe(403);
      expect((await gestor.json()).erro).toBe(FRASE);
      // o administrador segue editando
      expect((await api.pedir('admin', 'PATCH', `/api/militares/${militarSb1}`, corpoDoCampo)).status).toBe(200);
    } finally {
      await api.banco.query("update competencia set ate = null where unidade_id = $1 and assunto = 'peculio'", [api.ids.raiz]);
    }
  });

  it('mudar a lotação pede o assunto sobre a unidade de origem e a de destino', async () => {
    const corpo = (destino: string) => ({ unidadeId: destino, equipeId: null, jornada: 'adm', desde: `${hoje.slice(0, 7)}-01` });
    // o 2º GB passa a cuidar do Pecúlio só da 1ª SB (alcance fixo): a origem está no alcance, o destino (2ª SB) não
    const estreita = await inserir(api.banco, 'competencia', { unidade_id: api.ids.gb, assunto: 'peculio', alcance: 'unidade_fixa', alcance_unidade_id: api.ids.secao, desde: '2026-01-01' });
    try {
      const recusada = await api.pedir('gestorGb', 'POST', `/api/militares/${militarSb1}/situacao`, corpo(sb2));
      expect(recusada.status).toBe(403);
      expect((await recusada.json()).erro).toBe(FRASE);
    } finally {
      await api.banco.query('delete from competencia where id = $1', [estreita]);
    }
    // com a competência da raiz (a própria árvore), origem e destino estão no alcance do gestor do 2º GB
    const feita = await api.pedir('gestorGb', 'POST', `/api/militares/${militarSb1}/situacao`, corpo(sb2));
    expect(feita.status).toBeLessThan(300);
    // e o escalante da 1ª SB, que não tem nível na 2ª SB, não move para lá
    const outro = await novoMilitar(api.ids.secao);
    expect((await api.pedir('escalante', 'POST', `/api/militares/${outro}/situacao`, corpo(sb2))).status).toBe(403);
  });
});
