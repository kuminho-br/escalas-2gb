import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, PainelDoDia } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.95, Tarefa 5: a Grade mostra o efetivo do alcance com a origem e a busca acha quem não está no mês. Dezembro de 2026; nomes fictícios.
fixarHoje();

const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: dia(i + 1), diaDaSemana: (2 + i) % 7, feriado: null }));
const DE_FORA: BlocoDaGrade = { alocacaoId: 'a-fora', servico: { id: 's-pronto-2', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' }, letra: 'A', inicio: '08:00', fim: '20:00', deOutraUnidade: { unidadeSigla: '2ª SB', emRascunho: false } };
const linha = (nomeGuerra: string, matricula: string, extra: Partial<LinhaDaGrade> = {}): LinhaDaGrade => ({
  militarId: `m-${nomeGuerra}`, posto: 'SD', nomeGuerra, matricula, jornada: 'pronto', dias: {}, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, ...extra,
});
const GRADE: GradeDoMes = {
  mes: MES, dias: DIAS,
  grupos: [
    { chave: 'eq-alfa', nome: 'Alfa', linhas: [linha('CABO', '100001-1')] },
    { chave: 'alcance:u-da', nome: 'Efetivo da DA', linhas: [linha('ALFA', '100002-2', { jornada: 'adm', origem: 'DA · ADM' }), linha('BRAVO', '100003-3', { origem: 'DA · Alfa' })] },
  ],
};
const ZULU = linha('ZULU', '100099-9', { foraDoVinculo: DIAS.map((d) => d.data), dias: { [dia(7)]: [DE_FORA] } });
const PAINEL: PainelDoDia = {
  semLancar: 'Fora do período em que este militar está nesta unidade.', militar: { militarId: 'm-ZULU', posto: 'SD', nomeGuerra: 'ZULU', matricula: '100099-9', equipe: null, jornada: 'pronto', cnh: [], voluntarioPjes: false },
  data: dia(7), unidadeDeOrigem: '2ª SB / 2º GB', afastamento: null, disponibilidade: [], servicos: [], choques: [], opcoes: [],
};
const ROTA_BUSCA = `GET /api/unidades/u-1sb/grade/${MES}/busca`;
const api = (achados: LinhaDaGrade[] = [ZULU]) =>
  simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/grade/${MES}`]: { status: 200, corpo: GRADE },
    [ROTA_BUSCA]: { status: 200, corpo: achados },
    [`GET /api/unidades/u-1sb/grade/${MES}/militares/m-ZULU/dias/${dia(7)}`]: { status: 200, corpo: PAINEL },
  });
const buscas = (f: ReturnType<typeof api>) =>
  f.mock.calls.map(([e]) => new URL(String(e instanceof Request ? e.url : e), 'http://x')).filter((u) => u.pathname.endsWith('/busca')).map((u) => u.searchParams.get('texto'));
const linhaDe = (id: string) => document.querySelector<HTMLElement>(`tr[data-militar="${id}"]`)!;
const grupos = () => [...document.querySelectorAll('tr[data-grupo]')].map((t) => t.getAttribute('data-grupo'));
const digitar = async (rotulo: string, texto: string) => userEvent.type(await screen.findByRole('searchbox', { name: rotulo }), texto);

describe('a Grade com o efetivo do alcance', () => {
  it('mostra o grupo do alcance com a origem', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    expect(await screen.findByRole('button', { name: 'Recolher Efetivo da DA' })).toBeInTheDocument();
    expect(within(linhaDe('m-ALFA')).getByText(/DA · ADM/)).toBeInTheDocument();
    expect(within(linhaDe('m-BRAVO')).getByText(/DA · Alfa/)).toBeInTheDocument();
    expect(linhaDe('m-CABO')).not.toHaveTextContent('DA ·');
  });

  it('a busca acrescenta os achados no fim, e a célula deles abre o painel', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    await digitar('Buscar militar', 'zulu');
    expect(await screen.findByRole('button', { name: 'Recolher Achados pela busca' })).toBeInTheDocument();
    expect(grupos().at(-1)).toBe('busca');
    expect(screen.queryByText('Ninguém com esse nome nas equipes escolhidas.')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^SD ZULU, dia 7:/ }));
    const p = await screen.findByRole('complementary', { name: 'Dia de SD ZULU' });
    expect(await within(p).findByText('Fora do período em que este militar está nesta unidade.')).toBeInTheDocument();
  });

  // com o grupo do alcance e os Externos, os segmentos passam da largura a 768 px com o menu aberto: a caixa quebra a linha em vez de cortar o último
  it('o filtro de equipes quebra a linha quando não cabe, em vez de cortar o último', async () => {
    api();
    abrir(`/grade?mes=${MES}`);
    const caixa = await screen.findByRole('group', { name: 'Equipe' });
    expect(caixa).toHaveClass('md:flex', 'md:flex-wrap');
    for (const b of within(caixa).getAllByRole('button')) expect(b).toHaveClass('md:grow');
  });

  it('a busca espera a pessoa parar de digitar', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    await digitar('Buscar militar', 'zulu');
    await waitFor(() => expect(buscas(f)).toEqual(['zulu']));
  });

  it('as duas caixas somam os achados sem repetir', async () => {
    const f = api();
    abrir(`/grade?mes=${MES}`);
    await digitar('Buscar militar', 'zulu');
    await digitar('Buscar outro militar', 'zul');
    await waitFor(() => expect(buscas(f)).toContain('zul'));
    await screen.findByRole('button', { name: 'Recolher Achados pela busca' });
    expect(document.querySelectorAll('tr[data-militar="m-ZULU"]')).toHaveLength(1);
  });

  it('os achados aparecem mesmo com o filtro de equipes, e não entram nele', async () => {
    api();
    abrir(`/grade?mes=${MES}&equipes=${encodeURIComponent(JSON.stringify(['eq-alfa']))}`);
    await digitar('Buscar militar', 'zulu');
    await screen.findByRole('button', { name: 'Recolher Achados pela busca' });
    expect(within(screen.getByRole('group', { name: 'Equipe' })).queryByRole('button', { name: /Achados/ })).toBeNull();
  });
});
