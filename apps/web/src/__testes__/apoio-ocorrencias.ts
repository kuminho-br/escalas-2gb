// Os dados fictícios das telas de ocorrências (6.210.2). Nada daqui é real: nomes, viaturas, telefones e endereços são inventados. O dia de serviço é 14/12/2026.
import type { CatalogosDeOcorrencias, EmpenhoDaOcorrencia, GuarnicaoDoDia, GuarnicaoResumo, HorarioDaGuarnicao, Ocorrencia, ServicoDeOcorrencias } from 'contratos';
import { afterAll, beforeEach, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { EU_EXEMPLO, simularApi } from './apoio';

export const quando = (hhmm: string) => `2026-12-14T${hhmm.replace('h', ':')}:00.000-03:00`;

/**
 * O "agora" das telas: 14/12 às 18h52, depois de todos os horários dos dados. Só o `Date` é falso (como o `fixarHoje`, que para ao meio-dia e deixaria tudo no futuro).
 * Chame no alto do arquivo de teste.
 */
export function noDiaDoServico() {
  const instalar = () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(quando('18h52')));
  };
  instalar();
  beforeEach(instalar);
  afterAll(() => {
    vi.useRealTimers();
  });
}

const SB1 = { id: 'u-1sb', sigla: '1ª SB' };
const SB2 = { id: 'u-2sb', sigla: '2ª SB' };

export const CATALOGOS: CatalogosDeOcorrencias = {
  naturezas: [
    {
      id: 'n-inc',
      nome: 'Incêndio',
      grupos: [
        { id: 'g-veg', nome: 'Incêndio em vegetação', subgrupos: [{ id: 's-terreno', nome: 'Incêndio em terreno baldio', pedeArea: true }, { id: 's-mata', nome: 'Incêndio em mata', pedeArea: true }] },
        { id: 'g-edif', nome: 'Incêndio em edificação', subgrupos: [{ id: 's-resid', nome: 'Incêndio em residência', pedeArea: false }] },
      ],
    },
    { id: 'n-aph', nome: 'Atendimento pré-hospitalar', grupos: [{ id: 'g-tran', nome: 'Acidente de trânsito', subgrupos: [{ id: 's-moto', nome: 'Queda de moto', pedeArea: false }] }] },
  ],
  motivos: [
    { id: 'm-anulada', nome: 'Anulada', contaNoMapa: 'nao_conta', exigeClassificacao: false },
    { id: 'm-atendida', nome: 'Atendida', contaNoMapa: 'pela_natureza', exigeClassificacao: true },
    { id: 'm-trote', nome: 'Trote', contaNoMapa: 'linha_propria', exigeClassificacao: false },
  ],
  municipios: [
    { codigoIbge: '2602803', nome: 'Caruaru', unidadeId: 'u-1sb' },
    { codigoIbge: '2601904', nome: 'Bezerros', unidadeId: 'u-2sb' },
  ],
  unidades: [
    { ...SB1, atuaEmQualquerLugar: false },
    { ...SB2, atuaEmQualquerLugar: false },
  ],
  // o grupamento no alto e as duas SBs debaixo dele (a árvore da escolha da SB)
  arvore: [{ id: 'u-2gb', sigla: '2º GB', maeId: null }, { ...SB1, maeId: 'u-2gb' }, { ...SB2, maeId: 'u-2gb' }],
};

export function guarnicaoResumo(id: string, viatura: string, sb = SB1, tipo = 'ABT'): GuarnicaoResumo {
  return { id, nome: viatura, unidadeId: sb.id, unidadeSigla: sb.sigla, viatura, tipoViatura: tipo, telefoneFuncional: '(81) 90000-0101' };
}

const SEM_TEMPOS = { saiu_do_quartel: null, chegou_ao_local: null, saiu_do_local: null, chegou_ao_hospital: null, saiu_do_hospital: null, chegou_no_zero: null };
const ORDEM: HorarioDaGuarnicao[] = ['saiu_do_quartel', 'chegou_ao_local', 'saiu_do_local', 'chegou_ao_hospital', 'saiu_do_hospital', 'chegou_no_zero'];

