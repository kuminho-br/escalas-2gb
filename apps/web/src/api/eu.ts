import { queryOptions } from '@tanstack/react-query';
import { ASSUNTOS, MSG_MODULO_EM_DESENVOLVIMENTO, type Assunto, type AssuntoDaUnidade, type FiltrosDoMural, type ModulosDoEu, type Tema, type UnidadeDeTrabalho } from 'contratos';
import { esquecerUnidadeDaAba } from '@/lib/unidade-de-trabalho';
import { emLaboratorio, marcarEncerrado, sairDoModo } from '@/laboratorio/modo';
import { buscar, ErroApi, SEM_CONEXAO } from './cliente';

export type Papel = 'administrador' | 'gestor' | 'escalante';

/** Resposta de GET /api/eu (mesmo formato de apps/api/src/rotas/eu.ts). */
export interface EuDaApi {
  usuario: { id: string; nome: string; email: string };
  militar: { matricula: string; postoGrad: string; nomeGuerra: string };
  /** Vazio = militar comum. */
  papeis: { papel: Papel; unidadeId: string; unidadeSigla: string }[];
  /** As unidades em que a pessoa pode trabalhar, na ordem da árvore (o militar comum: só a lotação). */
  unidades: UnidadeDeTrabalho[];
  /** As unidades que a pessoa só consulta (a "Escala em montagem" vem das camadas de visão): as telas de escala abrem nelas sem nenhum botão de alterar. */
  unidadesSoConsulta: UnidadeDeTrabalho[];
  /** A unidade do período do rastreio de hoje; null sem lotação. */
  lotacao: UnidadeDeTrabalho | null;
  /** Entrou com a senha provisória: só a tela de criar a senha abre até a troca. */
  trocarSenha: boolean;
  /** Tem nível de acesso vigente, mas só em unidades que foram extintas: a tela "Sem lotação" explica. */
  nivelSoEmUnidadeExtinta: boolean;
  /** O mês (aaaa-mm) do lembrete do voluntariado (6.186); null sem lembrete. A API sempre manda, mas as respostas antigas não têm. */
  lembreteVoluntariado?: string | null;
  /** Os assuntos de que a pessoa cuida, por unidade em que tem nível de acesso (6.93); a API sempre manda, mas as respostas antigas não têm (valem os três para cada nível, a carga da 0061). */
  assuntos?: AssuntoDaUnidade[];
  /** "Som e vibração" (6.102.9): a escolha da conta, que vale em todo aparelho; a API sempre manda, mas as respostas antigas não têm. */
  somEVibracao?: boolean;
  /** O tema da conta (6.208); a API sempre manda, mas as respostas antigas não têm. */
  tema?: Tema;
  /** As caixas marcadas no mural da tela inicial (6.228), cada painel à parte; a API sempre manda, mas as respostas antigas não têm (vale acima e minha). */
  filtrosDoMural?: FiltrosDoMural;
  /** Os módulos em desenvolvimento e, entre eles, os que a pessoa vê (6.244.1); a API sempre manda, mas as respostas antigas não têm. */
  modulos?: ModulosDoEu;
}

/**
 * Quem está logado, com a unidade em que as telas trabalham agora (a escolhida no seletor, calculada no `_app`). `soConsulta`: essa unidade é só de
 * consulta (a pessoa a vê e não a altera), então as telas de escala abrem sem os botões de alterar.
 */
export type Eu = EuDaApi & { unidade: UnidadeDeTrabalho; soConsulta: boolean };

