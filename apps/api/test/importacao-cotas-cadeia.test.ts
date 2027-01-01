import { mesPorExtenso, type Cota } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { formulario, planilha } from './planilha-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.3: hoje fixo no mês em que o arquivo foi escrito (o cenário tem meses escritos à mão, e a API recusa mexer em mês passado): nada aqui depende do dia em que a suíte roda
fixarHoje('2026-12-15');

// 6.218: a importação da planilha de cotas aceita o serviço fixo da cadeia (o JES de cima), como a tela Cotas; desde a 6.307.2 cada serviço é um (o nome da planilha acha o mais próximo, e a cota é a do id). Dados fictícios; a "9ª SB" e a "8ª SB" estão no lugar da 2ª SB do piloto.
let api: ApiDeTeste;
let dinter: string;
let semProprio: string; // a unidade do piloto: o JES é o da DInter/1
let comProprio: string; // a unidade que tem o JES dela e o de cima
const jes = {} as Record<'dinter' | 'proprio' | 'irma', string>;
const CAB = ['MÊS', 'SB', 'OPERAÇÃO', 'SERVIÇO', 'QUANTIDADE', 'PRIORIDADE'];
const MES = '2027-02';
type Celula = string | number | null;

async function importar(unidade: string, linhas: Celula[][], confirmar = false) {
  const r = await api.pedir('admin', 'POST', `/api/unidades/${unidade}/importacao/cotas${confirmar ? '?confirmar=1' : ''}`, formulario(await planilha({ COTAS: [CAB, ...linhas] })));
  expect(r.status).toBe(200);
  return r.json();
}
const cotas = async (unidade: string, mes = MES): Promise<Cota[]> => (await api.pedir('admin', 'GET', `/api/unidades/${unidade}/cotas?mes=${mes}`)).json();
const doBanco = async (unidade: string, mes = MES) => (await api.banco.query<{ servico_id: string; quantidade: number }>('select servico_id, quantidade from cota where unidade_id = $1 and mes = $2::date order by prioridade', [unidade, `${mes}-01`])).rows;
const servico = (unidade: string, nome: string, tipo = 'pjes') => inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#6E56A8' });

beforeAll(async () => {
  api = await montarApi();
  dinter = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DInter/1'")).rows[0]!.id;
  semProprio = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção fictícia', mae_id: api.ids.gb, desde: '2026-01-01' });
  comProprio = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção fictícia', mae_id: api.ids.gb, desde: '2026-01-01' });
  jes.dinter = await servico(dinter, 'JES');
  jes.proprio = await servico(comProprio, 'JES');
  jes.irma = await servico(api.ids.secao, 'JES'); // o JES da 1ª SB: de fora da cadeia da 9ª SB e da 8ª SB
  await servico(api.ids.secao, 'Saldo', 'ordinario'); // o fixo da 1ª SB, que a 9ª SB e a 8ª SB não enxergam
});
afterAll(async () => {
  await api.fechar();
});

