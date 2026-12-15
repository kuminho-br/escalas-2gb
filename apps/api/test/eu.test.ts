import type { UnidadeDeTrabalho } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

let api: ApiDeTeste;
const inicioDoMes = hojeRecife().slice(0, 7) + '-01';

beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

type Resposta = { unidades: UnidadeDeTrabalho[]; lotacao: UnidadeDeTrabalho | null; unidade?: unknown };
const eu = async (quem: Quem): Promise<Resposta> => (await api.pedir(quem, 'GET', '/api/eu')).json();
const siglas = (l: UnidadeDeTrabalho[]) => l.map((u) => u.sigla);
const idDe = async (sigla: string) => (await api.banco.query<{ id: string }>('select id from unidade where sigla = $1', [sigla])).rows[0]!.id;

describe('GET /api/eu: unidades de trabalho e lotação', () => {
  it('o auxiliar da 1ª SB tem só a 1ª SB', async () => {
    const r = await eu('escalante');
    expect(r.unidades).toEqual([{ id: api.ids.secao, sigla: '1ª SB', caminho: expect.arrayContaining(['CBMPE', '2º GB', '1ª SB']), nivel: expect.any(Number), tipo: 'secao', maeId: expect.any(String) }]);
    const u = r.unidades[0]!;
    expect(u.caminho.at(0)).toBe('CBMPE');
    expect(u.caminho.at(-1)).toBe('1ª SB');
    expect(u.nivel).toBe(u.caminho.length - 1);
    // o campo antigo, da 1ª SB fixa, saiu
    expect(r.unidade).toBeUndefined();
  });

  it('o gestor do 2º GB tem o 2º GB, as sete seções e as duas divisões, em ordem', async () => {
    const r = await eu('gestorGb');
    expect(siglas(r.unidades)).toEqual(['2º GB', '1ª SB', '2ª SB', '3ª SB', '4ª SB', '5ª SB', '6ª SB', '7ª SB', 'DA', 'DivOp']);
    expect(r.unidades[0]!.nivel).toBe(r.unidades[1]!.nivel - 1);
  });

  it('o administrador tem todas, a raiz primeiro', async () => {
    const r = await eu('admin');
    const todas = (await api.banco.query<{ n: number }>('select count(*)::int as n from unidade where ate is null')).rows[0]!.n;
    expect(r.unidades).toHaveLength(todas);
    expect(r.unidades[0]).toMatchObject({ sigla: 'CBMPE', nivel: 0, caminho: ['CBMPE'] });
  });

  it('papel em duas seções dá as duas (Review Focus 5)', async () => {
    await inserir(api.banco, 'papel_usuario', { usuario_id: api.usuarios.escalante, unidade_id: await idDe('2ª SB'), papel: 'escalante', desde: inicioDoMes });
    expect(siglas((await eu('escalante')).unidades)).toEqual(['1ª SB', '2ª SB']);
  });

  it('papel que já terminou não dá a unidade', async () => {
    await inserir(api.banco, 'papel_usuario', { usuario_id: api.usuarios.escalante, unidade_id: await idDe('3ª SB'), papel: 'escalante', desde: '2020-01-01', ate: '2020-12-31' });
    expect(siglas((await eu('escalante')).unidades)).not.toContain('3ª SB');
  });

  it('o militar comum tem a lotação de hoje, ou nada', async () => {
    const sem = await eu('semPapel');
    expect(sem).toMatchObject({ unidades: [], lotacao: null });
    const militarId = (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios.semPapel])).rows[0]!.militar_id;
    await inserir(api.banco, 'rastreio', { militar_id: militarId, unidade_id: await idDe('4ª SB'), jornada: 'adm', desde: inicioDoMes });
    const com = await eu('semPapel');
    expect(com.lotacao).toMatchObject({ sigla: '4ª SB' });
    expect(com.unidades).toEqual([com.lotacao]);
  });

  it('quem tem papel também traz a lotação, e ela não entra nas unidades', async () => {
    const r = await eu('gestorGb');
    expect(r.lotacao).toBeNull();
    expect(siglas(r.unidades)).toContain('2º GB');
  });
});