/** Quem está logado; null se não houver sessão. */
export async function buscarEu(): Promise<EuDaApi | null> {
  let r: Response;
  try {
    r = await buscar('/api/eu', { credentials: 'include' });
  } catch {
    // a tela de falha diferencia "sem conexão" de "erro do sistema"
    throw new ErroApi(SEM_CONEXAO, 0);
  }
  // em modo Laboratório, o /api/lab/eu recusado (sessão acabou, outra aba saiu do Laboratório, senha provisória, espelho em manutenção) devolve a aba ao real e pergunta de novo:
  // quem decide o que acontece é o real (entrar, criar a senha, ou seguir). A aba nunca fica presa num modo que o servidor já encerrou.
  // 6.244.2: o 404 "Este módulo está em desenvolvimento." é o do guarda do espelho para quem perdeu o acesso (a liberação saiu, ou o módulo foi publicado): o mesmo encerramento, com o aviso
  const perdeuOAcesso = emLaboratorio() && r.status === 404 && ((await r.clone().json().catch(() => null)) as { erro?: string } | null)?.erro === MSG_MODULO_EM_DESENVOLVIMENTO;
  if (emLaboratorio() && ([401, 403, 409, 503].includes(r.status) || perdeuOAcesso)) {
    sairDoModo();
    esquecerUnidadeDaAba();
    if (r.status === 409 || r.status === 503 || perdeuOAcesso) marcarEncerrado();
    return buscarEu();
  }
  if (r.status === 401) return null;
  if (!r.ok) {
    const corpo = (await r.json().catch(() => null)) as { erro?: string } | null;
    // a mensagem do servidor (ex.: banco desatualizado, 503) chega à tela de falha
    throw corpo?.erro ? new ErroApi(corpo.erro, r.status) : new Error(`Falha ao consultar a sessão (${r.status})`);
  }
  return (await r.json()) as EuDaApi;
}

export const consultaEu = queryOptions({ queryKey: ['eu'], queryFn: buscarEu, staleTime: 60_000 });

type ComAssuntos = Pick<EuDaApi, 'papeis' | 'unidades' | 'assuntos'>;

/** Os alcances da pessoa; sem eles (resposta antiga), a hierarquia: cada unidade em que ela tem nível de acesso, com as de baixo, nos três assuntos. */
export function assuntosDe(eu: ComAssuntos): AssuntoDaUnidade[] {
  if (eu.assuntos) return eu.assuntos;
  return eu.papeis.flatMap((p) => {
    const caminho = eu.unidades.find((u) => u.id === p.unidadeId)?.caminho ?? [p.unidadeSigla];
    return ASSUNTOS.map((assunto) => ({ assunto, unidadeId: p.unidadeId, incluiAbaixo: true, origem: 'hierarquia' as const, alcanceCaminho: caminho }));
  });
}

/** A unidade de caminho `caminho` está neste alcance? A própria unidade do alcance e, com "inclui as de baixo", as que estão abaixo dela. */
const cobre = (a: Pick<AssuntoDaUnidade, 'incluiAbaixo' | 'alcanceCaminho'>, caminho: string[]): boolean =>
  a.alcanceCaminho.length <= caminho.length && a.alcanceCaminho.every((sigla, i) => caminho[i] === sigla) && (a.incluiAbaixo || a.alcanceCaminho.length === caminho.length);

/**
 * A pessoa cuida do assunto? Sem `unidadeId`, em algum alcance (decide se o módulo aparece). Com ele, numa unidade que algum alcance cobre. O alcance é a soma da hierarquia (o nível de acesso
 * vale para a unidade e as de baixo, em todos os assuntos) e das competências (6.93.1).
 */
export function temAssunto(eu: ComAssuntos, assunto: Assunto, unidadeId?: string): boolean {
  const meus = assuntosDe(eu).filter((a) => a.assunto === assunto);
  if (unidadeId === undefined) return meus.length > 0;
  const alvo = eu.unidades.find((u) => u.id === unidadeId)?.caminho;
  return alvo !== undefined && meus.some((a) => cobre(a, alvo));
}

/** Uma árvore de Pecúlio da pessoa: a unidade, a sigla dela e se vale também para as de baixo (um alcance só, mesmo que a hierarquia e uma competência o deem). */
export type AlcanceDoPeculio = { unidadeId: string; sigla: string; caminho: string[]; incluiAbaixo: boolean };

/**
 * Os alcances do Pecúlio sem repetir a unidade, do maior (o mais perto da raiz) ao menor. O poder da hierarquia vale para toda a árvore do nível, mas a lista segue a unidade de trabalho
 * escolhida no Topo: com `unidadeDeTrabalho`, a hierarquia entra como ela (se algum nível a cobre); as competências entram com a unidade fixa delas.
 */
