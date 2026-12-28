import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import type { CardDaGuarnicao, DiaDaEscala, EfetivoDoDia, EscalaDoMes, FaixaDoDia, GuarnicaoNoEfetivo, LinhaEscala, OcupanteDaVaga, SemFuncaoNoEfetivo, TrechoNoEfetivo } from 'contratos';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlvoDaVaga, AlvoSemFuncao, DarFuncao, PlacaPegavel } from '@/componentes/dar-funcao/DarFuncao';
import { ProvedorDeResposta } from '@/componentes/resposta/ProvedorDeResposta';
import { pedir } from '@/api/cliente';
import { mesAtual } from '@/lib/meses';
import type { Alvo, LugarNoTurno, Pegavel } from '@/lib/dar-funcao';
import { abrir, chamadasA, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';

// 6.314 (item 43): dar função pelo teclado. Com o militar pego (Enter ou Espaço na placa), o Tab anda só pelas vagas, cada uma diz o que acontece, Enter solta, Esc cancela e o foco volta à placa.
// O núcleo (DarFuncao) é o mesmo da Escala do mês e do Efetivo por dia: os testes do núcleo valem para as duas telas, e uma conferência de cada tela fecha a conta. Dados fictícios.
const FAIXA = { escalaId: 'e1', data: '2026-12-03', inicio: '07:00', fim: '19:00' };
const MOVER = 'POST /api/alocacoes/movimentos';
const ONDE = 'GET /api/teste/onde';
const L_CHEFE: LugarNoTurno = { guarnicaoId: 'g-abt', funcaoId: 'f-chefe', lugar: 'Chefe da ABT', funcao: 'Chefe', guarnicao: 'ABT', cnhExigida: null };
const L_MOTORISTA: LugarNoTurno = { guarnicaoId: 'g-abt', funcaoId: 'f-mot', lugar: 'Motorista da ABT', funcao: 'Motorista', guarnicao: 'ABT', cnhExigida: 'C' };
const L_APH: LugarNoTurno = { guarnicaoId: 'g-aph', funcaoId: 'f-mot', lugar: 'Motorista da APH', funcao: 'Motorista', guarnicao: 'APH', cnhExigida: 'B' };
const L_NOITE: LugarNoTurno = { guarnicaoId: 'g-abt', funcaoId: 'f-aux', lugar: 'Auxiliar da ABT', funcao: 'Auxiliar', guarnicao: 'ABT', cnhExigida: null };
const pegavel = (alocacaoId: string, nome: string, extra: Partial<Pegavel> = {}): Pegavel => ({ alocacaoId, nome, ...FAIXA, motorista: true, cnh: ['C'], de: null, ...extra });
const MACEDO = pegavel('a-macedo', 'SD MACEDO');
const LIMA = pegavel('a-lima', 'CB LIMA', { cnh: ['B'], de: L_APH });
const RAMALHO = pegavel('a-ramalho', '2º SGT RAMALHO', { de: L_CHEFE });
const alvo = (l: LugarNoTurno, ocupante: Pegavel | null = null, extra: Partial<Alvo> = {}): Alvo => ({ ...l, ...FAIXA, ocupante, ...extra });
const MSG_NAO_CABE = 'Não cabe: Outro turno';

/** Onde estão MACEDO e RAMALHO agora, como a tela os recebe da API (o teste muda a resposta depois de gravar, e a tela relê). */
type Onde = { macedo: 'lista' | 'motorista' | 'chefe'; ramalho: 'chefe' | 'lista'; motoristaOcupado: boolean };
const NO_INICIO: Onde = { macedo: 'lista', ramalho: 'chefe', motoristaOcupado: false };

function Corpo() {
  const { data } = useQuery({ queryKey: ['escala-do-mes', 'teste'], queryFn: () => pedir<Onde>('GET', '/api/teste/onde') });
  if (!data) return null;
  const macedo = (de: LugarNoTurno | null) => <PlacaPegavel pegavel={{ ...MACEDO, de }}><span>placa MACEDO</span></PlacaPegavel>;
  const ramalho = (de: LugarNoTurno | null) => <PlacaPegavel pegavel={{ ...RAMALHO, de }}><span>placa RAMALHO</span></PlacaPegavel>;
  const ocupanteDoMotorista = data.motoristaOcupado ? ({ ...LIMA, alocacaoId: 'a-novo', nome: 'CB NOVO', de: L_MOTORISTA } as Pegavel) : null;
  return (
    <main>
      <button type="button">Fora das vagas</button>
      <AlvoSemFuncao {...FAIXA}>
        {data.macedo === 'lista' && macedo(null)}
        {data.ramalho === 'lista' && ramalho(null)}
      </AlvoSemFuncao>
      <AlvoDaVaga alvo={alvo(L_MOTORISTA, ocupanteDoMotorista)}>
        {data.macedo === 'motorista' ? macedo(L_MOTORISTA) : ocupanteDoMotorista ? <span>placa NOVO</span> : <button type="button">Escolher militar para Motorista da ABT</button>}
      </AlvoDaVaga>
      <AlvoDaVaga alvo={alvo(L_CHEFE, data.macedo === 'chefe' ? ({ ...MACEDO, de: L_CHEFE }) : data.ramalho === 'chefe' ? RAMALHO : null)}>
        {data.macedo === 'chefe' ? macedo(L_CHEFE) : data.ramalho === 'chefe' ? ramalho(L_CHEFE) : <button type="button">Escolher militar para Chefe da ABT</button>}
      </AlvoDaVaga>
      <AlvoDaVaga alvo={alvo(L_APH, LIMA)}><PlacaPegavel pegavel={LIMA}><span>placa LIMA</span></PlacaPegavel></AlvoDaVaga>
      <AlvoDaVaga alvo={alvo(L_NOITE, null, { inicio: '19:00', fim: '07:00' })}><button type="button">Escolher militar para Auxiliar da ABT</button></AlvoDaVaga>
    </main>
  );
}

/** A tela de mentira: o GET lê `onde`; o POST de mover leva MACEDO (e, na troca, RAMALHO) ao novo lugar, e a próxima leitura já vem com ele lá. */
let reler: (parte: Partial<Onde>) => Promise<void> = async () => undefined;
/** Portas que o teste fecha para segurar uma resposta (a gravação, ou a leitura que vem depois dela) e abre quando quiser. */
const portas: { gravacao: Promise<void> | null; leitura: Promise<void> | null } = { gravacao: null, leitura: null };
const fecharPorta = () => {
  let abrir!: () => void;
  const espera = new Promise<void>((r) => (abrir = r));
  return { espera, abrir };
};
function montar(depoisDeMover: Partial<Onde> = { macedo: 'motorista' }) {
  portas.gravacao = null;
  portas.leitura = null;
  let onde: Onde = { ...NO_INICIO };
  const f = simularApi({ [MOVER]: { status: 200, corpo: { escalaId: 'e1', mes: '2026-12' } }, [ONDE]: { status: 200, corpo: onde } });
  const padrao = f.getMockImplementation()!;
  f.mockImplementation(async (entrada, init) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    if (url.endsWith('/api/alocacoes/movimentos') && init?.method === 'POST') {
      await portas.gravacao;
      onde = { ...onde, ...depoisDeMover };
    }
    if (url.endsWith('/api/teste/onde')) {
      await portas.leitura;
      return new Response(JSON.stringify(onde), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return padrao(entrada, init);
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // outra pessoa gravou: a resposta da API muda e a tela relê
  reler = async (parte) => {
    onde = { ...onde, ...parte };
    await act(async () => queryClient.invalidateQueries({ queryKey: ['escala-do-mes'] }));
  };
  render(
    <QueryClientProvider client={queryClient}>
      <ProvedorDeResposta>
        <DarFuncao aoMudar={() => undefined}>
          <Corpo />
        </DarFuncao>
      </ProvedorDeResposta>
    </QueryClientProvider>,
  );
  return f;
}
const placa = (nome: string) => screen.getByRole('group', { name: new RegExp(`^${nome}`) });
const pegarPeloTeclado = async (nome = 'SD MACEDO') => {
  await screen.findByText('placa MACEDO');
  placa(nome).focus();
  await userEvent.keyboard('{Enter}');
};
const foco = () => document.activeElement as HTMLElement;
const nomeDaVagaComFoco = () => foco().getAttribute('aria-label');

afterEach(() => cleanup());

describe('com o militar pego pelo teclado', () => {
  it('tabSoAndaPelasVagas: o Tab anda só pelas vagas (as que servem e as que não servem), dá a volta, e o Shift+Tab anda para trás', async () => {
    montar();
    await pegarPeloTeclado();
    const ordem = ['Soltar aqui: Motorista, ABT', 'Trocar com 2º SGT RAMALHO: Chefe, ABT', 'Trocar com CB LIMA: Motorista, APH', MSG_NAO_CABE];
    for (const nome of ordem) {
      await userEvent.tab();
      expect(nomeDaVagaComFoco()).toBe(nome);
    }
    // dá a volta: o Tab não sai das vagas
    await userEvent.tab();
    expect(nomeDaVagaComFoco()).toBe(ordem[0]);
    await userEvent.tab({ shift: true });
    expect(nomeDaVagaComFoco()).toBe(ordem[3]);
    await userEvent.tab({ shift: true });
    expect(nomeDaVagaComFoco()).toBe(ordem[2]);
    // nenhum botão de fora (nem os de dentro das vagas) entrou na volta
    expect(foco()).not.toHaveTextContent('Fora das vagas');
  });

  it('o Tab parte da placa pega: a primeira vaga é a que vem depois dela na tela, e o Shift+Tab, a que vem antes (e não a primeira vaga da tela)', async () => {
    montar();
    await pegarPeloTeclado('CB LIMA');
    // a vaga do LIMA (a 3ª) é a de onde ele saiu e fica fora da volta: depois dela só há a da noite
    await userEvent.tab();
    expect(nomeDaVagaComFoco()).toBe(MSG_NAO_CABE);
    await userEvent.keyboard('{Escape}');
    await userEvent.keyboard('{Enter}');
    await userEvent.tab({ shift: true });
    expect(nomeDaVagaComFoco()).toBe('Trocar com 2º SGT RAMALHO: Chefe, ABT');
  });

  it('vagaDizOQueAcontece: "Soltar aqui" na livre que serve, "Trocar com" na ocupada que serve e "Não cabe" na que não serve', async () => {
    montar();
    await pegarPeloTeclado();
    expect(screen.getByRole('button', { name: 'Soltar aqui: Motorista, ABT' })).toHaveAttribute('data-estado', 'cabe');
    expect(screen.getByRole('button', { name: 'Trocar com 2º SGT RAMALHO: Chefe, ABT' })).toHaveAttribute('data-estado', 'troca');
    expect(screen.getByRole('button', { name: MSG_NAO_CABE })).toHaveAttribute('data-estado', 'nao');
  });

  it('enterSolta: Enter na vaga que serve solta (a gravação sai) e o aviso diz para onde foi', async () => {
    const f = montar();
    await pegarPeloTeclado();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(await screen.findByText('SD MACEDO foi para Motorista da ABT.')).toBeInTheDocument();
  });

  it('enterSolta: Enter na vaga que não serve dá o recado de sempre, na área lida pelo leitor, e o militar continua pego', async () => {
    const f = montar();
    await pegarPeloTeclado();
    await userEvent.tab({ shift: true });
    expect(nomeDaVagaComFoco()).toBe(MSG_NAO_CABE);
    await userEvent.keyboard('{Enter}');
    expect(within(screen.getByRole('status')).getByText('SD MACEDO não cabe nesta vaga: outro turno.')).toBeInTheDocument();
    expect(chamadasA(f, MOVER)).toBe(0);
    expect(screen.getByRole('status')).toHaveTextContent('Escolha a vaga para SD MACEDO');
  });

  it('escCancelaEVolta: Esc cancela, ninguém se move e o foco volta à placa de onde ele saiu', async () => {
    const f = montar();
    await pegarPeloTeclado();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('status')).toBeNull();
    expect(chamadasA(f, MOVER)).toBe(0);
    expect(foco()).toBe(placa('SD MACEDO'));
    // fora do modo, as vagas voltam a ser o que eram: sem nome de vaga nem parada própria
    expect(screen.queryByRole('button', { name: /^Soltar aqui/ })).toBeNull();
  });

  it('focoNaPlacaDepoisDeSoltar: depois de gravar e a tela reler, o foco está na placa do militar, já na vaga nova', async () => {
    montar({ macedo: 'motorista' });
    await pegarPeloTeclado();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await screen.findByText('SD MACEDO foi para Motorista da ABT.');
    await waitFor(() => expect(foco()).toBe(placa('SD MACEDO')));
    // a placa nova é a da vaga do Motorista
    expect(within(foco().closest('[data-alvo]') as HTMLElement).queryByText('placa MACEDO')).not.toBeNull();
  });

  it('focoNaPlacaDePegoNaTroca: na troca, o foco fica na placa de quem foi pego (e não na do outro), e cancelar a pergunta o devolve à origem', async () => {
    montar({ macedo: 'chefe', ramalho: 'lista' });
    await pegarPeloTeclado();
    await userEvent.tab();
    await userEvent.tab();
    expect(nomeDaVagaComFoco()).toBe('Trocar com 2º SGT RAMALHO: Chefe, ABT');
    await userEvent.keyboard('{Enter}');
    // cancelar a pergunta: a placa de onde ele saiu
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(foco()).toBe(placa('SD MACEDO')));
    // de novo, e agora troca
    await userEvent.keyboard('{Enter}');
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await responderConfirmacao('Trocar');
    await screen.findByText('SD MACEDO e 2º SGT RAMALHO trocaram de lugar; 2º SGT RAMALHO ficou sem função.');
    await waitFor(() => expect(foco()).toBe(placa('SD MACEDO')));
    expect(within(foco().closest('[data-alvo]') as HTMLElement).queryByText('placa MACEDO')).not.toBeNull();
  });

  it('a lista "sem função" também é parada do Tab para quem veio de uma vaga, e Enter tira a função (o militar continua no turno)', async () => {
    const f = montar();
    await pegarPeloTeclado('2º SGT RAMALHO');
    let achou = false;
    for (let i = 0; i < 6 && !achou; i++) {
      await userEvent.tab();
      achou = nomeDaVagaComFoco() === 'Soltar aqui: sem função, continua no turno';
    }
    expect(achou).toBe(true);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
    expect(await screen.findByText('2º SGT RAMALHO saiu de Chefe da ABT e continua no turno, sem função.')).toBeInTheDocument();
  });

  it('uma vaga que passou a ter dono enquanto ele está pego mostra o texto novo quando recebe o foco', async () => {
    montar();
    await pegarPeloTeclado();
    await userEvent.tab();
    expect(nomeDaVagaComFoco()).toBe('Soltar aqui: Motorista, ABT');
    // outra pessoa gravou alguém no Motorista da ABT: a tela relê e a vaga, que já está com o foco, muda de texto
    await reler({ motoristaOcupado: true });
    await waitFor(() => expect(nomeDaVagaComFoco()).toBe('Trocar com CB NOVO: Motorista, ABT'));
  });
});

describe('sem o teclado, nada muda', () => {
  it('pegar pelo teclado e cancelar não deixa o próximo clique de mouse no modo do teclado', async () => {
    montar();
    await pegarPeloTeclado();
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('status')).toBeNull();
    await userEvent.click(placa('2º SGT RAMALHO'));
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Soltar aqui/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Trocar com/ })).toBeNull();
  });

  it('o Enter numa placa que o clique da vaga consome (já há alguém pego pelo mouse) também não deixa a marca do teclado', async () => {
    montar();
    await screen.findByText('placa MACEDO');
    await userEvent.click(placa('SD MACEDO'));
    // o Enter na placa do RAMALHO vira um clique, que a vaga dele (onde MACEDO cabe) toma para si: abre a pergunta da troca, sem passar pela placa
    placa('2º SGT RAMALHO').focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await userEvent.click(placa('CB LIMA'));
    expect(screen.queryByRole('button', { name: /^Soltar aqui/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Trocar com/ })).toBeNull();
  });

  it('pegar com o clique não põe papel nem nome nas vagas, e o Tab segue o caminho de sempre', async () => {
    montar();
    await screen.findByText('placa MACEDO');
    await userEvent.click(placa('SD MACEDO'));
    expect(screen.queryByRole('button', { name: /^Soltar aqui/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Escolher militar para Motorista da ABT' }).closest('[data-alvo]')).not.toHaveAttribute('role');
    await userEvent.tab();
    expect(foco()).not.toHaveAttribute('data-alvo');
  });
});

describe('o foco e o tempo (revisão da 6.314)', () => {
  it('o foco que espera a placa nova não é tirado de quem foi digitar em outro lugar enquanto a tela relia', async () => {
    montar({ macedo: 'motorista' });
    await pegarPeloTeclado();
    const leitura = fecharPorta();
    portas.leitura = leitura.espera;
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await screen.findByText('SD MACEDO foi para Motorista da ABT.');
    // a pessoa foi para outro campo antes de a leitura voltar
    const campo = document.createElement('input');
    document.body.appendChild(campo);
    campo.focus();
    leitura.abrir();
    await screen.findByText('placa MACEDO');
    await new Promise((r) => setTimeout(r, 50));
    expect(foco()).toBe(campo);
    campo.remove();
  });

  it('o prazo de espera do foco só conta depois da gravação: o motivo do passado pode demorar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      montar({ macedo: 'motorista' });
      await pegarPeloTeclado();
      const gravacao = fecharPorta();
      portas.gravacao = gravacao.espera;
      await userEvent.tab();
      await userEvent.keyboard('{Enter}');
      // a gravação fica parada mais do que o prazo de espera do foco (a pessoa escreve o motivo)
      await act(async () => {
        vi.advanceTimersByTime(20_000);
      });
      gravacao.abrir();
      await screen.findByText('SD MACEDO foi para Motorista da ABT.');
      await waitFor(() => expect(foco()).toBe(placa('SD MACEDO')));
    } finally {
      vi.useRealTimers();
    }
  });
});