describe('a própria ficha: GET /api/eu/ficha (o PATCH /api/eu/telefone saiu na 6.131)', () => {
  const ficha = async (quem: Quem) => (await api.pedir(quem, 'GET', '/api/eu/ficha')).json();
  const telefoneDe = async (matricula: string) => (await api.banco.query<{ t: string | null }>('select telefone as t from militar where matricula = $1', [matricula])).rows[0]!.t;

  it('o militar comum lê a própria ficha', async () => {
    const r = await api.pedir('semPapel', 'GET', '/api/eu/ficha');
    expect(r.status).toBe(200);
    const f = await r.json();
    expect(f).toMatchObject({ matricula: '100903-3', nomeGuerra: 'COMUM', postoGrad: 'SD', telefone: null, voluntarioPjes: expect.any(Boolean), cnh: expect.any(Array) });
    expect(f).not.toHaveProperty('podeEditar');
    expect(f).not.toHaveProperty('antiguidade');
  });

  it('o auxiliar lê a própria ficha, não a de outro', async () => {
    const f = await ficha('escalante');
    expect(f.matricula).toBe('100902-2');
    expect(f.nomeGuerra).toBe('ESCALANTE');
    expect((await ficha('admin')).matricula).toBe('100901-1');
  });

  it('a situação de hoje vem da lotação', async () => {
    const m = (await api.banco.query<{ id: string }>("select id from militar where matricula = '100903-3'")).rows[0]!.id;
    await api.banco.query('delete from rastreio where militar_id = $1', [m]);
    await inserir(api.banco, 'rastreio', { militar_id: m, unidade_id: api.ids.secao, jornada: 'adm', desde: inicioDoMes });
    expect((await ficha('semPapel')).situacao).toMatchObject({ lotacao: '1ª SB / 2º GB', equipe: null, jornada: 'adm' });
  });

  it('traz o CPF, o endereço, o quadro e a situação de hoje, só para leitura', async () => {
    const m = (await api.banco.query<{ id: string }>("select id from militar where matricula = '100903-3'")).rows[0]!.id;
    await api.banco.query(
      "update militar set cpf = '52998224725', cep = '50030230', logradouro = 'Rua Fictícia', numero = '10', cidade = 'Recife', uf = 'PE', nascimento_ano = 1990, nascimento_dia = 5, nascimento_mes = 3 where id = $1",
      [m],
    );
    const f = await ficha('semPapel');
    expect(f.cpf).toBe('52998224725');
    expect(f.endereco).toEqual({ cep: '50030230', logradouro: 'Rua Fictícia', numero: '10', complemento: null, bairro: null, cidade: 'Recife', uf: 'PE' });
    expect(f.nascimento).toEqual({ dia: 5, mes: 3, ano: 1990 });
    const emHoje = await ficha('semPapel');
    expect(emHoje.situacao).toMatchObject({ situacaoDoMilitar: 'Ativa' });
    expect(emHoje.situacao).toHaveProperty('quadro');
  });

  it('PATCH /api/eu/telefone dá 404 (6.131, decisão de 6/12): o telefone só muda pelo pedido da Minha ficha, que continua funcionando', async () => {
    const r = await api.pedir('semPapel', 'PATCH', '/api/eu/telefone', { telefone: '(81) 99999-0000' });
    expect(r.status).toBe(404);
    expect(await telefoneDe('100903-3')).toBeNull();
    // o caminho que ficou: o pedido de atualização (6.116), que quem cuida do Pecúlio aprova
    const pedido = await api.pedir('semPapel', 'POST', '/api/eu/ficha/pedido', { campos: [{ secao: 'contato', campo: 'telefone', valor: '(81) 99999-0000' }] });
    expect(pedido.status).toBeLessThan(300);
    // o pedido não grava na ficha: espera a decisão
    expect(await telefoneDe('100903-3')).toBeNull();
  });

  it('sem sessão é 401', async () => {
    expect((await api.app.request('http://localhost:8787/api/eu/ficha')).status).toBe(401);
  });
});

describe('os alcances por assunto no /api/eu (6.93.1)', () => {
  type A = { assunto: string; unidadeId: string; incluiAbaixo: boolean; origem: string; alcanceCaminho: string[] };
  const doEu = async (quem: Quem) => (await (await api.pedir(quem, 'GET', '/api/eu')).json()) as { assuntos: A[] };
  const nome = (a: A) => `${a.assunto}@${a.unidadeId === api.ids.gb ? 'gb' : a.unidadeId === api.ids.secao ? 'sb' : a.unidadeId === api.ids.raiz ? 'raiz' : '?'}:${a.origem}${a.incluiAbaixo ? '' : ':so'}`;

  it('o /api/eu traz a hierarquia: cada unidade em que a pessoa tem nível, nos quatro assuntos, com as de baixo', async () => {
    expect((await doEu('gestorGb')).assuntos.map(nome).sort()).toEqual(['escalas@gb:hierarquia', 'instrucao@gb:hierarquia', 'ocorrencias@gb:hierarquia', 'peculio@gb:hierarquia']);
    // (o escalante também tem nível na 2ª SB, dado por um teste anterior deste arquivo: aqui só a 1ª SB)
    expect((await doEu('escalante')).assuntos.map(nome).filter((x) => x.includes('@sb')).sort()).toEqual(['escalas@sb:hierarquia', 'instrucao@sb:hierarquia', 'ocorrencias@sb:hierarquia', 'peculio@sb:hierarquia']);
    const gb = (await doEu('gestorGb')).assuntos[0]!;
    expect(gb.alcanceCaminho.at(-1)).toBe('2º GB');
  });

  it('o militar comum não tem assunto; o administrador tem os quatro na raiz', async () => {
    expect((await doEu('semPapel')).assuntos).toEqual([]);
    expect((await doEu('admin')).assuntos.map(nome).sort()).toEqual(['escalas@raiz:hierarquia', 'instrucao@raiz:hierarquia', 'ocorrencias@raiz:hierarquia', 'peculio@raiz:hierarquia']);
  });

  it('a competência soma o alcance dela à hierarquia, com a marca das de baixo, e some quando acaba', async () => {
    const dona = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DIM'")).rows[0]!.id;
    const id = (await api.banco.query<{ id: string }>("insert into competencia (unidade_id, assunto, alcance_unidade_id, inclui_abaixo, desde) values ($1, 'peculio', $2, false, '2026-01-01') returning id", [api.ids.secao, dona])).rows[0]!.id;
    try {
      const sb = (await doEu('escalante')).assuntos.filter((a) => a.assunto === 'peculio');
      const daCompetencia = sb.find((a) => a.origem === 'competencia')!;
      expect(daCompetencia).toMatchObject({ unidadeId: dona, incluiAbaixo: false });
      expect(daCompetencia.alcanceCaminho.at(-1)).toBe('DIM');
      // a hierarquia segue lá (a competência soma, não troca)
      expect(sb.some((a) => a.origem === 'hierarquia' && a.unidadeId === api.ids.secao)).toBe(true);
      await api.banco.query("update competencia set ate = '2026-01-02' where id = $1", [id]);
      expect((await doEu('escalante')).assuntos.some((a) => a.origem === 'competencia')).toBe(false);
    } finally {
      await api.banco.query('delete from competencia where id = $1', [id]);
    }
  });
});
