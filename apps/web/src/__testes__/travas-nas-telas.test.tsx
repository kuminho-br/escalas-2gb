import { ASSUNTOS_DA_CONFIGURACAO, type AssuntoDaConfiguracao, type Parametro, type TravaDoAssunto } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.98.2, Tarefa 4: com a trava de uma unidade de cima, cada tela do assunto mostra "Travado por …" e perde o botão principal de criar ou mudar. Dados fictícios.
const GESTOR: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
const travas = (assunto: AssuntoDaConfiguracao | null): TravaDoAssunto[] =>
  ASSUNTOS_DA_CONFIGURACAO.map((a) => ({ assunto: a, travadoPor: a === assunto ? { unidadeId: 'u-gb', rotulo: '2º GB' } : null, travaPropria: false, podeTravar: false }));
const PARAMETRO: Parametro = { chave: 'CARGA_MENSAL_HORAS', rotulo: 'Carga mensal (horas)', descricao: '', tipo: 'inteiro', valor: 160, vigencia: '', normaReferencia: null, origem: 'padrao', unidadeSigla: null, historico: [] };
const EQUIPES = [{ id: 'e1', nome: 'Alfa', tipo: 'pronto', posicaoCiclo: 1, ativa: true, unidadeId: 'u-cbmpe', unidadeSigla: 'CBMPE', daCorporacao: true, herdada: true, padrao: true }];

type Caso = { tela: string; rota: string; assunto: AssuntoDaConfiguracao; botao: string | RegExp; extra?: Parameters<typeof simularApi>[0] };
const CASOS: Caso[] = [
  { tela: 'Serviços e turnos', rota: '/servicos', assunto: 'servicos', botao: 'Novo serviço' },
  { tela: 'Escalas', rota: '/escalas', assunto: 'escalas', botao: 'Nova escala' },
  { tela: 'Feriados', rota: '/feriados', assunto: 'feriados', botao: 'Novo feriado' },
  { tela: 'Cotas', rota: '/cotas', assunto: 'cotas', botao: 'Adicionar cota' },
  { tela: 'Modelos de guarnição', rota: '/configuracoes-da-escala?aba=modelos', assunto: 'guarnicoes', botao: 'Novo modelo' },
  { tela: 'Regras do processo', rota: '/configuracoes-da-escala?aba=regras', assunto: 'regras', botao: 'Mudar a partir de…', extra: { 'GET /api/unidades/u-1sb/parametros': { status: 200, corpo: [PARAMETRO] } } },
  { tela: 'Textos de ajuda', rota: '/configuracoes-da-escala?aba=ajuda', assunto: 'ajuda', botao: /^Mudar: /, extra: { 'GET /api/unidades/u-1sb/ajuda': { status: 200, corpo: [{ chave: 'grade', rotulo: 'Grade', texto: 'Texto.', origem: 'inicial', deQuem: null }] } } },
  { tela: 'Cronograma de instruções', rota: '/instrucoes/cronograma', assunto: 'cronograma', botao: 'Nova instrução', extra: { 'GET /api/unidades/u-1sb/instrucoes': { status: 200, corpo: [] } } },
  { tela: 'Equipes', rota: '/configuracoes-da-escala?aba=equipes', assunto: 'equipes', botao: 'Incluir', extra: { 'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: EQUIPES } } },
];

function abrirCom(c: Caso, trava: AssuntoDaConfiguracao | null) {
  simularApi({ '/api/eu': { status: 200, corpo: GESTOR }, 'GET /api/unidades/u-1sb/travas': { status: 200, corpo: travas(trava) }, ...c.extra });
  abrir(c.rota);
}
beforeEach(() => sessionStorage.clear());
afterEach(() => sessionStorage.clear());

describe('as telas dos assuntos da configuração com a trava de cima (6.98.2)', () => {
  it.each(CASOS)('$tela: mostra "Travado por 2º GB" e não tem o botão principal', async (c) => {
    abrirCom(c, c.assunto);
    expect(await screen.findByText('Travado por 2º GB. Só 2º GB muda este assunto.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: c.botao })).toBeNull();
  });

  it.each(CASOS)('$tela: sem a trava, o aviso não aparece e o botão principal está lá', async (c) => {
    abrirCom(c, null);
    await waitFor(() => expect(screen.getByRole('button', { name: c.botao })).toBeInTheDocument());
    expect(screen.queryByText(/Travado por/)).toBeNull();
  });

  const funcaoDoAdjunto = (trava: AssuntoDaConfiguracao) => {
    simularApi({
      '/api/eu': { status: 200, corpo: GESTOR },
      'GET /api/unidades/u-1sb/travas': { status: 200, corpo: travas(trava) },
      'GET /api/unidades/u-1sb/equipes': { status: 200, corpo: [] },
      'GET /api/unidades/u-1sb/funcoes': { status: 200, corpo: [{ id: 'f-adj', nome: 'Adjunto de dia' }] },
      'GET /api/unidades/u-1sb/funcao-do-adjunto': { status: 200, corpo: { funcaoAdjuntoId: null, propria: null, daUnidade: null } },
    });
    abrir('/configuracoes-da-escala?aba=equipes');
  };

  it('a função do adjunto de dia (6.284) fica só para leitura com a trava de Regras', async () => {
    funcaoDoAdjunto('regras');
    const campo = await screen.findByLabelText('Função do adjunto de dia');
    await waitFor(() => expect(within(campo).getAllByRole('option')).toHaveLength(2));
    expect(campo).toBeDisabled();
  });

  it('a função do adjunto de dia (6.284) não segue a trava de Equipes', async () => {
    funcaoDoAdjunto('equipes');
    const campo = await screen.findByLabelText('Função do adjunto de dia');
    await waitFor(() => expect(campo).toBeEnabled());
  });

  it('a trava de um assunto não alcança a tela de outro: com Serviços travado, as Escalas seguem com o botão', async () => {
    abrirCom(CASOS[1]!, 'servicos');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Nova escala' })).toBeInTheDocument());
    expect(screen.queryByText(/Travado por/)).toBeNull();
  });

  it('na ficha de guarnição travada, a linha do tempo das versões segue clicável (só olha) e os campos da versão ficam desabilitados', async () => {
    const versao = (vigencia: string) => ({ vigencia, viatura: 'ABT-01', tipoViatura: 'Auto Bomba', prioridade: 1, ativa: true, composicao: [{ funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 3, cnhExigida: null }] });
    simularApi({
      '/api/eu': { status: 200, corpo: GESTOR },
      'GET /api/unidades/u-1sb/travas': { status: 200, corpo: travas('guarnicoes') },
      'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
      'GET /api/unidades/u-1sb/funcoes': { status: 200, corpo: [{ id: 'f-comb', nome: 'Combatente', unidadeSigla: '1ª SB', herdada: false }] },
      'GET /api/guarnicoes/g1': { status: 200, corpo: { id: 'g1', nome: 'Auto Bomba 1', desativadaAPartirDe: null, versoes: [versao('2099-01'), versao('2026-01')], usadaEm: [] } },
    });
    abrir('/configuracoes/modelos-de-guarnicao/g1');
    const linhaDoTempo = await screen.findByRole('list', { name: 'Versões por vigência' });
    for (const b of within(linhaDoTempo).getAllByRole('button')) expect(b).toBeEnabled();
    expect(await screen.findByLabelText('Função 1')).toBeDisabled();
  });
});
