import { mesPorExtenso, somarMeses, type Parametro } from 'contratos';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { CHAVES_DAS_PERMUTAS, quantasRelaxadas, TODAS_AS_CHAVES_DAS_PERMUTAS } from '@/lib/regras-das-permutas';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.324 (RN-87): a janela "Regras das permutas" em Configurações da escala › Regras do processo: uma linha na tabela, e na janela as 14 chaves em três blocos, cada uma com valor, "desde" e o "Mudar a partir de…".
const PARAMS = '/api/unidades/u-1sb/parametros';
const mesAtual = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const parametro = (p: Partial<Parametro>): Parametro => ({
  chave: 'CARGA_MENSAL_HORAS', rotulo: 'Carga mensal (horas)', descricao: '', tipo: 'inteiro', valor: 160, vigencia: '', normaReferencia: null, origem: 'padrao', unidadeSigla: null, historico: [], ...p,
});
const ROTULOS: Record<string, string> = {
  PERMUTA_SERVICOS_DIFERENTES: 'Permitir permutas entre serviços diferentes?',
  PERMUTA_FUNCOES_DIFERENTES: 'Permitir permutas entre funções diferentes da guarnição?',
  PERMUTA_DURACOES_DIFERENTES: 'Permitir permutas entre serviços de durações diferentes?',
  PERMUTA_COM_ACUMULO: 'Permitir permutas de serviços com acúmulo de funções?',
  PERMUTA_MESES_DIFERENTES: 'Permitir permutas entre meses diferentes?',
  PERMUTA_SECOES_DIFERENTES: 'Permitir permutas entre seções diferentes?',
  PERMUTA_RELEVAR_AFASTAMENTO: 'Permitir que assuma o serviço quem está afastado?',
  PERMUTA_RELEVAR_CNH: 'Permitir que assuma a vaga quem não tem a CNH dela?',
  PERMUTA_RELEVAR_VOLUNTARIO_PJES: 'Permitir que assuma um PJES quem não é voluntário PJES?',
  PERMUTA_RELEVAR_DIARIA_UNICA: 'Permitir que assuma quem já tem uma diária no dia?',
  PERMUTA_RELEVAR_DESCANSO_PJES: 'Permitir que assuma quem fica sem o descanso depois do PJES ou passa de 24 h de PJES seguidas?',
  PERMUTA_RELEVAR_JORNADA: 'Permitir que assuma quem não é da jornada que tira o serviço?',
  PERMUTA_PEDIDO_SERVICO_PASSADO: 'Permitir que o militar peça permuta de serviço que já passou?',
  PERMUTA_PEDIDO_ESCALA_FECHADA: 'Permitir que o militar peça permuta em escala ainda não aberta?',
};
const PERMUTAS = (ligadas: string[] = [], extra: Record<string, Partial<Parametro>> = {}) =>
  TODAS_AS_CHAVES_DAS_PERMUTAS.map((chave) =>
    parametro({ chave, rotulo: ROTULOS[chave]!, tipo: 'simnao', valor: ligadas.includes(chave), descricao: `Descrição de ${chave}.`, ...extra[chave] }),
  );
const LISTA = (permutas: Parametro[] = PERMUTAS()) => [
  parametro({}),
  parametro({ chave: 'FLEXIBILIDADE_VOLUNTARIADO_HORAS', rotulo: 'Flexibilidade do voluntariado (horas)', valor: 0 }),
  ...permutas,
  parametro({ chave: 'REMESSA_DIA_LIMITE', rotulo: 'Dia-limite da remessa', valor: 5 }),
];
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };

function api(lista: Parametro[] = LISTA(), eu: EuDaApi = GESTOR, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET ${PARAMS}`]: { status: 200, corpo: lista },
    'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [] },
    'GET /api/situacoes-do-militar': { status: 200, corpo: [] },
    'GET /api/funcoes-do-militar': { status: 200, corpo: [] },
    ...extra,
  });
}
const linhaDaTabela = async () => (await screen.findByText('Quais restrições das permutas esta unidade relaxa.')).closest('tr')!;
const abrirJanela = async () => {
  await userEvent.click(within(await linhaDaTabela()).getByRole('button', { name: 'Regras das permutas' }));
  return within(await screen.findByRole('dialog', { name: 'Regras das permutas' }));
};

describe('os agrupamentos da janela (6.324)', () => {
  it('as 14 chaves estão nos três blocos, sem repetir, e a conta de quantas estão relaxadas', () => {
    expect(CHAVES_DAS_PERMUTAS.map((b) => [b.bloco, b.chaves.length])).toEqual([['O par', 6], ['Quem assume o serviço', 6], ['O pedido do militar', 2]]);
    expect(new Set(TODAS_AS_CHAVES_DAS_PERMUTAS).size).toBe(14);
    expect(TODAS_AS_CHAVES_DAS_PERMUTAS).toEqual(Object.keys(ROTULOS));
    const valores = (ligadas: string[]) => new Map(TODAS_AS_CHAVES_DAS_PERMUTAS.map((k) => [k, ligadas.includes(k)] as const));
    expect(quantasRelaxadas(valores([]))).toBe('Nenhuma relaxada');
    expect(quantasRelaxadas(valores(['PERMUTA_COM_ACUMULO']))).toBe('1 relaxada');
    expect(quantasRelaxadas(valores(['PERMUTA_COM_ACUMULO', 'PERMUTA_RELEVAR_CNH', 'PERMUTA_MESES_DIFERENTES']))).toBe('3 relaxadas');
  });
});

describe('a linha "Permutas" na tabela de Regras do processo', () => {
  it('a tabela não lista as chaves das permutas e mostra o botão Regras das permutas', async () => {
    api();
    abrir('/configuracoes-da-escala');
    const linha = await linhaDaTabela();
    expect(within(linha).getByText('Permutas')).toBeInTheDocument();
    expect(within(linha).getByRole('button', { name: 'Regras das permutas' })).toBeInTheDocument();
    for (const rotulo of Object.values(ROTULOS)) expect(screen.queryByText(rotulo)).toBeNull();
    // as outras regras seguem na tabela, na mesma ordem
    expect(screen.getByText('Carga mensal (horas)')).toBeInTheDocument();
    expect(screen.getByText('Dia-limite da remessa')).toBeInTheDocument();
  });

  it('a linha diz quantas estão relaxadas', async () => {
    api(LISTA(PERMUTAS()));
    abrir('/configuracoes-da-escala');
    expect(within(await linhaDaTabela()).getByText('Nenhuma relaxada')).toBeInTheDocument();
  });

  it('com duas chaves ligadas, a linha mostra "2 relaxadas"', async () => {
    api(LISTA(PERMUTAS(['PERMUTA_COM_ACUMULO', 'PERMUTA_RELEVAR_AFASTAMENTO'])));
    abrir('/configuracoes-da-escala');
    expect(within(await linhaDaTabela()).getByText('2 relaxadas')).toBeInTheDocument();
  });

  it('quem só consulta também vê o botão, porque abre a janela só para ver', async () => {
    api(LISTA(), EU_EXEMPLO);
    abrir('/configuracoes-da-escala');
    expect(within(await linhaDaTabela()).getByRole('button', { name: 'Regras das permutas' })).toBeInTheDocument();
  });
});

describe('a janela Regras das permutas', () => {
  it('mostra os três blocos com as 14 chaves, cada uma com rótulo, descrição, valor e desde', async () => {
    api(LISTA(PERMUTAS(['PERMUTA_COM_ACUMULO'], { PERMUTA_MESES_DIFERENTES: { valor: true, origem: 'herdada', vigencia: '2026-11', unidadeSigla: '2º GB' } })));
    abrir('/configuracoes-da-escala');
    const janela = await abrirJanela();
    expect(janela.getByText('Ligada, a regra não barra: a permuta passa com um aviso ao gestor.')).toBeInTheDocument();
    for (const { bloco, chaves } of CHAVES_DAS_PERMUTAS) {
      const secao = within(janela.getByRole('region', { name: bloco }));
      expect(secao.getAllByRole('listitem')).toHaveLength(chaves.length);
      for (const chave of chaves) expect(secao.getByText(ROTULOS[chave]!)).toBeInTheDocument();
    }
    // o valor, a descrição e o "desde" de cada uma
    const acumulo = janela.getByText(ROTULOS.PERMUTA_COM_ACUMULO!).closest('li')!;
    expect(within(acumulo).getByText('Descrição de PERMUTA_COM_ACUMULO.')).toBeInTheDocument();
    expect(within(acumulo).getByText('Sim')).toBeInTheDocument();
    expect(within(acumulo).getByText('padrão do sistema')).toBeInTheDocument();
    const meses = janela.getByText(ROTULOS.PERMUTA_MESES_DIFERENTES!).closest('li')!;
    expect(within(meses).getByText(`desde ${mesPorExtenso('2026-11')}`)).toBeInTheDocument();
    expect(within(meses).getByText('vem do 2º GB')).toBeInTheDocument();
    expect(within(janela.getByText(ROTULOS.PERMUTA_RELEVAR_CNH!).closest('li')!).getByText('Não')).toBeInTheDocument();
  });

  // 6.325 (M5): a janela não tem o cabeçalho "Desde" da tabela, então escreve a palavra, no formato da tabela
  it('o "desde" diz a palavra: "desde janeiro de 2027", "vem do 2º GB" (a herdada) e "padrão do sistema"', async () => {
    api(LISTA(PERMUTAS(['PERMUTA_MESES_DIFERENTES', 'PERMUTA_RELEVAR_CNH'], {
      PERMUTA_MESES_DIFERENTES: { valor: true, origem: 'herdada', vigencia: '2026-11', unidadeSigla: '2º GB' },
      PERMUTA_RELEVAR_CNH: { valor: true, origem: 'propria', vigencia: '2027-01' },
    })));
    abrir('/configuracoes-da-escala');
    const janela = await abrirJanela();
    const linha = (chave: string) => within(janela.getByText(ROTULOS[chave]!).closest('li')!);
    // a herdada: o mês da vigência e de onde vem
    expect(linha('PERMUTA_MESES_DIFERENTES').getByText('desde novembro de 2026')).toBeInTheDocument();
    expect(linha('PERMUTA_MESES_DIFERENTES').getByText('vem do 2º GB')).toBeInTheDocument();
    // a da própria unidade: só o mês
    expect(linha('PERMUTA_RELEVAR_CNH').getByText('desde janeiro de 2027')).toBeInTheDocument();
    expect(linha('PERMUTA_RELEVAR_CNH').queryByText(/^vem d/)).toBeNull();
    // o padrão do sistema não tem mês
    expect(linha('PERMUTA_COM_ACUMULO').getByText('padrão do sistema')).toBeInTheDocument();
    expect(linha('PERMUTA_COM_ACUMULO').queryByText(/^desde /)).toBeNull();
  });

  it('quem pode mudar vê "Mudar a partir de…" e salva pela mesma rota das outras regras', async () => {
    const f = api(LISTA(), GESTOR, { [`POST ${PARAMS}`]: { status: 201, corpo: {} } });
    abrir('/configuracoes-da-escala');
    const janela = await abrirJanela();
    expect(janela.getAllByRole('button', { name: /^Mudar a partir de…/ })).toHaveLength(14);
    await userEvent.click(janela.getByRole('button', { name: `Mudar a partir de…: ${ROTULOS.PERMUTA_RELEVAR_AFASTAMENTO}` }));
    // o formulário abre por cima da janela, que continua aberta
    const campo = await screen.findByLabelText('Novo valor');
    expect(screen.getByRole('dialog', { name: ROTULOS.PERMUTA_RELEVAR_AFASTAMENTO })).toBeInTheDocument();
    // as duas janelas estão abertas (a de baixo fica escondida enquanto o formulário está por cima)
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(2);
    expect(campo).toHaveValue('Não');
    await userEvent.selectOptions(campo, 'Sim');
    const proximo = somarMeses(mesAtual(), 1);
    await userEvent.click(screen.getByRole('button', { name: `Salvar a partir de ${mesPorExtenso(proximo)}` }));
    expect(corpoEnviado(f, `POST ${PARAMS}`)).toEqual({ chave: 'PERMUTA_RELEVAR_AFASTAMENTO', valor: 'Sim', vigencia: proximo });
  });

  it('quem só consulta abre a janela sem os botões de mudar', async () => {
    api(LISTA(), EU_EXEMPLO);
    abrir('/configuracoes-da-escala');
    const janela = await abrirJanela();
    expect(janela.getAllByRole('listitem').length).toBeGreaterThanOrEqual(14);
    expect(janela.queryByRole('button', { name: /Mudar a partir de/ })).toBeNull();
  });
});
