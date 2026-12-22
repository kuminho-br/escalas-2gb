// Contas e papéis: o acesso de um militar ao sistema (fase 6). A ficha mostra a situação da conta e quem pode dar papel.
import { z } from 'zod';
import { Data } from './comum.ts';
import type { Endereco, Nascimento } from './militares.ts';

export const Papel = z.enum(['administrador', 'gestor', 'escalante']);
export type Papel = z.infer<typeof Papel>;

/** Sem acesso (ainda não há senha), senha provisória no prazo ou vencida, acesso ativo ou desativado. */
export const SituacaoDoAcesso = z.enum(['sem-acesso', 'provisoria', 'provisoria-vencida', 'ativo', 'desativado']);
export type SituacaoDoAcesso = z.infer<typeof SituacaoDoAcesso>;

/** Um papel do militar com a unidade e o período (`ate` null = em aberto). Datas 'aaaa-mm-dd'. */
export type PapelDoMilitar = {
  id: string;
  papel: Papel;
  unidadeId: string;
  unidadeSigla: string;
  /** o rótulo da unidade como a lotação o escreve (6.92: "1ª SB / 2º GB"); o mesmo da escolha da unidade ao dar o nível */
  unidadeRotulo: string;
  desde: string;
  ate: string | null;
  /** Quem olha pode encerrar este nível (a regra da rota de encerrar); sem poder, o botão não aparece. */
  podeEncerrar: boolean;
  /** Gestor vigente que é o último da unidade e tem "até" marcado: a data em que o nível termina (aviso, não bloqueia). null nos demais. */
  ultimoGestorAte: string | null;
  /** 6.100 (RN-138): o nível de gestor que é delegação: quem delegou ("1º SGT ALFA"). null nos níveis de verdade (titular, auxiliar, administrador). */
  delegadoPor: { nome: string } | null;
};

/** O bloco "Acesso ao sistema" da ficha. `papeisQuePodeDar` e `unidadesParaPapel` são o que quem olha pode dar (vazio: não dá papel). */
export type AcessoDoMilitar = {
  situacao: SituacaoDoAcesso;
  /** O e-mail da ficha, que é o de entrada. */
  email: string | null;
  /** Até quando vale a senha provisória (instante ISO); null se não há uma pendente. */
  senhaProvisoriaAte: string | null;
  papeis: PapelDoMilitar[];
  /** Sem e-mail na ficha não há como dar acesso. */
  podeGerarSenha: boolean;
  /** Quem olha pode desativar o acesso (a regra da rota); sem poder, o botão não aparece. */
  podeDesativar: boolean;
  papeisQuePodeDar: Papel[];
  /**
   * `tipo` é só o nome do tipo da unidade. `maeSigla` é a sigla da unidade de cima (as siglas se repetem entre unidades de cima diferentes) e `rotulo` é a unidade escrita como a lotação do militar (6.92).
   */
  unidadesParaPapel: { id: string; sigla: string; nivel: number; tipo: string; maeId: string | null; maeSigla: string | null; rotulo: string }[];
  /** 6.100: quem olha é gestor titular e pode delegar o nível de gestor a este militar em alguma unidade (ele é auxiliar ali e a unidade é do titular ou de baixo dela). */
  podeDelegar: boolean;
  /** As unidades em que quem olha pode delegar a este militar, no mesmo formato de `unidadesParaPapel`. */
  unidadesParaDelegar: { id: string; sigla: string; nivel: number; tipo: string; maeId: string | null; maeSigla: string | null; rotulo: string }[];
};

/** A senha provisória, que aparece uma vez, e até quando vale (instante ISO). */
export type SenhaProvisoria = { senha: string; validaAte: string };

export const NovaSenha = z.object({ novaSenha: z.string().min(10, 'Use pelo menos 10 caracteres.') });
export type NovaSenha = z.infer<typeof NovaSenha>;

/** O pedido do código de acesso (primeiro acesso e "Esqueci minha senha"): o e-mail institucional da ficha. */
export const PedidoDeCodigo = z.object({ email: z.string().trim().email('Digite o e-mail institucional completo.') });
export type PedidoDeCodigo = z.infer<typeof PedidoDeCodigo>;
/** A resposta do pedido é sempre esta, exista o e-mail ou não: a tela não revela quem tem ficha. */
export const FRASE_DO_PEDIDO = 'Se este e-mail estiver na ficha de um militar, enviamos um código para ele. Confira também a caixa de spam.';
export const MSG_MUITOS_PEDIDOS = 'Muitos pedidos de código. Tente de novo daqui a uma hora.';
export const MSG_MUITAS_TENTATIVAS = 'Muitas tentativas. Tente de novo daqui a uma hora.';
export const MSG_ENVIO_FORA_DO_AR = 'O envio de códigos está fora do ar agora. Procure a Seção de Pessoal.';
/** O aviso das duas telas, sempre à vista depois do pedido. */
export const AVISO_DO_CODIGO = 'O e-mail pode levar até 2 horas para chegar. Procure também no spam. Se não chegar, procure a Seção de Pessoal.';

export const MSG_CODIGO_INVALIDO = 'Código inválido ou vencido. Use o do e-mail mais recente.';
/** Criar a senha com o código que chegou por e-mail. O código é de 6 números; a senha segue as regras da `NovaSenha`. */
export const SenhaPeloCodigo = z.object({
  email: z.string().trim().email('Digite o e-mail institucional completo.'),
  codigo: z.string().trim().regex(/^\d{6}$/, MSG_CODIGO_INVALIDO),
  novaSenha: NovaSenha.shape.novaSenha,
});
export type SenhaPeloCodigo = z.infer<typeof SenhaPeloCodigo>;

