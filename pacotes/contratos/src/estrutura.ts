// A árvore de unidades (entrega 6.25): genérica e editável. O tipo da unidade (grupamento, divisão, seção…) é só um nome do cadastro de tipos;
// nenhuma regra depende dele. A tela "Estrutura" cria, renomeia, move, extingue e exclui unidades; "Tipos de unidade" cuida do cadastro de tipos.
import { z } from 'zod';
import { Data, Id } from './comum.ts';
import { Cep, type Endereco, Uf } from './militares.ts';
import type { Papel } from './usuarios.ts';

/** Um tipo de unidade: só um nome (a `ordem` serve a ordenar listas). */
export type TipoDeUnidade = { codigo: string; nome: string; ordem: number };
/** Um tipo do cadastro, com o `id` (que as rotas de alterar e excluir usam) e quantas unidades, nem extintas, o usam. */
export type TipoDeUnidadeComUso = TipoDeUnidade & {
  id: string;
  unidades: number;
  /** A unidade deste tipo entra no rótulo da lotação (Divisão não entra). */
  apareceNaLotacao: boolean;
  /** O rótulo traz também a primeira unidade de cima que aparece ("1ª SB / 2º GB"). */
  mostraUnidadeDeCima: boolean;
};

/**
 * O que está ligado a uma unidade: `unidades` são as que ainda valem abaixo dela, `militaresHoje` os lotados nela hoje (só nela: é o que a regra de extinguir
 * olha), `militaresNaArvore` os lotados hoje nela e em todas as de baixo (o número que a árvore mostra), e `historico` diz, em
 * palavras, tudo o que um dia foi ligado a ela ("3 escalas", "2 níveis de acesso"); com algo no histórico, a unidade não se exclui, só se extingue.
 */
export type LigadosAUnidade = { unidades: number; militaresHoje: number; militaresNaArvore: number; historico: string[] };

/** Um nó da árvore, com as filhas na ordem das siglas. */
export type NoDaArvore = {
  id: string;
  sigla: string;
  nome: string;
  tipo: TipoDeUnidade;
  desde: string;
  /** Último dia da unidade; null enquanto ela vale sem prazo. A unidade extinta há mais tempo não vem. */
  ate: string | null;
  filhas: NoDaArvore[];
  /** 6.264.1: "OME (ESE)" e "Ponto-base (ESE)", do catálogo do ESE; nulos quando a unidade não os tem */
  eseOmeId?: string | null;
  esePontoBaseId?: string | null;
  /** Quem olha renomeia esta unidade e cria unidades abaixo dela (nível de gestão nela ou acima). */
  podeEditar: boolean;
  /** Quem olha move, extingue e exclui esta unidade (nível de gestão numa unidade ACIMA dela; nunca a raiz). */
  podeReorganizar: boolean;
  ligados: LigadosAUnidade;
};

const Sigla = z.string().trim().min(1, 'Informe a sigla.').max(20, 'Use no máximo 20 caracteres.');
const NomeDaUnidade = z.string().trim().min(1, 'Informe o nome.').max(80, 'Use no máximo 80 caracteres.');

/** `tipo` é o `codigo` do tipo; `desde` cai no dia 1 do mês informado. */
export const NovaUnidade = z.object({ maeId: Id, tipo: z.string().min(1, 'Escolha o tipo.'), sigla: Sigla, nome: NomeDaUnidade, desde: Data });
export type NovaUnidade = z.infer<typeof NovaUnidade>;

/** Renomear (`sigla`, `nome`, `tipo`) e mover (`maeId`, a unidade de cima nova); só o que vier é mudado. */
export const AlteracaoDeUnidade = z
  .object({ sigla: Sigla, nome: NomeDaUnidade, tipo: z.string().min(1, 'Escolha o tipo.'), maeId: Id })
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'Informe o que mudar.');
export type AlteracaoDeUnidade = z.infer<typeof AlteracaoDeUnidade>;

/** `ate` é o último dia da unidade. */
export const ExtinguirUnidade = z.object({ ate: Data });
export type ExtinguirUnidade = z.infer<typeof ExtinguirUnidade>;

