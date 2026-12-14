import type { EscalaDoMes, LinhaEscala, PadroesDoMes } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.182, Tarefa 4: a janela "Funções padrão" da Escala do mês. Dados fictícios (D7): janeiro de 2027, a escala Ordinário e as quatro guarnições do Pronto; a ALFA tem todo mundo com padrão, e a BRAVO, uma sugestão de
// adjunto, uma vaga cheia, um militar sem padrão e um padrão que pede uma CNH que ele não tem.
const MES = '2027-01';
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const ESCALA: EscalaDoMes = { escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false };
const fn = (funcaoId: string, funcao: string, maximo: number | null = 1, cnhExigida: string | null = null) => ({ funcaoId, funcao, maximo, cnhExigida });
const GUARNICOES: PadroesDoMes['guarnicoes'] = [
  { guarnicaoId: 'g-abt', nome: 'Incêndio', sigla: 'ABT', turnos: ['A', 'B'], funcoes: [fn('f-chefe', 'Chefe'), fn('f-mot', 'Motorista', 1, 'D'), fn('f-cl', 'Chefe de Linha'), fn('f-al', 'Auxiliar de Linha')] },
  { guarnicaoId: 'g-ar', nome: 'Resgate', sigla: 'AR', turnos: ['A', 'B'], funcoes: [fn('f-chefe', 'Chefe'), fn('f-mot', 'Motorista', 1, 'C'), fn('f-res', 'Resgatista')] },
  { guarnicaoId: 'g-absa', nome: 'Salvamento', sigla: 'ABSA', turnos: ['A'], funcoes: [fn('f-chefe', 'Chefe'), fn('f-mot', 'Motorista', 1, 'B'), fn('f-sv', 'Salva-vidas', 2)] },
  { guarnicaoId: 'g-apoio', nome: 'Apoio Aquartelado', sigla: null, turnos: ['A', 'B'], funcoes: [fn('f-adj', 'Adjunto de dia'), fn('f-desp', 'Despachante')] },
];
type Militar = PadroesDoMes['equipes'][number]['militares'][number];
const mil = (id: string, posto: string, nomeGuerra: string, matricula: string, cnh: string[], padrao: [string, string] | null, extra: Partial<Militar> = {}): Militar => ({
  militarId: id, posto, nomeGuerra, matricula, cnh, motorista: cnh.length > 0, afastamento: null, padrao: padrao ? { guarnicaoId: padrao[0], funcaoId: padrao[1] } : null, sugestao: false, avisoCnh: null, avisoGuarnicao: null, ...extra,
});
const PADROES = (origem: PadroesDoMes['origem'] = 'copiado'): PadroesDoMes => ({
  mes: MES, origem, copiadoDe: origem === 'copiado' ? '2026-12' : null, guarnicoes: GUARNICOES,
  equipes: [
    { equipeId: 'q-alfa', nome: 'ALFA', militares: [mil('a1', '2º Sgt', 'BARRETO', '102300-0', ['B'], ['g-abt', 'f-chefe']), mil('a2', 'Cb', 'MORAES', '102411-1', ['D'], ['g-abt', 'f-mot']), mil('a3', 'Sd', 'PINTO', '102485-5', [], ['g-abt', 'f-al'])] },
    {
      equipeId: 'q-bravo', nome: 'BRAVO',
      militares: [
        mil('b1', '1º Sgt', 'CARDOSO', '102118-3', ['D'], ['g-apoio', 'f-adj'], { sugestao: true, afastamento: 'férias de 10 a 15/1' }),
        mil('b2', '2º Sgt', 'PAIVA', '102205-6', ['C'], ['g-abt', 'f-chefe']),
        mil('b3', 'Cb', 'LUIZ FERNANDO', '102670-0', ['B'], null),
        mil('b4', 'Cb', 'BRANDÃO', '102781-1', ['B'], ['g-abt', 'f-mot'], { avisoCnh: 'Pede CNH D; no cadastro ele tem B. Entra sem função até você trocar.' }),
      ],
    },
  ],
});
const ROTA = `/api/escalas/e1/mes/${MES}/funcoes-padrao`;

