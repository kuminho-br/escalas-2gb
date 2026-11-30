import { describe, expect, it, vi } from 'vitest';
import type { Assunto } from 'contratos';
import type { EuDaApi } from '@/api/eu';
import { temAssunto } from '@/api/eu';
import { MODULOS } from '@/lib/modulos';
import { EU_EXEMPLO } from './apoio';

// 6.93, Tarefa 5: os módulos aparecem pelo assunto que o /api/eu traz, e não pelo nível de acesso. Dados fictícios.
vi.mock('@/laboratorio/modo', () => ({ emLaboratorio: () => true }));

const GB = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
const SB = EU_EXEMPLO.unidades[0]!;
/** O assunto na unidade, com a própria árvore como alcance (a carga da 0061). */
const A = (unidadeId: string, assunto: Assunto) => ({ unidadeId, assunto, alcanceUnidadeId: unidadeId, alcanceCaminho: unidadeId === 'u-gb' ? GB.caminho : SB.caminho });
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
    expect(ve('peculio', 'Pesquisar militares', comAssuntos([], { papeis }))).toBe(true);
  });

  it('sem nível de acesso, os módulos de todos continuam: Minha ficha, Visualização e Consulta', () => {
    const comum = comAssuntos([], { papeis: [] });
    expect(MODULOS.filter((m) => m.ve(comum)).map((m) => m.id).sort()).toEqual(['configuracoes', 'instrucoes', 'minha-ficha', 'peculio', 'visualizacao']);
    expect(ve('peculio', 'Pesquisar militares', comum)).toBe(true);
    expect(ve('peculio', 'Pecúlio da unidade', comum)).toBe(false);
    // a Confecção de escalas só abre para quem tem o assunto Escalas (ou vê uma escala em montagem)
    expect(MODULOS.find((m) => m.id === 'escalas')!.ve(comAssuntos([A('u-1sb', 'escalas')]))).toBe(true);
    expect(MODULOS.find((m) => m.id === 'escalas')!.ve(comAssuntos([A('u-1sb', 'peculio')]))).toBe(false);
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
});
