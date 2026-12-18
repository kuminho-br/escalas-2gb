import type { EscalaDoMes, LinhaEscala } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.174, Tarefa 3: o "Escolher militar" com os grupos Da unidade, Externos, Acumulando e Em choque, e a chave "Marcaram o voluntariado neste horário", que vale para os quatro. Dados fictícios:
// uma escala de um dia, uma vaga de Combatente na ABT.
const MES = mesAtual();
const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['JES'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];
const ESCALA: EscalaDoMes = {
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES,
  dias: [{
    data: `${MES}-02`, diaDaSemana: 3, feriado: null, obrigatoriasVazias: 1, metasAbaixo: [],
    faixas: [{
      inicio: '08:00', fim: '20:00', noturna: false, turnos: [{ turnoId: 't-jes', servicoId: 's2', servico: 'JES', cor: '#6E56A8', letra: 'A' }],
      guarnicoes: [{ guarnicaoId: 'g-abt', nome: 'ABT', viatura: null, prioridade: 1, completa: false, faltam: ['Falta 1 Combatente'], funcoes: [{ funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 1, cnhExigida: null, ocupantes: [] }] }],
      semPosto: [], removidos: [],
    }],
  }],
  resumo: { preenchidas: 0, obrigatorias: 1, obrigatoriasVazias: 1 },
  estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
};
const servicos = [{ servicoId: 's2', turnoId: 't-jes', nome: 'JES' }];
const pessoa = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, equipe: 'Alfa', jornada: 'pronto', servicos, ...extra });
const choque = { tipo: 'expediente', data: `${MES}-02`, podeResolver: false };
const emChoque = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ ...pessoa(id, nome, n, extra), servicos: [{ servicoId: 's2', turnoId: 't-jes', nome: 'JES', choque }] });
const acumulando = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ alocacaoId: `a-${id}`, militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, vaga: 'Chefe de ABT', ...extra });

// quem marcou o horário (sem o campo) e quem não marcou (`voluntario: false`), em cada grupo; o externo leva `externo: true`
const COM_CHAVE = {
  consideraVoluntariado: true,
  aptos: [
    pessoa('zulu', 'ZULU', 2),
    pessoa('dantas', 'DANTAS', 3, { voluntario: false }),
    pessoa('exte', 'EXTE', 4, { externo: true }),
    pessoa('extsem', 'EXTSEM', 5, { externo: true, voluntario: false }),
  ],
  acumular: [acumulando('marcou', 'AMARELO', 6), acumulando('naomarcou', 'ROXO', 7, { voluntario: false })],
  emChoque: [emChoque('bravo', 'BRAVO', 8), emChoque('choqsem', 'CHOQSEM', 9, { voluntario: false })],
  fora: [],
};
const SEM_CHAVE = {
  aptos: [pessoa('zulu', 'ZULU', 2), pessoa('exte', 'EXTE', 4, { externo: true })],
  acumular: [acumulando('marcou', 'AMARELO', 6)],
  emChoque: [emChoque('bravo', 'BRAVO', 8)],
  fora: [],
};
const CHAVE = 'Marcaram o voluntariado neste horário';
const LINHA_DA_CHAVE = 'Quem não marcou o voluntariado neste horário. Dá para escalar mesmo assim, combinando com o militar.';

async function abrirVaga(candidatos: object, extra: Parameters<typeof simularApi>[0] = {}) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
    [`GET /api/escalas/e1/mes/${MES}/candidatos`]: { status: 200, corpo: candidatos },
    ...extra,
  });
  abrir('/escala-do-mes');
  await userEvent.click(await screen.findByRole('button', { name: 'Escolher militar para Combatente de ABT' }));
  return { f, dialogo: await screen.findByRole('dialog', { name: 'Escolher militar' }) };
}
const GRUPOS = ['Da unidade', 'Externos', 'Acumulando', 'Em choque'];
// 6.260 (item 230): os grupos são abas; cada aba se chama "{título} ({quantos})". `grupo` leva à aba (o mouse apertado, como o Radix ouve) e devolve o painel dela, que é o único montado
const cabecalho = (dialogo: HTMLElement, titulo: string) => within(dialogo).getByRole('tab', { name: new RegExp(`^${titulo} \\(\\d+\\)$`) });
const grupo = (dialogo: HTMLElement, nome: string) => {
  fireEvent.mouseDown(cabecalho(dialogo, nome), { button: 0 });
  return within(within(dialogo).getByRole('tabpanel'));
};
const contagens = (dialogo: HTMLElement) => GRUPOS.map((g) => cabecalho(dialogo, g).getAttribute('aria-label'));
const todos = (um: number) => GRUPOS.map((g) => `${g} (${um})`);
const nomes = (dialogo: HTMLElement) => within(dialogo).queryAllByRole('listitem').map((li) => li.textContent);
const aparece = (dialogo: HTMLElement, onde: string, nome: RegExp) => grupo(dialogo, onde).queryByText(nome) !== null;

