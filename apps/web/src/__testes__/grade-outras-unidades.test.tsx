import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, PainelDoDia } from 'contratos';
import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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
const DE_FORA: BlocoDaGrade = { alocacaoId: 'a-fora', servico: DA_3, letra: 'A', inicio: '08:00', fim: '20:00', deOutraUnidade: { unidadeSigla: '3ª SB' } };
const linha = (nomeGuerra: string, extra: Partial<LinhaDaGrade>): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula: '100001-1', jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, ...extra,
});
const DUPLO = linha('DUPLO', { dias: { [DIA]: [DE_FORA] } });
const TRAZ = linha('TRAZ', { foraDoVinculo: DIAS.filter((d) => d.data > `${MES}-12`).map((d) => d.data) });
const GRADE: GradeDoMes = { mes: MES, dias: DIAS, grupos: [{ chave: 'outras', nome: 'Outras seções', linhas: [DUPLO, TRAZ] }] };
const painelDe = (extra: Partial<PainelDoDia> = {}): PainelDoDia => ({
  militar: { militarId: 'm-DUPLO', posto: 'SD', nomeGuerra: 'DUPLO', matricula: '100001-1', equipe: null, jornada: 'pronto', cnh: [], voluntarioJes: false },
  data: DIA, unidadeDeOrigem: '6ª SB / 2º GB', afastamento: null, disponibilidade: [],
  servicos: [{ alocacaoId: 'a-fora', escalaId: 'e-3', escala: 'Ordinário', servico: DA_3, letra: 'A', inicio: '08:00', fim: '20:00', guarnicao: null, funcao: null, acumulaCom: [], deOutraUnidade: { unidadeSigla: '3ª SB' } }],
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
    // a legenda dos serviços é só dos daqui: o de fora não ganha uma cor própria
    expect(within(legenda).queryByText('Pronto')).toBeNull();
  });

  it('o painel do dia mostra o serviço e a unidade de origem, sem Trocar, Permutar nem Remover', async () => {
    api();
    abrir(ABERTA);
    const p = await screen.findByRole('complementary', { name: 'Dia de SD DUPLO' });
    expect(await within(p).findByText('Unidade de origem: 6ª SB / 2º GB')).toBeInTheDocument();
    const servico = within(p).getByRole('listitem', { name: 'Pronto A, 08h–20h' });
    expect(within(servico).getByText('Escalado em outra unidade (3ª SB)')).toBeInTheDocument();
    for (const nome of ['Trocar', 'Permutar', 'Remover']) expect(within(servico).queryByRole('button', { name: nome })).toBeNull();
  });

  it('o painel de quem é da unidade não traz a linha da unidade de origem', async () => {
    api(painelDe({ unidadeDeOrigem: null }));
    abrir(ABERTA);
    const p = await screen.findByRole('complementary', { name: 'Dia de SD DUPLO' });
    await within(p).findByRole('listitem', { name: 'Pronto A, 08h–20h' });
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

describe('grade geral: o trazido de outra unidade', () => {
  it('os dias fora do vínculo ficam travados; os de dentro, não', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const travada = await screen.findByRole('button', { name: /^SD TRAZ, dia 20: sem serviço/ });
    await waitFor(() => expect(travada).toHaveAttribute('aria-disabled', 'true'));
    expect(travada).toHaveAttribute('title', 'Fora do período em que este militar está nesta unidade.');
    expect(screen.getByRole('button', { name: /^SD TRAZ, dia 5: sem serviço/ })).not.toHaveAttribute('aria-disabled');
  });
});
