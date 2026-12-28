import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, OpcaoDeServico, PainelDoDia } from 'contratos';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AdicionarServico } from '@/componentes/grade/AdicionarServico';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.71: o expediente do Adm é só o serviço "Expediente" lançado pela pré-escala. A Grade e o painel do dia o tratam como qualquer serviço: sem bloco cinza nem item
// "Expediente do ADM" na legenda, e o lançado sai por "Remover". Também fica aqui o defeito do JES que virava Saldo. Dezembro de 2026, o ADM no dia 10 (quinta).
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const DIA = `${MES}-10`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const EXPEDIENTE = { id: 's-exp', nome: 'Expediente', cor: '#8A94A1', tipo: 'ordinario' as const };
const BLOCO: BlocoDaGrade = { alocacaoId: 'a-exp', servico: EXPEDIENTE, letra: 'A', inicio: '08:00', fim: '16:00' };
const ADM: LinhaDaGrade = {
  militarId: 'm-ADM', posto: 'SD', nomeGuerra: 'ADM', matricula: '100801-1', jornada: 'adm', dias: { [DIA]: [BLOCO] }, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0,
};
const GRADE: GradeDoMes = { mes: MES, dias: DIAS, grupos: [{ chave: 'adm', nome: 'ADM', linhas: [ADM] }] };
const opcao = (o: Partial<OpcaoDeServico>): OpcaoDeServico => ({
  escalaId: 'e-ord', escala: 'Ordinário', inicio: '08:00', fim: '20:00', guarnicaoId: null, guarnicao: null, funcaoId: null, funcao: null,
  servicos: [], semVoluntariado: false, ordinario: true, ...o,
});
const pronto = { servicoId: 's-pronto', turnoId: 't-pronto', nome: 'Pronto', semVoluntariado: false };
const jes = { servicoId: 's-jes', turnoId: 't-jes', nome: 'JES', semVoluntariado: true };
const saldo = { servicoId: 's-saldo', turnoId: 't-saldo', nome: 'Saldo', semVoluntariado: false };
const PAINEL: PainelDoDia = {
  semLancar: null,
  militar: { militarId: 'm-ADM', posto: 'SD', nomeGuerra: 'ADM', matricula: '100801-1', equipe: null, jornada: 'adm', cnh: [], voluntarioPjes: true },
  data: DIA,
  afastamento: null,
  disponibilidade: [],
  servicos: [{ alocacaoId: 'a-exp', escalaId: null, escala: '', servico: EXPEDIENTE, letra: 'A', inicio: '08:00', fim: '16:00', guarnicao: null, funcao: null, acumulaCom: [] }],
  choques: [],
  opcoes: [],
};
const ROTA_GRADE = `GET /api/unidades/u-1sb/grade/${MES}`;
const ROTA_PAINEL = `GET /api/unidades/u-1sb/grade/${MES}/militares/m-ADM/dias/${DIA}`;
const ABERTA = `/grade?mes=${MES}&militar=m-ADM&dia=${DIA}`;
const api = (painel: PainelDoDia, extra: Parameters<typeof simularApi>[0] = {}) =>
  simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO }, [ROTA_GRADE]: { status: 200, corpo: GRADE }, [ROTA_PAINEL]: { status: 200, corpo: painel }, ...extra });
const painel = () => screen.findByRole('complementary', { name: 'Dia de SD ADM' });

describe('o expediente lançado no painel do dia (6.71)', () => {
  it('sai por "Remover", como qualquer serviço: sem "Tirar do expediente" e sem janela de confirmação', async () => {
    const f = api(PAINEL, { 'DELETE /api/alocacoes/a-exp': { status: 200, corpo: {} } });
    abrir(ABERTA);
    const servico = within(await painel()).getByRole('listitem', { name: 'Expediente A, 8h às 16h' });
    expect(within(servico).queryByRole('button', { name: 'Tirar do expediente' })).toBeNull();
    await userEvent.click(within(servico).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-exp')).toBe(1));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('não traz a frase da pré-escala, como os outros serviços do painel do dia (6.74)', async () => {
    api(PAINEL);
    abrir(ABERTA);
    const servico = within(await painel()).getByRole('listitem', { name: 'Expediente A, 8h às 16h' });
    expect(within(servico).queryByText('Ele não volta para este turno quando a pré-escala for gerada de novo.')).toBeNull();
  });
});

describe('a Grade sem o expediente calculado (6.71)', () => {
  it('o expediente lançado é um quadrado comum, na cor do cadastro; a legenda não tem "Expediente do ADM", só o nome do serviço', async () => {
    api(PAINEL);
    abrir(`/grade?mes=${MES}`);
    const celula = await screen.findByRole('button', { name: 'SD ADM, dia 10: Expediente A' });
    expect(celula).toBeInTheDocument();
    const legenda = await screen.findByRole('list', { name: 'Legenda' });
    expect(within(legenda).queryByText('Expediente do ADM')).toBeNull();
    expect(within(legenda).getByText('Expediente')).toBeInTheDocument();
  });

  it('sem nenhum lançado, a linha do Adm fica vazia: o nome da célula é "sem serviço" e a legenda não aparece', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: { ...GRADE, grupos: [{ chave: 'adm', nome: 'ADM', linhas: [{ ...ADM, dias: {} }] }] } },
    });
    abrir(`/grade?mes=${MES}`);
    expect(await screen.findByRole('button', { name: 'SD ADM, dia 10: sem serviço' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Legenda' })).toBeNull();
  });
});