/* ---------- as duas telas ---------- */

describe('na Escala do mês', () => {
  const MES = mesAtual();
  const ocupante = (nome: string, extra: Partial<OcupanteDaVaga> = {}): OcupanteDaVaga => ({
    alocacaoId: `a-${nome}`, acumuloId: null, acumulaCom: [], militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, motorista: true, cnh: ['D'],
    servico: { id: 's1', nome: 'Pronto', cor: '#2F8F5B' }, letra: 'A', matricula: '100001-1', ...extra,
  });
  const card = (comb: OcupanteDaVaga[]): CardDaGuarnicao => ({
    guarnicaoId: 'g-abt', nome: 'ABT', viatura: 'ABT-01', prioridade: 1, completa: false, faltam: [],
    funcoes: [{ funcaoId: 'f-comb', funcao: 'Combatente', minimo: 1, maximo: 2, cnhExigida: null, ocupantes: comb }],
  });
  const faixa = (c: CardDaGuarnicao, semPosto: OcupanteDaVaga[]): FaixaDoDia => ({
    inicio: '08:00', fim: '20:00', noturna: false, turnos: [{ turnoId: 't-a', servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra: 'A' }], guarnicoes: [c], semPosto, removidos: [],
  });
  const dia = (n: number, faixas: FaixaDoDia[]): DiaDaEscala => ({ data: `${MES}-0${n}`, diaDaSemana: n % 7, feriado: null, faixas, obrigatoriasVazias: 0, metasAbaixo: [] });
  const SOLTO = ocupante('SOLTO');
  const COMB = ocupante('COMB', { motorista: false, cnh: [] });
  const ESCALA: EscalaDoMes = {
    escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [dia(1, [faixa(card([COMB]), [SOLTO])]), dia(2, [faixa(card([]), [])])],
    resumo: { preenchidas: 1, obrigatorias: 1, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false,
  };
  const LISTA: LinhaEscala[] = [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }];

  it('o Tab anda pelas vagas de toda a escala, cada uma com o nome certo, e Enter solta', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: LISTA },
      [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: ESCALA },
      [MOVER]: { status: 200, corpo: { escalaId: 'e1', mes: MES } },
    });
    abrir('/escala-do-mes');
    const dia1 = within(await screen.findByRole('region', { name: 'Dia 1' }));
    dia1.getByRole('group', { name: /^SD SOLTO/ }).focus();
    await userEvent.keyboard('{Enter}');
    // a lista "Alocados sem função" vem depois das vagas do cartão: o Tab segue para o que vem depois dela (as vagas do dia 2, que não servem a quem é do dia 1)
    await userEvent.tab();
    expect(nomeDaVagaComFoco()).toBe('Não cabe: Outro dia');
    // o Shift+Tab volta para as vagas do cartão do dia dele: a livre e, antes dela, a de quem já está lá (que serve: troca)
    await userEvent.keyboard('{Escape}');
    await userEvent.keyboard('{Enter}');
    await userEvent.tab({ shift: true });
    expect(nomeDaVagaComFoco()).toBe('Soltar aqui: Combatente, ABT');
    await userEvent.tab({ shift: true });
    expect(nomeDaVagaComFoco()).toBe('Trocar com SD COMB: Combatente, ABT');
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
  });
});

