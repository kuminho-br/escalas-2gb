import type { OutroMesDaPermuta } from 'contratos';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { MSG_MESMO_MES } from '../src/permutas/permutas.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.325 (item 276): o "Outro mês" do Registrar permuta. A rota só lê: diz se a chave dos meses diferentes está ligada e, dado um dia de outro mês, traz os serviços dele com o motivo de quem não pode trocar
// (a mesma regra das opções da Grade, 6.324). Cenário fictício (D7), 1ª SB e 2ª SB sob o 2º GB: o Pronto é um só, do 2º GB (A 08–20, B 20–08), e cada seção tem a escala dela.
fixarHoje();

// 9.4.1: a recusa diz o mês cuja chave foi lida (o do serviço que sai, ou o do dia, se ele vem antes): aqui, janeiro de 2027
const EM_JANEIRO = 'A troca entre meses está desligada nesta unidade em janeiro de 2027.';

let api: ApiDeTeste;
let outra: string;
let servicoPronto: { id: string; a: string; b: string };
let guarnicao: string;
let funcao: string;
const escala: Record<string, string> = {};
const militar: Record<string, string> = {};

const montarSecao = async (nome: string, unidade: string) => {
  escala[nome] = ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome: `Ordinário ${nome}` })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala[nome]}/servicos`, { servicoIds: [servicoPronto.id] })).status).toBe(200);
};
let seq = 0;
async function criar(nome: string, unidade: string) {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `109${700 + seq}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, jornada: 'pronto', desde: '2026-10-01' });
}
const alocar = (nome: string, secao: string, unidade: string, data: string, letra: 'a' | 'b' = 'a') =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala[secao], unidade_id: unidade, servico_id: servicoPronto.id, turno_id: servicoPronto[letra], data, origem: 'manual' });
const outroMes = (alocacaoId: string, query = '', quem: Quem = 'escalante') => api.pedir(quem, 'GET', `/api/permutas/outro-mes?alocacaoId=${alocacaoId}${query}`);
const lido = async (r: Response) => ({ status: r.status, corpo: (await r.json()) as OutroMesDaPermuta & { erro?: string } });
const chaves: { unidade: string; chave: string }[] = [];
const mudar = async (unidade: string, chave: string, valor: 'true' | 'false') => {
  chaves.push({ unidade, chave });
  expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade}/parametros`, { chave, valor, vigencia: '2026-12' })).status).toBe(201);
};
const ligar = (unidade: string, chave = 'PERMUTA_MESES_DIFERENTES') => mudar(unidade, chave, 'true');

beforeAll(async () => {
  api = await montarApi();
  outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  servicoPronto = { id, a: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '08:00', fim: '20:00' }), b: await inserir(api.banco, 'turno', { servico_id: id, letra: 'B', inicio: '20:00', fim: '08:00' }) };
  guarnicao = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: api.ids.secao, nome: 'ABT' });
  funcao = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Auxiliar' });
  await montarSecao('secao', api.ids.secao);
  await montarSecao('outra', outra);
  await montarSecao('gb', api.ids.gb);
});
afterEach(async () => {
  for (const c of chaves) await api.banco.query('delete from parametro where unidade_id = $1 and chave = $2', [c.unidade, c.chave]);
  chaves.length = 0;
  await api.banco.exec('delete from alocacao_acumulo; delete from permuta_item; delete from permuta; delete from alocacao');
});
afterAll(async () => {
  await api.fechar();
});

describe('a rota do outro mês (6.325)', () => {
  it('sem data, diz se a chave dos meses diferentes está ligada', async () => {
    await criar('SAI0', api.ids.secao);
    const sai = await alocar('SAI0', 'secao', api.ids.secao, '2027-01-31');
    expect(await lido(await outroMes(sai))).toEqual({ status: 200, corpo: { ligada: false, servicos: [] } });
    await ligar(api.ids.secao);
    expect(await lido(await outroMes(sai))).toEqual({ status: 200, corpo: { ligada: true, servicos: [] } });
  });

  it('com a chave desligada, a busca por dia é recusada (400, com a frase)', async () => {
    await criar('SAI1', api.ids.secao);
    const sai = await alocar('SAI1', 'secao', api.ids.secao, '2027-01-31');
    expect(await lido(await outroMes(sai, '&data=2027-02-02'))).toMatchObject({ status: 400, corpo: { erro: EM_JANEIRO } });
  });

  it('o dia do mesmo mês do serviço que sai é recusado (400): os deste mês estão na Grade', async () => {
    await criar('SAI2', api.ids.secao);
    const sai = await alocar('SAI2', 'secao', api.ids.secao, '2027-01-31');
    await ligar(api.ids.secao);
    expect(await lido(await outroMes(sai, '&data=2027-01-15'))).toMatchObject({ status: 400, corpo: { erro: MSG_MESMO_MES } });
  });

  it('um dia que não existe no calendário é 400, e o serviço que não existe é 404', async () => {
    await criar('SAI3', api.ids.secao);
    const sai = await alocar('SAI3', 'secao', api.ids.secao, '2027-01-31');
    await ligar(api.ids.secao);
    expect(await lido(await outroMes(sai, '&data=2027-02-30'))).toMatchObject({ status: 400, corpo: { erro: 'Dia inválido.' } });
    expect((await outroMes('00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await outroMes('nao-e-um-id')).status).toBe(400);
  });

  it('traz os serviços do dia, com o motivo de quem não pode, ordenados pelo início do turno', async () => {
    for (const n of ['SAI4', 'LIV4', 'PRE4', 'PAR4', 'ACU4']) await criar(n, api.ids.secao);
    const sai = await alocar('SAI4', 'secao', api.ids.secao, '2027-01-31');
    const livre = await alocar('LIV4', 'secao', api.ids.secao, '2027-02-02', 'b');
    const presa = await alocar('PRE4', 'secao', api.ids.secao, '2027-02-02', 'a');
    const par = await alocar('PAR4', 'secao', api.ids.secao, '2027-02-04');
    const comAcumulo = await alocar('ACU4', 'secao', api.ids.secao, '2027-02-02', 'a');
    const dele = await alocar('SAI4', 'secao', api.ids.secao, '2027-02-02', 'b');
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: comAcumulo, modelo_id: guarnicao, funcao_id: funcao });
    await ligar(api.ids.secao);
    // a presa e o par ficam numa permuta (pedida e ainda não decidida)
    expect((await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: presa, alocacaoB: par, motivo: 'Troca combinada entre os dois' })).status).toBe(201);

    const { status, corpo } = await lido(await outroMes(sai, '&data=2027-02-02'));
    expect(status).toBe(200);
    expect(corpo.ligada).toBe(true);
    const porId = new Map(corpo.servicos.map((s) => [s.alocacaoId, s]));
    expect([...porId.keys()].sort()).toEqual([livre, presa, comAcumulo, dele].sort());
    expect(porId.get(livre)).toEqual({
      alocacaoId: livre, data: '2027-02-02', letra: 'B', inicio: '20:00', fim: '08:00', servico: 'Pronto', cor: '#2F8F5B', vaga: null,
      militar: { id: militar.LIV4, nome: 'SD LIV4', matricula: expect.stringMatching(/^\d{6}-\d$/), unidadeSigla: '1ª SB' }, motivo: null,
    });
    expect(porId.get(presa)!.motivo).toBe('Já está numa permuta.');
    expect(porId.get(comAcumulo)!.motivo).toBe('Tem acúmulo.');
    expect(porId.get(dele)!.motivo).toBe('O mesmo militar.');
    // o do dia seguinte (o par da permuta) não vem: só os do dia pedido
    expect(porId.has(par)).toBe(false);
    // ordenados pelo início do turno (08:00 antes de 20:00)
    expect(corpo.servicos.map((s) => s.inicio)).toEqual([...corpo.servicos.map((s) => s.inicio)].sort());
  });

  it('a escala dos oficiais vem com o motivo, e não some da lista', async () => {
    await criar('SAI5', api.ids.secao);
    await criar('OFI5', api.ids.secao);
    const sai = await alocar('SAI5', 'secao', api.ids.secao, '2027-01-31');
    escala.oficiais = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Oficiais', titulo: 'X', militares_doc: 'todos', dias_doc: 'todos', distribuicao: 'rodada_de_cotas' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala.oficiais, servicoPronto.id]);
    const deOficial = await inserir(api.banco, 'alocacao', { militar_id: militar.OFI5, escala_id: escala.oficiais, unidade_id: api.ids.secao, servico_id: servicoPronto.id, turno_id: servicoPronto.a, data: '2027-02-02', origem: 'manual' });
    await ligar(api.ids.secao);
    const { corpo } = await lido(await outroMes(sai, '&data=2027-02-02'));
    expect(corpo.servicos.find((s) => s.alocacaoId === deOficial)!.motivo).toBe('É da escala dos oficiais.');
  });

  it('qualquer outro mês vale, não só o seguinte', async () => {
    await criar('SAI6', api.ids.secao);
    await criar('LIV6', api.ids.secao);
    const sai = await alocar('SAI6', 'secao', api.ids.secao, '2027-01-31');
    const livre = await alocar('LIV6', 'secao', api.ids.secao, '2027-05-10');
    await ligar(api.ids.secao);
    const { status, corpo } = await lido(await outroMes(sai, '&data=2027-05-10'));
    expect(status).toBe(200);
    expect(corpo.servicos.map((s) => [s.alocacaoId, s.motivo])).toEqual([[livre, null]]);
  });

  it('o serviço que sai numa permuta ou com acúmulo é recusado (409), como nas opções da Grade', async () => {
    for (const n of ['PRE7', 'PAR7', 'ACU7']) await criar(n, api.ids.secao);
    const presa = await alocar('PRE7', 'secao', api.ids.secao, '2027-01-12');
    const par = await alocar('PAR7', 'secao', api.ids.secao, '2027-01-13');
    const comAcumulo = await alocar('ACU7', 'secao', api.ids.secao, '2027-01-14');
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: comAcumulo, modelo_id: guarnicao, funcao_id: funcao });
    await ligar(api.ids.secao);
    expect((await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: presa, alocacaoB: par, motivo: 'Troca combinada entre os dois' })).status).toBe(201);
    expect(await lido(await outroMes(presa, '&data=2027-02-02'))).toMatchObject({ status: 409, corpo: { erro: 'Já está numa permuta.' } });
    expect(await lido(await outroMes(comAcumulo, '&data=2027-02-02'))).toMatchObject({ status: 409, corpo: { erro: 'Tem acúmulo.' } });
  });

  it('entre seções, a busca do dia é feita na unidade de cima, com as chaves de cima', async () => {
    for (const n of ['SAI8', 'SEC8', 'OUT8']) await criar(n, n === 'OUT8' ? outra : api.ids.secao);
    const sai = await alocar('SAI8', 'secao', api.ids.secao, '2027-01-31');
    const daSecao = await alocar('SEC8', 'secao', api.ids.secao, '2027-02-02');
    const daOutra = await alocar('OUT8', 'outra', outra, '2027-02-02');
    const daGrade = `&unidade=${api.ids.gb}`;
    // a chave dos meses e a das seções ligadas na unidade de cima (as seções herdam), mas a 1ª SB tem a dela desligada: na Grade de cima valem as de cima
    await ligar(api.ids.gb);
    await ligar(api.ids.gb, 'PERMUTA_SECOES_DIFERENTES');
    await mudar(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'false');
    const cima = await lido(await outroMes(sai, `&data=2027-02-02${daGrade}`, 'gestorGb'));
    expect(cima.status).toBe(200);
    const doDia = new Map(cima.corpo.servicos.map((s) => [s.alocacaoId, s]));
    expect(doDia.get(daOutra)).toMatchObject({ motivo: null, militar: { unidadeSigla: '2ª SB' } });
    expect(doDia.get(daSecao)).toMatchObject({ motivo: 'Mês diferente.', militar: { unidadeSigla: '1ª SB' } });
    // o serviço da própria seção segue a chave dela (desligada); o da outra seção, a de cima
    // sem a unidade da Grade, só a seção (e a chave dos meses dela, desligada, recusa a busca por dia)
    expect(await lido(await outroMes(sai, '&data=2027-02-02', 'gestorGb'))).toMatchObject({ status: 400, corpo: { erro: EM_JANEIRO } });
    // quem não tem a gestão da unidade de cima: a unidade é ignorada, sem 403
    expect(await lido(await outroMes(sai, `&data=2027-02-02${daGrade}`, 'escalante'))).toMatchObject({ status: 400, corpo: { erro: EM_JANEIRO } });
    // sem a chave das seções na unidade de cima, a chave dos meses dela sozinha não traz a outra seção
    await api.banco.query("delete from parametro where unidade_id = $1 and chave = 'PERMUTA_SECOES_DIFERENTES'", [api.ids.gb]);
    expect(await lido(await outroMes(sai, `&data=2027-02-02${daGrade}`, 'gestorGb'))).toMatchObject({ status: 400, corpo: { erro: EM_JANEIRO } });
  });

  // 6.325.1 (menor 1 da revisão): a conferência lê as chaves no mês do serviço mais cedo (G1); a rota do outro mês, com um dia de mês anterior ao do serviço que sai, faz o mesmo
  describe('as chaves do mês mais cedo (6.325.1)', () => {
    const vigente = async (unidade: string, chave: string, valor: 'true' | 'false', vigencia: string) => {
      chaves.push({ unidade, chave });
      expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade}/parametros`, { chave, valor, vigencia })).status).toBe(201);
    };
    const conferir = async (alocacaoA: string, alocacaoB: string) => (await (await api.pedir('escalante', 'POST', '/api/permutas/conferir', { alocacaoA, alocacaoB })).json()) as { pode: boolean; recusa: string | null };

    it('a chave dos meses ligada só a partir de fevereiro: o dia de janeiro é recusado pela rota e pela conferência; o de março (mês seguinte) segue com as chaves de fevereiro', async () => {
      for (const n of ['SAI10', 'JAN10', 'MAR10']) await criar(n, api.ids.secao);
      const sai = await alocar('SAI10', 'secao', api.ids.secao, '2027-02-05');
      const janeiro = await alocar('JAN10', 'secao', api.ids.secao, '2027-01-28');
      const marco = await alocar('MAR10', 'secao', api.ids.secao, '2027-03-04');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'true', '2027-02');
      expect(await lido(await outroMes(sai, '&data=2027-01-28'))).toMatchObject({ status: 400, corpo: { erro: EM_JANEIRO } });
      expect(await conferir(sai, janeiro)).toMatchObject({ pode: false, recusa: 'Não há permuta entre meses diferentes.' });
      // o mês seguinte não muda: as chaves são as do mês do serviço que sai, que é o mais cedo
      const depois = await lido(await outroMes(sai, '&data=2027-03-04'));
      expect(depois.status).toBe(200);
      expect(depois.corpo.servicos.map((x) => [x.alocacaoId, x.motivo])).toEqual([[marco, null]]);
      expect((await conferir(sai, marco)).pode).toBe(true);
    });

    it('a chave dos meses ligada até janeiro e desligada em fevereiro: o dia de janeiro passa na rota e na conferência, com as mesmas chaves', async () => {
      for (const n of ['SAI11', 'JAN11']) await criar(n, api.ids.secao);
      const sai = await alocar('SAI11', 'secao', api.ids.secao, '2027-02-05');
      const janeiro = await alocar('JAN11', 'secao', api.ids.secao, '2027-01-28');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'true', '2026-12');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'false', '2027-02');
      const r = await lido(await outroMes(sai, '&data=2027-01-28'));
      expect(r.status).toBe(200);
      expect(r.corpo.servicos.map((x) => [x.alocacaoId, x.motivo])).toEqual([[janeiro, null]]);
      expect((await conferir(sai, janeiro)).pode).toBe(true);
    });
  });

  // 9.4 (P7): sem dia, a faixa e o link do "Outro mês" também valem quando a chave está ligada só no mês anterior ao do serviço que sai (um dia do mês anterior lê a chave do mês dele)
  describe('o "Outro mês" sem dia lê também a chave do mês anterior (9.4)', () => {
    const vigente = async (unidade: string, chave: string, valor: 'true' | 'false', vigencia: string) => {
      chaves.push({ unidade, chave });
      expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade}/parametros`, { chave, valor, vigencia })).status).toBe(201);
    };

    it('ligada só em janeiro, com o serviço que sai em 05/02: ligada; ligada só em dezembro (dois meses antes): não; ligada em fevereiro: sim, como antes', async () => {
      await criar('SAI13', api.ids.secao);
      const sai = await alocar('SAI13', 'secao', api.ids.secao, '2027-02-05');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'true', '2027-01');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'false', '2027-02');
      expect(await lido(await outroMes(sai))).toEqual({ status: 200, corpo: { ligada: true, servicos: [] } });

      await api.banco.query("delete from parametro where unidade_id = $1 and chave = 'PERMUTA_MESES_DIFERENTES'", [api.ids.secao]);
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'true', '2026-12');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'false', '2027-01');
      expect(await lido(await outroMes(sai))).toEqual({ status: 200, corpo: { ligada: false, servicos: [] } });

      await api.banco.query("delete from parametro where unidade_id = $1 and chave = 'PERMUTA_MESES_DIFERENTES'", [api.ids.secao]);
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'true', '2027-02');
      expect(await lido(await outroMes(sai))).toEqual({ status: 200, corpo: { ligada: true, servicos: [] } });
    });

    it('a recusa diz o mês cuja chave foi lida: ligada só em janeiro, o serviço que sai em 05/02 e o dia 10/03 leem fevereiro (400, com "fevereiro de 2027")', async () => {
      for (const n of ['SAI17', 'MAR17']) await criar(n, api.ids.secao);
      const sai = await alocar('SAI17', 'secao', api.ids.secao, '2027-02-05');
      await alocar('MAR17', 'secao', api.ids.secao, '2027-03-10');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'true', '2027-01');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'false', '2027-02');
      expect(await lido(await outroMes(sai, '&data=2027-03-10'))).toMatchObject({ status: 400, corpo: { erro: 'A troca entre meses está desligada nesta unidade em fevereiro de 2027.' } });
    });

    it('um dia do mês anterior com a chave ligada só nele é aceito pela rota, e a faixa já tinha dito que estava ligada', async () => {
      for (const n of ['SAI14', 'JAN14']) await criar(n, api.ids.secao);
      const sai = await alocar('SAI14', 'secao', api.ids.secao, '2027-02-05');
      const janeiro = await alocar('JAN14', 'secao', api.ids.secao, '2027-01-28');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'true', '2027-01');
      await vigente(api.ids.secao, 'PERMUTA_MESES_DIFERENTES', 'false', '2027-02');
      expect((await lido(await outroMes(sai))).corpo.ligada).toBe(true);
      const r = await lido(await outroMes(sai, '&data=2027-01-28'));
      expect(r.status).toBe(200);
      expect(r.corpo.servicos.map((x) => [x.alocacaoId, x.motivo])).toEqual([[janeiro, null]]);
    });

    // o teste que faltava (6.325.1): entre seções, as chaves são as da unidade de cima, lidas no mês do serviço mais cedo, na rota e na conferência
    describe('entre seções, as chaves da unidade de cima no mês do serviço mais cedo', () => {
      const conferirComoGestor = async (alocacaoA: string, alocacaoB: string) => (await (await api.pedir('gestorGb', 'POST', '/api/permutas/conferir', { alocacaoA, alocacaoB })).json()) as { pode: boolean; recusa: string | null };
      const daGrade = () => `&unidade=${api.ids.gb}`;

      it('a chave dos meses ligada só a partir de fevereiro na unidade de cima: o dia 28/01 da outra seção é recusado pela rota (400) e pela conferência', async () => {
        for (const n of ['SAI15', 'OUT15']) await criar(n, n === 'OUT15' ? outra : api.ids.secao);
        const sai = await alocar('SAI15', 'secao', api.ids.secao, '2027-02-05');
        const daOutra = await alocar('OUT15', 'outra', outra, '2027-01-28');
        await vigente(api.ids.gb, 'PERMUTA_SECOES_DIFERENTES', 'true', '2026-12');
        await vigente(api.ids.gb, 'PERMUTA_MESES_DIFERENTES', 'true', '2027-02');
        expect(await lido(await outroMes(sai, `&data=2027-01-28${daGrade()}`, 'gestorGb'))).toMatchObject({ status: 400, corpo: { erro: EM_JANEIRO } });
        expect(await conferirComoGestor(sai, daOutra)).toMatchObject({ pode: false, recusa: 'Não há permuta entre meses diferentes.' });
      });

      it('a chave dos meses ligada até janeiro e desligada em fevereiro na unidade de cima: a rota e a conferência aceitam o dia 28/01 da outra seção', async () => {
        for (const n of ['SAI16', 'OUT16']) await criar(n, n === 'OUT16' ? outra : api.ids.secao);
        const sai = await alocar('SAI16', 'secao', api.ids.secao, '2027-02-05');
        const daOutra = await alocar('OUT16', 'outra', outra, '2027-01-28');
        await vigente(api.ids.gb, 'PERMUTA_SECOES_DIFERENTES', 'true', '2026-12');
        await vigente(api.ids.gb, 'PERMUTA_MESES_DIFERENTES', 'true', '2026-12');
        await vigente(api.ids.gb, 'PERMUTA_MESES_DIFERENTES', 'false', '2027-02');
        const r = await lido(await outroMes(sai, `&data=2027-01-28${daGrade()}`, 'gestorGb'));
        expect(r.status).toBe(200);
        expect(r.corpo.servicos.map((x) => [x.alocacaoId, x.motivo])).toEqual([[daOutra, null]]);
        expect((await conferirComoGestor(sai, daOutra)).pode).toBe(true);
      });
    });
  });

  it('entre seções, com a chave das seções ligada e a dos meses desligada na unidade de cima, a rota diz que não está ligada', async () => {
    await criar('SAI12', api.ids.secao);
    const sai = await alocar('SAI12', 'secao', api.ids.secao, '2027-01-31');
    await ligar(api.ids.gb, 'PERMUTA_SECOES_DIFERENTES');
    const daGrade = `&unidade=${api.ids.gb}`;
    expect(await lido(await outroMes(sai, daGrade, 'gestorGb'))).toEqual({ status: 200, corpo: { ligada: false, servicos: [] } });
    expect(await lido(await outroMes(sai, `&data=2027-02-02${daGrade}`, 'gestorGb'))).toMatchObject({ status: 400, corpo: { erro: EM_JANEIRO } });
  });

  it('quem só consulta não abre (403), como nas opções da Grade', async () => {
    await criar('SAI9', api.ids.secao);
    const sai = await alocar('SAI9', 'secao', api.ids.secao, '2027-01-31');
    await ligar(api.ids.secao);
    expect((await outroMes(sai, '&data=2027-02-02', 'semPapel')).status).toBe(403);
    expect((await outroMes(sai, '', 'semPapel')).status).toBe(403);
  });
});
