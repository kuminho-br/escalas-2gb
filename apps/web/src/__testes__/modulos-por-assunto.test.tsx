import { describe, expect, it } from 'vitest';
import type { Assunto, IdDoModuloComSituacao } from 'contratos';
import type { Eu, EuDaApi } from '@/api/eu';
import { temAssunto } from '@/api/eu';
import { MODULOS } from '@/lib/modulos';
import { EU_EXEMPLO } from './apoio';

// 6.93, Tarefa 5: os módulos aparecem pelo assunto que o /api/eu traz, e não pelo nível de acesso. Dados fictícios.

const GB = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
const SB = EU_EXEMPLO.unidades[0]!;
/** O assunto na unidade, com a própria árvore como alcance (a carga da 0061). */
const A = (unidadeId: string, assunto: Assunto) => ({ unidadeId, assunto, incluiAbaixo: true, origem: 'hierarquia' as const, alcanceCaminho: unidadeId === 'u-gb' ? GB.caminho : SB.caminho });
const comAssuntos = (assuntos: EuDaApi['assuntos'], extra: Partial<EuDaApi> = {}): EuDaApi => ({ ...EU_EXEMPLO, militar: EU_EXEMPLO.militar, assuntos, ...extra });
const item = (modulo: string, nome: string) => MODULOS.find((m) => m.id === modulo)!.itens.flat().find((i) => i.nome === nome)!;
const ve = (modulo: string, nome: string, eu: EuDaApi) => (item(modulo, nome).ve ?? (() => true))(eu);

describe('temAssunto', () => {
  it('diz sim para o assunto em alguma unidade em que a pessoa tem nível; com a unidade, só nela e nas de baixo', () => {
    const eu = { ...comAssuntos([A('u-gb', 'peculio')]), papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB, SB] };
    expect(temAssunto(eu, 'peculio')).toBe(true);
    expect(temAssunto(eu, 'instrucao')).toBe(false);
    expect(temAssunto(eu, 'peculio', 'u-1sb')).toBe(true);
    expect(temAssunto(eu, 'peculio', 'u-gb')).toBe(true);
    expect(temAssunto(eu, 'peculio', 'u-outra')).toBe(false);
  });

  it('com a unidade, vale o alcance da competência: um alcance fixo em outra unidade não cobre a de trabalho', () => {
    const fixa = { unidadeId: 'u-gb', assunto: 'instrucao' as const, incluiAbaixo: true, origem: 'competencia' as const, alcanceCaminho: GB.caminho };
    const eu = { ...comAssuntos([fixa]), unidades: [GB, SB] };
    // a competência da 1ª SB aponta para o 2º GB: o alcance é o 2º GB inteiro
    expect(temAssunto(eu, 'instrucao', 'u-gb')).toBe(true);
    expect(temAssunto(eu, 'instrucao', 'u-1sb')).toBe(true);
    // um alcance fixo fora da árvore dela (na DIM) não cobre a 1ª SB
    const naDim = { ...fixa, unidadeId: 'u-dim', alcanceCaminho: ['CBMPE', 'DGO', 'DIM'] };
    expect(temAssunto({ ...eu, assuntos: [naDim] }, 'instrucao', 'u-1sb')).toBe(false);
    expect(temAssunto({ ...eu, assuntos: [naDim] }, 'instrucao')).toBe(true);
  });

  it('uma resposta antiga, sem os assuntos, vale os três para cada nível de acesso (a carga da 0061)', () => {
    const antiga: EuDaApi = { ...EU_EXEMPLO };
    expect(temAssunto(antiga, 'peculio')).toBe(true);
    expect(temAssunto(antiga, 'escalas')).toBe(true);
    expect(temAssunto({ ...antiga, papeis: [] }, 'peculio')).toBe(false);
  });
});