export function empenho(id: string, guarnicao: GuarnicaoResumo, empenhadaEm: string, tempos: Partial<Record<HorarioDaGuarnicao, string>> = {}, extra: Partial<EmpenhoDaOcorrencia> = {}): EmpenhoDaOcorrencia {
  const todos = { ...SEM_TEMPOS, ...tempos };
  const ultimo = [...ORDEM].reverse().find((h) => todos[h]);
  const proximos: Record<string, HorarioDaGuarnicao[]> = { '': ['saiu_do_quartel'], saiu_do_quartel: ['chegou_ao_local'], chegou_ao_local: ['saiu_do_local'], saiu_do_local: ['chegou_ao_hospital', 'chegou_no_zero'], chegou_ao_hospital: ['saiu_do_hospital'], saiu_do_hospital: ['chegou_no_zero'], chegou_no_zero: [] };
  return { id, guarnicao, empenhadaEm, tempos: todos, proximos: proximos[ultimo ?? '']!, desviadaPara: null, militares: [], podeMarcar: true, podeAjustar: true, ...extra };
}

export const PODE_TUDO: Ocorrencia['pode'] = { acionamento: true, andamento: true, encerramento: true, reabrir: false, anular: true, empenhar: true };
export const PODE_NADA: Ocorrencia['pode'] = { acionamento: false, andamento: false, encerramento: false, reabrir: false, anular: false, empenhar: false };

export function ocorrencia(extra: Partial<Ocorrencia> & { id: string }): Ocorrencia {
  return {
    unidade: SB1,
    municipio: { codigoIbge: '2602803', nome: 'Caruaru' },
    natureza: { id: 'n-inc', nome: 'Incêndio' },
    grupo: null,
    subgrupo: null,
    outro: null,
    estado: 'acionada',
    acionadaEm: quando('18h48'),
    diaDeServico: '2026-12-14',
    turnoDoMapa: 1,
    endereco: 'Rua das Acácias, 120',
    latitude: null,
    longitude: null,
    relato: 'Fogo num terreno baldio.',
    origemDoChamado: 'Telefone 193',
    protocoloExterno: null,
    numeroDeVitimas: null,
    estadoDasVitimas: null,
    vitimasOmitidas: false,
    oficialAcionado: null,
    registradaPor: 'SD LEMOS',
    encerramento: null,
    encerramentoAnterior: null,
    andamentos: [],
    empenhos: [],
    pode: PODE_TUDO,
    atualizadoEm: quando('18h48'),
    ...extra,
  };
}

export const ABT101 = guarnicaoResumo('gu-abt101', 'ABT 101');
export const AR102 = guarnicaoResumo('gu-ar102', 'AR 102', SB1, 'AR');
export const ABS103 = guarnicaoResumo('gu-abs103', 'ABS 103', SB1, 'ABS');
export const AT105 = guarnicaoResumo('gu-at105', 'AT 105', SB1, 'AT');
export const ABT201 = guarnicaoResumo('gu-abt201', 'ABT 201', SB2);
export const ABT501 = guarnicaoResumo('gu-abt501', 'ABT 501', SB2);
export const ABT401 = guarnicaoResumo('gu-abt401', 'ABT 401', SB2);

