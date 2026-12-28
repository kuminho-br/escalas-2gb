import type { ArvoreDoEfetivo, EfetivoDaCorporacao, GuarnicaoNaCorporacao, LinhaDaFuncaoNaCorporacao, UnidadeDaConsulta } from 'contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.266 (item 235): "Motoristas do dia" no fim do Efetivo do dia. Conta comum lotada na 1ª SB; dia 8/12/2026; nomes fictícios.
const DIA = '2026-12-08';
const LOTADO = { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null };
const COMUM = { ...EU_EXEMPLO, papeis: [], lotacao: LOTADO };
const UNIDADES: UnidadeDaConsulta[] = [{ id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: null }, { id: 'u-divop', sigla: 'DivOp', nivel: 4, maeId: 'u-gb' }, { id: 'u-1sb', sigla: '1ª SB', nivel: 5, maeId: 'u-divop' }];
const PRONTO = { nome: 'Pronto', cor: '#2F8F5B' };
const gente = (funcao: string, nomeGuerra: string, matricula: string, cnh: string[] | null = null, ordemDoPosto = 1): LinhaDaFuncaoNaCorporacao => ({
  funcao, vaga: false, posto: 'SD', nomeGuerra, matricula, servico: PRONTO, ...(cnh ? { motorista: { cnh, ordemDoPosto, antiguidade: null } } : {}),
});
const guarnicao = (nome: string, linhas: LinhaDaFuncaoNaCorporacao[]): GuarnicaoNaCorporacao => ({
  guarnicaoId: `g-${nome}`, nome, descricao: null, viatura: null, ativada: true, escala: { escalaId: 'e1', nome: 'Ordinário', estado: 'publicada' }, linhas,
});
const efetivo = (unidadeId: string, sigla: string, turnos: EfetivoDaCorporacao['turnos']): EfetivoDaCorporacao => ({
  dia: DIA, unidadeId, unidadeSigla: sigla, turnos, escalas: [{ escalaId: 'e1', nome: 'Ordinário', cor: '#2F8F5B', estado: 'publicada', emRetificacao: false }],
});
const turnoA = (guarnicoes: GuarnicaoNaCorporacao[]) => ({ letra: 'A', inicio: '08:00', fim: '20:00', fimNoDiaSeguinte: false, desde: 0, guarnicoes });
const turnoB = (guarnicoes: GuarnicaoNaCorporacao[]) => ({ letra: 'B', inicio: '20:00', fim: '08:00', fimNoDiaSeguinte: true, desde: 720, guarnicoes });
const rota = (u: string) => `GET /api/visualizacao/unidades/${u}/efetivo/${DIA}`;
const ARVORE: ArvoreDoEfetivo = {
  proprias: 1,
  podeGerarPdf: false,
  unidades: [{ id: 'u-alfa', sigla: 'SB Alfa', maeId: 'u-1sb', guarnicoes: 1 }, { id: 'u-alfa1', sigla: 'Seç Alfa 1', maeId: 'u-alfa', guarnicoes: 1 }],
};

