import type { Escala, EscalaDoMes, FichaGuarnicao, LinhaEscala, LinhaGuarnicao, OrdemDeEscalacao, Servico } from 'contratos';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { gravarOrdemDeEscalacao } from '@/api/ordem-de-escalacao';
import { mesAtual } from '@/lib/meses';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.98.5, Tarefa 4: o que vem de uma unidade de cima aparece marcado e a ficha abre só para leitura. Dados fictícios.
const MES = mesAtual();
const AVISO = 'Cadastrado em GB. Só quem cuida de GB muda.';
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };

const servico = (s: Partial<Servico> = {}): Servico => ({
  id: 's9', nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B', tiraDoExpediente: false, semEscala: false, consideraVoluntariado: false, ativo: true, fixo: false,
  turnos: [{ id: 't0', letra: 'A', inicio: '08:00', fim: '20:00', duracaoMinutos: 720, turnosPadrao: [{ dia: 0, turno: 'A' }] }], ...s,
});
const linhaEscala = (e: Partial<LinhaEscala> = {}): LinhaEscala => ({ id: 'e9', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala', ...e });
const escala = (e: Partial<Escala> = {}): Escala => ({
  id: 'e9', nome: 'Ordinário', titulo: 'ESCALA ORDINÁRIO', militaresDoc: 'todos', diasDoc: 'todos', resumoPorMilitar: true, servicoNoPdf: true, assinante: null, assinanteFuncao: null, ativa: true, montaBlocosVoluntariado: true, distribuicao: 'pre_escala',
  servicos: [{ id: 's9', nome: 'Pronto', cor: '#2F8F5B', ativo: true }], faixas: [{ inicio: '08:00', fim: '20:00', letras: ['A'], servicos: ['Pronto'] }], comLetra: true, vinculos: [], ...e,
});
const linhaGuarnicao = (g: Partial<LinhaGuarnicao> = {}): LinhaGuarnicao => ({ id: 'g9', nome: 'Auto Bomba', viatura: null, prioridade: 1, ativa: true, minimo: 2, maximo: 4, aPartirDe: null, ...g });
const FICHA_GUARNICAO: FichaGuarnicao = {
  id: 'g9', nome: 'Auto Bomba', desativadaAPartirDe: null, herdadoDe: 'GB', usadaEm: [],
  versoes: [{ vigencia: '2026-01', viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [] }],
};

function api(extra: Parameters<typeof simularApi>[0] = {}, eu = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/funcoes': { status: 200, corpo: [] },
    ...extra,
  });
}
const urls = (f: ReturnType<typeof simularApi>) => f.mock.calls.map((c) => String(c[0]));
const itemDe = async (nome: string) => (await screen.findByText(nome)).closest('li')!;
const ficha = () => document.querySelector<HTMLElement>('[data-ficha]')!;

