import type { BlocoDaGrade, EscalaDoMes, GradeDoMes, LinhaDaGrade, OpcoesDeTroca, PainelDoDia } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// Trocar no painel do dia da Grade geral: o CABO, dia 10 de dezembro de 2026, de Pronto A (ABT, Combatente).
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const DIA = `${MES}-10`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const BLOCO: BlocoDaGrade = { alocacaoId: 'a-1', servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00' };
const CABO: LinhaDaGrade = {
  militarId: 'm-CABO', posto: 'SD', nomeGuerra: 'CABO', matricula: '100001-1', jornada: 'pronto', dias: { [DIA]: [BLOCO] }, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0,
};
const GRADE: GradeDoMes = { mes: MES, dias: DIAS, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [CABO] }] };
const PAINEL: PainelDoDia = {
  semLancar: null,
  militar: { militarId: 'm-CABO', posto: 'SD', nomeGuerra: 'CABO', matricula: '100001-1', equipe: 'Alfa', jornada: 'pronto', cnh: ['D'], voluntarioPjes: true },
  data: DIA, afastamento: null, disponibilidade: [],
  servicos: [{ alocacaoId: 'a-1', escalaId: 'e-ord', escala: 'Ordinário', servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', guarnicao: 'ABT', funcao: 'Combatente', acumulaCom: [] }],
  choques: [], opcoes: [],
};
const TROCAS: OpcoesDeTroca = {
  livres: {
    aptos: [{
      militarId: 'm-livre', posto: 'SD', nomeGuerra: 'CHARLIE', matricula: '100003-3', equipe: 'Alfa', jornada: 'pronto',
      servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto' }, { servicoId: 's-jes', turnoId: 't-jes', nome: 'JES' }],
    }],
    emChoque: [], fora: [{ motivo: 'Afastado', quantidade: 2 }], acumular: [],
  },
  escalados: [{
    militarId: 'm-bravo', posto: 'SD', nomeGuerra: 'BRAVO', matricula: '100002-2',
    alocacoes: [
      { alocacaoId: 'a-b1', onde: 'Ordinário, 20h às 8h, Motorista do ABT', permuta: true },
      { alocacaoId: 'a-b2', onde: 'Ordinário, 8h às 16h, sem guarnição', permuta: false },
    ],
  }],
  vagas: [
    { guarnicaoId: 'g-abt', guarnicao: 'ABT', funcaoId: 'f-motorista', funcao: 'Motorista' },
    { guarnicaoId: 'g-asu', guarnicao: 'ASU', funcaoId: 'f-combatente', funcao: 'Combatente' },
  ],
};
const ESCALA: EscalaDoMes = { escalaId: 'e-ord', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false };
const ROTA_GRADE = `GET /api/unidades/u-1sb/grade/${MES}`;
// 6.251: depois de trocar, a Grade relê só as linhas de quem mudou
const ROTA_LINHAS = `GET /api/unidades/u-1sb/grade/${MES}/linhas`;
const LINHAS_DO_CABO = { status: 200, corpo: { grupos: [{ chave: 'eq-alfa', linhas: [CABO] }] } };
const POST = 'POST /api/alocacoes/a-1/trocar';
const ABERTA = `/grade?mes=${MES}&militar=m-CABO&dia=${DIA}`;

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [ROTA_GRADE]: { status: 200, corpo: GRADE },
    [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-CABO/dias/${DIA}`]: { status: 200, corpo: PAINEL },
    'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: TROCAS },
    [POST]: { status: 200, corpo: { escalas: [{ escalaId: 'e-ord', mes: MES }] } },
    'GET /api/escalas/e-ord/mes/2026-12': { status: 200, corpo: ESCALA },
    ...extra,
  });
}
const abrirTroca = async () => {
  const servico = await screen.findByRole('listitem', { name: 'Pronto A, 8h às 20h' });
  await userEvent.click(within(servico).getByRole('button', { name: 'Trocar' }));
  return screen.findByRole('dialog', { name: 'Trocar' });
};
// 6.260 (item 230): os grupos são abas dentro de "Por outro militar", cada uma "{título} ({quantos})"; `cabecalho` é a aba, `regiao` leva a ela (o mouse apertado, como o Radix ouve) e devolve o painel (o único montado)
const nomeDaAba = (titulo: string) => new RegExp(`^${titulo} \\(\\d+\\)$`);
const cabecalho = (d: HTMLElement, titulo: string) => within(d).getByRole('tab', { name: nomeDaAba(titulo) });
const regiaoSync = (d: HTMLElement, titulo: string) => {
  const aba = cabecalho(d, titulo);
  fireEvent.mouseDown(aba, { button: 0 });
  return document.getElementById(aba.getAttribute('aria-controls')!)!;
};
const regiao = async (d: HTMLElement, titulo: string) => {
  await within(d).findByRole('tab', { name: nomeDaAba(titulo) });
  return regiaoSync(d, titulo);
};
const abrirEscalados = async (d: HTMLElement) => userEvent.click(await within(d).findByRole('tab', { name: nomeDaAba('Já escalados neste dia') }));

// 6.295 (item 257): o Trocar militar tem a mesma barra e a mesma ordem do Escolher militar (6.286): a barra segue o serviço da escolha; Pronto, Saldo e Expediente ficam sem barra.
const JES_PJES = { servicoId: 's-jes', turnoId: 't-jes', nome: 'JES', tipoExtra: 'pjes' as const };
const BIOMA = { servicoId: 's-bioma', turnoId: 't-bioma', nome: 'Bioma', tipoExtra: 'diaria' as const };
const livreDe = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, equipe: 'Alfa', jornada: 'pronto' as const, servicos: [JES_PJES], ...extra });
const TROCAS_DE_PJES: OpcoesDeTroca = {
  ...TROCAS,
  livres: {
    aptos: [livreDe('costa', 'COSTA', 4, { extrasDoMes: { pjes: 0 } }), livreDe('souza', 'SOUZA', 5, { extrasDoMes: { pjes: 3 } })],
    emChoque: [], fora: [],
    acumular: [{ alocacaoId: 'a-ac', militarId: 'm-acum', posto: 'SD', nomeGuerra: 'ACUMDOIS', matricula: '100006-6', vaga: 'Chefe de ABT', tipoExtra: 'pjes', extrasDoMes: { pjes: 2 } }],
  },
};
const largura = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-barra]')!.style.width;

describe('grade geral: o Trocar com a barra de PJES e diárias (6.295)', () => {
  it('numa vaga de PJES, cada livre tem a barra com o número, na ordem que o servidor mandou, e o nome acessível diz quem e quantos', async () => {
    api({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: TROCAS_DE_PJES } });
    abrir(ABERTA);
    const d = await abrirTroca();
    const souza = await within(d).findByRole('button', { name: /^Trocar por SOUZA, tirou 3 PJES/ });
    // o resto continua sendo lido depois do nome acessível: o posto e a equipe
    expect(souza.textContent).toContain('Alfa');
    expect(within(souza).getByRole('img', { name: 'Tirou 3 PJES em dezembro' })).toHaveTextContent('3');
    // o maior da lista inteira (os livres e o acúmulo) é o 3
    expect(largura(souza)).toBe('100%');
    const costa = within(d).getByRole('button', { name: /^Trocar por COSTA, tirou 0 PJES/ });
    expect(largura(costa)).toBe('0%');
    expect(within(d).getAllByRole('button').filter((b) => /COSTA|SOUZA/.test(b.textContent ?? '')).map((b) => b.textContent?.match(/COSTA|SOUZA/)![0])).toEqual(['COSTA', 'SOUZA']);
  });

  it('a barra aparece também em Acumulando', async () => {
    api({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: TROCAS_DE_PJES } });
    abrir(ABERTA);
    const d = await abrirTroca();
    await within(d).findByRole('button', { name: /COSTA/ });
    const painel = await regiao(d, 'Acumulando');
    const acum = within(painel).getByRole('button', { name: /^Trocar por ACUMDOIS, tirou 2 PJES/ });
    expect(within(acum).getByRole('img', { name: 'Tirou 2 PJES em dezembro' })).toBeInTheDocument();
  });

  it('a barra aparece também em Em choque, na linha do botão', async () => {
    const choque = { tipo: 'expediente' as const, data: DIA, podeResolver: true };
    const trocas = { ...TROCAS, livres: { aptos: [], acumular: [], fora: [], emChoque: [{ ...livreDe('ch', 'CHOQUE', 9, { extrasDoMes: { pjes: 2 }, servicos: [{ ...JES_PJES, choque }] }) }] } } as unknown as OpcoesDeTroca;
    api({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: trocas } });
    abrir(ABERTA);
    const d = await abrirTroca();
    const painel = await regiao(d, 'Em choque');
    expect(within(painel).getByRole('img', { name: 'Tirou 2 PJES em dezembro' })).toHaveTextContent('2');
  });

  it('numa vaga de Diária, a barra é de diárias', async () => {
    const diaria = { ...TROCAS, livres: { aptos: [livreDe('lima', 'LIMA', 7, { servicos: [BIOMA], extrasDoMes: { diaria: 1 } })], emChoque: [], fora: [], acumular: [] } };
    api({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: diaria } });
    abrir(ABERTA);
    const d = await abrirTroca();
    const lima = await within(d).findByRole('button', { name: /^Trocar por LIMA, tirou 1 diária/ });
    expect(within(lima).getByRole('img', { name: 'Tirou 1 diária em dezembro' })).toBeInTheDocument();
  });

  it('numa vaga de Pronto, nenhum livre tem barra, e o nome acessível é o de sempre', async () => {
    api();
    abrir(ABERTA);
    const d = await abrirTroca();
    const charlie = await within(d).findByRole('button', { name: /CHARLIE/ });
    expect(within(charlie).queryByRole('img')).toBeNull();
    expect(charlie.textContent).not.toMatch(/Trocar por/);
  });

  it('numa vaga mista (Pronto e JES), a barra aparece só na escolha de JES', async () => {
    const mista = { ...TROCAS, livres: { aptos: [livreDe('mix', 'MISTO', 8, { servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto' }, JES_PJES], extrasDoMes: { pjes: 2 } })], emChoque: [], fora: [], acumular: [] } };
    api({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: mista } });
    abrir(ABERTA);
    const d = await abrirTroca();
    // abre no Pronto (o primeiro serviço): sem barra
    const sem = await within(d).findByRole('button', { name: /MISTO/ });
    expect(within(sem).queryByRole('img')).toBeNull();
    await userEvent.selectOptions(within(d).getByLabelText('Serviço de MISTO'), 't-jes');
    const com = await within(d).findByRole('button', { name: /^Trocar por MISTO, tirou 2 PJES/ });
    expect(within(com).getByRole('img', { name: 'Tirou 2 PJES em dezembro' })).toBeInTheDocument();
  });
});

describe('grade geral: trocar', () => {
  it('"Trocar" lista os livres e os já escalados no dia, com onde eles estão', async () => {
    api();
    abrir(ABERTA);
    const d = await abrirTroca();
    expect(await within(d).findByRole('button', { name: /CHARLIE/ })).toBeInTheDocument();
    expect(within(d).getByText('Ficaram de fora: 2 afastados')).toBeInTheDocument();
    expect(within(d).getByRole('tab', { name: 'Já escalados neste dia (1)' })).toBeInTheDocument();
    await abrirEscalados(d);
    expect(within(d).getByText('SD BRAVO')).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' })).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: 'Ordinário, 8h às 16h, sem guarnição' })).toBeInTheDocument();
  });

  it('escolher um livre e confirmar manda { militarId, turnoId }, com o serviço escolhido', async () => {
    const f = api({ [ROTA_LINHAS]: LINHAS_DO_CABO });
    abrir(ABERTA);
    const d = await abrirTroca();
    await userEvent.selectOptions(await within(d).findByLabelText('Serviço de CHARLIE'), 't-jes');
    await userEvent.click(within(d).getByRole('button', { name: /CHARLIE/ }));
    expect(within(d).getByText('Trocar CABO por CHARLIE?')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Trocar' }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-livre', turnoId: 't-jes' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Trocar' })).toBeNull());
    // 6.251: o CABO (dono da alocação) e o CHARLIE (que entra) são relidos pela rota das linhas; o mês inteiro não
    await waitFor(() => expect(chamadasA(f, ROTA_LINHAS)).toBe(1));
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('escolher o lugar de um escalado mostra onde ele está e "Trocar os serviços" quando os dois são ordinários; confirmar manda { comAlocacaoId }', async () => {
    const f = api();
    abrir(ABERTA);
    const d = await abrirTroca();
    await abrirEscalados(d);
    await userEvent.click(await within(d).findByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' }));
    expect(within(d).getByText('BRAVO está no Ordinário, 20h às 8h, Motorista do ABT.')).toBeInTheDocument();
    // a troca do painel do dia não é permuta (6.109)
    expect(within(d).getByText('Trocar os serviços', { selector: 'span' })).toBeInTheDocument();
    expect(within(d).queryByText(/Permuta/)).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: 'Trocar os serviços' }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ comAlocacaoId: 'a-b1' }));
  });

  it('quem está em dois lugares mostra os dois, e a troca usa o escolhido; fora da permuta o botão é "Trocar os dois"', async () => {
    const f = api();
    abrir(ABERTA);
    const d = await abrirTroca();
    await abrirEscalados(d);
    await userEvent.click(await within(d).findByRole('button', { name: 'Ordinário, 8h às 16h, sem guarnição' }));
    expect(within(d).getByText('BRAVO está no Ordinário, 8h às 16h, sem guarnição.')).toBeInTheDocument();
    expect(within(d).queryByText('Trocar os serviços')).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: 'Trocar os dois' }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ comAlocacaoId: 'a-b2' }));
  });

  describe('a chave de voluntariado e os grupos Da unidade e Externos (6.174)', () => {
    const CHAVE = 'Marcaram o voluntariado neste horário';
    const LINHA_DA_CHAVE = 'Quem não marcou o voluntariado neste horário. Dá para escalar mesmo assim, combinando com o militar.';
    const pessoa = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, equipe: 'Alfa', jornada: 'pronto' as const, servicos: [{ servicoId: 's-jes', turnoId: 't-jes', nome: 'JES' }], ...extra });
    const delta = pessoa('delta', 'DELTA', 4, { voluntario: false });
    const eco = pessoa('eco', 'ECO', 5, { externo: true });
    const foxtrot = pessoa('fox', 'FOXTROT', 6, { externo: true, voluntario: false });
    const trocas = (livres: Partial<OpcoesDeTroca['livres']>) => ({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: { ...TROCAS, livres: { ...TROCAS.livres, ...livres } } } });

    it('a seção "Sem voluntariado neste horário" não existe mais, e os grupos aparecem mesmo vazios, com a contagem', async () => {
      api();
      abrir(ABERTA);
      const d = await abrirTroca();
      await within(d).findByRole('button', { name: /CHARLIE/ });
      expect(within(d).queryByRole('region', { name: 'Sem voluntariado neste horário' })).toBeNull();
      expect(within(d).queryByRole('heading', { name: 'Sem voluntariado neste horário' })).toBeNull();
      expect(within(d).getByRole('tab', { name: 'Da unidade (1)' })).toBeInTheDocument();
      expect(within(d).getByRole('tab', { name: 'Externos (0)' })).toBeInTheDocument();
      expect(within(d).queryByRole('checkbox', { name: CHAVE })).toBeNull();
    });

    it('sem ninguém livre, "Da unidade" diz que o grupo está vazio', async () => {
      api(trocas({ aptos: [] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      const daUnidade = await regiao(d, 'Da unidade');
      expect(within(daUnidade).getByText('Ninguém nesta aba.')).toBeInTheDocument();
      expect(within(d).getByRole('tab', { name: 'Da unidade (0)' })).toBeInTheDocument();
    });

    it('com consideraVoluntariado, a chave abre marcada e a lista mostra quem marcou; desmarcada, só quem não marcou, e escolher leva à confirmação com o aviso', async () => {
      const f = api(trocas({ consideraVoluntariado: true, aptos: [...TROCAS.livres.aptos, delta] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      const chave = await within(d).findByRole('checkbox', { name: CHAVE });
      expect(chave).toBeChecked();
      expect(within(d).getByRole('button', { name: /CHARLIE/ })).toBeInTheDocument();
      expect(within(d).queryByRole('button', { name: /DELTA/ })).toBeNull();
      expect(within(d).queryByText(LINHA_DA_CHAVE)).toBeNull();
      await userEvent.click(chave);
      expect(within(d).getByText(LINHA_DA_CHAVE)).toBeInTheDocument();
      expect(within(d).queryByRole('button', { name: /CHARLIE/ })).toBeNull();
      await userEvent.click(within(d).getByRole('button', { name: /DELTA/ }));
      expect(within(d).getByText('Não marcou voluntariado neste horário.')).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Trocar' }));
      await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-delta', turnoId: 't-jes' }));
    });

    it('quem marcou o horário escolhido com a chave marcada não leva o aviso', async () => {
      api(trocas({ consideraVoluntariado: true }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await userEvent.click(await within(d).findByRole('button', { name: /CHARLIE/ }));
      expect(within(d).getByText(/Trocar CABO por CHARLIE\?/)).toBeInTheDocument();
      expect(within(d).queryByText('Não marcou voluntariado neste horário.')).toBeNull();
    });

    it('o externo aparece na seção "Externos", e não em "Da unidade"; a chave vale para ele também', async () => {
      api(trocas({ consideraVoluntariado: true, aptos: [...TROCAS.livres.aptos, eco, foxtrot] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      const externos = await regiao(d, 'Externos');
      expect(within(externos).getByRole('button', { name: /ECO/ })).toBeInTheDocument();
      expect(within(externos).queryByRole('button', { name: /FOXTROT/ })).toBeNull();
      const daUnidade = regiaoSync(d, 'Da unidade');
      expect(within(daUnidade).queryByRole('button', { name: /ECO/ })).toBeNull();
      expect(within(daUnidade).getByRole('button', { name: /CHARLIE/ })).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('checkbox', { name: CHAVE }));
      expect(within(regiaoSync(d, 'Externos')).getByRole('button', { name: /FOXTROT/ })).toBeInTheDocument();
      expect(within(regiaoSync(d, 'Externos')).queryByRole('button', { name: /ECO/ })).toBeNull();
    });

    it('com a chave desmarcada e sem externo que não marcou, "Externos" fica vazio', async () => {
      api(trocas({ consideraVoluntariado: true, aptos: [...TROCAS.livres.aptos, delta, eco] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Externos');
      await userEvent.click(within(d).getByRole('checkbox', { name: CHAVE }));
      expect(within(regiaoSync(d, 'Externos')).getByText('Ninguém nesta aba.')).toBeInTheDocument();
      expect(within(d).getByRole('tab', { name: 'Externos (0)' })).toBeInTheDocument();
      expect(within(regiaoSync(d, 'Da unidade')).getByRole('button', { name: /DELTA/ })).toBeInTheDocument();
    });

    // 6.221: quem é livre no Pronto e só não marcou o horário do JES aparece com a chave desmarcada, com o JES na frente
    it('o militar do Pronto livre aparece com a chave desmarcada, com o JES marcado e o Pronto no seletor; com ela marcada, só o Pronto', async () => {
      const prontinho = { militarId: 'm-pr', posto: 'SD', nomeGuerra: 'PRONTINHO', matricula: '100007-7', equipe: 'Alfa', jornada: 'pronto' as const, servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto' }], servicosSemVoluntariado: [{ servicoId: 's-jes', turnoId: 't-jes', nome: 'JES' }] };
      const naoJes = { militarId: 'm-nj', posto: 'SD', nomeGuerra: 'NAOJES', matricula: '100008-8', equipe: 'Alfa', jornada: 'pronto' as const, servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto' }] };
      const f = api(trocas({ consideraVoluntariado: true, aptos: [...TROCAS.livres.aptos, prontinho, naoJes] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      // marcada: o Pronto só (sem seletor, sem o JES); quem só falta o horário não está entre os que marcaram
      await within(d).findByRole('button', { name: /PRONTINHO/ });
      expect(within(d).queryByRole('combobox', { name: 'Serviço de PRONTINHO' })).toBeNull();
      await userEvent.click(within(d).getByRole('checkbox', { name: CHAVE }));
      expect(within(d).getAllByRole('button', { name: /PRONTINHO/ })).toHaveLength(1);
      const seletor = within(d).getByRole('combobox', { name: 'Serviço de PRONTINHO' });
      expect(seletor).toHaveValue('t-jes');
      expect(within(seletor).getAllByRole('option').map((o) => o.textContent)).toEqual(['JES', 'Pronto']);
      // quem não é voluntário JES não ganha o JES; quem marcou o horário (CHARLIE) não está com a chave desmarcada
      expect(within(d).queryByRole('button', { name: /NAOJES/ })).toBeNull();
      expect(within(d).queryByRole('button', { name: /CHARLIE/ })).toBeNull();
      expect(within(d).getByRole('tab', { name: 'Da unidade (1)' })).toBeInTheDocument();
      // escolhido no JES: confirma com o aviso e troca no JES
      await userEvent.click(within(d).getByRole('button', { name: /PRONTINHO/ }));
      expect(within(d).getByText('Não marcou voluntariado neste horário.')).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Trocar' }));
      await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-pr', turnoId: 't-jes' }));
    });

    it('com o Pronto escolhido no seletor, a confirmação não leva o aviso e troca no Pronto', async () => {
      const prontinho = { militarId: 'm-pr', posto: 'SD', nomeGuerra: 'PRONTINHO', matricula: '100007-7', equipe: 'Alfa', jornada: 'pronto' as const, servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto' }], servicosSemVoluntariado: [{ servicoId: 's-jes', turnoId: 't-jes', nome: 'JES' }] };
      const f = api(trocas({ consideraVoluntariado: true, aptos: [prontinho] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await userEvent.click(await within(d).findByRole('checkbox', { name: CHAVE }));
      await userEvent.selectOptions(within(d).getByRole('combobox', { name: 'Serviço de PRONTINHO' }), 't-a');
      await userEvent.click(within(d).getByRole('button', { name: /PRONTINHO/ }));
      expect(within(d).queryByText('Não marcou voluntariado neste horário.')).toBeNull();
      await userEvent.click(within(d).getByRole('button', { name: 'Trocar' }));
      await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-pr', turnoId: 't-a' }));
    });

    it('o rodapé "Ficaram de fora" mostra os motivos que a API manda, sem filtrar o do voluntariado (a API não o conta mais)', async () => {
      api(trocas({ fora: [{ motivo: 'Afastado', quantidade: 1 }, { motivo: 'Não marcou voluntariado neste horário', quantidade: 3 }] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      const rodape = await within(d).findByText(/Ficaram de fora: 1 afastado, 3 sem voluntariado neste horário/);
      expect(rodape).toBeInTheDocument();
      // 6.260: o rodapé fica fora das abas dos grupos (vale para todas): o único painel que o contém é o de "Por outro militar"
      expect(rodape.closest('[role="tabpanel"]')!.id).toMatch(/-content-militar$/);
    });
  });

  describe('o Acumulando e o Em choque (6.174.1)', () => {
    const CHAVE = 'Marcaram o voluntariado neste horário';
    const pessoa = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, equipe: 'Alfa', jornada: 'pronto' as const, servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto' }], ...extra });
    const acumula = (id: string, nome: string, n: number, extra: Record<string, unknown> = {}) => ({ alocacaoId: `a-${id}`, militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula: `10000${n}-${n}`, vaga: 'Chefe ABT', ...extra });
    const deLa = { tipo: 'alocacao' as const, alocacaoId: 'a-jes', servico: 'JES', data: DIA, inicio: '09:00', fim: '17:00', escala: 'Extra', unidadeSigla: '1ª SB', podeResolver: true };
    const emChoque = (id: string, nome: string, n: number, choque: Record<string, unknown> = deLa, extra: Record<string, unknown> = {}) => ({ ...pessoa(id, nome, n, extra), servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto', choque }] });
    const livres = (l: Record<string, unknown>) => ({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: { ...TROCAS, livres: { ...TROCAS.livres, ...l } } } });

    it('"Acumulando" e "Em choque" aparecem depois de "Da unidade" e "Externos"', async () => {
      api(livres({ acumular: [acumula('gama', 'GAMA', 7)], emChoque: [emChoque('hotel', 'HOTEL', 8)] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await within(d).findByRole('tab', { name: nomeDaAba('Da unidade') });
      const ordem = within(d).getAllByRole('tab').map((t) => t.getAttribute('aria-label')).filter((n) => n && /^(Da unidade|Externos|Acumulando|Em choque|Já escalados neste dia) \(/.test(n));
      expect(ordem.map((n) => n!.replace(/ \(\d+\)$/, ''))).toEqual(['Da unidade', 'Externos', 'Acumulando', 'Em choque', 'Já escalados neste dia']);
      expect(within(await regiao(d, 'Acumulando')).getByRole('button', { name: /GAMA/ })).toBeInTheDocument();
      expect(within(regiaoSync(d, 'Em choque')).getByText('HOTEL')).toBeInTheDocument();
    });

    it('sem ninguém para acumular nem em choque, os dois grupos dizem que estão vazios', async () => {
      api();
      abrir(ABERTA);
      const d = await abrirTroca();
      await within(d).findByRole('button', { name: /CHARLIE/ });
      for (const nome of ['Acumulando', 'Em choque']) {
        expect(within(regiaoSync(d, nome)).getByText('Ninguém nesta aba.')).toBeInTheDocument();
        expect(within(d).getByRole('tab', { name: `${nome} (0)` })).toBeInTheDocument();
      }
    });

    it('escolher quem acumula leva à confirmação com a frase exata, e "Trocar" manda { acumularEm }', async () => {
      const f = api(livres({ acumular: [acumula('gama', 'GAMA', 7)] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Acumulando');
      await userEvent.click(await within(d).findByRole('button', { name: /GAMA/ }));
      expect(within(d).getByText('Trocar CABO por GAMA, que acumula esta vaga com Chefe ABT?')).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Trocar' }));
      await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ acumularEm: 'a-gama' }));
    });

    it('no Em choque a placa mostra a frase do choque, e com poder o botão leva à confirmação com a frase exata; "Tirar e trocar" manda { militarId, turnoId, resolverChoque }', async () => {
      const f = api(livres({ emChoque: [emChoque('hotel', 'HOTEL', 8)] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Em choque');
      expect(await within(d).findByText('Já está em JES das 9h às 17h (Extra, 1ª SB).')).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Tirar e trocar: SD HOTEL' }));
      expect(within(d).getByText('HOTEL está em JES, 10/12 das 9h às 17h. Tirar de lá e pôr no lugar de CABO?')).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Tirar e trocar' }));
      await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-hotel', turnoId: 't-a', resolverChoque: { alocacaoId: 'a-jes' } }));
    });

    it('a recusa de um "Tirar e trocar" que diz quem impede contorna a linha dele no Em choque, e só a dele (6.176, Review Focus 4)', async () => {
      api({
        ...livres({ emChoque: [emChoque('hotel', 'HOTEL', 8), emChoque('india', 'INDIA', 10)] }),
        [POST]: { status: 409, corpo: { erro: 'Não dá para trocar: HOTEL já tem outro serviço neste horário.', militarId: 'm-hotel' } },
      });
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Em choque');
      await userEvent.click(await within(d).findByRole('button', { name: 'Tirar e trocar: SD HOTEL' }));
      await userEvent.click(within(d).getByRole('button', { name: 'Tirar e trocar' }));
      expect(await within(d).findByRole('alert')).toHaveTextContent('Não dá para trocar: HOTEL já tem outro serviço neste horário.');
      const choque = regiaoSync(d, 'Em choque');
      const linhaDe = (nome: string) => within(choque).getByText(nome).closest('li')!;
      expect(linhaDe('HOTEL')).toHaveAttribute('data-impede');
      expect(linhaDe('HOTEL').className).toMatch(/\bborder-alerta\b/);
      expect(linhaDe('HOTEL').className).toMatch(/\bring-2\b/);
      expect(linhaDe('HOTEL').className).toMatch(/\bring-alerta\b/);
      expect(linhaDe('INDIA')).not.toHaveAttribute('data-impede');
      expect(linhaDe('INDIA').className).not.toMatch(/ring-alerta/);
    });

    it('o choque com o expediente: a frase da confirmação e o corpo com { expediente: true }', async () => {
      const f = api(livres({ emChoque: [emChoque('adm', 'ADMEXP', 9, { tipo: 'expediente', data: DIA, podeResolver: true })] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Em choque');
      expect(await within(d).findByText('De expediente neste dia.')).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Tirar e trocar: SD ADMEXP' }));
      expect(within(d).getByText('ADMEXP está de expediente em 10/12. Tirar do expediente e pôr no lugar de CABO?')).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Tirar e trocar' }));
      await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-adm', turnoId: 't-a', resolverChoque: { expediente: true } }));
    });

    it('sem poder (podeResolver falso), a placa aparece sem o botão', async () => {
      api(livres({ emChoque: [emChoque('hotel', 'HOTEL', 8, { ...deLa, podeResolver: false })] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Em choque');
      expect(await within(d).findByText('Já está em JES das 9h às 17h (Extra, 1ª SB).')).toBeInTheDocument();
      expect(within(d).queryByRole('button', { name: /Tirar e trocar/ })).toBeNull();
    });

    it('a chave de voluntariado vale para os dois grupos novos: desmarcada, só os que não marcaram, e a confirmação traz "Não marcou voluntariado neste horário."', async () => {
      const f = api(livres({
        consideraVoluntariado: true,
        acumular: [acumula('gama', 'GAMA', 7), acumula('sem', 'SEMACUM', 6, { voluntario: false })],
        emChoque: [emChoque('hotel', 'HOTEL', 8), emChoque('semch', 'SEMCHOQUE', 5, deLa, { voluntario: false })],
      }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Acumulando');
      expect(within(d).queryByText('SEMACUM')).toBeNull();
      expect(within(regiaoSync(d, 'Em choque')).queryByText('SEMCHOQUE')).toBeNull();
      await userEvent.click(within(d).getByRole('checkbox', { name: CHAVE }));
      expect(within(regiaoSync(d, 'Acumulando')).queryByRole('button', { name: /GAMA/ })).toBeNull();
      expect(within(regiaoSync(d, 'Em choque')).queryByText('HOTEL')).toBeNull();
      await userEvent.click(within(regiaoSync(d, 'Acumulando')).getByRole('button', { name: /SEMACUM/ }));
      expect(within(d).getByText('Não marcou voluntariado neste horário.')).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Voltar' }));
      await regiao(d, 'Em choque');
      await userEvent.click(await within(d).findByRole('button', { name: 'Tirar e trocar: SD SEMCHOQUE' }));
      expect(within(d).getByText('Não marcou voluntariado neste horário.')).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Tirar e trocar' }));
      await waitFor(() => expect(corpoEnviado(f, POST)).toMatchObject({ militarId: 'm-semch', resolverChoque: { alocacaoId: 'a-jes' } }));
    });

    it('com a chave marcada, a confirmação de quem marcou o horário não leva o aviso', async () => {
      api(livres({ consideraVoluntariado: true, acumular: [acumula('gama', 'GAMA', 7)] }));
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Acumulando');
      await userEvent.click(await within(d).findByRole('button', { name: /GAMA/ }));
      expect(within(d).queryByText('Não marcou voluntariado neste horário.')).toBeNull();
    });

    it('a recusa do acúmulo aparece na confirmação, e a lista segue ali ao voltar', async () => {
      api({ ...livres({ acumular: [acumula('gama', 'GAMA', 7)] }), [POST]: { status: 409, corpo: { erro: 'Esta guarnição não está nesta faixa neste mês.' } } });
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Acumulando');
      await userEvent.click(await within(d).findByRole('button', { name: /GAMA/ }));
      await userEvent.click(within(d).getByRole('button', { name: 'Trocar' }));
      expect(await within(d).findByRole('alert')).toHaveTextContent('Esta guarnição não está nesta faixa neste mês.');
      expect(within(d).getByText('Trocar CABO por GAMA, que acumula esta vaga com Chefe ABT?')).toBeInTheDocument();
    });

    it('a recusa de falta de poder (403) aparece na confirmação do choque', async () => {
      const frase = 'Você não pode tirar o militar deste serviço: ele é de uma escala de fora da sua unidade ou de uma unidade acima da sua.';
      api({ ...livres({ emChoque: [emChoque('hotel', 'HOTEL', 8)] }), [POST]: { status: 403, corpo: { erro: frase } } });
      abrir(ABERTA);
      const d = await abrirTroca();
      await regiao(d, 'Em choque');
      await userEvent.click(await within(d).findByRole('button', { name: 'Tirar e trocar: SD HOTEL' }));
      await userEvent.click(within(d).getByRole('button', { name: 'Tirar e trocar' }));
      expect(await within(d).findByRole('alert')).toHaveTextContent(frase);
    });
  });

  it('substituir quem acumula outra vaga avisa que ela também fica vazia (achado da revisão final)', async () => {
    const comAcumulo: PainelDoDia = { ...PAINEL, servicos: [{ ...PAINEL.servicos[0]!, acumulaCom: ['Motorista ABT'] }] };
    api({ [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-CABO/dias/${DIA}`]: { status: 200, corpo: comAcumulo } });
    abrir(ABERTA);
    const d = await abrirTroca();
    await userEvent.click(await within(d).findByRole('button', { name: /CHARLIE/ }));
    expect(within(d).getByText('CABO também sai de: Motorista ABT.')).toBeInTheDocument();
  });

  it('"Voltar" na confirmação volta à lista sem mandar nada', async () => {
    const f = api();
    abrir(ABERTA);
    const d = await abrirTroca();
    await abrirEscalados(d);
    await userEvent.click(await within(d).findByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Voltar' }));
    expect(within(d).getByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' })).toBeInTheDocument();
    expect(chamadasA(f, POST)).toBe(0);
  });

  it('depois de uma troca que deu certo, as opções da troca não são buscadas de novo', async () => {
    const f = api();
    abrir(ABERTA);
    const d = await abrirTroca();
    await abrirEscalados(d);
    await userEvent.click(await within(d).findByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' }));
    expect(chamadasA(f, 'GET /api/alocacoes/a-1/trocas')).toBe(1);
    await userEvent.click(within(d).getByRole('button', { name: 'Trocar os serviços' }));
    await waitFor(() => expect(chamadasA(f, POST)).toBe(1));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Trocar' })).toBeNull());
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    await new Promise((ok) => setTimeout(ok, 150));
    expect(chamadasA(f, 'GET /api/alocacoes/a-1/trocas')).toBe(1);
  });

  it('depois de uma troca recusada, as opções são buscadas de novo', async () => {
    const f = api({ [POST]: { status: 409, corpo: { erro: 'Sem a CNH exigida' } } });
    abrir(ABERTA);
    const d = await abrirTroca();
    await abrirEscalados(d);
    await userEvent.click(await within(d).findByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Trocar os serviços' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent('Sem a CNH exigida');
    await waitFor(() => expect(chamadasA(f, 'GET /api/alocacoes/a-1/trocas')).toBe(2));
  });

  it('a recusa aparece no diálogo e a grade volta a ser buscada (Review Focus 5)', async () => {
    const f = api({ [POST]: { status: 409, corpo: { erro: 'Sem a CNH exigida' } } });
    abrir(ABERTA);
    const d = await abrirTroca();
    await abrirEscalados(d);
    await userEvent.click(await within(d).findByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Trocar os serviços' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent('Sem a CNH exigida');
    expect(screen.getByRole('dialog', { name: 'Trocar' })).toBeInTheDocument();
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
  });
});

describe('grade geral: trocar, a busca e os grupos recolhíveis (6.189)', () => {
  const BUSCA = 'Buscar por nome ou matrícula';
  const GRUPOS = ['Da unidade', 'Externos', 'Acumulando', 'Em choque', 'Já escalados neste dia'];
  const livre = (id: string, nome: string, matricula: string, extra: Record<string, unknown> = {}) => ({ militarId: `m-${id}`, posto: 'SD', nomeGuerra: nome, matricula, equipe: 'Alfa', jornada: 'pronto' as const, servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto' }], ...extra });
  const CHEIAS: OpcoesDeTroca = {
    ...TROCAS,
    livres: {
      aptos: [livre('livre', 'CHARLIE', '100003-3'), livre('jose', 'JOSÉ', '100011-4'), livre('eco', 'ECO', '100005-5', { externo: true })],
      acumular: [{ alocacaoId: 'a-gama', militarId: 'm-gama', posto: 'SD', nomeGuerra: 'GAMA', matricula: '100007-7', vaga: 'Chefe ABT' }],
      emChoque: [{ ...livre('hotel', 'HOTEL', '100008-8'), servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto', choque: { tipo: 'expediente' as const, data: DIA, podeResolver: true } }] }],
      fora: [],
    },
  };
  const abrirCheia = async (extra: Parameters<typeof simularApi>[0] = {}) => {
    const f = api({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: CHEIAS }, ...extra });
    abrir(ABERTA);
    const d = await abrirTroca();
    await within(d).findByRole('button', { name: /CHARLIE/ });
    return { f, d };
  };
  const contagens = (d: HTMLElement) => GRUPOS.map((g) => cabecalho(d, g).getAttribute('aria-label'));

  it('"Por outro militar" tem a busca; "Por outra função" não (Review Focus 2)', async () => {
    const { d } = await abrirCheia();
    expect(within(d).getByRole('textbox', { name: BUSCA })).toHaveAttribute('placeholder', BUSCA);
    await userEvent.click(within(d).getByRole('tab', { name: 'Por outra função' }));
    expect(within(d).queryByRole('textbox', { name: BUSCA })).toBeNull();
  });

  it('os cinco grupos são abas com a contagem; abre na primeira com alguém, e clicar na aba troca o que se vê (6.260, item 230)', async () => {
    const { d } = await abrirCheia();
    expect(contagens(d)).toEqual(['Da unidade (2)', 'Externos (1)', 'Acumulando (1)', 'Em choque (1)', 'Já escalados neste dia (1)']);
    expect(cabecalho(d, 'Da unidade')).toHaveAttribute('aria-selected', 'true');
    const escalados = cabecalho(d, 'Já escalados neste dia');
    expect(escalados).toHaveAttribute('aria-selected', 'false');
    expect(within(d).queryByText('SD BRAVO')).toBeNull();
    await userEvent.click(escalados);
    expect(escalados).toHaveAttribute('aria-selected', 'true');
    expect(cabecalho(d, 'Da unidade')).toHaveAttribute('aria-selected', 'false');
    expect(within(d).getByText('SD BRAVO')).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: /CHARLIE/ })).toBeNull();
  });

  it('abre na primeira aba que tem alguém, mesmo que as de antes estejam vazias (6.260)', async () => {
    api({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: { ...TROCAS, livres: { ...TROCAS.livres, aptos: [], acumular: [{ alocacaoId: 'a-gama', militarId: 'm-gama', posto: 'SD', nomeGuerra: 'GAMA', matricula: '100007-7', vaga: 'Chefe ABT' }] } } } });
    abrir(ABERTA);
    const d = await abrirTroca();
    expect(await within(d).findByRole('button', { name: /GAMA/ })).toBeInTheDocument();
    expect(cabecalho(d, 'Acumulando')).toHaveAttribute('aria-selected', 'true');
    expect(cabecalho(d, 'Da unidade')).toHaveAttribute('aria-selected', 'false');
  });

  it('a aba sem ninguém diz "Ninguém nesta aba." e a busca troca a frase; "Já escalados neste dia" é a última aba (6.260)', async () => {
    const { d } = await abrirCheia();
    expect(within(d).getAllByRole('tab').map((t) => t.getAttribute('aria-label')).filter((n) => n && GRUPOS.some((g) => n.startsWith(g)))).toHaveLength(5);
    expect(contagens(d)[4]).toBe('Já escalados neste dia (1)');
    await userEvent.type(within(d).getByRole('textbox', { name: BUSCA }), 'zzz');
    expect(within(d).getByText('Ninguém com esse nome nesta aba.')).toBeInTheDocument();
    await userEvent.clear(within(d).getByRole('textbox', { name: BUSCA }));
    expect(within(regiaoSync(d, 'Externos')).getByRole('button', { name: /ECO/ })).toBeInTheDocument();
  });

  it('buscar atualiza a contagem também do grupo fechado, e abrir mostra só quem a busca achou (Review Focus 1)', async () => {
    const { d } = await abrirCheia();
    await userEvent.type(within(d).getByRole('textbox', { name: BUSCA }), 'bravo');
    expect(contagens(d)).toEqual(['Da unidade (0)', 'Externos (0)', 'Acumulando (0)', 'Em choque (0)', 'Já escalados neste dia (1)']);
    expect(cabecalho(d, 'Já escalados neste dia')).toHaveAttribute('aria-selected', 'false');
    expect(within(regiaoSync(d, 'Da unidade')).getByText('Ninguém com esse nome nesta aba.')).toBeInTheDocument();
    await abrirEscalados(d);
    expect(within(d).getByText('SD BRAVO')).toBeInTheDocument();
    await userEvent.clear(within(d).getByRole('textbox', { name: BUSCA }));
    await userEvent.type(within(d).getByRole('textbox', { name: BUSCA }), 'gama');
    expect(contagens(d)).toEqual(['Da unidade (0)', 'Externos (0)', 'Acumulando (1)', 'Em choque (0)', 'Já escalados neste dia (0)']);
    expect(within(d).queryByText('SD BRAVO')).toBeNull();
    expect(within(regiaoSync(d, 'Já escalados neste dia')).getByText('Ninguém com esse nome nesta aba.')).toBeInTheDocument();
  });

  it('a busca acha sem acento e sem caixa, e pela matrícula', async () => {
    const { d } = await abrirCheia();
    const busca = within(d).getByRole('textbox', { name: BUSCA });
    await userEvent.type(busca, 'jose');
    expect(within(d).getByRole('button', { name: /JOSÉ/ })).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: /CHARLIE/ })).toBeNull();
    await userEvent.clear(busca);
    await userEvent.type(busca, '100008');
    expect(contagens(d)).toEqual(['Da unidade (0)', 'Externos (0)', 'Acumulando (0)', 'Em choque (1)', 'Já escalados neste dia (0)']);
    expect(within(regiaoSync(d, 'Em choque')).getByText('HOTEL')).toBeInTheDocument();
  });

  it('"Voltar" da confirmação mantém a busca e a aba que a pessoa abriu', async () => {
    const { d } = await abrirCheia();
    await userEvent.click(cabecalho(d, 'Externos'));
    await userEvent.type(within(d).getByRole('textbox', { name: BUSCA }), 'bravo');
    await abrirEscalados(d);
    await userEvent.click(within(d).getByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Voltar' }));
    expect(within(d).getByRole('textbox', { name: BUSCA })).toHaveValue('bravo');
    expect(cabecalho(d, 'Já escalados neste dia')).toHaveAttribute('aria-selected', 'true');
    expect(cabecalho(d, 'Externos')).toHaveAttribute('aria-selected', 'false');
  });

  it('a recusa que diz um militar de outra aba leva a ela, para o contorno aparecer', async () => {
    const { d } = await abrirCheia({ [POST]: { status: 409, corpo: { erro: 'Não dá para trocar: BRAVO já tem outro serviço neste horário.', militarId: 'm-bravo' } } });
    await userEvent.click(within(d).getByRole('button', { name: /CHARLIE/ }));
    await userEvent.click(within(d).getByRole('button', { name: 'Trocar' }));
    await within(d).findByRole('alert');
    expect(cabecalho(d, 'Já escalados neste dia')).toHaveAttribute('aria-selected', 'true');
    expect(await within(d).findByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' })).toHaveAttribute('data-impede');
  });

  it('a busca acha a matrícula digitada sem o hífen, também em "Já escalados neste dia" (6.194)', async () => {
    const { d } = await abrirCheia();
    const busca = within(d).getByRole('textbox', { name: BUSCA });
    for (const digitado of ['1000088', '100008-8']) {
      await userEvent.clear(busca);
      await userEvent.type(busca, digitado);
      expect(contagens(d)).toEqual(['Da unidade (0)', 'Externos (0)', 'Acumulando (0)', 'Em choque (1)', 'Já escalados neste dia (0)']);
    }
    await userEvent.clear(busca);
    await userEvent.type(busca, '1000022');
    expect(contagens(d)).toEqual(['Da unidade (0)', 'Externos (0)', 'Acumulando (0)', 'Em choque (0)', 'Já escalados neste dia (1)']);
  });

  it('com a busca preenchida, quem impede a troca continua à vista no grupo dele, mesmo sem bater com a busca (6.194)', async () => {
    // a mesma resposta nas duas recusas; o corpo muda entre uma e outra
    const recusa = { status: 409, corpo: { erro: 'Não dá para trocar: BRAVO já tem outro serviço neste horário.', militarId: 'm-bravo' } };
    const { d } = await abrirCheia({ [POST]: recusa });
    await userEvent.type(within(d).getByRole('textbox', { name: BUSCA }), 'charlie');
    const trocarPorCharlie = async () => {
      await userEvent.click(await within(d).findByRole('tab', { name: nomeDaAba('Da unidade') }));
      await userEvent.click(await within(d).findByRole('button', { name: /CHARLIE/ }));
      await userEvent.click(within(d).getByRole('button', { name: 'Trocar' }));
      await within(d).findByRole('alert');
    };
    // em "Já escalados neste dia"
    await trocarPorCharlie();
    expect(within(d).getByRole('textbox', { name: BUSCA })).toHaveValue('charlie');
    expect(contagens(d)).toEqual(['Da unidade (1)', 'Externos (0)', 'Acumulando (0)', 'Em choque (0)', 'Já escalados neste dia (1)']);
    expect(within(d).getByRole('button', { name: 'Ordinário, 20h às 8h, Motorista do ABT' })).toHaveAttribute('data-impede');
    // e num grupo de quem está livre
    recusa.corpo = { erro: 'Não dá para trocar: HOTEL já tem outro serviço neste horário.', militarId: 'm-hotel' };
    await trocarPorCharlie();
    await waitFor(() => expect(cabecalho(d, 'Em choque').getAttribute('aria-label')).toBe('Em choque (1)'));
    expect(cabecalho(d, 'Em choque')).toHaveAttribute('aria-selected', 'true');
    expect(within(d).getByText('HOTEL').closest('li')).toHaveAttribute('data-impede');
    expect(cabecalho(d, 'Já escalados neste dia').getAttribute('aria-label')).toBe('Já escalados neste dia (0)');
  });
});

describe('grade geral: trocar, "Por outra função" (6.74)', () => {
  const abrirAbaDaFuncao = async () => {
    const d = await abrirTroca();
    await userEvent.click(await within(d).findByRole('tab', { name: 'Por outra função' }));
    return d;
  };

  it('o diálogo tem as duas abas: "Por outro militar" aberta, com o que já existia, e "Por outra função"', async () => {
    api();
    abrir(ABERTA);
    const d = await abrirTroca();
    const abas = await within(d).findAllByRole('tab', { name: /^Por outr/ });
    expect(abas.map((a) => a.textContent)).toEqual(['Por outro militar', 'Por outra função']);
    expect(within(d).getByRole('tab', { name: 'Por outro militar' })).toHaveAttribute('aria-selected', 'true');
    expect(within(d).getByRole('button', { name: /CHARLIE/ })).toBeInTheDocument();
    expect(within(d).getByText('Ponha outro militar no lugar de CABO ou mude CABO de função neste turno.')).toBeInTheDocument();
  });

  it('cada vaga é um botão "{função} do {guarnição}"; clicar pergunta, e "Mudar de função" manda { paraVaga } e fecha', async () => {
    const f = api({ [ROTA_LINHAS]: LINHAS_DO_CABO });
    abrir(ABERTA);
    const d = await abrirAbaDaFuncao();
    expect(within(d).getByRole('button', { name: 'Motorista do ABT' })).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Combatente do ASU' }));
    expect(within(d).getByText('Mudar CABO para Combatente do ASU?')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Mudar de função' }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ paraVaga: { guarnicaoId: 'g-asu', funcaoId: 'f-combatente' } }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Trocar' })).toBeNull());
    // 6.251: o mesmo militar muda de função: só a linha dele é relida
    await waitFor(() => expect(chamadasA(f, ROTA_LINHAS)).toBe(1));
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('"Voltar" da confirmação volta à mesma aba', async () => {
    api();
    abrir(ABERTA);
    const d = await abrirAbaDaFuncao();
    await userEvent.click(within(d).getByRole('button', { name: 'Motorista do ABT' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Voltar' }));
    expect(within(d).getByRole('tab', { name: 'Por outra função' })).toHaveAttribute('aria-selected', 'true');
    expect(within(d).getByRole('button', { name: 'Motorista do ABT' })).toBeInTheDocument();
  });

  it('sem vaga livre, a aba diz isso', async () => {
    api({ 'GET /api/alocacoes/a-1/trocas': { status: 200, corpo: { ...TROCAS, vagas: [] } } });
    abrir(ABERTA);
    const d = await abrirAbaDaFuncao();
    expect(within(d).getByText('Nenhuma outra vaga livre neste turno para ele.')).toBeInTheDocument();
  });

  it('a recusa da API (vaga que ficou completa) aparece no diálogo, que continua aberto', async () => {
    api({ [POST]: { status: 409, corpo: { erro: 'A função Combatente já está completa nesta guarnição.' } } });
    abrir(ABERTA);
    const d = await abrirAbaDaFuncao();
    await userEvent.click(within(d).getByRole('button', { name: 'Combatente do ASU' }));
    await userEvent.click(within(d).getByRole('button', { name: 'Mudar de função' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent('A função Combatente já está completa nesta guarnição.');
    expect(screen.getByRole('dialog', { name: 'Trocar' })).toBeInTheDocument();
  });
});