describe('a importação de cotas e o fixo da cadeia', () => {
  it('na unidade sem JES próprio, a planilha com o JES da DInter/1 entra, e a cota fica no serviço que a tela mostra', async () => {
    const linhas: Celula[][] = [[MES, '', '', 'JES', 8, 1]];
    const previa = await importar(semProprio, linhas);
    expect(previa.problemas).toEqual([]);
    expect(previa.novos).toEqual([{ chave: `${MES}|JES`, descricao: `JES em ${mesPorExtenso(MES)}: 8` }]);
    expect((await importar(semProprio, linhas, true)).gravados).toBe(1);
    expect(await doBanco(semProprio)).toEqual([{ servico_id: jes.dinter, quantidade: 8 }]);
    expect((await cotas(semProprio)).map((c) => [c.servico, c.servicoId, c.quantidade])).toEqual([['JES', jes.dinter, 8]]);
  });

  it('importar de novo o mesmo arquivo não grava nada', async () => {
    const linhas: Celula[][] = [[MES, '', '', 'JES', 8, 1]];
    const previa = await importar(semProprio, linhas);
    expect(previa).toMatchObject({ novos: [], alterados: [], iguais: 1, problemas: [] });
    expect((await importar(semProprio, linhas, true)).gravados).toBe(0);
    expect(await doBanco(semProprio)).toHaveLength(1);
  });

  it('com o JES próprio e o de cima, o nome da planilha acha o mais próximo (o próprio): uma cota só', async () => {
    const linhas: Celula[][] = [[MES, '', '', 'JES', 6, 1]];
    expect((await importar(comProprio, linhas, true)).gravados).toBe(1);
    expect(await doBanco(comProprio)).toEqual([{ servico_id: jes.proprio, quantidade: 6 }]);
  });

  it('6.307.2: com a cota do mês já lançada no JES de cima, a linha JES da planilha é o JES próprio: outro serviço, outra cota (o nome não junta)', async () => {
    const mes = '2027-03';
    expect((await api.pedir('admin', 'POST', `/api/unidades/${comProprio}/cotas`, { mes, servicoId: jes.dinter, quantidade: 4, prioridade: 1 })).status).toBe(201);
    const linhas: Celula[][] = [[mes, '', '', 'JES', 9, 2]];
    const previa = await importar(comProprio, linhas);
    expect(previa.problemas).toEqual([]);
    expect(previa.alterados).toEqual([]);
    expect(previa.novos).toHaveLength(1);
    expect((await importar(comProprio, linhas, true)).gravados).toBe(1);
    expect(await doBanco(comProprio, mes)).toEqual([{ servico_id: jes.dinter, quantidade: 4 }, { servico_id: jes.proprio, quantidade: 9 }]);
  });

  it('o JES de uma unidade fora da cadeia é recusado com a frase de hoje, e o resto da planilha entra', async () => {
    const previa = await importar(semProprio, [['2027-04', '', '', 'Saldo', 3, 1], ['2027-04', '', '', 'JES', 5, 2]]);
    expect(previa.problemas).toEqual([{ aba: 'COTAS', linha: 2, mensagem: 'Serviço Saldo não cadastrado', solucao: 'Cadastre o serviço na tela de Turnos (ou importe as abas TURNOS e ESCALAS) e importe de novo.' }]);
    expect(previa.novos).toEqual([{ chave: '2027-04|JES', descricao: `JES em ${mesPorExtenso('2027-04')}: 5` }]);
    // o JES da 1ª SB nunca é o que a 9ª SB usa
    expect((await importar(semProprio, [['2027-04', '', '', 'JES', 5, 2]], true)).gravados).toBe(1);
    expect(await doBanco(semProprio, '2027-04')).toEqual([{ servico_id: jes.dinter, quantidade: 5 }]);
  });

  it('a lista da tela vira planilha e volta sem diferença, na unidade sem JES próprio e na que tem os dois', async () => {
    for (const [unidade, mes] of [[semProprio, MES], [comProprio, MES]] as const) {
      // a linha só da sobra (sem cota no mês) não é cota: a planilha só leva as cotas de verdade
      const doMes = (await cotas(unidade, mes)).filter((c) => c.id !== null);
      const linhas: Celula[][] = doMes.map((c) => [mes, '', '', c.servico, c.quantidade, c.prioridade]);
      expect(linhas.length, unidade).toBeGreaterThan(0);
      const previa = await importar(unidade, linhas);
      expect(previa, unidade).toMatchObject({ novos: [], alterados: [], problemas: [] });
      expect(previa.iguais, unidade).toBe(linhas.length);
    }
  });

// 6.218.1: a importação faz o que a tela Cotas faria com a mesma linha: o que a tela não oferece é recusado na linha (a frase de hoje), o que ela recusaria com 409 é recusado com a frase dela, e nunca há erro do sistema.
describe('a importação igual à tela (6.218.1)', () => {
  it('a escala da operação com um serviço que desce de cima entra como a tela faria (6.307.3: o serviço de cima vale pelo que desce, e não pelo "fixo" do nome), e o resto da planilha também', async () => {
    const deCima = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Diária do GB', tipo: 'diaria', cor: '#C08A1E' });
    const escala = await inserir(api.banco, 'escala', { unidade_id: semProprio, nome: 'Plantão do GB', titulo: 'PLANTÃO DO GB', militares_doc: 'todos', dias_doc: 'todos' });
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, deCima]);
    const r = await api.pedir('admin', 'POST', `/api/unidades/${semProprio}/importacao/cotas`, formulario(await planilha({ COTAS: [CAB, ['2027-07', '', 'Plantão do GB', '', 4, 1], ['2027-07', '', '', 'JES', 5, 2]] })));
    expect(r.status).toBe(200);
    const previa = await r.json();
    expect(previa.problemas).toEqual([]);
    expect(previa.novos).toEqual([{ chave: '2027-07|Diária do GB', descricao: `Diária do GB em ${mesPorExtenso('2027-07')}: 4` }, { chave: '2027-07|JES', descricao: `JES em ${mesPorExtenso('2027-07')}: 5` }]);
    expect((await importar(semProprio, [['2027-07', '', '', 'JES', 5, 2]], true)).gravados).toBe(1);
  });

  it('a adaptação "JES" na seção, com a cota no JES de cima, recebe a mesma recusa da tela e nunca altera a cota do outro serviço', async () => {
    const adaptando = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SB Adapta', nome: 'Seção fictícia que adapta o JES', mae_id: api.ids.gb, desde: '2026-01-01' });
    const adaptacao = await inserir(api.banco, 'servico', { unidade_id: adaptando, nome: 'JES', tipo: 'pjes', cor: '#6E56A8', adapta_id: jes.dinter, adaptacao_desde: '2027-01-01' });
    const mes = '2027-08';
    expect((await api.pedir('admin', 'POST', `/api/unidades/${adaptando}/cotas`, { mes, servicoId: jes.dinter, quantidade: 4, prioridade: 1 })).status).toBe(201);
    // o que a tela diz da mesma cota
    const daTela = await api.pedir('admin', 'POST', `/api/unidades/${adaptando}/cotas`, { mes, servicoId: adaptacao, quantidade: 9, prioridade: 2 });
    expect(daTela.status).toBe(409);
    const frase = ((await daTela.json()) as { erro: string }).erro;
    expect(frase).toBe(`Já existe uma cota de JES (DInter/1) em ${mesPorExtenso(mes)}, que vale para o mesmo serviço que JES (SB Adapta). Aumente a quantidade dela.`);
    const previa = await importar(adaptando, [[mes, '', '', 'JES', 9, 1]]);
    expect(previa.alterados).toEqual([]);
    expect(previa.novos).toEqual([]);
    // a frase da tela, partida na mensagem e na solução da linha
    expect(previa.problemas).toEqual([{ aba: 'COTAS', linha: 2, mensagem: frase.replace('. Aumente a quantidade dela.', ''), solucao: 'Aumente a quantidade dela.' }]);
    expect((await importar(adaptando, [[mes, '', '', 'JES', 9, 1]], true)).gravados).toBe(0);
    expect(await doBanco(adaptando, mes)).toEqual([{ servico_id: jes.dinter, quantidade: 4 }]);
  });

  describe('duas linhas que dão na mesma cota (a adaptação JES adaptado do JES da DInter/1)', () => {
    let adapta: string;
    let adaptado: string;
    beforeAll(async () => {
      adapta = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SB Adapta2', nome: 'Seção fictícia que adapta o JES (2)', mae_id: api.ids.gb, desde: '2026-01-01' });
      adaptado = await inserir(api.banco, 'servico', { unidade_id: adapta, nome: 'JES adaptado', tipo: 'pjes', cor: '#6E56A8', adapta_id: jes.dinter, adaptacao_desde: '2027-01-01' });
    });

    it('a linha recusada contra o sistema não bloqueia a válida que vem depois, e a ordem das linhas não muda o resultado (M1)', async () => {
      const mes = '2027-10';
      expect((await api.pedir('admin', 'POST', `/api/unidades/${adapta}/cotas`, { mes, servicoId: adaptado, quantidade: 4, prioridade: 1 })).status).toBe(201);
      const jesDeCima: Celula[] = [mes, '', '', 'JES', 3, 1];
      const adaptada: Celula[] = [mes, '', '', 'JES adaptado', 6, 2];
      for (const linhas of [[jesDeCima, adaptada], [adaptada, jesDeCima]]) {
        const previa = await importar(adapta, linhas);
        // o JES de cima é recusado como a tela o recusaria; a adaptação é a cota que existe e é alterada
        expect(previa.problemas).toHaveLength(1);
        expect(previa.problemas[0].mensagem).toBe(`Já existe uma cota de JES adaptado (SB Adapta2) em ${mesPorExtenso(mes)}, que vale para o mesmo serviço que JES (DInter/1)`);
        expect(previa.problemas[0].solucao).toBe('Aumente a quantidade dela.');
        expect(previa.alterados).toHaveLength(1);
        expect(previa.alterados[0].mudancas).toEqual(['quantidade: 4 → 6', 'prioridade: 1 → 2']);
        expect(previa.novos).toEqual([]);
      }
    });

    it('duas linhas da mesma planilha na mesma cota: a mensagem é a da tela e a solução é somar numa linha só (M2)', async () => {
      const mes = '2027-11';
      const previa = await importar(adapta, [[mes, '', '', 'JES', 3, 1], [mes, '', '', 'JES adaptado', 6, 2]]);
      expect(previa.novos).toHaveLength(1);
      expect(previa.problemas).toEqual([
        { aba: 'COTAS', linha: 3, mensagem: `Já existe uma cota de JES (DInter/1) em ${mesPorExtenso(mes)}, que vale para o mesmo serviço que JES adaptado (SB Adapta2)`, solucao: 'Some as quantidades numa linha só, na cota de JES.' },
      ]);
    });
  });

  it('a importação repetida não grava nada (as duas linhas entraram, e a segunda vez vê as duas iguais)', async () => {
    const linhas: Celula[][] = [['2027-09', '', '', 'JES', 5, 2], ['2027-09', '', 'Plantão do GB', '', 4, 1]];
    // a primeira vez: a do JES e a da escala com o serviço que desce de cima entram
    expect((await importar(semProprio, linhas, true)).gravados).toBe(2);
    const previa = await importar(semProprio, linhas);
    expect(previa).toMatchObject({ novos: [], alterados: [], iguais: 2, problemas: [] });
    expect((await importar(semProprio, linhas, true)).gravados).toBe(0);
  });
});

  it('a seção que só tem o JES próprio segue como sempre: a cota vai para o dele', async () => {
    const sb1 = (await api.banco.query<{ id: string }>("select id from servico where unidade_id = $1 and nome = 'JES'", [api.ids.secao])).rows[0]!.id;
    expect((await importar(api.ids.secao, [['2027-05', '', '', 'JES', 7, 1]], true)).gravados).toBe(1);
    expect(await doBanco(api.ids.secao, '2027-05')).toEqual([{ servico_id: sb1, quantidade: 7 }]);
  });
});
