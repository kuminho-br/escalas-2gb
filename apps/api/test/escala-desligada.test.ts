import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LinhaEscala } from 'contratos';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PASTA_MIGRACOES } from '../src/banco/migrar.ts';
import { listaDeEscalas } from '../src/cadastros/escalas.ts';
import { escalasParaLeitura, idsParaLeitura } from '../src/cadastros/heranca.ts';
import { blocosDaSecao } from '../src/voluntariado/leitura.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-17');

// 6.322: a unidade desliga, só para si e para as de baixo, uma escala herdada. Cenário fictício (D7): CBMPE > 2º GB > 1ª SB > Pelotão, e a 3ª SB irmã da 1ª SB. O mês é dezembro de 2026.
let api: ApiDeTeste;
let sbIrma: string;
let pelotao: string;
let ordCbmpe: string; // "Ordinário CBMPE": do CBMPE, desce para todos
let ordSb: string; // "Ordinário 1ª SB": da própria 1ª SB
let gestorSb: Pessoa;
let escalanteSb: Pessoa;
const MES = '2026-12';
const MIN = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const sql = () => readFileSync(join(PASTA_MIGRACOES, '0136_escala_desligada.sql'), 'utf8');

const escalaDe = (unidadeId: string, nome: string) => inserir(api.banco, 'escala', { unidade_id: unidadeId, nome, titulo: nome.toUpperCase(), militares_doc: 'todos', dias_doc: 'todos' });
const url = (unidade: string, escala: string, acao: 'desligar' | 'religar') => `/api/unidades/${unidade}/escalas/${escala}/${acao}`;
const lista = async (unidade: string, consulta = ''): Promise<LinhaEscala[]> => (await api.pedir('admin', 'GET', `/api/unidades/${unidade}/escalas${consulta}`)).json();
const ids = (linhas: { id: string }[]) => linhas.map((l) => l.id);
const doRegistro = async (escalaId: string, unidadeId: string) =>
  (await api.banco.query<{ desde: string; ate: string | null; por: string | null }>("select to_char(desde, 'YYYY-MM-DD') as desde, to_char(ate, 'YYYY-MM-DD') as ate, desligada_por as por from escala_desligada where escala_id = $1 and unidade_id = $2 order by desde", [escalaId, unidadeId])).rows;

beforeAll(async () => {
  api = await montarApi();
  // só as escalas deste arquivo contam
  await api.banco.query('update escala set ativa = false');
  sbIrma = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '3ª SB T322', nome: 'Terceira Seção de teste', mae_id: api.ids.gb, desde: '2020-01-01' });
  pelotao = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'Pelotão T322', nome: 'Pelotão de teste', mae_id: api.ids.secao, desde: '2020-01-01' });
  ordCbmpe = await escalaDe(api.ids.raiz, 'Ordinário CBMPE');
  ordSb = await escalaDe(api.ids.secao, 'Ordinário 1ª SB');
  gestorSb = await entrarComo(api, { matricula: '100322-1', nome: 'GESTORSB322', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
  escalanteSb = await entrarComo(api, { matricula: '100322-2', nome: 'ESCALANTESB322', nivel: { papel: 'escalante', unidadeId: api.ids.secao } });
});
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.query('delete from escala_desligada');
  await api.banco.query('delete from trava');
});