/** Trocar a senha estando logado (Minha ficha): a senha atual e a nova. */
export const TrocarSenha = z.object({ senhaAtual: z.string().min(1, 'Digite a senha atual.'), novaSenha: z.string().min(10, 'Use pelo menos 10 caracteres.') });
export type TrocarSenha = z.infer<typeof TrocarSenha>;
export const MSG_SENHA_ATUAL_ERRADA = 'A senha atual não confere.';
export const MSG_SENHA_TROCADA = 'Senha trocada. As outras sessões abertas foram encerradas.';

export const NovoPapel = z.object({ papel: Papel, unidadeId: z.string().uuid('Escolha a unidade.'), desde: Data, ate: Data.nullable().optional() });
export type NovoPapel = z.infer<typeof NovoPapel>;
/** 6.100 (RN-138): o gestor titular dá os poderes de gestor a um auxiliar, numa unidade dele ou de baixo, com início (hoje ou depois) e fim opcional. */
export const NovaDelegacao = z.object({ unidadeId: z.string().uuid('Escolha a unidade.'), desde: Data, ate: Data.nullable().optional() });
export type NovaDelegacao = z.infer<typeof NovaDelegacao>;
export const EncerrarPapel = z.object({ ate: Data });
export type EncerrarPapel = z.infer<typeof EncerrarPapel>;

/** Uma unidade em que a pessoa trabalha: as siglas desde a raiz e o nível (0 = raiz). */
/** `tipo` é o tipo da unidade (`grupamento`, `divisao`, `secao`…). */
/** `maeId` é a unidade de cima (null na raiz): com ela o site monta a árvore para a pessoa escolher nó a nó (6.45). */
export type UnidadeDeTrabalho = { id: string; sigla: string; caminho: string[]; nivel: number; tipo: string; maeId: string | null };

/** A Minha ficha: os dados do próprio militar, só para leitura (mudanças só pelo pedido de atualização, 6.116). */
export type MinhaFicha = {
  postoGrad: string;
  nomeGuerra: string;
  nomeCompleto: string | null;
  matricula: string;
  telefone: string | null;
  email: string | null;
  /** O e-mail pessoal, só para leitura. */
  emailPessoal?: string | null;
  sexo: 'M' | 'F' | null;
  nascimento: Nascimento | null;
  /** Só os 11 dígitos; a tela põe a máscara. */
  cpf: string | null;
  /** O RG funcional, como escrito (6.116: o militar pode pedir a atualização dele). */
  rgFuncional: string | null;
  endereco: Endereco;
  comportamento: string | null;
  comportamentoBoletim: string | null;
  /** A situação de hoje; null sem lotação. */
  situacao: { lotacao: string; equipe: string | null; jornada: 'pronto' | 'adm'; quadro: string | null; situacaoDoMilitar: string } | null;
  motorista: boolean;
  cnh: string[];
  cnhPorHierarquia: string[];
  voluntarioPjes: boolean;
  /** 6.295: o número do processo do voluntariado PJES e o dia em que saiu dele (aaaa-mm-dd); quem saiu mantém o processo, e a ficha o mostra apagado com "Saiu em". A API sempre manda os dois. */
  voluntarioPjesProcesso?: string | null;
  voluntarioPjesSaiuEm?: string | null;
  /** A função do militar, pelo nome (só para leitura); null sem função. */
  funcao: string | null;
  abonoPermanencia: boolean;
};

/** O tema da conta (6.208): "padrao" é a tela inicial escura e o resto claro; "escuro", tudo escuro; "claro" (a tela inicial clara) ainda não é oferecido pelo site. */
export const Tema = z.enum(['padrao', 'claro', 'escuro']);
export type Tema = z.infer<typeof Tema>;

/** As preferências da própria conta, que valem em todo aparelho em que a pessoa entrar: "Som e vibração" (6.102.9) e o tema (6.208). Cada pedido leva o que mudou; o resto fica como está. */
export const PreferenciasDaConta = z
  .object({ somEVibracao: z.boolean().optional(), tema: Tema.optional() })
  .refine((p) => p.somEVibracao !== undefined || p.tema !== undefined, { message: 'Diga o que mudar.' });
export type PreferenciasDaConta = z.infer<typeof PreferenciasDaConta>;

/** De onde vem o que aparece no mural (avisos e publicações, 6.228): das unidades acima da posição da pessoa, da própria posição (a lotação e as unidades dos níveis de acesso) ou das unidades abaixo dos níveis dela. */
export const OrigemNoMural = z.enum(['acima', 'minha', 'abaixo']);
export type OrigemNoMural = z.infer<typeof OrigemNoMural>;

/** As caixas marcadas em cada painel do mural: a escolha da conta. O padrão é acima e minha. */
export const FiltrosDoMural = z.object({ avisos: z.array(OrigemNoMural).max(3), publicacoes: z.array(OrigemNoMural).max(3) });
export type FiltrosDoMural = z.infer<typeof FiltrosDoMural>;
export const ORIGENS_PADRAO_DO_MURAL: OrigemNoMural[] = ['acima', 'minha'];

/** A gravação das caixas: um painel ou os dois; o que não vier fica como está. */
export const NovosFiltrosDoMural = z
  .object({ avisos: z.array(OrigemNoMural).max(3).optional(), publicacoes: z.array(OrigemNoMural).max(3).optional() })
  .refine((p) => p.avisos !== undefined || p.publicacoes !== undefined, { message: 'Diga o que mudar.' });
export type NovosFiltrosDoMural = z.infer<typeof NovosFiltrosDoMural>;