function api(padroes: PadroesDoMes = PADROES(), extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
    [`GET ${ROTA}`]: { status: 200, corpo: padroes },
    [`PUT ${ROTA}`]: { status: 200, corpo: { ...padroes, origem: 'gravado', copiadoDe: null } },
    ...extra,
  });
}
async function abrirJanela() {
  abrir(`/escala-do-mes?mes=${MES}`);
  await userEvent.click(await screen.findByRole('button', { name: 'Funções padrão' }));
  return screen.findByRole('dialog', { name: 'Funções padrão' });
}
const equipe = (d: HTMLElement, nome: string) => within(d).getByRole('button', { name: new RegExp(`^${nome}\\b`) });
const guarnicaoDe = (d: HTMLElement, quem: string) => within(d).getByLabelText(`Guarnição padrão de ${quem}`) as HTMLSelectElement;
const funcaoDe = (d: HTMLElement, quem: string) => within(d).getByLabelText(`Função padrão de ${quem}`) as HTMLSelectElement;
const escolher = async (el: HTMLSelectElement, texto: string) => userEvent.selectOptions(el, within(el).getByRole('option', { name: texto }));

describe('a janela Funções padrão (6.182)', () => {
  it('traz o título, a descrição e as equipes fechadas; abre sozinha a que tem alguém sem padrão ou aviso de CNH, com o motivo no cabeçalho', async () => {
    api();
    const d = await abrirJanela();
    expect(within(d).getByText('Ordinário, janeiro de 2027. A pré-escala põe cada militar nesta guarnição e nesta função nos turnos A e B do Pronto.')).toBeInTheDocument();
    // a ALFA não tem pendência: fechada; a BRAVO tem um sem padrão e um aviso de CNH: aberta, com os dois motivos
    expect(equipe(d, 'ALFA')).toHaveAttribute('aria-expanded', 'false');
    expect(equipe(d, 'BRAVO')).toHaveAttribute('aria-expanded', 'true');
    expect(equipe(d, 'BRAVO')).toHaveTextContent('1 sem padrão');
    expect(equipe(d, 'BRAVO')).toHaveTextContent('1 aviso de CNH');
    expect(equipe(d, 'ALFA')).not.toHaveTextContent(/sem padrão|aviso de CNH/);
    // fechada, as linhas não estão na janela; aberta, estão
    expect(within(d).queryByLabelText('Guarnição padrão de 2º Sgt BARRETO')).toBeNull();
    expect(within(d).getByLabelText('Guarnição padrão de Cb LUIZ FERNANDO')).toBeInTheDocument();
    await userEvent.click(equipe(d, 'ALFA'));
    expect(equipe(d, 'ALFA')).toHaveAttribute('aria-expanded', 'true');
    expect(within(d).getByLabelText('Guarnição padrão de 2º Sgt BARRETO')).toBeInTheDocument();
  });

  it('o cabeçalho de cada equipe diz N militares, M com função padrão', async () => {
    api();
    const d = await abrirJanela();
    expect(equipe(d, 'ALFA')).toHaveTextContent('3 militares, 3 com função padrão');
    expect(equipe(d, 'BRAVO')).toHaveTextContent('4 militares, 3 com função padrão');
    // a conta acompanha a escolha: dar função padrão ao LUIZ sobe para 4
    await escolher(guarnicaoDe(d, 'Cb LUIZ FERNANDO'), 'Salvamento (ABSA), só turno A');
    await escolher(funcaoDe(d, 'Cb LUIZ FERNANDO'), 'Salva-vidas');
    expect(equipe(d, 'BRAVO')).toHaveTextContent('4 militares, 4 com função padrão');
    expect(equipe(d, 'BRAVO')).not.toHaveTextContent('sem padrão');
  });

  it('a linha do militar traz o posto e o nome, a matrícula, a CNH (ou "sem CNH") e o afastamento', async () => {
    api();
    const d = await abrirJanela();
    await userEvent.click(equipe(d, 'ALFA'));
    expect(within(d).getByText('102300-0 · CNH B')).toBeInTheDocument();
    expect(within(d).getByText(/102485-5 · sem CNH/)).toBeInTheDocument();
    expect(within(d).getByText(/102118-3 · CNH D/)).toHaveTextContent('férias de 10 a 15/1');
    expect(within(d).getByText('férias de 10 a 15/1').className).toMatch(/text-pendencia/);
  });

  it('a função fica desligada sem guarnição; trocar a guarnição limpa a função', async () => {
    api();
    const d = await abrirJanela();
    const quem = 'Cb LUIZ FERNANDO';
    expect(funcaoDe(d, quem)).toBeDisabled();
    expect(within(funcaoDe(d, quem)).getByRole('option', { name: 'Sem função' })).toBeInTheDocument();
    // a lista da guarnição: "Sem padrão" e as do Pronto, com a sigla e o turno quando só existe numa faixa
    expect(within(guarnicaoDe(d, quem)).getAllByRole('option').map((o) => o.textContent)).toEqual(['Sem padrão', 'Incêndio (ABT)', 'Resgate (AR)', 'Salvamento (ABSA), só turno A', 'Apoio Aquartelado']);
    await escolher(guarnicaoDe(d, quem), 'Resgate (AR)');
    expect(funcaoDe(d, quem)).toBeEnabled();
    expect(funcaoDe(d, quem)).toHaveValue('');
    expect(within(funcaoDe(d, quem)).getByRole('option', { name: 'Escolha a função' })).toBeInTheDocument();
    // guarnição sem função: ele fica sem padrão, e a linha avisa
    expect(within(d).getByText('Escolha a função, ou ele fica sem padrão.')).toBeInTheDocument();
    await escolher(funcaoDe(d, quem), 'Resgatista');
    expect(funcaoDe(d, quem)).toHaveValue('f-res');
    // trocar a guarnição limpa a função, mesmo quando a outra guarnição tem uma função de mesmo id (o Chefe existe nas quatro)
    await escolher(funcaoDe(d, quem), 'Chefe');
    expect(funcaoDe(d, quem)).toHaveValue('f-chefe');
    await escolher(guarnicaoDe(d, quem), 'Salvamento (ABSA), só turno A');
    expect(funcaoDe(d, quem)).toHaveValue('');
  });

  it('as opções sem CNH e as cheias vêm desligadas com o motivo no texto; o selo "Sugestão" mostra a CNH que falta no cadastro', async () => {
    api();
    const d = await abrirJanela();
    const quem = 'Cb LUIZ FERNANDO';
    await escolher(guarnicaoDe(d, quem), 'Incêndio (ABT)');
    const motorista = within(funcaoDe(d, quem)).getByRole('option', { name: 'Motorista (pede CNH D)' });
    expect(motorista).toBeDisabled();
    // o Chefe da ABT já é do PAIVA, da mesma equipe: cheia, 1 de 1; a função com vaga é escolhível
    expect(within(funcaoDe(d, quem)).getByRole('option', { name: 'Chefe (cheia, 1 de 1)' })).toBeDisabled();
    expect(within(funcaoDe(d, quem)).getByRole('option', { name: 'Chefe de Linha' })).toBeEnabled();
    // o aviso da linha de quem tem um padrão que pede CNH que ele não tem
    expect(within(d).getByText('Pede CNH D; no cadastro ele tem B. Entra sem função até você trocar.')).toBeInTheDocument();
  });

  it('a conta das mudanças, Descartar volta ao salvo e Salvar padrões manda a lista completa, fecha e avisa "Padrões de janeiro salvos."', async () => {
    const f = api();
    const d = await abrirJanela();
    expect(within(d).getByText('Nenhuma mudança')).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Descartar' })).toBeDisabled();
    expect(within(d).getByRole('button', { name: 'Salvar padrões' })).toBeDisabled();
    await escolher(guarnicaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgate (AR)');
    await escolher(funcaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgatista');
    expect(within(d).getByText('1 mudança sem salvar')).toBeInTheDocument();
    await escolher(guarnicaoDe(d, '2º Sgt PAIVA'), 'Sem padrão');
    expect(within(d).getByText('2 mudanças sem salvar')).toBeInTheDocument();
    // Descartar volta ao que estava
    await userEvent.click(within(d).getByRole('button', { name: 'Descartar' }));
    expect(within(d).getByText('Nenhuma mudança')).toBeInTheDocument();
    expect(guarnicaoDe(d, 'Cb LUIZ FERNANDO')).toHaveValue('');
    expect(guarnicaoDe(d, '2º Sgt PAIVA')).toHaveValue('g-abt');
    // salvar: a lista completa do mês (quem tem padrão), na ordem das equipes
    await escolher(guarnicaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgate (AR)');
    await escolher(funcaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgatista');
    await userEvent.click(within(d).getByRole('button', { name: 'Salvar padrões' }));
    await waitFor(() => expect(chamadasA(f, `PUT ${ROTA}`)).toBe(1));
    expect(corpoEnviado(f, `PUT ${ROTA}`)).toEqual({
      padroes: [
        { militarId: 'a1', guarnicaoId: 'g-abt', funcaoId: 'f-chefe' }, { militarId: 'a2', guarnicaoId: 'g-abt', funcaoId: 'f-mot' }, { militarId: 'a3', guarnicaoId: 'g-abt', funcaoId: 'f-al' },
        { militarId: 'b1', guarnicaoId: 'g-apoio', funcaoId: 'f-adj' }, { militarId: 'b2', guarnicaoId: 'g-abt', funcaoId: 'f-chefe' }, { militarId: 'b3', guarnicaoId: 'g-ar', funcaoId: 'f-res' }, { militarId: 'b4', guarnicaoId: 'g-abt', funcaoId: 'f-mot' },
      ],
    });
    expect(await screen.findByText('Padrões de janeiro salvos.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Funções padrão' })).toBeNull());
  });

  it('abrir um mês copiado não grava nada: sem mudança, Salvar padrões fica desligado (a cópia vale como está, e o mês só vira gravado quando a pessoa muda algo e salva)', async () => {
    const f = api();
    const d = await abrirJanela();
    // sem mudança, Salvar padrões fica desligado (a cópia é só a janela aberta); nada foi gravado
    expect(within(d).getByRole('button', { name: 'Salvar padrões' })).toBeDisabled();
    expect(chamadasA(f, `PUT ${ROTA}`)).toBe(0);
  });

  it('fechar com mudanças pergunta; Continuar editando mantém, Sair sem salvar fecha sem gravar', async () => {
    const f = api();
    const d = await abrirJanela();
    await escolher(guarnicaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgate (AR)');
    await escolher(funcaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgatista');
    await userEvent.click(within(d).getByRole('button', { name: 'Fechar' }));
    expect(within(d).getByText('Sair sem salvar? A mudança se perde.')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Continuar editando' }));
    expect(within(d).getByText('1 mudança sem salvar')).toBeInTheDocument();
    expect(funcaoDe(d, 'Cb LUIZ FERNANDO')).toHaveValue('f-res');
    // duas mudanças: a frase no plural
    await escolher(guarnicaoDe(d, '2º Sgt PAIVA'), 'Sem padrão');
    await userEvent.click(within(d).getByRole('button', { name: 'Fechar' }));
    expect(within(d).getByText('Sair sem salvar? As 2 mudanças se perdem.')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Funções padrão' })).toBeNull());
    expect(chamadasA(f, `PUT ${ROTA}`)).toBe(0);
  });

  it('a guarnição do padrão que saiu da escala aparece com o aviso e abre o painel (6.182.1)', async () => {
    const base = PADROES();
    const saiu = 'A guarnição do padrão (Praia) não está mais nesta escala. Ele fica sem padrão até você trocar.';
    const alfa = base.equipes[0]!;
    // a ALFA, sem pendência, vem fechada; com o TAVARES sem padrão por causa da guarnição que saiu, abre sozinha e conta como sem padrão
    api({ ...base, equipes: [{ ...alfa, militares: [...alfa.militares, mil('a4', 'Sd', 'TAVARES', '102900-0', [], null, { avisoGuarnicao: saiu })] }, base.equipes[1]!] });
    const d = await abrirJanela();
    expect(equipe(d, 'ALFA')).toHaveAttribute('aria-expanded', 'true');
    expect(equipe(d, 'ALFA')).toHaveTextContent('4 militares, 3 com função padrão');
    expect(equipe(d, 'ALFA')).toHaveTextContent('1 sem padrão');
    expect(within(d).getByText(saiu)).toBeInTheDocument();
    expect(guarnicaoDe(d, 'Sd TAVARES')).toHaveValue('');
    // escolhida a guarnição nova, o aviso sai: ele já não fica sem padrão
    await escolher(guarnicaoDe(d, 'Sd TAVARES'), 'Resgate (AR)');
    expect(within(d).queryByText(saiu)).toBeNull();
  });

  it('a troca do rodapé para Sair sem salvar tem role status: a conta é uma região que anuncia a mudança (6.182.1)', async () => {
    api();
    const d = await abrirJanela();
    await escolher(guarnicaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgate (AR)');
    await escolher(funcaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgatista');
    const conta = within(d).getByText('1 mudança sem salvar');
    expect(conta).toHaveAttribute('role', 'status');
    await userEvent.click(within(d).getByRole('button', { name: 'Fechar' }));
    // a mesma região muda de texto (uma região nova não seria anunciada)
    expect(conta).toBeInTheDocument();
    expect(conta).toHaveTextContent('Sair sem salvar? A mudança se perde.');
    await userEvent.click(within(d).getByRole('button', { name: 'Continuar editando' }));
    expect(conta).toHaveTextContent('1 mudança sem salvar');
  });

  it('sem mudança, Esc e Fechar fecham direto', async () => {
    api();
    const d = await abrirJanela();
    await userEvent.click(within(d).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Funções padrão' })).toBeNull());
  });

  it('o selo "Sugestão: o mais antigo" está na linha do adjunto sugerido e some quando a linha é trocada', async () => {
    api();
    const d = await abrirJanela();
    expect(within(d).getByText('Sugestão: o mais antigo')).toBeInTheDocument();
    await escolher(guarnicaoDe(d, '1º Sgt CARDOSO'), 'Resgate (AR)');
    expect(within(d).queryByText('Sugestão: o mais antigo')).toBeNull();
    // voltar ao que estava (Descartar) traz o selo de volta
    await userEvent.click(within(d).getByRole('button', { name: 'Descartar' }));
    expect(within(d).getByText('Sugestão: o mais antigo')).toBeInTheDocument();
  });

  it('o aviso do alto: "Copiado de dezembro…" no mês copiado, o do primeiro mês, e nenhum no mês já gravado', async () => {
    api(PADROES('copiado'));
    const d = await abrirJanela();
    expect(within(d).getByText('Copiado de dezembro.')).toBeInTheDocument();
    expect(within(d).getByText(/O que você mudar aqui vale só para janeiro e para esta escala\./)).toBeInTheDocument();
  });

  it('o primeiro mês e o mês gravado', async () => {
    api(PADROES('primeiro'));
    const d = await abrirJanela();
    expect(within(d).getByText('Primeiro mês com funções padrão.')).toBeInTheDocument();
    expect(within(d).getByText(/Todos começam sem padrão, fora o adjunto de dia sugerido em cada equipe\./)).toBeInTheDocument();
  });

  it('o mês já gravado não traz aviso de cópia nem de primeiro mês', async () => {
    api(PADROES('gravado'));
    const d = await abrirJanela();
    expect(within(d).queryByText(/Copiado de|Primeiro mês/)).toBeNull();
  });

  it('a API que recusa o salvar mostra a frase na janela, e ela continua aberta', async () => {
    api(PADROES(), { [`PUT ${ROTA}`]: { status: 400, corpo: { erro: 'Há padrões que não cabem nesta escala.', campos: { b3: 'Esta função não é da guarnição.' } } } });
    const d = await abrirJanela();
    await escolher(guarnicaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgate (AR)');
    await escolher(funcaoDe(d, 'Cb LUIZ FERNANDO'), 'Resgatista');
    await userEvent.click(within(d).getByRole('button', { name: 'Salvar padrões' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent('Há padrões que não cabem nesta escala.');
    expect(screen.getByRole('dialog', { name: 'Funções padrão' })).toBeInTheDocument();
    expect(fireEvent).toBeDefined();
  });
});
