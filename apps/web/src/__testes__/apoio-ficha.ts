import type { FichaMilitar, NotaDoMilitar, PedidoNaFicha } from 'contratos';
import { EU_EXEMPLO, simularApi } from './apoio';

// A ficha fictícia do militar ALENCAR e a API simulada que as telas da ficha usam (6.130). Nomes e matrículas fictícios.
export const FICHA: FichaMilitar = {
  id: 'm1', matricula: '100001-1', posto: 'SD', quadro: { id: 'q-qbmg', sigla: 'QBMG' }, nomeGuerra: 'ALENCAR', equipe: 'Alfa', jornada: 'pronto', motorista: 'B', voluntarioPjes: false, ativo: true,
  situacao: 'Disponível', pendencias: [], podeEditar: { peculio: true, escala: true }, postoGradId: 'p-sd', veDadosRestritos: true, nomeCompleto: 'Rafael Alencar Moreira', sexo: 'M',
  nascimento: { dia: 14, mes: 3, ano: 1991 }, cpf: '11144477735', rgFuncional: '12345', endereco: { cep: '52070000', logradouro: 'Rua das Acácias', numero: '120', complemento: 'ap. 302', bairro: 'Casa Amarela', cidade: 'Recife', uf: 'PE' },
  funcao: 'Chefe de guarnição', funcaoMilitarId: 'fun-chefe', abonoPermanencia: false, situacaoDoMilitar: { id: 'sit-ativa', nome: 'Ativa', escalavel: true }, telefone: '(81) 98765-4321',
  email: 'r.alencar@bombeiros.pe.gov.br', emailPessoal: null, comportamento: 'Ótimo', comportamentoBoletim: '212/2026', antiguidade: 214, antiguidadeRepetidaCom: [], noQuadroDeMotoristas: true, cnh: ['B'], cnhPorHierarquia: [],
  voluntariado: { pjes: true, processo: '2026.0418', conferido: true, conferidoPor: 'SD ANDRADE', conferidoEm: '2026-12-02' },
  rastreio: [{ id: 'l1', unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, podeMexer: false, equipe: 'Alfa', jornada: 'pronto', desde: '2026-11-01', quadro: 'QBMG', situacao: 'Ativa', ate: null }],
  afastamentos: [],
};

export const SEM_PEDIDO: PedidoNaFicha = { pedido: null, podeDecidir: { identificacao: true, contato: true, dados_pessoais: true, habilitacoes: true, voluntariado: true } };

/** A API simulada da ficha do militar m1: a ficha, o pedido dele, as notas e as listas que os formulários pedem. */
export function apiDaFicha(extra: Parameters<typeof simularApi>[0] = {}, ficha: FichaMilitar = FICHA, pedido: PedidoNaFicha = SEM_PEDIDO, notas: NotaDoMilitar[] = []) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/militares/m1': { status: 200, corpo: ficha },
    'GET /api/militares/m1/pedido-da-ficha': { status: 200, corpo: pedido },
    'GET /api/militares/m1/notas': { status: 200, corpo: notas },
    'GET /api/postos': { status: 200, corpo: [{ id: 'p-sd', sigla: 'SD', nome: 'Soldado', ordem: 1 }] },
    'GET /api/funcoes-do-militar': { status: 200, corpo: [{ id: 'fun-chefe', nome: 'Chefe de guarnição', ativo: true }] },
    'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [] },
    ...extra,
  });
}