describe('6.322: a escala herdada se desliga só na unidade', () => {
  it('a migração cria a tabela, o índice do desligamento aberto e a auditoria, roda duas vezes e não usa o prefixo do esquema', async () => {
    expect(sql()).not.toMatch(/public\./);
    await api.banco.exec(sql());
    await api.banco.exec(sql());
    expect((await api.banco.query("select 1 from information_schema.tables where table_schema = current_schema() and table_name = 'escala_desligada'")).rows).toHaveLength(1);
    expect((await api.banco.query("select 1 from pg_indexes where schemaname = current_schema() and indexname = 'escala_desligada_aberta'")).rows).toHaveLength(1);
    expect((await api.banco.query("select 1 from pg_trigger where tgname = 'auditoria_registro' and tgrelid = 'escala_desligada'::regclass")).rows).toHaveLength(1);
    // o desligamento começa no dia 1, termina depois do começo e é um só aberto por escala e unidade
    const base = { escala_id: ordCbmpe, unidade_id: api.ids.secao, desde: '2026-12-01' };
    await expect(inserir(api.banco, 'escala_desligada', { ...base, desde: '2026-12-15' })).rejects.toThrow();
    await expect(inserir(api.banco, 'escala_desligada', { ...base, ate: '2026-12-01' })).rejects.toThrow();
    await inserir(api.banco, 'escala_desligada', base);
    await expect(inserir(api.banco, 'escala_desligada', { ...base, desde: '2027-01-01' })).rejects.toThrow();
  });

  it('desligar na 1ª SB tira a escala herdada das leituras da 1ª SB e das de baixo, a partir do mês', async () => {
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
    for (const unidade of [api.ids.secao, pelotao]) {
      expect(ids(await listaDeEscalas(api.banco, unidade, MES))).not.toContain(ordCbmpe);
      expect(ids(await escalasParaLeitura(api.banco, unidade, MES))).not.toContain(ordCbmpe);
      expect(await idsParaLeitura(api.banco, 'escala', unidade, MES)).not.toContain(ordCbmpe);
    }
    // a própria escala da 1ª SB fica
    expect(ids(await listaDeEscalas(api.banco, api.ids.secao, MES))).toContain(ordSb);
    // antes do mês, a escala continua valendo
    expect(ids(await listaDeEscalas(api.banco, api.ids.secao, '2026-11'))).toContain(ordCbmpe);
    expect(await idsParaLeitura(api.banco, 'escala', api.ids.secao, '2026-11')).toContain(ordCbmpe);
    // a lista sem mês (o de hoje) é a de dezembro
    expect(ids(await lista(api.ids.secao))).not.toContain(ordCbmpe);
  });

  it('a dona e as irmãs continuam vendo a escala: desligar na 1ª SB não esconde no CBMPE, no 2º GB nem na 3ª SB', async () => {
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
    for (const unidade of [api.ids.raiz, api.ids.gb, sbIrma]) {
      const linha = (await lista(unidade, `?mes=${MES}`)).find((e) => e.id === ordCbmpe);
      expect(linha, `na unidade ${unidade}`).toBeDefined();
      expect(linha!.desligada).toBeUndefined();
      expect(await idsParaLeitura(api.banco, 'escala', unidade, MES)).toContain(ordCbmpe);
    }
  });

  it('com ?comDesligadas=1 a desligada volta com o campo; o desligamento de cima vem com a sigla de quem desligou', async () => {
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
    expect(ids(await lista(api.ids.secao, `?mes=${MES}`))).not.toContain(ordCbmpe);
    const daSb = (await lista(api.ids.secao, `?mes=${MES}&comDesligadas=1`)).find((e) => e.id === ordCbmpe);
    expect(daSb).toMatchObject({ herdadoDe: 'CBMPE', desligada: { desde: MES, por: null, ate: null } });
    // o 2º GB desliga a mesma escala: na 1ª SB e no Pelotão ela vem com "2º GB"
    await api.banco.query('delete from escala_desligada');
    expect((await api.pedir('admin', 'POST', url(api.ids.gb, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
    expect(ids(await lista(api.ids.secao, `?mes=${MES}`))).not.toContain(ordCbmpe);
    expect((await lista(api.ids.secao, `?mes=${MES}&comDesligadas=1`)).find((e) => e.id === ordCbmpe)).toMatchObject({ desligada: { desde: MES, por: '2º GB' } });
    expect((await lista(pelotao, `?mes=${MES}&comDesligadas=1`)).find((e) => e.id === ordCbmpe)).toMatchObject({ desligada: { desde: MES, por: '2º GB' } });
    // o 2º GB mesmo vê o desligamento como dele
    expect((await lista(api.ids.gb, `?mes=${MES}&comDesligadas=1`)).find((e) => e.id === ordCbmpe)).toMatchObject({ desligada: { desde: MES, por: null } });
    // a 3ª SB é irmã da 1ª SB, mas filha do 2º GB: o desligamento do 2º GB também a alcança
    expect(ids(await lista(sbIrma, `?mes=${MES}`))).not.toContain(ordCbmpe);
    // o CBMPE, dona, continua vendo
    expect(ids(await lista(api.ids.raiz, `?mes=${MES}`))).toContain(ordCbmpe);
  });

  it('desligar a partir de um mês futuro mantém a escala na lista ativa, com o campo, até lá', async () => {
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: '2027-01' })).status).toBe(200);
    expect((await lista(api.ids.secao, `?mes=${MES}`)).find((e) => e.id === ordCbmpe)).toMatchObject({ desligada: { desde: '2027-01', por: null } });
    expect(await idsParaLeitura(api.banco, 'escala', api.ids.secao, MES)).toContain(ordCbmpe);
    expect(ids(await lista(api.ids.secao, `?mes=2027-01`))).not.toContain(ordCbmpe);
    expect((await lista(api.ids.secao, `?mes=2027-01&comDesligadas=1`)).find((e) => e.id === ordCbmpe)).toMatchObject({ desligada: { desde: '2027-01', por: null } });
  });

  it('religar fecha o desligamento no dia 1 do mês; religar no mês do começo (ou antes) o apaga', async () => {
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'religar'), { aPartirDe: '2027-02' })).status).toBe(200);
    expect(await doRegistro(ordCbmpe, api.ids.secao)).toMatchObject([{ desde: '2026-12-01', ate: '2027-02-01' }]);
    expect(ids(await listaDeEscalas(api.banco, api.ids.secao, '2027-01'))).not.toContain(ordCbmpe);
    expect(ids(await listaDeEscalas(api.banco, api.ids.secao, '2027-02'))).toContain(ordCbmpe);
    // no intervalo ainda desligada, a lista a traz com o campo; religar de novo, agora no mês corrente, adianta a volta
    expect((await lista(api.ids.secao, `?mes=${MES}&comDesligadas=1`)).find((e) => e.id === ordCbmpe)).toEqual(expect.objectContaining({ desligada: { desde: MES, por: null, ate: '2027-02' } }));
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'religar'), { aPartirDe: '2027-01' })).status).toBe(200);
    expect(await doRegistro(ordCbmpe, api.ids.secao)).toMatchObject([{ desde: '2026-12-01', ate: '2027-01-01' }]);
    // desligar de novo é possível: o anterior já fechou
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: '2027-03' })).status).toBe(200);
    expect(await doRegistro(ordCbmpe, api.ids.secao)).toHaveLength(2);
    // religar no mesmo mês do começo apaga o desligamento
    await api.banco.query('delete from escala_desligada');
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: '2027-01' })).status).toBe(200);
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'religar'), { aPartirDe: '2027-01' })).status).toBe(200);
    expect(await doRegistro(ordCbmpe, api.ids.secao)).toEqual([]);
    expect(ids(await listaDeEscalas(api.banco, api.ids.secao, '2027-01'))).toContain(ordCbmpe);
  });

  it('as recusas: escala própria, já desligada, não desligada, mês passado, desligada por outra unidade, quem só tem cadastro e escala fora da unidade', async () => {
    const r = async (resposta: Response) => ({ status: resposta.status, erro: ((await resposta.json()) as { erro?: string }).erro });
    expect(await r(await gestorSb.pedir('POST', url(api.ids.secao, ordSb, 'desligar'), { aPartirDe: MES }))).toEqual({ status: 400, erro: 'Esta escala é desta unidade: desative-a em vez de desligar.' });
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
    expect(await r(await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES }))).toEqual({ status: 409, erro: 'Esta escala já está desligada nesta unidade.' });
    await api.banco.query('delete from escala_desligada');
    expect(await r(await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'religar'), { aPartirDe: MES }))).toEqual({ status: 409, erro: 'Esta escala não está desligada nesta unidade.' });
    expect(await r(await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: '2026-11' }))).toEqual({ status: 409, erro: 'Só dá para mudar a partir de dezembro de 2026.' });
    expect(await r(await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'religar'), { aPartirDe: '2026-11' }))).toEqual({ status: 409, erro: 'Só dá para mudar a partir de dezembro de 2026.' });
    // o que o 2º GB desligou, a 1ª SB não religa
    expect((await api.pedir('admin', 'POST', url(api.ids.gb, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
    expect(await r(await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'religar'), { aPartirDe: MES }))).toEqual({ status: 409, erro: 'Esta escala não está desligada nesta unidade.' });
    // quem só tem nível de cadastro (escalante) não desliga nem religa
    expect((await escalanteSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(403);
    expect((await escalanteSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'religar'), { aPartirDe: MES })).status).toBe(403);
    // uma escala que a 1ª SB não vê (a de um ramo irmão) é 404; o corpo com mês inválido é 400
    const deOutroRamo = await escalaDe(sbIrma, 'Ordinário 3ª SB');
    expect((await gestorSb.pedir('POST', url(api.ids.secao, deOutroRamo, 'desligar'), { aPartirDe: MES })).status).toBe(404);
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: 'dezembro' })).status).toBe(400);
  });

  it('a trava do assunto Escalas de cima não impede desligar nem religar, e a escala desligada sai das leituras mesmo travada', async () => {
    // a trava do CBMPE já vale para dezembro (marcada em junho); o controle: com ela, o gestor da 1ª SB não cria escala
    await inserir(api.banco, 'trava', { assunto: 'escalas', unidade_id: api.ids.raiz, marcada_por: api.usuarios.admin, marcada_em: '2026-06-15T12:00:00Z' });
    expect((await gestorSb.pedir('POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Nova com trava T322' })).status).toBe(409);
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
    expect(ids(await listaDeEscalas(api.banco, api.ids.secao, MES))).not.toContain(ordCbmpe);
    expect(await idsParaLeitura(api.banco, 'escala', api.ids.secao, MES)).not.toContain(ordCbmpe);
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'religar'), { aPartirDe: '2027-01' })).status).toBe(200);
    expect(ids(await listaDeEscalas(api.banco, api.ids.secao, '2027-01'))).toContain(ordCbmpe);
  });

  it('os blocos do voluntariado deixam de ser cortados pelos turnos da escala desligada, a partir do mês dela e não antes', async () => {
    const jes = await inserir(api.banco, 'servico', { unidade_id: api.ids.raiz, nome: 'JES T322', tipo: 'pjes', cor: '#6E56A8', considera_voluntariado: true });
    await inserir(api.banco, 'turno', { servico_id: jes, letra: 'A', inicio: '07:00', fim: '19:00' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [ordCbmpe, jes]);
    const cortes = async (mes: string) => new Set((await blocosDaSecao(api.banco, api.ids.secao, mes)).flatMap((b) => [b.inicio, b.fim]));
    try {
      expect([...(await cortes(MES))].includes(MIN('07:00'))).toBe(true);
      expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
      const depois = await cortes(MES);
      expect([depois.has(MIN('07:00')), depois.has(MIN('19:00'))]).toEqual([false, false]);
      // em novembro (antes do desligamento) os cortes seguem; o CBMPE, dona, não muda
      const antes = await cortes('2026-11');
      expect([antes.has(MIN('07:00')), antes.has(MIN('19:00'))]).toEqual([true, true]);
      const daDona = new Set((await blocosDaSecao(api.banco, api.ids.raiz, MES)).flatMap((b) => [b.inicio, b.fim]));
      expect([daDona.has(MIN('07:00')), daDona.has(MIN('19:00'))]).toEqual([true, true]);
    } finally {
      await api.banco.query('delete from escala_servico where servico_id = $1', [jes]);
    }
  });

  // a escala desligada vale para o grupo inteiro (a origem e as adaptações): desligar não pode trazer de volta outra do grupo
  describe('desligar com adaptação no grupo', () => {
    const adaptacao = (unidadeId: string, nome: string, extra: Record<string, unknown> = {}) =>
      inserir(api.banco, 'escala', { unidade_id: unidadeId, nome, titulo: nome.toUpperCase(), militares_doc: 'todos', dias_doc: 'todos', adapta_id: ordCbmpe, adaptacao_desde: '2026-01-01', ...extra });
    const lidas = async () => (await idsParaLeitura(api.banco, 'escala', api.ids.secao, MES)).filter((id) => [ordCbmpe, ...criadas].includes(id));
    let criadas: string[] = [];
    beforeEach(() => {
      criadas = [];
    });
    const nova = async (unidadeId: string, nome: string, extra?: Record<string, unknown>) => {
      const id = await adaptacao(unidadeId, nome, extra);
      criadas.push(id);
      return id;
    };
    afterEach(async () => {
      for (const id of criadas) await api.banco.query('delete from escala where id = $1', [id]);
    });

    it('a adaptação própria já encerrada não volta no lugar da origem desligada', async () => {
      const encerrada = await nova(api.ids.secao, 'Adaptação encerrada T322', { adaptacao_ate: '2026-11-01' });
      expect(await lidas()).toEqual([ordCbmpe]);
      expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
      expect(await lidas()).toEqual([]);
      // a adaptação segue na lista da 1ª SB, que sempre traz as escalas próprias
      expect(ids(await listaDeEscalas(api.banco, api.ids.secao, MES))).toContain(encerrada);
    });

    it('a adaptação própria guardada pela trava de cima continua guardada: desligar a origem não a põe de volta em uso', async () => {
      await inserir(api.banco, 'trava', { assunto: 'escalas', unidade_id: api.ids.raiz, marcada_por: api.usuarios.admin, marcada_em: '2026-06-15T12:00:00Z' });
      const guardada = await nova(api.ids.secao, 'Adaptação guardada T322');
      expect(await lidas()).toEqual([ordCbmpe]);
      expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: MES })).status).toBe(200);
      expect(await lidas()).toEqual([]);
      expect((await listaDeEscalas(api.banco, api.ids.secao, MES)).find((e) => e.id === guardada)?.guardadoPor).toBe('CBMPE');
    });

    it('desligar a adaptação que o 2º GB fez da escala do CBMPE não traz a escala do CBMPE de volta', async () => {
      const doGb = await nova(api.ids.gb, 'Ordinário 2º GB T322');
      expect(await lidas()).toEqual([doGb]);
      expect((await gestorSb.pedir('POST', url(api.ids.secao, doGb, 'desligar'), { aPartirDe: MES })).status).toBe(200);
      expect(await lidas()).toEqual([]);
      expect(ids(await listaDeEscalas(api.banco, api.ids.secao, MES))).not.toEqual(expect.arrayContaining([doGb]));
      expect((await lista(api.ids.secao, `?mes=${MES}&comDesligadas=1`)).map((e) => [e.id, e.desligada?.desde])).toEqual(expect.arrayContaining([[doGb, MES]]));
      // religar traz a do 2º GB de volta, e só ela
      expect((await gestorSb.pedir('POST', url(api.ids.secao, doGb, 'religar'), { aPartirDe: '2027-01' })).status).toBe(200);
      expect(await idsParaLeitura(api.banco, 'escala', api.ids.secao, '2027-01')).toContain(doGb);
      expect(await idsParaLeitura(api.banco, 'escala', api.ids.secao, '2027-01')).not.toContain(ordCbmpe);
    });
  });

  it('o registro guarda quem desligou e desde quando', async () => {
    expect((await gestorSb.pedir('POST', url(api.ids.secao, ordCbmpe, 'desligar'), { aPartirDe: '2027-01' })).status).toBe(200);
    expect(await doRegistro(ordCbmpe, api.ids.secao)).toEqual([{ desde: '2027-01-01', ate: null, por: gestorSb.usuarioId }]);
  });
});
