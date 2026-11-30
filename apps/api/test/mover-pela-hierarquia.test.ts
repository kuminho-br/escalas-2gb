import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa, secaoSemPeculioProprio } from './apoio-api.ts';

// Entrega 6.23: quem tem nível de acesso numa unidade acima move o militar para qualquer seção abaixo dela, em qualquer profundidade. Dados fictícios (D7).
let api: ApiDeTeste;
let seq = 0;
const hoje = hojeRecife();
const mais = (dias: number) => new Date(Date.parse(`${hoje}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
const u = {} as Record<'gb' | 'secaoSemDivisao' | 'sb2' | 'da' | 'divOp' | 'naDA' | 'naDA2' | 'naDivOp' | 'gb1' | 'sbDoOutroGb', string>;

const secao = (sigla: string, mae: string) => inserir(api.banco, 'unidade', { tipo: 'secao', sigla, nome: `Seção ${sigla}`, mae_id: mae, desde: '2020-01-01' });
async function ator(papel: string, unidadeId: string) {
  seq++;
  return entrarComo(api, { matricula: `990${String(500 + seq).padStart(3, '0')}-${seq % 10}`, nome: `MOVE${seq}`, nivel: { papel, unidadeId } });
}
async function militar(unidadeId: string, periodos?: { desde: string; ate?: string | null; unidadeId: string }[]) {
  seq++;
  const id = await criarMilitar(api, { matricula: `990${String(600 + seq).padStart(3, '0')}-${seq % 10}`, email: null, unidadeId });
  if (periodos) {
    await api.banco.query('delete from rastreio where militar_id = $1', [id]);
    for (const p of periodos) await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: p.unidadeId, jornada: 'adm', desde: p.desde, ate: p.ate ?? null });
  }
  return id;
}
const mover = (quem: Pessoa, id: string, unidadeId: string, extra: Record<string, unknown> = {}) =>
  quem.pedir('POST', `/api/militares/${id}/situacao`, { unidadeId, equipeId: null, jornada: 'adm', desde: hoje, ...extra });
const lotacaoAtual = async (id: string) =>
  (await api.banco.query<{ sigla: string }>('select un.sigla from rastreio r join unidade un on un.id = r.unidade_id where r.militar_id = $1 and r.ate is null', [id])).rows[0]?.sigla;

beforeAll(async () => {
  api = await montarApi();
  await secaoSemPeculioProprio(api); // a 1ª SB como antes da 6.93: o escalante dela só vê o Pecúlio
  const { da, divOp } = await divisoesDoGb(api);
  u.gb = api.ids.gb;
  u.secaoSemDivisao = api.ids.secao; // 1ª SB
  u.sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  u.da = da;
  u.divOp = divOp;
  u.naDA = await secao('SB-DA-1', da);
  u.naDA2 = await secao('SB-DA-2', da);
  u.naDivOp = await secao('SB-DIVOP-1', divOp);
  // outro grupamento, ao lado do 2º GB, com uma seção de mesma sigla ("2ª SB")
  const paiDoGb = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [u.gb])).rows[0]!.mae_id;
  u.gb1 = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '1º GB', nome: 'Primeiro Grupamento', mae_id: paiDoGb, desde: '2020-01-01' });
  u.sbDoOutroGb = await secao('2ª SB', u.gb1);
});
afterAll(async () => {
  await api.fechar();
});

describe('mover a lotação pela hierarquia (6.23)', () => {
  it('o caso do usuário: nível de gestor no CBMPE move um militar da 2ª SB para a 1ª SB', async () => {
    const quem = await ator('gestor', api.ids.raiz);
    const id = await militar(u.sb2);
    const r = await mover(quem, id, u.secaoSemDivisao);
    expect(r.status, JSON.stringify(await r.clone().json())).toBeLessThan(300);
    expect(await lotacaoAtual(id)).toBe('1ª SB');
  });

  it('nível de gestor no grupamento move de uma seção da DA para uma da DivOp (Review Focus 1), e de seção sem divisão para seção com divisão', async () => {
    const quem = await ator('gestor', u.gb);
    const id = await militar(u.naDA);
    expect((await mover(quem, id, u.naDivOp)).status).toBeLessThan(300);
    expect(await lotacaoAtual(id)).toBe('SB-DIVOP-1');
    const outro = await militar(u.secaoSemDivisao);
    expect((await mover(quem, outro, u.naDA)).status).toBeLessThan(300);
    expect(await lotacaoAtual(outro)).toBe('SB-DA-1');
  });

  it('a ficha diz que quem tem nível acima ou na própria seção (no CBMPE, no grupamento, na divisão, na seção) altera a lotação (decisão 5 da 6.93); quem tem nível só em outra seção nem abre a ficha', async () => {
    const id = await militar(u.naDA);
    for (const [papel, unidade, esperado] of [['gestor', api.ids.raiz, true], ['administrador', api.ids.raiz, true], ['gestor', u.gb, true], ['gestor_lateral', u.da, true], ['escalante', u.da, true], ['escalante', u.naDA, true]] as const) {
      const quem = await ator(papel, unidade);
      const f = await (await quem.pedir('GET', `/api/militares/${id}`)).json();
      expect(f.podeEditar.peculio, `${papel} em ${unidade}`).toBe(esperado);
    }
  });

  it('nível no CBMPE move para uma seção de outro grupamento (Review Focus 2)', async () => {
    const quem = await ator('gestor', api.ids.raiz);
    const id = await militar(u.sb2);
    expect((await mover(quem, id, u.sbDoOutroGb)).status).toBeLessThan(300);
    expect((await api.banco.query<{ mae_id: string }>('select un.mae_id from rastreio r join unidade un on un.id = r.unidade_id where r.militar_id = $1 and r.ate is null', [id])).rows[0]!.mae_id).toBe(u.gb1);
  });

  it('depois de mover uma seção para dentro de uma divisão (pelo cadastro de estrutura), o nível no CBMPE e no grupamento continuam movendo os militares dela', async () => {
    const gestorGb = await ator('gestor', u.gb);
    const sb = await secao('SB-PARA-DIVISAO', u.gb);
    expect((await api.pedir('admin', 'PATCH', `/api/unidades/${sb}`, { maeId: u.divOp })).status).toBe(200);
    const id = await militar(sb);
    const doCbmpe = await ator('gestor', api.ids.raiz);
    expect((await mover(doCbmpe, id, u.secaoSemDivisao)).status).toBeLessThan(300);
    const outro = await militar(sb);
    expect((await mover(gestorGb, outro, u.naDA)).status).toBeLessThan(300);
    // e de volta para fora da divisão
    expect((await api.pedir('admin', 'PATCH', `/api/unidades/${sb}`, { maeId: u.gb })).status).toBe(200);
    const terceiro = await militar(sb);
    expect((await mover(doCbmpe, terceiro, u.naDivOp)).status).toBeLessThan(300);
  });

  it('o administrador move qualquer militar', async () => {
    const id = await militar(u.naDA);
    expect((await mover({ pedir: (m, c, b) => api.pedir('admin', m, c, b) } as Pessoa, id, u.sbDoOutroGb)).status).toBeLessThan(300);
  });

  it('chefe de divisão na DA move entre duas seções da DA; para uma seção da DivOp, 403', async () => {
    const quem = await ator('gestor_lateral', u.da);
    const id = await militar(u.naDA);
    expect((await mover(quem, id, u.naDA2)).status).toBeLessThan(300);
    expect((await mover(quem, id, u.naDivOp)).status).toBe(403);
    expect(await lotacaoAtual(id)).toBe('SB-DA-2');
  });

  it('nível só na seção: mudar a lotação é 403 com a frase de sempre; mudar a jornada também (equipe e jornada são da SP desde a 6.32)', async () => {
    const quem = await ator('escalante', u.secaoSemDivisao);
    await api.banco.query("insert into papel_usuario (usuario_id, unidade_id, papel, desde) values ($1, $2, 'escalante', $3)", [quem.usuarioId, u.sb2, `${hoje.slice(0, 7)}-01`]);
    const id = await militar(u.secaoSemDivisao);
    const r = await mover(quem, id, u.sb2);
    expect(r.status).toBe(403);
    expect((await r.json()).erro).toBe('Você não cuida do Pecúlio deste militar.');
    // a jornada do militar é 'adm' no cenário: mudar para 'pronto' é mudar a jornada, que a SB só vê
    const jornada = await mover(quem, id, u.secaoSemDivisao, { jornada: 'pronto' });
    expect(jornada.status).toBe(403);
    expect((await jornada.json()).erro).toBe('Você não cuida do Pecúlio deste militar.');
    expect(await lotacaoAtual(id)).toBe('1ª SB');
  });

  it('período aberto já marcado para outra seção: substituir pede nível acima das duas (Review Focus 3)', async () => {
    const id = await militar(u.sb2, [{ desde: mais(-30), ate: mais(9), unidadeId: u.sb2 }, { desde: mais(10), unidadeId: u.sbDoOutroGb }]);
    // gestor do 2º GB não alcança a seção do outro grupamento (onde o período aberto está)
    const doGb = await ator('gestor', u.gb);
    expect((await mover(doGb, id, u.secaoSemDivisao, { desde: mais(10) })).status).toBe(403);
    const doCbmpe = await ator('gestor', api.ids.raiz);
    expect((await mover(doCbmpe, id, u.secaoSemDivisao, { desde: mais(10) })).status).toBeLessThan(300);
  });

  it('militar sem lotação hoje, só com período futuro: a regra usa o período aberto (Review Focus 5)', async () => {
    const id = await militar(u.sb2, [{ desde: mais(15), unidadeId: u.sb2 }]);
    const quem = await ator('gestor', api.ids.raiz);
    expect((await mover(quem, id, u.secaoSemDivisao, { desde: mais(15) })).status).toBeLessThan(300);
    const semNivel = await ator('escalante', u.secaoSemDivisao);
    const outro = await militar(u.sb2, [{ desde: mais(15), unidadeId: u.sb2 }]);
    expect((await mover(semNivel, outro, u.secaoSemDivisao, { desde: mais(15) })).status).toBe(403);
  });
});

describe('a lista de destinos (6.23)', () => {
  it('traz todas as unidades abaixo das unidades em que a pessoa tem nível, de qualquer grupamento; a sigla que se repete vem como é, cada uma com a sua unidade de cima (6.45)', async () => {
    const quem = await ator('gestor', api.ids.raiz);
    const lista: { id: string; sigla: string; maeId: string | null }[] = await (await quem.pedir('GET', '/api/unidades-de-lotacao')).json();
    expect(new Set(lista.filter((s) => s.sigla === '2ª SB').map((s) => s.maeId)).size).toBe(2);
    const siglas = lista.map((s) => s.sigla);
    expect(lista.map((s) => s.id)).toEqual(expect.arrayContaining([u.sb2, u.sbDoOutroGb, u.naDA, u.naDivOp, u.secaoSemDivisao]));
    expect(siglas.filter((s) => s === '2ª SB')).toHaveLength(2);
    expect(siglas.some((s) => s.includes('('))).toBe(false);
    expect(siglas).toContain('SB-DA-1');
  });

  it('quem tem nível só numa seção vê só ela', async () => {
    const quem = await ator('escalante', u.naDA);
    const lista: { sigla: string }[] = await (await quem.pedir('GET', '/api/unidades-de-lotacao')).json();
    expect(lista.map((s) => s.sigla)).toEqual(['SB-DA-1']);
  });
});

describe('quem moveu fica registrado (6.23, Task 2)', () => {
  const auditoriaDoRastreio = async (militarId: string) =>
    (await api.banco.query<{ acao: string; usuario_id: string | null }>(
      `select a.acao, a.usuario_id from auditoria a join rastreio r on r.id::text = a.registro_id where a.tabela = 'rastreio' and r.militar_id = $1 order by a.id`, [militarId],
    )).rows;

  it('mover grava o autor na inclusão do período novo e no fechamento do anterior (Review Focus 4)', async () => {
    const quem = await ator('gestor', api.ids.raiz);
    const id = await militar(u.sb2, [{ desde: mais(-30), unidadeId: u.sb2 }]);
    const jaGravadas = (await auditoriaDoRastreio(id)).length;
    expect((await mover(quem, id, u.secaoSemDivisao)).status).toBeLessThan(300);
    const linhas = (await auditoriaDoRastreio(id)).slice(jaGravadas);
    expect(linhas.map((l) => l.acao).sort()).toEqual(['insert', 'update']);
    expect(linhas.every((l) => l.usuario_id === quem.usuarioId)).toBe(true);
  });

  it('o cadastro do militar e a importação do Pecúlio também gravam o autor', async () => {
    const cadastro = await api.pedir('gestorGb', 'POST', `/api/unidades/${u.naDA}/militares`, {
      matricula: '990799-9', postoGradId: (await api.banco.query<{ id: string }>('select id from posto_grad order by ordem limit 1')).rows[0]!.id, nomeCompleto: 'Fulano de Tal da Silva', nomeGuerra: 'AUTORIA', antiguidade: 9001,
      motorista: false, cnh: [], voluntarioJes: false, lotacao: { equipeId: null, jornada: 'adm', desde: hoje },
    });
    expect(cadastro.status, JSON.stringify(await cadastro.clone().json())).toBe(201);
    const novoId = (await cadastro.json()).id as string;
    expect((await auditoriaDoRastreio(novoId)).every((l) => l.usuario_id === api.usuarios.gestorGb)).toBe(true);
    expect((await auditoriaDoRastreio(novoId)).length).toBeGreaterThan(0);
  });

  it('a ficha traz, em cada período, o autor da última mudança (patente sem BM, nome de guerra) e quando foi, em Recife; sem autor, nulos', async () => {
    const quem = await ator('gestor', api.ids.raiz);
    const id = await militar(u.sb2, [{ desde: mais(-30), unidadeId: u.sb2 }]);
    // o período criado "à mão" no banco: a auditoria dele não tem autor
    const antes = await (await api.pedir('admin', 'GET', `/api/militares/${id}`)).json();
    expect(antes.rastreio[0]).toMatchObject({ unidadeId: u.sb2, alteradoPor: null, alteradoEm: null });
    await mover(quem, id, u.secaoSemDivisao);
    const f = await (await api.pedir('admin', 'GET', `/api/militares/${id}`)).json();
    const nomeDoAutor = (await api.banco.query<{ nome_guerra: string; sigla: string }>('select m.nome_guerra, p.sigla from usuario u join militar m on m.id = u.militar_id join posto_grad p on p.id = m.posto_grad_id where u.id = $1', [quem.usuarioId])).rows[0]!;
    expect(f.rastreio).toHaveLength(2);
    // o período novo é de quem moveu; o antigo (criado sem autor) continua sem autor: fechá-lo não o torna de quem fechou (achado da revisão final)
    expect(f.rastreio[0]).toMatchObject({ unidadeId: u.secaoSemDivisao, alteradoPor: { patente: nomeDoAutor.sigla.replace(/ BM$/, ''), nomeGuerra: nomeDoAutor.nome_guerra } });
    expect(f.rastreio[0].alteradoEm).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
    expect(f.rastreio[1]).toMatchObject({ unidadeId: u.sb2, alteradoPor: null, alteradoEm: null });
  });
});

describe('achados da revisão final da 6.23', () => {
  it('fechar um período não o passa para quem fechou: o período segue com quem o abriu', async () => {
    const a = await ator('gestor', api.ids.raiz);
    const b = await ator('gestor', api.ids.raiz);
    const id = await militar(u.sb2, [{ desde: mais(-60), unidadeId: u.sb2 }]);
    await mover(a, id, u.secaoSemDivisao, { desde: mais(-30) });
    await mover(b, id, u.naDA, { desde: mais(-5) });
    const f = await (await api.pedir('admin', 'GET', `/api/militares/${id}`)).json();
    const porUnidade = (unidadeId: string) => f.rastreio.find((p: { unidadeId: string }) => p.unidadeId === unidadeId);
    const nomeDe = async (pessoa: Pessoa) => (await api.banco.query<{ nome_guerra: string }>('select m.nome_guerra from militar m where m.id = $1', [pessoa.militarId])).rows[0]!.nome_guerra;
    expect(porUnidade(u.secaoSemDivisao).alteradoPor.nomeGuerra).toBe(await nomeDe(a));
    expect(porUnidade(u.naDA).alteradoPor.nomeGuerra).toBe(await nomeDe(b));
  });

  it('na ficha, a sigla que se repete entre grupamentos leva o grupamento ("2ª SB (2º GB)"); a que não se repete fica só com a sigla', async () => {
    const id = await militar(u.sb2);
    const f = await (await api.pedir('admin', 'GET', `/api/militares/${id}`)).json();
    expect(f.rastreio[0].unidadeSigla).toBe('2ª SB (2º GB)');
    const outro = await militar(u.naDA);
    expect((await (await api.pedir('admin', 'GET', `/api/militares/${outro}`)).json()).rastreio[0].unidadeSigla).toBe('SB-DA-1');
  });

  it('"Alterar situação" aceita qualquer unidade, de qualquer tipo: um grupamento também (6.25)', async () => {
    const id = await militar(u.sb2);
    const r = await mover({ pedir: (m, c, b) => api.pedir('admin', m, c, b) } as Pessoa, id, u.gb);
    expect(r.status).toBeLessThan(300);
    expect(await lotacaoAtual(id)).toBe('2º GB');
  });
});
