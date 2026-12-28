import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, PainelDoDia } from 'contratos';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CelulaDaGrade } from '@/componentes/grade/CelulaDaGrade';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.96, Tarefa 1: a Grade mostra o serviço do militar em outra unidade (com a marca, só para ler) e quem foi trazido de outra unidade. Dezembro de 2026; nomes fictícios.
fixarHoje();

const MES = '2026-12';
const DIA = `${MES}-10`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const DA_3 = { id: 's-pronto-3', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const AQUI: BlocoDaGrade = { alocacaoId: 'a-aqui', servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00' };
const DE_FORA: BlocoDaGrade = { alocacaoId: 'a-fora', servico: DA_3, letra: 'A', inicio: '08:00', fim: '20:00', deOutraUnidade: { unidadeSigla: '3ª SB', emRascunho: false } };
const linha = (nomeGuerra: string, extra: Partial<LinhaDaGrade>): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, ...extra,
});
const DUPLO = linha('DUPLO', { dias: { [DIA]: [DE_FORA] } });
const TRAZ = linha('TRAZ', { foraDoVinculo: DIAS.filter((d) => d.data > `${MES}-12`).map((d) => d.data) });
// MISTO: o vínculo acabou no dia 12; no dia 20 só tem serviço de outra unidade, e no dia 21 tem um serviço desta unidade (e um de fora)
const MISTO = linha('MISTO', { dias: { [`${MES}-20`]: [DE_FORA], [`${MES}-21`]: [AQUI, DE_FORA] }, foraDoVinculo: DIAS.filter((d) => d.data > `${MES}-12`).map((d) => d.data) });
const GRADE: GradeDoMes = { mes: MES, dias: DIAS, grupos: [{ chave: 'outras', nome: 'Externos', linhas: [DUPLO, TRAZ, MISTO] }] };
const painelDe = (extra: Partial<PainelDoDia> = {}): PainelDoDia => ({
  semLancar: null,
  militar: { militarId: 'm-DUPLO', posto: 'SD', nomeGuerra: 'DUPLO', matricula: '100001-1', equipe: null, jornada: 'pronto', cnh: [], voluntarioPjes: false },
  data: DIA, unidadeDeOrigem: '6ª SB / 2º GB', afastamento: null, disponibilidade: [],
  servicos: [{ alocacaoId: 'a-fora', escalaId: 'e-3', escala: 'Ordinário', servico: DA_3, letra: 'A', inicio: '08:00', fim: '20:00', guarnicao: null, funcao: null, acumulaCom: [], deOutraUnidade: { unidadeSigla: '3ª SB', emRascunho: false } }],
  choques: [], opcoes: [], ...extra,
});
const ABERTA = `/grade?mes=${MES}&militar=m-DUPLO&dia=${DIA}`;
const api = (painel: PainelDoDia = painelDe()) =>
  simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: GRADE },
    [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-DUPLO/dias/${DIA}`]: { status: 200, corpo: painel },
  });

describe('grade geral: o serviço de outra unidade', () => {
  it('a célula tem a marca e a dica fixa "Escalado em outra unidade: Pronto A (3ª SB)"', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const celula = await screen.findByRole('button', { name: 'SD DUPLO, dia 10: Escalado em outra unidade: Pronto A (3ª SB)' });
    const marca = celula.querySelector('[data-de-outra-unidade]');
    expect(marca).not.toBeNull();
    expect(marca).toHaveAttribute('title', 'Escalado em outra unidade: Pronto A (3ª SB)');
  });

  it('a legenda explica a marca "escalado em outra unidade"', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const legenda = await screen.findByRole('list', { name: 'Legenda' });
    expect(within(legenda).getByText('Escalado em outra unidade')).toBeInTheDocument();
    // a legenda dos serviços é só dos daqui: o de fora (mesmo nome, outra unidade) não ganha uma cor própria, e o Pronto daqui entra uma vez só
    expect(within(legenda).getAllByText('Pronto')).toHaveLength(1);
  });

  it('o painel do dia mostra o serviço e a unidade de origem, sem Trocar, Permutar nem Remover', async () => {
    api();
    abrir(ABERTA);
    const p = await screen.findByRole('complementary', { name: 'Dia de SD DUPLO' });
    expect(await within(p).findByText('Unidade de origem: 6ª SB / 2º GB')).toBeInTheDocument();
    const servico = within(p).getByRole('listitem', { name: 'Pronto A, 8h às 20h' });
    expect(within(servico).getByText('Escalado em outra unidade (3ª SB)')).toBeInTheDocument();
    for (const nome of ['Trocar', 'Permutar', 'Remover']) expect(within(servico).queryByRole('button', { name: nome })).toBeNull();
  });

  it('o painel de quem é da unidade não traz a linha da unidade de origem', async () => {
    api(painelDe({ unidadeDeOrigem: null }));
    abrir(ABERTA);
    const p = await screen.findByRole('complementary', { name: 'Dia de SD DUPLO' });
    await within(p).findByRole('listitem', { name: 'Pronto A, 8h às 20h' });
    expect(within(p).queryByText(/Unidade de origem/)).toBeNull();
  });

  it('na escolha da permuta o serviço de outra unidade é hachurado e não é alvo', () => {
    render(
      <CelulaDaGrade
        linha={DUPLO}
        dia={10}
        data={DIA}
        blocos={[DE_FORA, { ...AQUI, alocacaoId: 'a-aqui' }]}
        choque={false}
        escolhida={false}
        aoEscolher={() => {}}
        escolha={{ sai: null, motivos: null, aoClicar: () => {} }}
      />,
    );
    const fora = screen.getByRole('button', { name: /Escalado em outra unidade/ });
    expect(fora).toHaveAttribute('aria-disabled', 'true');
    const daqui = screen.getByRole('button', { name: /este serviço sai/ });
    expect(daqui).not.toHaveAttribute('aria-disabled');
  });
});

// 6.95 (item 123.1): o dia fora do vínculo abre como os outros; quem diz que não lança é o painel
describe('grade geral: o trazido de outra unidade', () => {
  it('dia fora do vínculo abre o painel: sem hachura, sem dica e clicável', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const celula = await screen.findByRole('button', { name: 'SD TRAZ, dia 20: sem serviço' });
    expect(celula).toHaveAttribute('data-fora-do-vinculo');
    expect(celula).not.toHaveAttribute('aria-disabled');
    expect(celula).not.toHaveAttribute('title');
    expect(celula).not.toHaveClass('lote-travada');
    const aoEscolher = vi.fn();
    render(<CelulaDaGrade linha={TRAZ} dia={25} data={`${MES}-25`} blocos={[]} choque={false} escolhida={false} aoEscolher={aoEscolher} foraDoVinculo />);
    await userEvent.click(screen.getAllByRole('button', { name: 'SD TRAZ, dia 25: sem serviço' }).at(-1)!);
    expect(aoEscolher).toHaveBeenCalledOnce();
  });

  it('o dia fora do vínculo só com o serviço de outra unidade também abre', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const celula = await screen.findByRole('button', { name: 'SD MISTO, dia 20: Escalado em outra unidade: Pronto A (3ª SB)' });
    expect(celula).not.toHaveAttribute('aria-disabled');
    expect(celula).not.toHaveAttribute('title');
  });
});