describe('o "Escolher militar" com os quatro grupos (6.174)', () => {
  it('os grupos são abas: Da unidade, Externos, Acumulando e Em choque, cada uma com a contagem; abre na primeira com alguém; não há o grupo "Sem voluntariado" (6.260, item 230)', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    expect(within(dialogo).getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(todos(1));
    expect(within(dialogo).queryByRole('region', { name: 'Sem voluntariado' })).toBeNull();
    // com a chave marcada (o padrão), a contagem é só de quem marcou; abre na primeira aba com alguém (a da unidade)
    expect(cabecalho(dialogo, 'Da unidade')).toHaveAttribute('aria-selected', 'true');
    expect(contagens(dialogo)).toEqual(todos(1));
    // só a aba aberta mostra a lista; trocar de aba mostra a outra
    expect(within(dialogo).queryByRole('button', { name: /EXTE/ })).toBeNull();
    await userEvent.click(cabecalho(dialogo, 'Externos'));
    expect(cabecalho(dialogo, 'Externos')).toHaveAttribute('aria-selected', 'true');
    expect(within(dialogo).getByRole('button', { name: /EXTE/ })).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: /ZULU/ })).toBeNull();
  });

  it('abre na primeira aba que tem alguém, e filtrar até zerar a aba aberta não a troca', async () => {
    const { dialogo } = await abrirVaga({ ...SEM_CHAVE, aptos: [pessoa('exte', 'EXTE', 4, { externo: true })] });
    await within(dialogo).findByRole('button', { name: /EXTE/ });
    expect(cabecalho(dialogo, 'Externos')).toHaveAttribute('aria-selected', 'true');
    expect(cabecalho(dialogo, 'Da unidade')).toHaveAttribute('aria-selected', 'false');
    await userEvent.type(within(dialogo).getByLabelText('Buscar por nome ou matrícula'), 'zzz');
    expect(cabecalho(dialogo, 'Externos')).toHaveAttribute('aria-selected', 'true');
    expect(within(dialogo).getByText('Ninguém com esse nome nesta aba.')).toBeInTheDocument();
    expect(contagens(dialogo)).toEqual(todos(0));
  });

  it('o rodapé "Ficaram de fora" fica fora das abas, embaixo, em qualquer aba', async () => {
    const { dialogo } = await abrirVaga({ ...SEM_CHAVE, fora: [{ motivo: 'afastado', quantidade: 2 }] });
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    const rodape = within(dialogo).getByText(/^Ficaram de fora 2:/);
    expect(rodape.closest('[role="tabpanel"]')).toBeNull();
    await userEvent.click(cabecalho(dialogo, 'Em choque'));
    expect(within(dialogo).getByText(/^Ficaram de fora 2:/)).toBeInTheDocument();
  });

  it('com consideraVoluntariado, a chave abre marcada e só aparecem os que marcaram o horário, nos quatro grupos', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    const chave = await within(dialogo).findByRole('checkbox', { name: CHAVE });
    expect(chave).toBeChecked();
    expect(within(dialogo).queryByText(LINHA_DA_CHAVE)).toBeNull();
    expect(within(dialogo).getByRole('button', { name: /ZULU/ })).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: /DANTAS/ })).toBeNull();
    expect(grupo(dialogo, 'Externos').getByRole('button', { name: /EXTE(?!SEM)/ })).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: /EXTSEM/ })).toBeNull();
    expect(grupo(dialogo, 'Acumulando').getByRole('button', { name: /AMARELO/ })).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: /ROXO/ })).toBeNull();
    expect(aparece(dialogo, 'Em choque', /^BRAVO$/)).toBe(true);
    expect(aparece(dialogo, 'Em choque', /^CHOQSEM$/)).toBe(false);
  });

  it('desmarcada, a chave mostra a linha de explicação e só os que não marcaram, nos quatro grupos, com "Escolher" (nome acessível "Escalar mesmo assim") e "Acumular mesmo assim"', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
    expect(within(dialogo).getByRole('checkbox', { name: CHAVE })).not.toBeChecked();
    expect(within(dialogo).getByText(LINHA_DA_CHAVE)).toBeInTheDocument();
    // a contagem acompanha a chave
    expect(contagens(dialogo)).toEqual(todos(1));
    const dantas = within(dialogo).getByRole('button', { name: /DANTAS/ });
    // 6.253: o cartão mostra "Escolher"; o nome acessível segue "Escalar mesmo assim"
    expect(dantas.querySelector('[aria-hidden]')).toHaveTextContent('Escolher');
    expect(dantas).toHaveAccessibleName(/^Escalar mesmo assim:\s*SD\s*DANTAS/);
    expect(within(dialogo).queryByRole('button', { name: /ZULU/ })).toBeNull();
    expect(grupo(dialogo, 'Externos').getByRole('button', { name: /EXTSEM/ })).toHaveTextContent('Escolher');
    expect(within(dialogo).queryByRole('button', { name: /EXTE(?!SEM)/ })).toBeNull();
    expect(grupo(dialogo, 'Acumulando').getByRole('button', { name: /ROXO/ })).toHaveTextContent('Acumular mesmo assim');
    expect(within(dialogo).queryByRole('button', { name: /AMARELO/ })).toBeNull();
    expect(aparece(dialogo, 'Em choque', /^CHOQSEM$/)).toBe(true);
    expect(aparece(dialogo, 'Em choque', /^BRAVO$/)).toBe(false);
  });

  it('com a chave marcada os botões dizem Escolher e Acumular, como antes', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    expect(within(await within(dialogo).findByRole('button', { name: /ZULU/ })).getByText('Escolher')).toBeInTheDocument();
    expect(grupo(dialogo, 'Acumulando').getByRole('button', { name: /AMARELO/ })).toHaveTextContent(/Acumular$/);
  });

  it('sem consideraVoluntariado (o serviço da vaga não considera), a chave não aparece e todos aparecem', async () => {
    const { dialogo } = await abrirVaga(SEM_CHAVE);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    expect(within(dialogo).queryByRole('checkbox', { name: CHAVE })).toBeNull();
    expect(within(dialogo).queryByText(LINHA_DA_CHAVE)).toBeNull();
    expect(contagens(dialogo)).toEqual(todos(1));
    expect(grupo(dialogo, 'Acumulando').getByRole('button', { name: /AMARELO/ })).toHaveTextContent(/Acumular$/);
    expect(aparece(dialogo, 'Em choque', /^BRAVO$/)).toBe(true);
  });

  it('o externo vai para Externos, e não para Da unidade', async () => {
    const { dialogo } = await abrirVaga(SEM_CHAVE);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    expect(grupo(dialogo, 'Da unidade').queryByRole('button', { name: /EXTE/ })).toBeNull();
    expect(grupo(dialogo, 'Externos').getByRole('button', { name: /EXTE/ })).toBeInTheDocument();
    expect(grupo(dialogo, 'Externos').queryByRole('button', { name: /ZULU/ })).toBeNull();
  });

  it('a aba sem ninguém não some: diz "Ninguém nesta aba."', async () => {
    const { dialogo } = await abrirVaga({ ...SEM_CHAVE, aptos: [pessoa('zulu', 'ZULU', 2)] });
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    expect(cabecalho(dialogo, 'Externos').getAttribute('aria-label')).toBe('Externos (0)');
    expect(grupo(dialogo, 'Externos').getByText('Ninguém nesta aba.')).toBeInTheDocument();
  });

  it('a busca vale para todos os grupos e respeita a chave', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    await userEvent.type(within(dialogo).getByLabelText('Buscar por nome ou matrícula'), 'dantas');
    // com a chave marcada, DANTAS (que não marcou) não aparece nem na busca; nenhum grupo tem ninguém com esse nome
    expect(within(dialogo).getByText('Ninguém com esse nome nesta aba.')).toBeInTheDocument();
    expect(contagens(dialogo)).toEqual(todos(0));
    // desmarcada, a busca acha o DANTAS, e só ele
    await userEvent.click(within(dialogo).getByRole('checkbox', { name: CHAVE }));
    expect(within(dialogo).getByRole('button', { name: /DANTAS/ })).toBeInTheDocument();
    expect(contagens(dialogo)).toEqual(['Da unidade (1)', 'Externos (0)', 'Acumulando (0)', 'Em choque (0)']);
    expect(nomes(dialogo).length).toBeGreaterThan(0);
  });

  it('a busca acha sem acento', async () => {
    const { dialogo } = await abrirVaga({ ...SEM_CHAVE, aptos: [pessoa('jose', 'JOSÉ', 1), pessoa('zulu', 'ZULU', 2)] });
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    await userEvent.type(within(dialogo).getByLabelText('Buscar por nome ou matrícula'), 'jose');
    expect(within(dialogo).getByRole('button', { name: /JOSÉ/ })).toBeInTheDocument();
    expect(within(dialogo).queryByRole('button', { name: /ZULU/ })).toBeNull();
  });

  it('a busca acha a matrícula com e sem o hífen (6.194)', async () => {
    const { dialogo } = await abrirVaga(SEM_CHAVE);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    const busca = within(dialogo).getByLabelText('Buscar por nome ou matrícula');
    for (const digitado of ['1000088', '100008-8']) {
      await userEvent.clear(busca);
      await userEvent.type(busca, digitado);
      expect(contagens(dialogo)).toEqual(['Da unidade (0)', 'Externos (0)', 'Acumulando (0)', 'Em choque (1)']);
      expect(aparece(dialogo, 'Em choque', /^BRAVO$/)).toBe(true);
    }
  });

  it('escolher quem não marcou, com a chave desmarcada, manda a mesma alocação dos aptos (a API deixa passar só o voluntariado)', async () => {
    const { f, dialogo } = await abrirVaga(COM_CHAVE, { 'POST /api/escalas/e1/alocacoes': { status: 201, corpo: ESCALA } });
    await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
    await userEvent.click(within(dialogo).getByRole('button', { name: /DANTAS/ }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e1/alocacoes')).toEqual({ militarId: 'm-dantas', data: `${MES}-02`, turnoId: 't-jes', guarnicaoId: 'g-abt', funcaoId: 'f-comb' }));
  });

  it('"Acumular mesmo assim" acumula quem já está na faixa e não marcou o horário', async () => {
    const { f, dialogo } = await abrirVaga(COM_CHAVE, { 'POST /api/alocacoes/a-naomarcou/acumulos': { status: 201, corpo: ESCALA } });
    await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
    await userEvent.click(grupo(dialogo, 'Acumulando').getByRole('button', { name: /ROXO/ }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/alocacoes/a-naomarcou/acumulos')).toEqual({ guarnicaoId: 'g-abt', funcaoId: 'f-comb' }));
  });

  it('o rodapé "Ficaram de fora" segue como antes, e não conta mais quem só não marcou o horário', async () => {
    const { dialogo } = await abrirVaga({ ...COM_CHAVE, fora: [{ motivo: 'Afastado', quantidade: 2 }] });
    expect(await within(dialogo).findByText('Ficaram de fora 2: 2 afastados')).toBeInTheDocument();
  });

  // 6.221: o militar do Pronto livre na faixa que só não marcou o horário do JES aparece com a chave desmarcada, com o JES e o Pronto
  describe('o militar do Pronto livre e o JES com a chave desmarcada (6.221)', () => {
    const pronto = { servicoId: 's-pronto', turnoId: 't-pronto', nome: 'Pronto' };
    const jes = { servicoId: 's2', turnoId: 't-jes', nome: 'JES' };
    // o Pronto é livre na faixa (e não tem como marcar voluntariado); o JES só falta o horário marcado
    const LISTA_MISTA = {
      consideraVoluntariado: true,
      aptos: [
        { ...pessoa('pr', 'PRONTINHO', 2), servicos: [pronto], servicosSemVoluntariado: [jes] },
        pessoa('marc', 'MARCOU', 3),
        pessoa('dantas', 'DANTAS', 4, { voluntario: false }),
        // quem não é voluntário JES: só o Pronto, sem o campo (não ganha o JES)
        { ...pessoa('nj', 'NAOJES', 5), servicos: [pronto] },
        { ...pessoa('ext', 'EXTPRONTO', 6, { externo: true }), servicos: [pronto], servicosSemVoluntariado: [jes] },
      ],
      acumular: [], emChoque: [], fora: [],
    };

    it('com a chave marcada (o padrão), o militar do Pronto vem só com o Pronto, e quem só falta o horário não aparece', async () => {
      const { dialogo } = await abrirVaga({ ...LISTA_MISTA, aptos: [LISTA_MISTA.aptos[0]!, LISTA_MISTA.aptos[1]!, LISTA_MISTA.aptos[2]!] });
      const linha = await within(dialogo).findByRole('button', { name: /PRONTINHO/ });
      expect(within(linha).getByText('Escolher')).toBeInTheDocument();
      // só o Pronto: sem seletor de serviço e sem o JES
      expect(within(dialogo).queryByRole('combobox', { name: 'Serviço de PRONTINHO' })).toBeNull();
      // 6.243 (item 217): o serviço dele fica fixo na placa (a faixa tem o Pronto e o JES), e é só o Pronto: o JES não é dele
      expect(within(dialogo).getByLabelText('Serviço de PRONTINHO: Pronto')).toBeInTheDocument();
      expect(within(dialogo).queryByLabelText('Serviço de PRONTINHO: JES')).toBeNull();
      expect(within(dialogo).queryByRole('button', { name: /DANTAS/ })).toBeNull();
    });

    it('desmarcada, ele aparece uma vez, com o JES marcado e o Pronto no seletor, e o cartão diz "Escolher" (nome acessível "Escalar mesmo assim")', async () => {
      const { f, dialogo } = await abrirVaga(LISTA_MISTA, { 'POST /api/escalas/e1/alocacoes': { status: 201, corpo: ESCALA } });
      await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
      const linha = within(dialogo).getByRole('button', { name: /PRONTINHO/ });
      expect(linha.querySelector('[aria-hidden]')).toHaveTextContent('Escolher');
      expect(linha).toHaveAccessibleName(/^Escalar mesmo assim:\s*SD\s*PRONTINHO/);
      const seletor = within(dialogo).getByRole('combobox', { name: 'Serviço de PRONTINHO' });
      expect(seletor).toHaveValue('t-jes');
      expect(within(seletor).getAllByRole('option').map((o) => o.textContent)).toEqual(['JES', 'Pronto']);
      // quem marcou o horário não aparece com a chave desmarcada; o que não marcou (antes da 6.221) segue como estava
      expect(within(dialogo).queryByRole('button', { name: /MARCOU/ })).toBeNull();
      expect(within(dialogo).getByRole('button', { name: /DANTAS/ })).toHaveAccessibleName(/^Escalar mesmo assim/);
      // quem não é voluntário JES não ganha o JES (não aparece com a chave desmarcada)
      expect(within(dialogo).queryByRole('button', { name: /NAOJES/ })).toBeNull();
      // ninguém aparece duas vezes e a contagem diz o mesmo da lista
      expect(within(dialogo).getAllByRole('button', { name: /PRONTINHO/ })).toHaveLength(1);
      expect(grupo(dialogo, 'Externos').getByRole('button', { name: /EXTPRONTO/ })).toHaveTextContent('Escolher');
      expect(contagens(dialogo)).toEqual(['Da unidade (2)', 'Externos (1)', 'Acumulando (0)', 'Em choque (0)']);
      // de volta à aba da unidade (a das contagens acima trocou para a dos externos)
      await userEvent.click(grupo(dialogo, 'Da unidade').getByRole('button', { name: /PRONTINHO/ }));
      await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e1/alocacoes')).toEqual({ militarId: 'm-pr', data: `${MES}-02`, turnoId: 't-jes', guarnicaoId: 'g-abt', funcaoId: 'f-comb' }));
    });

    it('trocando para o Pronto no seletor o botão volta a dizer "Escolher" e escala no Pronto, sem aviso', async () => {
      const { f, dialogo } = await abrirVaga(LISTA_MISTA, { 'POST /api/escalas/e1/alocacoes': { status: 201, corpo: ESCALA } });
      await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
      await userEvent.selectOptions(within(dialogo).getByRole('combobox', { name: 'Serviço de PRONTINHO' }), 't-pronto');
      const linha = within(dialogo).getByRole('button', { name: /PRONTINHO/ });
      expect(linha).not.toHaveTextContent('mesmo assim');
      await userEvent.click(linha);
      await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e1/alocacoes')).toMatchObject({ militarId: 'm-pr', turnoId: 't-pronto' }));
    });

    it('o JES escolhido com a chave desmarcada não vai se a pessoa marca a chave de novo: o Pronto volta a ser o serviço', async () => {
      const { f, dialogo } = await abrirVaga(LISTA_MISTA, { 'POST /api/escalas/e1/alocacoes': { status: 201, corpo: ESCALA } });
      const chave = await within(dialogo).findByRole('checkbox', { name: CHAVE });
      await userEvent.click(chave);
      await userEvent.selectOptions(within(dialogo).getByRole('combobox', { name: 'Serviço de PRONTINHO' }), 't-jes');
      await userEvent.click(chave);
      const linha = within(dialogo).getByRole('button', { name: /PRONTINHO/ });
      expect(within(linha).getByText('Escolher')).toBeInTheDocument();
      await userEvent.click(linha);
      await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e1/alocacoes')).toMatchObject({ militarId: 'm-pr', turnoId: 't-pronto' }));
    });

    it('a busca vale para quem aparece pela chave desmarcada', async () => {
      const { dialogo } = await abrirVaga(LISTA_MISTA);
      await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
      await userEvent.type(within(dialogo).getByRole('textbox', { name: 'Buscar por nome ou matrícula' }), 'prontinho');
      expect(contagens(dialogo)).toEqual(['Da unidade (1)', 'Externos (0)', 'Acumulando (0)', 'Em choque (0)']);
      expect(within(dialogo).getByRole('button', { name: /PRONTINHO/ })).toBeInTheDocument();
    });
  });
});

// 6.243 (item 217): o serviço fica sempre na placa. Com um só possível, aparece fixo (ex.: "JES"), sem troca; com mais de um, continua a caixa. Vale em Da unidade e Externos, com a chave marcada ou
// desmarcada; a marca fixa só aparece quando a faixa tem mais de um serviço (numa faixa de um serviço só, a placa fica como antes).
describe('o serviço sempre na placa (6.243, item 217)', () => {
  const pronto = { servicoId: 's-pronto', turnoId: 't-pronto', nome: 'Pronto' };
  const jes = { servicoId: 's2', turnoId: 't-jes', nome: 'JES' };
  const fixo = (dialogo: HTMLElement, nome: string, servico: string) => within(dialogo).getByLabelText(`Serviço de ${nome}: ${servico}`);
  // a faixa tem o Pronto e o JES: o militar do Pronto só tem o Pronto; o do JES, só o JES; o terceiro, os dois
  const FAIXA_DE_DOIS = {
    consideraVoluntariado: true,
    aptos: [
      { ...pessoa('so-pronto', 'SOPRONTO', 2), servicos: [pronto], servicosSemVoluntariado: [jes] },
      pessoa('so-jes', 'SOJES', 3),
      { ...pessoa('ext', 'EXTJES', 4, { externo: true }), servicos: [jes] },
      { ...pessoa('dois', 'DOIS', 5), servicos: [jes, pronto] },
    ],
    acumular: [], emChoque: [], fora: [],
  };

  it('faixa de dois serviços, militar com um só: o nome do serviço aparece fixo no lugar da caixa (da unidade e externo)', async () => {
    const { dialogo } = await abrirVaga(FAIXA_DE_DOIS);
    await within(dialogo).findByRole('button', { name: /SOJES/ });
    expect(fixo(dialogo, 'SOJES', 'JES')).toHaveTextContent('JES');
    expect(within(dialogo).queryByRole('combobox', { name: 'Serviço de SOJES' })).toBeNull();
    // o externo está na aba dele
    await userEvent.click(cabecalho(dialogo, 'Externos'));
    expect(fixo(dialogo, 'EXTJES', 'JES')).toHaveTextContent('JES');
    expect(within(dialogo).queryByRole('combobox', { name: 'Serviço de EXTJES' })).toBeNull();
  });

  it('faixa de dois serviços, militar com os dois: continua a caixa, sem a marca fixa', async () => {
    const { dialogo } = await abrirVaga(FAIXA_DE_DOIS);
    await within(dialogo).findByRole('button', { name: /DOIS/ });
    expect(within(dialogo).getByRole('combobox', { name: 'Serviço de DOIS' })).toBeInTheDocument();
    expect(within(dialogo).queryByLabelText(/^Serviço de DOIS: /)).toBeNull();
  });

  it('com a chave desmarcada o militar com um só serviço também leva o nome fixo', async () => {
    const { dialogo } = await abrirVaga({ ...FAIXA_DE_DOIS, aptos: [...FAIXA_DE_DOIS.aptos, { ...pessoa('nj', 'NAOJES', 6, { voluntario: false }), servicos: [pronto] }] });
    await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
    await within(dialogo).findByRole('button', { name: /NAOJES/ });
    expect(fixo(dialogo, 'NAOJES', 'Pronto')).toHaveTextContent('Pronto');
    expect(within(dialogo).queryByRole('combobox', { name: 'Serviço de NAOJES' })).toBeNull();
  });

  // achado da revisão final: ninguém marcou o JES, então todos chegam só com o Pronto e o JES vem em `servicosSemVoluntariado`; a faixa continua tendo dois serviços
  it('a faixa de dois serviços em que ninguém marcou o JES: o Pronto fica fixo na placa mesmo assim', async () => {
    const { dialogo } = await abrirVaga({
      consideraVoluntariado: true,
      aptos: [{ ...pessoa('pr', 'PRONTINHO', 2), servicos: [pronto], servicosSemVoluntariado: [jes] }, { ...pessoa('pr2', 'PRONTAO', 3), servicos: [pronto], servicosSemVoluntariado: [jes] }],
      acumular: [], emChoque: [], fora: [],
    });
    await within(dialogo).findByRole('button', { name: /PRONTINHO/ });
    expect(fixo(dialogo, 'PRONTINHO', 'Pronto')).toBeInTheDocument();
    expect(fixo(dialogo, 'PRONTAO', 'Pronto')).toBeInTheDocument();
  });

  it('faixa de um serviço só: nem caixa nem marca (a placa fica como antes)', async () => {
    const { dialogo } = await abrirVaga(SEM_CHAVE);
    await within(dialogo).findByRole('button', { name: /ZULU/ });
    expect(within(dialogo).queryByLabelText(/^Serviço de /)).toBeNull();
    expect(within(dialogo).queryByRole('combobox')).toBeNull();
  });
});

// 6.260 (item 225): o serviço vira uma etiqueta DENTRO da placa, na ponta direita, na cor do serviço (a do cadastro, ajustada pelo contraste). Fixa (um serviço) não recebe o clique; com troca, um select
// transparente a cobre. A etiqueta é irmã do botão da placa (botão dentro de botão não vale), e a placa reserva o espaço dela. Sem etiqueta numa faixa de um serviço (6.243).
describe('o serviço como etiqueta na placa (6.260, item 225)', () => {
  const pronto = { servicoId: 's-pronto', turnoId: 't-pronto', nome: 'Pronto', cor: '#2F8F5B' };
  const jes = { servicoId: 's2', turnoId: 't-jes', nome: 'JES', cor: '#6E56A8' };
  const FAIXA = {
    consideraVoluntariado: false,
    aptos: [
      { ...pessoa('fixo', 'FIXOPRONTO', 2), servicos: [pronto] },
      { ...pessoa('dois', 'DOISSERV', 3), servicos: [pronto, jes] },
      { ...pessoa('nomelongo', 'NOMECOMPRIDOSEMFIMMESMO', 4), servicos: [jes, pronto] },
    ],
    acumular: [], emChoque: [], fora: [],
  };
  const itemDe = (dialogo: HTMLElement, nome: string) => within(dialogo).getByRole('button', { name: new RegExp(nome) }).closest('li')!;

  it('a etiqueta fixa fica dentro do item, fora do botão da placa, na cor do serviço, sem receber o clique; a placa reserva o espaço dela', async () => {
    const { dialogo } = await abrirVaga(FAIXA);
    const placa = await within(dialogo).findByRole('button', { name: /FIXOPRONTO/ });
    const item = placa.closest('li')!;
    const etiqueta = within(item).getByLabelText('Serviço de FIXOPRONTO: Pronto');
    expect(item.className).toContain('relative');
    expect(placa.contains(etiqueta)).toBe(false);
    expect(item).toContainElement(etiqueta);
    expect(etiqueta).toHaveTextContent('Pronto');
    // a cor do cadastro, ajustada para dar contraste (corLegivel): fundo e texto próprios, e o clique passa para a placa (pointer-events-none)
    expect(etiqueta.style.backgroundColor).not.toBe('');
    expect(etiqueta.style.color).not.toBe('');
    expect(etiqueta.className).toContain('pointer-events-none');
    expect(placa.className).toContain('pr-32');
  });

  it('com troca: o select cobre a etiqueta (fica fora do botão), a setinha aparece, trocar e depois tocar na placa escala no serviço trocado', async () => {
    const { f, dialogo } = await abrirVaga(FAIXA, { 'POST /api/escalas/e1/alocacoes': { status: 201, corpo: ESCALA } });
    const placa = await within(dialogo).findByRole('button', { name: /DOISSERV/ });
    const item = placa.closest('li')!;
    const seletor = within(item).getByRole('combobox', { name: 'Serviço de DOISSERV' });
    expect(placa.contains(seletor)).toBe(false);
    expect(seletor.className).toContain('opacity-0');
    expect(seletor.parentElement!.querySelector('svg')).not.toBeNull();
    // o select é transparente: o anel do foco do teclado é da etiqueta (achado da revisão)
    expect(seletor.parentElement!.className).toContain('has-[select:focus-visible]:outline-2');
    expect(seletor).toHaveValue('t-pronto');
    await userEvent.selectOptions(seletor, 't-jes');
    // trocar o serviço não escala
    expect(f.mock.calls.some(([e, init]) => init?.method === 'POST' && String(e).includes('/alocacoes'))).toBe(false);
    expect(within(item).getByRole('combobox', { name: 'Serviço de DOISSERV' }).parentElement).toHaveTextContent('JES');
    await userEvent.click(placa);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/escalas/e1/alocacoes')).toMatchObject({ militarId: 'm-dois', turnoId: 't-jes' }));
  });

  it('o nome comprido não fica embaixo da etiqueta com troca: a placa reserva a largura dela e o nome quebra na própria placa', async () => {
    const { dialogo } = await abrirVaga(FAIXA);
    const placa = await within(dialogo).findByRole('button', { name: /NOMECOMPRIDO/ });
    expect(placa.className).toContain('pr-32');
    expect(placa.className).toContain('w-full');
    // a etiqueta tem largura máxima, e o nome do serviço corta com reticências dentro dela
    const caixa = itemDe(dialogo, 'NOMECOMPRIDO').querySelector('[data-etiqueta-do-servico]')!;
    expect(caixa.className).toContain('max-w-28');
    expect(caixa.querySelector('.truncate')).not.toBeNull();
  });

  it('numa faixa de um serviço só, nem etiqueta nem caixa (6.243)', async () => {
    const { dialogo } = await abrirVaga({ consideraVoluntariado: false, aptos: [{ ...pessoa('so', 'SOUMSERVICO', 2), servicos: [pronto] }], acumular: [], emChoque: [], fora: [] });
    const placa = await within(dialogo).findByRole('button', { name: /SOUMSERVICO/ });
    expect(placa.closest('li')!.querySelector('[data-etiqueta-do-servico]')).toBeNull();
    expect(within(dialogo).queryByRole('combobox')).toBeNull();
    expect(placa.className).not.toContain('pr-32');
  });

  it('"Acumular" no texto da placa e "Acumular mesmo assim" no nome acessível, quando a chave está desmarcada', async () => {
    const { dialogo } = await abrirVaga(COM_CHAVE);
    await userEvent.click(await within(dialogo).findByRole('checkbox', { name: CHAVE }));
    const roxo = grupo(dialogo, 'Acumulando').getByRole('button', { name: /ROXO/ });
    expect(roxo.querySelector('[aria-hidden]')).toHaveTextContent('Acumular');
    expect(roxo.querySelector('[aria-hidden]')!.textContent).toBe('Acumular');
    expect(roxo).toHaveAccessibleName(/^Acumular mesmo assim:\s*SD\s*ROXO/);
  });
});