describe('os módulos pelo assunto', () => {
  it('o Pecúlio da unidade aparece para quem tem o assunto Pecúlio', () => {
    const papeis = EU_EXEMPLO.papeis;
    expect(ve('peculio', 'Pecúlio da unidade', comAssuntos([A('u-1sb', 'peculio')], { papeis }))).toBe(true);
    expect(ve('peculio', 'Aniversários', comAssuntos([A('u-1sb', 'peculio')], { papeis }))).toBe(true);
    // com nível de acesso, mas sem o assunto: a lista da unidade não aparece (a Consulta continua)
    expect(ve('peculio', 'Pecúlio da unidade', comAssuntos([A('u-1sb', 'escalas')], { papeis }))).toBe(false);
    expect(ve('peculio', 'Pecúlio Geral', comAssuntos([], { papeis }))).toBe(true);
  });

  it('sem nível de acesso, os módulos de todos continuam: Minha ficha, Visualização e Consulta', () => {
    const comum = comAssuntos([], { papeis: [] });
    expect(MODULOS.filter((m) => m.ve(comum)).map((m) => m.id).sort()).toEqual(['configuracoes', 'instrucoes', 'meu-voluntariado', 'minha-ficha', 'ocorrencias', 'peculio', 'visualizacao']);
    expect(ve('peculio', 'Pecúlio Geral', comum)).toBe(true);
    expect(ve('peculio', 'Pecúlio da unidade', comum)).toBe(false);
    // gerir as escalas é da linha: a Confecção abre pelo nível de acesso, qualquer que seja o assunto (o assunto Escalas entra na 6.95)
    expect(MODULOS.find((m) => m.id === 'escalas')!.ve(comAssuntos([A('u-1sb', 'peculio')]))).toBe(true);
    expect(MODULOS.find((m) => m.id === 'escalas')!.ve(comAssuntos([], { papeis: [] }))).toBe(false);
  });

  // 6.205, Review Focus 1 e 2; o Quiz entrou no módulo das Instruções (6.244.3)
  it('as Instruções (com o Quiz): para quem tem militar ou a competência Instrução, e só se o módulo é publicado ou a conta foi liberada (6.244.2)', () => {
    const veModulo = (eu: EuDaApi) => MODULOS.find((m) => m.id === 'instrucoes')!.ve(eu);
    const comum = comAssuntos([], { papeis: [] });
    const semMilitar = comAssuntos([A('u-1sb', 'instrucao')], { militar: undefined });
    const semNada = comAssuntos([], { militar: undefined, papeis: [] });
    expect(veModulo(comum)).toBe(true);
    expect(veModulo(semMilitar)).toBe(true);
    expect(veModulo(semNada)).toBe(false);
    // em desenvolvimento (6.244): só a conta liberada vê
    const emDesenvolvimento = (liberado: IdDoModuloComSituacao[]) => ({ modulos: { emDesenvolvimento: ['instrucoes' as const], liberado } });
    expect(veModulo({ ...comum, ...emDesenvolvimento([]) })).toBe(false);
    expect(veModulo({ ...semMilitar, ...emDesenvolvimento([]) })).toBe(false);
    expect(veModulo({ ...comum, ...emDesenvolvimento(['instrucoes']) })).toBe(true);
    // liberado, mas sem militar nem a competência: continua sem ver
    expect(veModulo({ ...semNada, ...emDesenvolvimento(['instrucoes']) })).toBe(false);
  });

  it('o trilho das Instruções traz o bloco do Quiz depois dos de hoje: Salas e Deficiências para todos; o Acervo, um só, é do bloco de hoje e é de todos que veem as Instruções', () => {
    const papeis = EU_EXEMPLO.papeis;
    expect(MODULOS.find((m) => m.id === 'instrucoes')!.itens.map((b) => b.map((i) => i.nome))).toEqual([['Esta semana', 'Registrar a instrução de hoje', 'Cronograma', 'Painel', 'Acervo'], ['Salas', 'Deficiências']]);
    expect(MODULOS.find((m) => m.id === ('quiz' as never))).toBeUndefined();
    expect(ve('instrucoes', 'Salas', comAssuntos([], { papeis }))).toBe(true);
    expect(ve('instrucoes', 'Deficiências', comAssuntos([], { papeis }))).toBe(true);
    expect(ve('instrucoes', 'Acervo', comAssuntos([A('u-1sb', 'instrucao')], { papeis }))).toBe(true);
    expect(ve('instrucoes', 'Acervo', comAssuntos([A('u-1sb', 'peculio')], { papeis }))).toBe(true);
    expect(ve('instrucoes', 'Acervo', comAssuntos([], { papeis }))).toBe(true);
  });

  it('o Painel e o Registrar das instruções aparecem para quem tem o assunto Instrução', () => {
    const papeis = EU_EXEMPLO.papeis;
    const com = comAssuntos([A('u-1sb', 'instrucao')], { papeis });
    const sem = comAssuntos([A('u-1sb', 'peculio')], { papeis });
    for (const nome of ['Painel', 'Registrar a instrução de hoje']) {
      expect(ve('instrucoes', nome, com), nome).toBe(true);
      expect(ve('instrucoes', nome, sem), nome).toBe(false);
    }
    // "Esta semana" é de todos, e o Cronograma continua sendo da gestão da unidade (o nível de gestor), não do assunto
    expect(ve('instrucoes', 'Esta semana', sem)).toBe(true);
    expect(ve('instrucoes', 'Cronograma', comAssuntos([A('u-1sb', 'instrucao')], { papeis }))).toBe(false);
  });

  // 6.270 (item 206): o auxiliar administrativo também abre o Cronograma, onde zera as fotos do mês; o Cronograma em si segue sendo da gestão
  it('o Cronograma aparece para quem tem nível de acesso na unidade de trabalho (o auxiliar administrativo) ou cuida da Instrução nela; não para quem só consulta', () => {
    const naUnidade = (extra: Partial<Eu> = {}): Eu => ({ ...comAssuntos([A('u-1sb', 'instrucao')]), unidade: SB, soConsulta: false, ...extra });
    expect(ve('instrucoes', 'Cronograma', naUnidade() as EuDaApi)).toBe(true);
    // a SICT: sem nível na unidade de trabalho, mas com a competência Instrução sobre ela
    expect(ve('instrucoes', 'Cronograma', naUnidade({ papeis: [{ papel: 'escalante', unidadeId: 'u-outra', unidadeSigla: 'OUTRA' }] }) as EuDaApi)).toBe(true);
    // nível noutra unidade, sem o assunto na de trabalho
    expect(ve('instrucoes', 'Cronograma', naUnidade({ assuntos: [], papeis: [{ papel: 'escalante', unidadeId: 'u-outra', unidadeSigla: 'OUTRA' }] }) as EuDaApi)).toBe(false);
    expect(ve('instrucoes', 'Cronograma', naUnidade({ soConsulta: true }) as EuDaApi)).toBe(false);
    expect(ve('instrucoes', 'Cronograma', naUnidade({ papeis: [], assuntos: [] }) as EuDaApi)).toBe(false);
  });
});
