import ExcelJS from 'exceljs';
import { LIMITE_NOME } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { formulario, planilha } from './planilha-teste.ts';

// Entrega 6.226: a conferência das pendências antigas da importação. Dados fictícios.
let api: ApiDeTeste;
beforeAll(async () => {
  api = await montarApi();
});
afterAll(async () => {
  await api.fechar();
});

type Linha = (string | number | Date)[];
const CAB_G = ['VIGÊNCIA', 'GUARNIÇÃO', 'VIATURA', 'TIPO', 'ATIVAR', 'PRIORIDADE', 'CNH', 'FUNÇÃO', 'MÍNIMO', 'MÁXIMO'];
async function guarnicoes(linhas: Linha[], confirmar = false, nomeDaAba = 'GUARNIÇÕES') {
  const r = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/importacao/guarnicoes${confirmar ? '?confirmar=1' : ''}`, formulario(await planilha({ [nomeDaAba]: [CAB_G, ...linhas] })));
  return { status: r.status, corpo: await r.json() };
}

describe('guarnições: o que a tela recusa, a importação recusa na linha', () => {
  it('função com nome acima do limite da tela vira problema na linha e não entra no catálogo; a de tamanho certo entra', async () => {
    const longa = 'F'.repeat(LIMITE_NOME + 1);
    const certa = 'G'.repeat(LIMITE_NOME);
    const linhas: Linha[] = [['', 'Funcao Longa', '', '', '', '', '', longa, 1, 1], ['', 'Funcao Certa', '', '', '', '', '', certa, 1, 1]];
    const previa = await guarnicoes(linhas);
    expect(previa.status).toBe(200);
    expect(previa.corpo.problemas).toEqual([
      { aba: 'GUARNIÇÕES', linha: 2, mensagem: `Função de Funcao Longa grande demais: ${LIMITE_NOME + 1} caracteres`, solucao: `Encurte para até ${LIMITE_NOME} caracteres.` },
    ]);
    expect(previa.corpo.novos.map((n: { chave: string }) => n.chave)).toEqual(['Funcao Certa']);
    const r = await guarnicoes(linhas, true);
    expect(r.status).toBe(200);
    expect(r.corpo.gravados).toBe(1);
    const { rows } = await api.banco.query<{ nome: string }>('select nome from funcao where unidade_id = $1', [api.ids.secao]);
    expect(rows.map((f) => f.nome)).toEqual([certa]);
  });
});