describe('no Efetivo por dia', () => {
  const DIA = '2026-12-03';
  const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B' };
  const livre = (inicio: number, fim: number, faixa: [string, string]): TrechoNoEfetivo => ({ inicio, fim, ocupante: null, opcoes: [{ escalaId: 'e1', escala: 'Ordinário', inicio: faixa[0], fim: faixa[1] }] });
  const ABT: GuarnicaoNoEfetivo = {
    guarnicaoId: 'g-abt', nome: 'ABT', viatura: 'ABT-01', ordem: 1, ativada: true, horarios: [{ inicio: '08:00', fim: '20:00' }], faltas: [], alocados: 0,
    funcoes: [{ funcaoId: 'f-chefe', funcao: 'Chefe', minimo: 1, cnhExigida: null, linhas: [[livre(480, 1200, ['08:00', '20:00'])]] }],
  };
  const SOLTO: SemFuncaoNoEfetivo['militares'][number] = { alocacaoId: 'a-SOLTO', militarId: 'm-SOLTO', posto: 'SD', nomeGuerra: 'SOLTO', servico: PRONTO, motorista: true, cnh: ['D'] };
  const EFETIVO: EfetivoDoDia = {
    data: DIA, meta: { origem: 'padrao', total: 1, ativadas: 1 }, guarnicoes: [ABT], desativadas: [], cotas: [], semEscala: [],
    semFuncao: [{ escalaId: 'e1', escala: 'Ordinário', inicio: '08:00', fim: '20:00', militares: [SOLTO] }],
  };

  it('a vaga livre do cartão diz "Soltar aqui: função, guarnição", e Enter solta', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: EFETIVO },
      'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
      [MOVER]: { status: 200, corpo: { escalaId: 'e1', mes: '2026-12' } },
    });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const placaSolto = await screen.findByRole('group', { name: /^SD SOLTO/ });
    placaSolto.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.tab();
    expect(nomeDaVagaComFoco()).toBe('Soltar aqui: Chefe, ABT');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(chamadasA(f, MOVER)).toBe(1));
  });
});