describe('serviços que descem (6.98.5)', () => {
  it('a linha herdada mostra "de GB"; a própria, não', async () => {
    api({ 'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [servico({ herdadoDe: 'GB' }), servico({ id: 's1', nome: 'Bioma', herdadoDe: null })] } });
    abrir('/servicos');
    expect(within(await itemDe('Pronto')).getByText('de GB')).toBeInTheDocument();
    expect(within(await itemDe('Pronto')).getByText('cadastrado em GB; só a unidade dona muda')).toBeInTheDocument();
    expect(within(await itemDe('Bioma')).queryByText(/^de /)).toBeNull();
  });

  it('a ficha herdada pede pela unidade de trabalho, avisa quem muda e não deixa mudar', async () => {
    const f = api({ 'GET /api/servicos/s9': { status: 200, corpo: servico({ herdadoDe: 'GB' }) } });
    abrir('/servicos/s9');
    expect(await screen.findByText(AVISO)).toBeInTheDocument();
    expect(urls(f).some((u) => u.includes('/api/servicos/s9?unidade=u-1sb'))).toBe(true);
    expect(screen.getByLabelText('Nome')).toBeDisabled();
    expect(screen.getByLabelText('Início do turno A')).toBeDisabled();
    expect(within(ficha()).queryByRole('button', { name: 'Desativar' })).toBeNull();
    expect(within(ficha()).queryByRole('button', { name: 'Incluir turno' })).toBeNull();
    expect(within(ficha()).queryByRole('button', { name: 'Remover turno A' })).toBeNull();
  });

  it('a ficha própria não tem o aviso e deixa mudar', async () => {
    api({ 'GET /api/servicos/s9': { status: 200, corpo: servico({ herdadoDe: null }) } });
    abrir('/servicos/s9');
    expect(await screen.findByLabelText('Nome')).toBeEnabled();
    expect(screen.queryByText(/Só quem cuida de/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Desativar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Incluir turno' })).toBeInTheDocument();
  });
});

describe('escalas que descem (6.98.5)', () => {
  it('a linha herdada mostra "de GB"', async () => {
    api({ 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [linhaEscala({ herdadoDe: 'GB' })] } });
    abrir('/escalas');
    expect(within(await itemDe('Ordinário')).getByText('de GB')).toBeInTheDocument();
  });

  it('a ficha herdada abre só para leitura, sem criar, desativar ou salvar a composição', async () => {
    const f = api({ 'GET /api/escalas/e9': { status: 200, corpo: escala({ herdadoDe: 'GB' }) } });
    abrir('/escalas/e9');
    expect(await screen.findByText(AVISO)).toBeInTheDocument();
    expect(urls(f).some((u) => u.includes('/api/escalas/e9?unidade=u-1sb'))).toBe(true);
    expect(screen.getByLabelText('Título no documento')).toBeDisabled();
    expect(within(ficha()).queryByRole('button', { name: 'Desativar' })).toBeNull();
    expect(within(ficha()).queryByRole('button', { name: 'Salvar serviços' })).toBeNull();
    expect(within(ficha()).queryByRole('button', { name: /^Salvar a partir de/ })).toBeNull();
    expect(screen.queryByLabelText('Incluir serviço')).toBeNull();
    expect(screen.getByRole('link', { name: 'Ordem de escalação' })).toBeInTheDocument();
  });

  it('a ficha própria não tem o aviso', async () => {
    api({ 'GET /api/escalas/e9': { status: 200, corpo: escala() } });
    abrir('/escalas/e9');
    expect(await screen.findByLabelText('Título no documento')).toBeEnabled();
    expect(screen.queryByText(/Só quem cuida de/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Desativar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar serviços' })).toBeInTheDocument();
  });

  it('nos blocos do voluntariado, a escala herdada aparece marcada, com o gestor da unidade podendo mudar só para ela (6.236)', async () => {
    api({ 'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [linhaEscala({ herdadoDe: 'GB', blocosDe: 'GB' }), linhaEscala({ id: 'e2', nome: 'Própria' })] } }, GESTOR);
    abrir('/configuracoes-da-escala');
    await userEvent.click(await screen.findByRole('tab', { name: 'Voluntariado' }));
    const herdada = await screen.findByRole('checkbox', { name: 'Ordinário: entra nos blocos do voluntariado' });
    expect(herdada).toBeEnabled();
    expect(within(herdada.closest('li')!).getByText('de GB')).toBeInTheDocument();
    expect(within(herdada.closest('li')!).getByText('Segue o GB')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Própria: entra nos blocos do voluntariado' })).toBeEnabled();
  });

  it('a ordem de escalação da escala herdada é só leitura, sem "Salvar"', async () => {
    const ordem: OrdemDeEscalacao = { escalaId: 'e9', mes: MES, vigencia: MES, vagas: [{ guarnicaoId: 'g9', guarnicao: 'ABT', funcaoId: 'f1', funcao: 'Chefe', vaga: 1, obrigatoria: true, posicao: 1 }] };
    api({ 'GET /api/escalas/e9': { status: 200, corpo: escala({ herdadoDe: 'GB' }) }, [`GET /api/escalas/e9/ordem/${MES}`]: { status: 200, corpo: ordem } });
    abrir('/escalas/e9/ordem');
    expect(await screen.findByText(AVISO)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Chefe ABT, vaga 1, posição 1' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Salvar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Subir/ })).toBeNull();
  });

  it('gravar a ordem refaz a mesma ordem guardada para outra unidade', async () => {
    const nova: OrdemDeEscalacao = { escalaId: 'e9', mes: MES, vigencia: MES, vagas: [] };
    simularApi({ [`PUT /api/escalas/e9/ordem/${MES}`]: { status: 200, corpo: nova } });
    const queryClient = new QueryClient();
    queryClient.setQueryData(['ordem-de-escalacao', 'e9', 'u-gb', MES], nova);
    await gravarOrdemDeEscalacao(queryClient, 'e9', 'u-1sb', MES, []);
    expect(queryClient.getQueryState(['ordem-de-escalacao', 'e9', 'u-gb', MES])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['ordem-de-escalacao', 'e9', 'u-1sb', MES])?.isInvalidated).toBe(false);
  });
});

describe('guarnições que descem (6.98.5)', () => {
  it('a linha herdada mostra "de GB"', async () => {
    api({ 'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [linhaGuarnicao({ herdadoDe: 'GB' })] } });
    abrir('/configuracoes?aba=modelos');
    expect(within(await itemDe('Auto Bomba')).getByText('de GB')).toBeInTheDocument();
  });

  it('o modelo herdado abre só para leitura', async () => {
    const f = api({ 'GET /api/guarnicoes/g9': { status: 200, corpo: FICHA_GUARNICAO } });
    abrir('/configuracoes/modelos-de-guarnicao/g9');
    expect(await screen.findByText(AVISO)).toBeInTheDocument();
    expect(urls(f).some((u) => u.includes('/api/guarnicoes/g9?unidade=u-1sb'))).toBe(true);
    expect(screen.getByLabelText('Nome')).toBeDisabled();
    expect(screen.getByLabelText('Sigla da viatura')).toBeDisabled();
    expect(within(ficha()).queryByRole('button', { name: /^Desativar/ })).toBeNull();
    expect(within(ficha()).queryByRole('button', { name: /^Salvar a partir de/ })).toBeNull();
    expect(screen.queryByLabelText('A partir de')).toBeNull();
  });
});

describe('a escala do mês com escalas herdadas (6.98.5)', () => {
  const doMes = (id: string): EscalaDoMes => ({
    escalaId: id, unidadeId: 'u-1sb', nome: id, mes: MES, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 },
    estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
  });
  const rotas = (lista: LinhaEscala[]) => ({
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: lista },
    ...Object.fromEntries(lista.map((e) => [`GET /api/escalas/${e.id}/mes/${MES}`, { status: 200, corpo: doMes(e.id) }])),
  });

  it('entre as escalas com Pronto, a própria vem antes da herdada', async () => {
    const f = api(rotas([linhaEscala({ id: 'e-gb', nome: 'Do GB', herdadoDe: 'GB' }), linhaEscala({ id: 'e-sb', nome: 'Da SB' })]));
    abrir(`/escala-do-mes?mes=${MES}`);
    await waitFor(() => expect(urls(f).some((u) => u.includes('/api/escalas/e-sb/mes/'))).toBe(true));
    expect(urls(f).some((u) => u.includes('/api/escalas/e-gb/mes/'))).toBe(false);
  });

  it('?escala= que não está na lista é ignorado e abre a escala padrão', async () => {
    const f = api(rotas([linhaEscala({ id: 'e-sb', nome: 'Da SB' })]));
    abrir(`/escala-do-mes?mes=${MES}&escala=de-outro-ramo`);
    await waitFor(() => expect(urls(f).some((u) => u.includes('/api/escalas/e-sb/mes/'))).toBe(true));
    expect(urls(f).some((u) => u.includes('/api/escalas/de-outro-ramo/'))).toBe(false);
  });
});