export const NovoTipoDeUnidade = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(40, 'Use no máximo 40 caracteres.'),
  ordem: z.number().int('Use um número inteiro.').min(0, 'Use um número a partir de 0.').max(1000, 'Use um número até 1000.').optional(),
  apareceNaLotacao: z.boolean('Use sim ou não.').optional(),
  mostraUnidadeDeCima: z.boolean('Use sim ou não.').optional(),
});
export type NovoTipoDeUnidade = z.infer<typeof NovoTipoDeUnidade>;
export const AlteracaoDeTipoDeUnidade = NovoTipoDeUnidade.partial().strict().refine((d) => Object.keys(d).length > 0, 'Informe o que mudar.');
export type AlteracaoDeTipoDeUnidade = z.infer<typeof AlteracaoDeTipoDeUnidade>;

/** Os assuntos de que uma unidade pode cuidar (6.93); acompanham os módulos e crescem com eles. */
export const ASSUNTOS = ['peculio', 'escalas', 'instrucao', 'ocorrencias'] as const;
export type Assunto = (typeof ASSUNTOS)[number];
/** Como o assunto aparece na tela. */
export const NOME_DO_ASSUNTO: Record<Assunto, string> = { peculio: 'Pecúlio', escalas: 'Escalas', instrucao: 'Instrução', ocorrencias: 'Ocorrências' };
/**
 * Um alcance da pessoa num assunto (6.93.1): a unidade `unidadeId` (com `alcanceCaminho`, as siglas dela da raiz até ela) e se vale também para as de baixo. Vem de dois poderes que se somam:
 * a `hierarquia` (o nível de acesso numa unidade vale para ela e as de baixo, em todos os assuntos) e a `competencia` (uma unidade fixa, com a marca "inclui as unidades de baixo").
 * O `/api/eu` traz a lista; o site decide os módulos e a lista do Pecúlio por ela.
 */
export type AssuntoDaUnidade = { assunto: Assunto; unidadeId: string; incluiAbaixo: boolean; origem: 'hierarquia' | 'competencia'; alcanceCaminho: string[] };

/** A recusa de quem não cuida do Pecúlio do militar (ou da unidade). */
export const MSG_SEM_PECULIO = 'Você não cuida do Pecúlio deste militar.';

/** O artigo antes da sigla de uma unidade: "do 2º GB", "da 1ª SB". */
export const artigoDaSigla = (sigla: string): 'do' | 'da' => (/^\d+º/.test(sigla) ? 'do' : 'da');

/**
 * O que falta mover antes de extinguir uma unidade (9.4), só com o que existe e no singular ou no plural: "Antes de extinguir, mova as 2 unidades de baixo e o militar lotado." Sem nada a mover, vazio. É a frase da
 * tela do Extinguir e a da recusa da API.
 */
export function oQueMoverAntesDeExtinguir(unidades: number, militares: number): string {
  const partes = [
    unidades > 0 ? (unidades === 1 ? 'a unidade de baixo' : `as ${unidades} unidades de baixo`) : '',
    militares > 0 ? (militares === 1 ? 'o militar lotado' : `os ${militares} militares lotados`) : '',
  ].filter(Boolean);
  return partes.length ? `Antes de extinguir, mova ${partes.join(' e ')}.` : '';
}

/**
 * Uma competência: o assunto de que a unidade cuida e sobre quem (uma unidade, com ou sem as de baixo). Vale para quem tem nível de acesso nela ou numa de cima (o poder sobe e não desce, 6.104), e soma
 * com a hierarquia e com as outras competências. `daUnidadeId` é a unidade que a tem (a própria ou uma de baixo); `propria` diz se é da unidade consultada.
 */
export type CompetenciaDaUnidade = {
  id: string;
  assunto: Assunto;
  alcanceUnidadeId: string;
  alcanceSigla: string;
  incluiAbaixo: boolean;
  desde: string;
  ate: string | null;
  daUnidadeId: string;
  daUnidadeSigla: string;
  propria: boolean;
};

/** A resposta de GET /api/unidades/:u/competencias: as competências e se quem pede pode mudá-las (o administrador e quem tem nível de gestão acima da unidade). */
export type ListaDeCompetencias = { podeMudar: boolean; competencias: CompetenciaDaUnidade[] };