/** A acionada sem guarnição, a em andamento (ABT 101 no local, AR 102 no hospital) e a finalizada. */
export const ACIONADA = ocorrencia({ id: 'o-acionada', grupo: { id: 'g-veg', nome: 'Incêndio em vegetação' } });
export const EM_ANDAMENTO = ocorrencia({
  id: 'o-andamento',
  estado: 'em_andamento',
  acionadaEm: quando('17h32'),
  grupo: { id: 'g-edif', nome: 'Incêndio em edificação' },
  subgrupo: { id: 's-resid', nome: 'Incêndio em residência', pedeArea: false },
  endereco: 'Rua do Sossego, 48',
  relato: 'Fogo num quarto da casa.',
  andamentos: [
    { id: 'a1', quando: quando('17h55'), registradoPor: '2º SGT BARRETO', situacao: 'Fogo em um cômodo.', acoes: 'Combate com uma linha.', riscos: null, precisaReforco: false, apoio: null, previsao: null },
    { id: 'a2', quando: quando('18h25'), registradoPor: 'SD LEMOS', situacao: 'Fogo controlado.', acoes: null, riscos: null, precisaReforco: null, apoio: 'Neoenergia no local.', previsao: null },
  ],
  empenhos: [
    empenho('e-abt101', ABT101, quando('17h34'), { saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51') }),
    empenho('e-ar102', AR102, quando('17h40'), { saiu_do_quartel: quando('17h42'), chegou_ao_local: quando('17h58'), saiu_do_local: quando('18h20'), chegou_ao_hospital: quando('18h36') }),
  ],
});
export const FINALIZADA = ocorrencia({
  id: 'o-finalizada',
  unidade: SB2,
  municipio: { codigoIbge: '2601904', nome: 'Bezerros' },
  estado: 'finalizada',
  acionadaEm: quando('14h09'),
  natureza: { id: 'n-aph', nome: 'Atendimento pré-hospitalar' },
  encerramento: {
    encerradaEm: quando('14h15'), motivo: { id: 'm-trote', nome: 'Trote', contaNoMapa: 'linha_propria' }, resumoFinal: 'Não havia nada no local.', danosMateriais: null, houveApoio: null, apoioQuais: null,
    causaProvavel: null, situacaoDoLocal: null, avcb: null, areaAtingida: null, areaUnidade: null, finalizadaPor: 'SD LEMOS',
  },
  pode: { acionamento: true, andamento: false, encerramento: true, reabrir: true, anular: true, empenhar: false },
});

const gente = (chefe: string, motorista = 'SD VIANA') => [
  { militarId: `m-${chefe}`, nome: chefe, funcaoId: 'f-chefe', funcao: 'Chefe', chefe: true },
  { militarId: `m-${motorista}`, nome: motorista, funcaoId: 'f-mot', funcao: 'Motorista', chefe: false },
  { militarId: 'm-aux', nome: 'SD QUEIROZ', funcaoId: 'f-aux', funcao: 'Auxiliar de linha', chefe: false },
];
export const doDia = (g: GuarnicaoResumo, extra: Partial<GuarnicaoDoDia> = {}): GuarnicaoDoDia => ({ ...g, escalados: gente('2º SGT BARRETO'), situacao: { tipo: 'disponivel' }, baixa: null, empenhoAbertoId: null, podeBaixar: true, ...extra });

export const GUARNICOES: GuarnicaoDoDia[] = [
  doDia(ABT101, { situacao: { tipo: 'empenhada', ocorrenciaId: 'o-andamento', natureza: 'Incêndio', fase: 'chegou_ao_local', desde: quando('17h51') }, empenhoAbertoId: 'e-abt101' }),
  doDia(AR102, { situacao: { tipo: 'empenhada', ocorrenciaId: 'o-andamento', natureza: 'Incêndio', fase: 'chegou_ao_hospital', desde: quando('18h36') }, empenhoAbertoId: 'e-ar102' }),
  doDia(ABS103),
  doDia(AT105, { escalados: [], situacao: { tipo: 'indisponivel', motivo: 'Sem ninguém escalado agora.' } }),
  doDia(ABT201),
  doDia(ABT501, { situacao: { tipo: 'empenhada', ocorrenciaId: 'o-outra', natureza: 'Salvamento', fase: 'saiu_do_local', desde: quando('16h30') }, empenhoAbertoId: 'e-abt501' }),
  doDia(ABT401, { situacao: { tipo: 'indisponivel', motivo: 'Baixada: Pane na bomba' }, baixa: { motivo: 'Pane na bomba', desde: quando('16h10'), previsaoDeVolta: quando('21h00') } }),
];

export const DESPACHANTE: ServicoDeOcorrencias['eu'] = { despacha: true, por: 'escala', podeAssumir: false, unidadeSugeridaId: 'u-1sb' };
export const DE_SERVICO: ServicoDeOcorrencias['eu'] = { despacha: false, por: null, podeAssumir: true, unidadeSugeridaId: 'u-1sb' };

export function servico(extra: Partial<ServicoDeOcorrencias> = {}): ServicoDeOcorrencias {
  return { dia: '2026-12-14', ocorrencias: [ACIONADA, EM_ANDAMENTO, FINALIZADA], guarnicoes: GUARNICOES, versao: 'v1', eu: DESPACHANTE, ...extra };
}

/** Um soldado sem nível de acesso: o despachante de serviço ou o chefe da guarnição. */
export const SOLDADO: EuDaApi = { ...EU_EXEMPLO, militar: { matricula: '100002-2', postoGrad: 'SD', nomeGuerra: 'LEMOS' }, papeis: [] };

type Rotas = Parameters<typeof simularApi>[0];
/** A API de mentira das telas: o `rotas` devolvido pode ser mudado no meio do teste (a próxima leitura já vem diferente). */
export function apiDeOcorrencias(s: ServicoDeOcorrencias = servico(), extra: Rotas = {}, eu: EuDaApi = SOLDADO) {
  const rotas: Rotas = {
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/ocorrencias/servico': { status: 200, corpo: s },
    'GET /api/ocorrencias/catalogos': { status: 200, corpo: CATALOGOS },
    ...extra,
  };
  return { rotas, f: simularApi(rotas) };
}

/** A largura de celular (abaixo de 768 px) para os hooks de tela. */
export function noCelular() {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: consulta.includes('max-width: 767px'),
    media: consulta,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
}
