import { describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { MODULOS, moduloDoEndereco } from '@/lib/modulos';
import { EU_EXEMPLO } from './apoio';

const comPapel = (papel: 'administrador' | 'gestor' | 'escalante'): EuDaApi => ({ ...EU_EXEMPLO, papeis: [{ papel, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] });
const COMUM: EuDaApi = { ...EU_EXEMPLO, papeis: [] };
const quemVe = (eu: EuDaApi) => MODULOS.filter((m) => m.ve({ ...eu, unidade: eu.unidades[0]! })).map((m) => m.id);

describe('os módulos e quem os vê', () => {
  it('o militar comum vê o Pecúlio Digital (só o Pecúlio Geral), a Visualização, o Meu voluntariado, as Instruções, as Ocorrências, a Minha ficha e as Configurações', () => {
    expect(quemVe(COMUM)).toEqual(['peculio', 'visualizacao', 'meu-voluntariado', 'instrucoes', 'ocorrencias', 'minha-ficha', 'configuracoes']);
  });

  it('o auxiliar, o gestor e o administrador veem os nove', () => {
    for (const papel of ['escalante', 'gestor', 'administrador'] as const) expect(quemVe(comPapel(papel))).toEqual(['escalas', 'peculio', 'estrutura', 'visualizacao', 'meu-voluntariado', 'instrucoes', 'ocorrencias', 'minha-ficha', 'configuracoes']);
    // a conta sem militar não tem voluntariado
    expect(quemVe({ ...comPapel('administrador'), militar: null } as unknown as EuDaApi)).not.toContain('meu-voluntariado');
  });

  it('cada módulo tem a sua rota (a Visualização abre em Minha escala, 7.5)', () => {
    expect(MODULOS.map((m) => [m.id, m.rota])).toEqual([['escalas', '/efetivo-por-dia'], ['peculio', '/peculio'], ['estrutura', '/estrutura'], ['visualizacao', '/minha-escala'], ['meu-voluntariado', '/meu-voluntariado'], ['instrucoes', '/instrucoes'], ['ocorrencias', '/ocorrencias'], ['minha-ficha', '/minha-ficha'], ['configuracoes', '/configuracoes']]);
  });
});

describe('o módulo de cada endereço', () => {
  const id = (caminho: string, busca: Record<string, unknown> = {}) => moduloDoEndereco(caminho, busca)?.id ?? null;

  it('as telas de escala são da Confecção, e o Pecúlio é do Pecúlio', () => {
    for (const c of ['/grade', '/escala-do-mes', '/efetivo-por-dia', '/oficiais', '/voluntariado', '/cotas', '/servicos', '/escalas/e1/ordem', '/feriados', '/configuracoes-da-escala', '/militares', '/guarnicoes', '/guarnicoes/g1', '/configuracoes/modelos-de-guarnicao/g1']) expect(id(c)).toBe('escalas');
    // 6.291: /guarnicoes (os modelos) é da Confecção; /ocorrencias/guarnicoes (as guarnições do dia) é das Ocorrências, e uma não acende o item da outra
    expect(id('/ocorrencias/guarnicoes')).toBe('ocorrencias');
    expect(MODULOS.find((m) => m.id === 'ocorrencias')!.itens.flat().some((i) => i.nome === 'Modelos de guarnição')).toBe(false);
    expect(id('/estrutura')).toBe('estrutura');
    expect(MODULOS.find((m) => m.id === 'estrutura')!.itens).toEqual([]);
    // as configurações gerais são do módulo Configurações, sem trilho
    for (const c of ['/configuracoes', '/Configuracoes']) expect(id(c), c).toBe('configuracoes');
    expect(MODULOS.find((m) => m.id === 'configuracoes')!.itens).toEqual([]);
    expect(id('/peculio')).toBe('peculio');
  });

  it('/militares/x é da Confecção, e com ?de=peculio é do Pecúlio', () => {
    expect(id('/militares/m1')).toBe('escalas');
    expect(id('/militares/m1', { de: 'peculio' })).toBe('peculio');
    expect(id('/militares/m1', { de: 'outra-coisa' })).toBe('escalas');
  });

  it('a Consulta e a ficha de consulta são do Pecúlio (uma tela dele), e o endereço com maiúsculas vale o mesmo', () => {
    for (const c of ['/consulta', '/consulta/m1', '/Consulta', '/CONSULTA/m1']) expect(id(c), c).toBe('peculio');
    expect(MODULOS.find((m) => m.id === 'consulta' as never)).toBeUndefined();
  });

  it('/ e /minha-ficha não têm trilho', () => {
    expect(id('/')).toBeNull();
    const minha = moduloDoEndereco('/minha-ficha', {})!;
    expect(minha.id).toBe('minha-ficha');
    expect(minha.itens).toEqual([]);
    expect(MODULOS.find((m) => m.id === 'visualizacao')!.itens.map((b) => b.map((i) => i.nome))).toEqual([['Minha escala', 'Escalas', 'Efetivo do dia']]);
    // o Meu voluntariado é carta própria, sem trilho (6.113)
    expect(id('/meu-voluntariado')).toBe('meu-voluntariado');
    expect(MODULOS.find((m) => m.id === 'meu-voluntariado')!.itens).toEqual([]);
    expect(id('/minha-escala')).toBe('visualizacao');
    expect(id('/escalas-da-corporacao')).toBe('visualizacao');
    expect(id('/escalas-da-corporacao/e1')).toBe('visualizacao');
    // o Efetivo do dia da Visualização (6.158) é do módulo; o endereço antigo /efetivo-do-dia continua sendo o do Efetivo por dia da Confecção
    expect(id('/efetivo-da-corporacao')).toBe('visualizacao');
    expect(id('/efetivo-do-dia')).toBe('escalas');
    // a Grade saiu da Visualização (6.213): só a da Confecção continua, em /grade; o endereço da Visualização não pertence a módulo nenhum
    expect(id('/grade-da-corporacao')).toBeNull();
    expect(id('/grade')).toBe('escalas');
  });

  it('o endereço com maiúsculas vale o mesmo (o roteador não diferencia), então a barreira também pega', () => {
    expect(id('/Militares')).toBe('escalas');
    expect(id('/PECULIO')).toBe('peculio');
    expect(id('/Grade')).toBe('escalas');
    expect(id('/Minha-Ficha')).toBe('minha-ficha');
    expect(id('/Militares/m1', { de: 'peculio' })).toBe('peculio');
  });

  it('um endereço que não existe não é de nenhum módulo', () => {
    expect(id('/nao-existe')).toBeNull();
  });

  it('o trilho da Confecção tem os blocos de hoje e o do Pecúlio, as quatro telas (6.50, 6.116)', () => {
    const nomes = (m: string) => MODULOS.find((x) => x.id === m)!.itens.flat().map((i) => i.nome);
    expect(nomes('escalas')).toEqual(['Efetivo do dia', 'Grade geral', 'Escala do mês', 'Escala dos oficiais', 'Painel do mês', 'Voluntariado', 'Cotas', 'Militares', 'Turnos', 'Modelos de guarnição', 'Escalas', 'Feriados']);
    expect(nomes('peculio')).toEqual(['Pecúlio da unidade', 'Pecúlio Geral', 'Aniversários', 'Atualizações pedidas']);
  });
});