/** Sem `alcanceUnidadeId`, vale a unidade assessorada (a primeira acima cujo tipo aparece na lotação). `incluiAbaixo` vem ligado. */
export const NovaCompetencia = z
  .object({
    assunto: z.enum(ASSUNTOS, 'Escolha o assunto.'),
    alcanceUnidadeId: Id.optional(),
    incluiAbaixo: z.boolean('Use sim ou não.').optional(),
    desde: Data,
    ate: Data.nullable().optional(),
  })
  .refine((d) => !d.ate || d.ate >= d.desde, { message: 'O fim não pode ser antes do início.', path: ['ate'] });
export type NovaCompetencia = z.infer<typeof NovaCompetencia>;

/** O que dá para mudar: a unidade do alcance, a marca das de baixo e as datas (o assunto e a unidade não mudam; para isso se cria outra). */
export const AlteracaoDeCompetencia = z
  .object({
    alcanceUnidadeId: Id,
    incluiAbaixo: z.boolean('Use sim ou não.'),
    desde: Data,
    ate: Data.nullable(),
  })
  .partial()
  .strict()
  .refine((d) => Object.keys(d).length > 0, 'Informe o que mudar.');
export type AlteracaoDeCompetencia = z.infer<typeof AlteracaoDeCompetencia>;

/** Quem tem um nível de acesso que muda com o "mover". */
export type PessoaNoEfeito = { nome: string; papel: Papel; unidadeSigla: string };
/** O que uma unidade de cima cadastrou e a filha herda. */
export type HerancaDaUnidade = { unidadeSigla: string; parametros: number; feriados: number; funcoes: number; /** 6.98.5: serviços, guarnições e escalas também descem (ausente = nenhum) */ servicos?: number; guarnicoes?: number; escalas?: number };
/** O aviso antes de mover: o que muda quando a unidade troca de unidade de cima. */
export type EfeitoDeMover = {
  /** Quem passa a alcançar a unidade (nível de acesso na nova unidade de cima ou acima dela). */
  passamAAlcancar: PessoaNoEfeito[];
  /** Quem deixa de alcançá-la. */
  deixamDeAlcancar: PessoaNoEfeito[];
  /** O que ela deixa de herdar e o que passa a herdar. */
  deixaDeHerdar: HerancaDaUnidade[];
  passaAHerdar: HerancaDaUnidade[];
  /** As siglas das unidades que passam a ser irmãs dela. */
  irmasNovas: string[];
};

// ---- O endereço da unidade (6.87) ----
const TextoDoEnderecoDaUnidade = z.string().trim().min(1, 'Preencha este campo.').max(120, 'Use no máximo 120 caracteres.');
/** A posição no mapa (6.102.7) vale com as duas, ou com nenhuma: a unidade sem posição não entra no mapa. */
export const MSG_POSICAO_PELA_METADE = 'Preencha a latitude e a longitude, ou nenhuma das duas.';
const comAte6Casas = (v: number) => /^-?\d+(\.\d{1,6})?$/.test(String(v));
const Coordenada = (minimo: number, maximo: number, nome: string) =>
  z.number().min(minimo, `A ${nome} vai de ${minimo} a ${maximo}.`).max(maximo, `A ${nome} vai de ${minimo} a ${maximo}.`).refine(comAte6Casas, 'Use no máximo 6 casas depois da vírgula.');

/**
 * O endereço de uma unidade, como se grava: cidade e UF são obrigatórias (é a cidade que sai no documento da permuta); o resto pode ficar vazio. Cada gravação troca o endereço todo.
 * A posição no mapa (6.102.7): as duas ou nenhuma (`null` tira). Sem as duas chaves (a planilha da Estrutura), a posição gravada fica como está.
 */
export const EnderecoDaUnidade = z
  .object({
    cep: Cep.nullable().optional(),
    logradouro: TextoDoEnderecoDaUnidade.nullable().optional(),
    numero: TextoDoEnderecoDaUnidade.nullable().optional(),
    complemento: TextoDoEnderecoDaUnidade.nullable().optional(),
    bairro: TextoDoEnderecoDaUnidade.nullable().optional(),
    cidade: TextoDoEnderecoDaUnidade,
    uf: Uf,
    latitude: Coordenada(-90, 90, 'latitude').nullable().optional(),
    longitude: Coordenada(-180, 180, 'longitude').nullable().optional(),
  })
  .superRefine((e, ctx) => {
    const tem = (v: number | null | undefined) => v !== null && v !== undefined;
    if (tem(e.latitude) !== tem(e.longitude)) ctx.addIssue({ code: 'custom', path: [tem(e.latitude) ? 'longitude' : 'latitude'], message: MSG_POSICAO_PELA_METADE });
  });
