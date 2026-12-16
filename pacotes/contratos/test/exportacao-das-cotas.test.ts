import { describe, expect, it } from 'vitest';
import { CAMPOS_DA_EXPORTACAO_DAS_COTAS, COLUNAS_DA_EXPORTACAO, LIMITE_DA_EXPORTACAO_DAS_COTAS, PedidoDeExportacaoDasCotas, quantidadeDeCotas } from '../src/index.ts';

// 6.179: a exportação das cotas do mês. Dados fictícios.
const ID = '11111111-1111-4111-8111-111111111111';
const pedido = (extra: object = {}) => ({ mes: '2026-12', forma: 'servico', servicoIds: [ID], colunas: ['SERVIÇO'], ...extra });

describe('quantidadeDeCotas', () => {
  it('1 cota até 12 h (inclusive o serviço menor) e 2 para o de 24 h, como na planilha oficial do PJES', () => {
    expect(quantidadeDeCotas(8)).toBe(1);
    expect(quantidadeDeCotas(12)).toBe(1);
    expect(quantidadeDeCotas(12.5)).toBe(2);
    expect(quantidadeDeCotas(24)).toBe(2);
    expect(quantidadeDeCotas(0)).toBe(1);
  });
});

describe('os campos da exportação das cotas', () => {
  const doGrupo = (g: string) => CAMPOS_DA_EXPORTACAO_DAS_COTAS.filter((c) => c.grupo === g);

  it('o grupo Militar tem os rótulos e os blocos da exportação do Pecúlio, com o posto antes da matrícula', () => {
    const militar = doGrupo('militar');
    expect(militar.map((c) => c.rotulo).sort()).toEqual(COLUNAS_DA_EXPORTACAO.map((c) => c.rotulo).sort());
    expect(militar.slice(0, 3).map((c) => c.rotulo)).toEqual(['POSTO/GRAD', 'MATRÍCULA', 'NOME COMPLETO']);
    for (const c of militar) expect(c.bloco, c.rotulo).toBe(COLUNAS_DA_EXPORTACAO.find((x) => x.rotulo === c.rotulo)!.bloco);
    // fora do militar, nenhum campo tem bloco
    for (const c of CAMPOS_DA_EXPORTACAO_DAS_COTAS.filter((x) => x.grupo !== 'militar')) expect(c.bloco, c.rotulo).toBeUndefined();
  });

  it('os campos dos outros grupos e a ordem dos grupos', () => {
    expect(doGrupo('servico').map((c) => c.rotulo)).toEqual(['SERVIÇO', 'TIPO DO SERVIÇO', 'RÓTULO DA IMPRESSÃO']);
    expect(doGrupo('turno').map((c) => c.rotulo)).toEqual(['TURNO', 'INÍCIO', 'TÉRMINO', 'HORAS']);
    expect(doGrupo('dia').map((c) => c.rotulo)).toEqual(['DATA', 'QT. COTAS', 'AFASTADO NO DIA']);
    expect(doGrupo('soma').map((c) => c.rotulo)).toEqual(['TOTAL DE COTAS', 'SERVIÇOS']);
    const ordem = [...new Set(CAMPOS_DA_EXPORTACAO_DAS_COTAS.map((c) => c.grupo))];
    expect(ordem).toEqual(['militar', 'servico', 'turno', 'dia', 'soma']);
  });

  it('vêm marcados os campos que imitam a planilha do PJES (decisão G) e só eles', () => {
    expect(CAMPOS_DA_EXPORTACAO_DAS_COTAS.filter((c) => c.padrao).map((c) => c.rotulo)).toEqual([
      'POSTO/GRAD', 'MATRÍCULA', 'NOME COMPLETO', 'LOTAÇÃO', 'SERVIÇO', 'INÍCIO', 'TÉRMINO', 'QT. COTAS', 'AFASTADO NO DIA', 'TOTAL DE COTAS', 'SERVIÇOS',
    ]);
  });

  it('não há rótulo repetido, e o teto é de 5.000 linhas', () => {
    const rotulos = CAMPOS_DA_EXPORTACAO_DAS_COTAS.map((c) => c.rotulo);
    expect(new Set(rotulos).size).toBe(rotulos.length);
    expect(LIMITE_DA_EXPORTACAO_DAS_COTAS).toBe(5000);
  });
});

describe('PedidoDeExportacaoDasCotas', () => {
  it('aceita o pedido completo e recusa mês, forma ou campo que não existe', () => {
    expect(PedidoDeExportacaoDasCotas.safeParse(pedido()).success).toBe(true);
    expect(PedidoDeExportacaoDasCotas.safeParse(pedido({ mes: '12/2026' })).success).toBe(false);
    expect(PedidoDeExportacaoDasCotas.safeParse(pedido({ forma: 'dia' })).success).toBe(true); // a terceira forma (6.235)
    expect(PedidoDeExportacaoDasCotas.safeParse(pedido({ forma: 'semana' })).success).toBe(false);
    expect(PedidoDeExportacaoDasCotas.safeParse(pedido({ colunas: ['CAMPO INVENTADO'] })).success).toBe(false);
    expect(PedidoDeExportacaoDasCotas.safeParse(pedido({ servicoIds: ['não-é-id'] })).success).toBe(false);
  });

  it('sem nenhuma cota ou nenhum campo, diz o que marcar', () => {
    const cotas = PedidoDeExportacaoDasCotas.safeParse(pedido({ servicoIds: [] }));
    const campos = PedidoDeExportacaoDasCotas.safeParse(pedido({ colunas: [] }));
    expect(cotas.success ? '' : cotas.error.issues[0]!.message).toBe('Marque ao menos uma cota.');
    expect(campos.success ? '' : campos.error.issues[0]!.message).toBe('Marque ao menos um campo.');
  });
});