function api(da1sb: EfetivoDaCorporacao, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({ '/api/eu': { status: 200, corpo: COMUM }, 'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES }, [rota('u-1sb')]: { status: 200, corpo: da1sb }, ...extra });
}
const lista = () => screen.findByRole('region', { name: 'Motoristas do dia' });

describe('a lista "Motoristas do dia" na página', () => {
  it('traz os motoristas do efetivo, na ordem do início do serviço, com horário, CNH, guarnição, função e SB; quem não é do quadro e a vaga ficam de fora', async () => {
    api(efetivo('u-1sb', '1ª SB', [
      turnoA([guarnicao('ABT-01', [gente('Chefe', 'BARRETO', '102300-0'), gente('Motorista', 'ALMEIDA', '102337-7', ['B', 'C', 'D']), { funcao: 'Auxiliar', vaga: true }])]),
      turnoB([guarnicao('ABT-01', [gente('Motorista', 'PINTO', '102485-5', ['A', 'B', 'C', 'D'])])]),
    ]));
    abrir(`/efetivo-da-corporacao?dia=${DIA}`);
    const secao = within(await lista());
    expect(secao.getByRole('heading', { name: 'Motoristas do dia' })).toBeInTheDocument();
    const linhas = secao.getAllByRole('row').slice(1);
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toHaveTextContent('8h às 20h');
    expect(linhas[0]).toHaveTextContent('SD ALMEIDA');
    expect(linhas[0]).toHaveTextContent('102337-7');
    // 6.278: a CNH resumida: só a maior das que não são A, e a A quando a carteira a tem
    expect(within(linhas[0]!).getAllByRole('cell')[2]).toHaveTextContent(/(^|\s)D$/);
    expect(linhas[0]).toHaveTextContent('ABT-01');
    expect(linhas[0]).toHaveTextContent('Motorista');
    expect(linhas[0]).toHaveTextContent('1ª SB');
    expect(linhas[1]).toHaveTextContent('20h às 8h');
    expect(linhas[1]).toHaveTextContent('SD PINTO');
    expect(within(linhas[1]!).getAllByRole('cell')[2]).toHaveTextContent(/(^|\s)AD$/);
    expect(secao.queryByText(/BARRETO/)).toBeNull();
    // sem unidade de baixo fechada, a frase do aviso não aparece
    expect(secao.queryByText('Inclui as unidades abertas acima.')).toBeNull();
  });

  it('sem motorista no dia, a lista não aparece: nem título, nem quadro vazio', async () => {
    api(efetivo('u-1sb', '1ª SB', [turnoA([guarnicao('ABT-01', [gente('Chefe', 'BARRETO', '102300-0')])])]));
    abrir(`/efetivo-da-corporacao?dia=${DIA}`);
    await screen.findByText('BARRETO');
    expect(screen.queryByRole('region', { name: 'Motoristas do dia' })).toBeNull();
    expect(screen.queryByText('Motoristas do dia')).toBeNull();
  });

  it('com um bloco de baixo fechado, diz que inclui as unidades abertas acima; abrir o bloco põe as linhas dele na lista', async () => {
    api(efetivo('u-1sb', '1ª SB', [turnoA([guarnicao('ABT-01', [gente('Motorista', 'ALMEIDA', '102337-7', ['D'])])])]), {
      [`GET /api/visualizacao/unidades/u-1sb/efetivo/${DIA}/arvore`]: { status: 200, corpo: ARVORE },
      [rota('u-alfa')]: { status: 200, corpo: efetivo('u-alfa', 'SB Alfa', [turnoA([guarnicao('ABT-ALFA', [gente('Motorista', 'ALFINO', '103000-1', ['C'])])])]) },
      [rota('u-alfa1')]: { status: 200, corpo: efetivo('u-alfa1', 'Seç Alfa 1', [turnoA([guarnicao('ABT-SEC', [gente('Motorista', 'SECUNDINO', '104000-2', ['B'])])])]) },
    });
    abrir(`/efetivo-da-corporacao?dia=${DIA}`);
    const secao = within(await lista());
    // o bloco de cima (SB Alfa) abre sozinho e entra; o de dentro (Seç Alfa 1) está fechado
    expect(await secao.findByText(/ALFINO/)).toBeInTheDocument();
    expect(secao.getByText('Inclui as unidades abertas acima.')).toBeInTheDocument();
    expect(secao.queryByText(/SECUNDINO/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Seç Alfa 1/ }));
    expect(await secao.findByText(/SECUNDINO/)).toBeInTheDocument();
    expect(secao.queryByText('Inclui as unidades abertas acima.')).toBeNull();
    expect(secao.getAllByRole('row').slice(1)).toHaveLength(3);
  });
});