export type EnderecoDaUnidade = z.infer<typeof EnderecoDaUnidade>;

/** Um ponto no mapa, em graus. */
export type PosicaoNoMapa = { latitude: number; longitude: number };

/**
 * O que a tela da Estrutura mostra: o endereço próprio (se tem), o que vale (o próprio ou o da unidade de cima mais próxima que tenha cidade) e de que unidade ele vem; sem nenhum, tudo nulo.
 * `posicao`: a posição da própria unidade no mapa (6.102.7), ou null.
 */
export type EnderecoDaUnidadeNaTela = { proprio: Endereco | null; emVigor: Endereco | null; daUnidade: { id: string; sigla: string } | null; posicao: PosicaoNoMapa | null };

/**
 * Uma unidade no mapa (6.102.7): só a que tem posição. `deCima`: a sigla da unidade de cima (null na raiz). `endereco`: o endereço próprio em até duas linhas (a rua e a cidade com o CEP),
 * vazio quando ela não tem o próprio.
 */
export type UnidadeNoMapa = { id: string; sigla: string; nome: string; deCima: string | null; endereco: string[]; latitude: number; longitude: number };
/**
 * O que a janela "As unidades no mapa" recebe: as unidades em vigor com posição, na ordem da árvore, e o grupamento da pessoa (a unidade dela, se tem unidades de baixo; senão, a de cima),
 * com os ids dele e de todas as de baixo. Sem unidade de cima nem de baixo, null.
 */
export type UnidadesNoMapa = { unidades: UnidadeNoMapa[]; grupamento: { id: string; sigla: string; ids: string[] } | null };

/** O que o rodapé da tela inicial mostra (6.102.1), para qualquer conta com sessão: a unidade, o endereço que vale para ela e, quando ele vem de cima, a sigla de quem o tem. */
export type RodapeDaUnidade = { sigla: string; nome: string; endereco: Endereco | null; daUnidade: string | null };

// ---- A planilha da Estrutura (6.124): a prévia e a carga ----
/** O que uma linha da planilha faz com a unidade: cria (`nova`), muda o nome, a sigla, o tipo ou o endereço (`mudar`), muda de lugar (`mover`) ou extingue (`extinguir`). Sem nenhuma, a linha está igual ao que o sistema já tem. */
export type AcaoDaLinhaDaEstrutura = 'nova' | 'mudar' | 'mover' | 'extinguir';

/** Uma linha da prévia: o que a planilha pede para a unidade, o efeito de mover (quem passa a alcançar e deixa de alcançar, a herança e as irmãs) e o erro dela, se houver. */
export type LinhaDaPreviaDaEstrutura = {
  /** A linha na planilha (o cabeçalho é a 1). */
  linha: number;
  sigla: string;
  /** O caminho mínimo como está na planilha. */
  caminhoMinimo: string;
  acoes: AcaoDaLinhaDaEstrutura[];
  /** O que muda, em frases curtas ("Nome: 1ª Seção → Primeira Seção"). */
  mudancas: string[];
  /** Só nas linhas que movem uma unidade. */
  efeito: EfeitoDeMover | null;
  avisos: string[];
  erro: string | null;
};

export type ResumoDaPreviaDaEstrutura = { novas: number; iguais: number; mudadas: number; movidas: number; extintas: number; comErro: number };

/** A prévia da carga: linha a linha, sem gravar nada. `podeGravar` só com nenhuma linha com erro (tudo ou nada). */
export type PreviaDaEstrutura = { linhas: LinhaDaPreviaDaEstrutura[]; resumo: ResumoDaPreviaDaEstrutura; podeGravar: boolean };
/** A carga gravada: a prévia que valeu e quantas unidades foram criadas ou mudadas. */
export type ResultadoDaCargaDaEstrutura = PreviaDaEstrutura & { gravadas: number };