export function alcancesDoPeculio(eu: ComAssuntos, unidadeDeTrabalho?: { id: string; caminho: string[] }): AlcanceDoPeculio[] {
  const porUnidade = new Map<string, AlcanceDoPeculio>();
  const doPeculio = assuntosDe(eu).filter((x) => x.assunto === 'peculio');
  const hierarquia = doPeculio.filter((a) => a.origem === 'hierarquia');
  if (unidadeDeTrabalho && hierarquia.some((a) => cobre(a, unidadeDeTrabalho.caminho))) {
    porUnidade.set(unidadeDeTrabalho.id, { unidadeId: unidadeDeTrabalho.id, sigla: unidadeDeTrabalho.caminho.at(-1) ?? '', caminho: unidadeDeTrabalho.caminho, incluiAbaixo: true });
  }
  for (const a of unidadeDeTrabalho ? doPeculio.filter((x) => x.origem === 'competencia' || !hierarquia.some((h) => cobre(h, unidadeDeTrabalho.caminho))) : doPeculio) {
    const antes = porUnidade.get(a.unidadeId);
    porUnidade.set(a.unidadeId, { unidadeId: a.unidadeId, sigla: a.alcanceCaminho.at(-1) ?? '', caminho: a.alcanceCaminho, incluiAbaixo: a.incluiAbaixo || (antes?.incluiAbaixo ?? false) });
  }
  return [...porUnidade.values()].sort((x, y) => x.caminho.length - y.caminho.length);
}

/** O alcance que vem marcado: o maior que contém a unidade de trabalho; se nenhum a contém, o primeiro. */
export function alcancePadraoDoPeculio(alcances: AlcanceDoPeculio[], unidadeDeTrabalho: { caminho: string[] }): AlcanceDoPeculio | undefined {
  return alcances.find((a) => cobre({ incluiAbaixo: a.incluiAbaixo, alcanceCaminho: a.caminho }, unidadeDeTrabalho.caminho)) ?? alcances[0];
}

export const ehAdministrador = (eu: EuDaApi) => eu.papeis.some((p) => p.papel === 'administrador');
export const ehMilitarComum = (eu: EuDaApi) => eu.papeis.length === 0;
/** Os níveis que editam como gestor (espelha GESTAO na API). */
const GESTAO: Papel[] = ['gestor', 'administrador'];
/** Quem usa a Escala dos oficiais: gestor ou administrador (a API confere o nível na unidade de qualquer jeito). */
export const ehGestorOuAdministrador = (eu: EuDaApi) => eu.papeis.some((p) => GESTAO.includes(p.papel));
/**
 * Gestor ou administrador na unidade escolhida (ou acima dela): o nível que vale para as telas daquela unidade. Um nível
 * em outra unidade, que não alcança esta, não conta.
 */
const nivelAlcancaAUnidade = (eu: Eu, p: EuDaApi['papeis'][number]) => {
  const dele = eu.unidades.find((u) => u.id === p.unidadeId)?.caminho;
  return dele !== undefined && dele.length <= eu.unidade.caminho.length && dele.every((sigla, i) => eu.unidade.caminho[i] === sigla);
};
export const ehGestorNaUnidade = (eu: Eu) => eu.papeis.some((p) => GESTAO.includes(p.papel) && nivelAlcancaAUnidade(eu, p));
/** Qualquer nível de acesso (o auxiliar administrativo, o gestor, o administrador) na unidade escolhida ou acima dela (6.270). */
export const temNivelNaUnidade = (eu: Eu) => eu.papeis.some((p) => nivelAlcancaAUnidade(eu, p));
/** Quem muda os parâmetros: os mesmos níveis. */
export const podeMudarParametro = ehGestorOuAdministrador;

/**
 * As unidades de onde a árvore da pessoa começa: cada unidade em que ela tem nível de acesso e que não está abaixo de outra em que ela também tem
 * (quem tem nível numa unidade e na de cima dela só começa pela de cima).
 */
export function raizesDaEstrutura(eu: EuDaApi): UnidadeDeTrabalho[] {
  const dosNiveis = eu.papeis.map((p) => eu.unidades.find((u) => u.id === p.unidadeId)).filter((u): u is UnidadeDeTrabalho => u !== undefined);
  const raizes = dosNiveis.filter((u) => !dosNiveis.some((o) => o.id !== u.id && o.caminho.length < u.caminho.length && o.caminho.every((sigla, i) => u.caminho[i] === sigla)));
  return raizes.filter((u, i) => raizes.findIndex((o) => o.id === u.id) === i);
}