// 6.71 (e 6.261): cada serviço é um grupo com a lista de turnos própria; o JES escolhido é o JES que vai no pedido, e o Saldo nunca o substitui
describe('o defeito do JES que virava Saldo (6.71)', () => {
  const OPCOES = [opcao({ servicos: [pronto, jes, saldo] })];
  const aoEscalar = () => {
    const chamadas: { turnoId: string }[][] = [];
    return { chamadas, registrar: async (itens: { turnoId: string }[]) => { chamadas.push(itens); return { ok: true as const }; } };
  };

  it('o JES escolhido na lista do turno é o que vai no pedido, mesmo depois de as opções chegarem de novo', async () => {
    const { chamadas, registrar } = aoEscalar();
    const { rerender } = render(<AdicionarServico opcoes={OPCOES} salvando={false} aoEscalar={registrar} />);
    await userEvent.selectOptions(screen.getByLabelText('Turno de JES'), 't-jes');
    // as opções chegam de novo (outra busca do painel): mesmos serviços, outro objeto, a ordem que a API mandar
    rerender(<AdicionarServico opcoes={[opcao({ servicos: [saldo, pronto, jes] })]} salvando={false} aoEscalar={registrar} />);
    expect(screen.getByLabelText('Turno de JES')).toHaveValue('t-jes');
    await userEvent.click(screen.getByRole('button', { name: /^Escalar/ }));
    expect(chamadas.map((c) => c.map((i) => i.turnoId))).toEqual([['t-jes']]);
  });

  it('se o serviço escolhido sai da lista, o pedido não o leva: só o que está na tela entra (e sem nenhum turno, nada é pedido)', async () => {
    const { chamadas, registrar } = aoEscalar();
    const { rerender } = render(<AdicionarServico opcoes={OPCOES} salvando={false} aoEscalar={registrar} />);
    await userEvent.selectOptions(screen.getByLabelText('Turno de JES'), 't-jes');
    rerender(<AdicionarServico opcoes={[opcao({ servicos: [pronto, saldo] })]} salvando={false} aoEscalar={registrar} />);
    expect(screen.queryByLabelText('Turno de JES')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Escalar/ }));
    expect(chamadas).toEqual([]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha ao menos um turno');
  });

  it('no painel (já sem o expediente, com as opções): escolher JES e escalar manda o turno do JES', async () => {
    const POST = `POST /api/unidades/u-1sb/grade/${MES}/militares/m-ADM/dias/${DIA}/alocacoes`;
    const f = api({ ...PAINEL, servicos: [], opcoes: OPCOES }, { [POST]: { status: 201, corpo: { alocacoes: ['a-nova'], linhas: { grupos: [{ chave: 'adm', linhas: [ADM] }] } } } });
    abrir(ABERTA);
    const p = await painel();
    await userEvent.click(within(p).getByRole('button', { name: 'Adicionar serviço neste dia' }));
    await userEvent.selectOptions(within(p).getByLabelText('Turno de JES'), 't-jes');
    await userEvent.click(within(p).getByRole('button', { name: /^Escalar/ }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ itens: [{ escalaId: 'e-ord', turnoId: 't-jes', guarnicaoId: null, funcaoId: null }] }));
  });
});

// 6.106 (item 109): o serviço sem escala é opção do painel do dia, sem escala nem guarnição para escolher
describe('o serviço sem escala no painel do dia (6.106)', () => {
  const semEscala = (turnoId: string, nome: string) => opcao({ escalaId: null, escala: 'Sem escala', semEscala: true, inicio: '08:00', fim: '16:00', servicos: [{ servicoId: `s-${turnoId}`, turnoId, nome, letra: 'A', semVoluntariado: false }] });

  it('o lançado aparece como "Sem escala"', async () => {
    api(PAINEL);
    abrir(ABERTA);
    expect(within(await painel()).getByRole('listitem', { name: 'Expediente A, 8h às 16h' })).toHaveTextContent('Sem escala');
  });

  // a troca é das escalas: num serviço sem escala a janela abriria vazia
  it('o serviço sem escala, o Expediente inclusive, não tem "Trocar"; "Remover" fica', async () => {
    api(PAINEL);
    abrir(ABERTA);
    const servico = within(await painel()).getByRole('listitem', { name: 'Expediente A, 8h às 16h' });
    expect(within(servico).queryByRole('button', { name: 'Trocar' })).toBeNull();
    expect(within(servico).getByRole('button', { name: 'Remover' })).toBeInTheDocument();
  });

  it('oferece "Expediente" sem pedir vaga, e escalar manda a escala nula e o turno, sem guarnição nem função', async () => {
    const POST = `POST /api/unidades/u-1sb/grade/${MES}/militares/m-ADM/dias/${DIA}/alocacoes`;
    const f = api({ ...PAINEL, servicos: [], opcoes: [semEscala('t-exp', 'Expediente')] }, { [POST]: { status: 201, corpo: { alocacoes: ['a-nova'], linhas: { grupos: [{ chave: 'adm', linhas: [ADM] }] } } } });
    abrir(ABERTA);
    const p = await painel();
    await userEvent.click(within(p).getByRole('button', { name: 'Adicionar serviço neste dia' }));
    expect(within(p).getByRole('heading', { name: 'Expediente' })).toBeInTheDocument();
    await userEvent.selectOptions(within(p).getByLabelText('Turno de Expediente'), 't-exp');
    expect(within(within(p).getByLabelText('Função de Expediente')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Sem função']);
    await userEvent.click(within(p).getByRole('button', { name: /^Escalar/ }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ itens: [{ escalaId: null, turnoId: 't-exp', guarnicaoId: null, funcaoId: null }] }));
  });

  it('dois serviços sem escala no mesmo horário são dois grupos', () => {
    render(<AdicionarServico opcoes={[semEscala('t-exp', 'Expediente'), semEscala('t-plantao', 'Plantão')]} salvando={false} aoEscalar={async () => ({ ok: true })} />);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Expediente', 'Plantão']);
  });
});
