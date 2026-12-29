// 6.321: o cenário das permutas autorizadas montado à mão (a linha em `permuta`, os dois itens em `permuta_item` e a alocação já com o militar novo), como no teste da folha final da executada.
// Dados fictícios (D7): militares de teste (`de_teste`), nomes inventados. Cada chamada cria militares novos, para que dois cenários na mesma escala ou no mesmo turno nunca se choquem.
import type { ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

/** O que o arquivo de teste monta uma vez: a unidade, o mês, o serviço com o turno, a guarnição e as duas funções. */
export type BaseDaPermuta = { secao: string; mes: string; servico: string; turno: string; guarnicao: string; combatente: string; motorista: string; posto: string };
export type MilitarDeTeste = { id: string; matricula: string; nome: string };

let proximaMatricula = 108100;
let proximoNumero = 0;

export const diaDoMes = (base: BaseDaPermuta, d: number) => `${base.mes}-${String(d).padStart(2, '0')}`;

export async function militarDeTeste(api: ApiDeTeste, base: BaseDaPermuta, nome: string): Promise<MilitarDeTeste> {
  const n = ++proximaMatricula;
  const matricula = `${n}-${n % 10}`;
  const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: base.posto, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: base.secao, jornada: 'pronto', desde: `${base.mes}-01` });
  return { id, matricula, nome };
}

export type OpcoesDaPermuta = {
  /** Os dias das duas alocações: ALFA no primeiro, BRAVO no segundo (3 e 10). */
  dias?: [number, number];
  /** A função que o ALFA tinha no primeiro dia (a Combatente, se não vier). */
  funcaoDoPrimeiro?: string;
  /** O BRAVO entrou no primeiro dia sem guarnição nem função (a vaga original não cabia nele). */
  bravoSemFuncao?: boolean;
  situacao?: 'aguardando_aceite' | 'aguardando_aprovacao' | 'autorizada' | 'recusada' | 'desfeita';
  /** Os itens vigentes (a autorizada e a pendente); a recusada e a desfeita não. */
  vigente?: boolean;
  /** A alocação já com o militar novo (como a autorização deixa). Falso: a alocação segue com o original (a pendente, a recusada, a desfeita). */
  aplicada?: boolean;
};
export type PermutaMontada = {
  alfa: MilitarDeTeste; bravo: MilitarDeTeste; permutaId: string;
  /** A alocação do primeiro dia (original: ALFA; depois da permuta: BRAVO) e a do segundo (original: BRAVO; depois: ALFA). */
  a3: string; a10: string;
};

/** A permuta 'ALFA tinha o primeiro dia, BRAVO o segundo' numa escala: as duas alocações e a permuta com os dois itens. */
export async function montarPermuta(api: ApiDeTeste, base: BaseDaPermuta, escala: string, o: OpcoesDaPermuta = {}): Promise<PermutaMontada> {
  const [d1, d2] = o.dias ?? [3, 10];
  const situacao = o.situacao ?? 'autorizada';
  const aplicada = o.aplicada ?? true;
  const vigente = o.vigente ?? (situacao === 'autorizada' || situacao === 'aguardando_aceite' || situacao === 'aguardando_aprovacao');
  const funcao1 = o.funcaoDoPrimeiro ?? base.combatente;
  const alfa = await militarDeTeste(api, base, 'ALFA');
  const bravo = await militarDeTeste(api, base, 'BRAVO');
  const vaga1Depois = o.bravoSemFuncao ? { guarnicao: null, funcao: null } : { guarnicao: base.guarnicao, funcao: funcao1 };
  const alocar = (militar: string, dia: number, vaga: { guarnicao: string | null; funcao: string | null }) =>
    inserir(api.banco, 'alocacao', { militar_id: militar, escala_id: escala, unidade_id: base.secao, servico_id: base.servico, turno_id: base.turno, data: diaDoMes(base, dia), guarnicao_id: vaga.guarnicao, funcao_id: vaga.funcao, origem: 'manual' });
  const a3 = await alocar(aplicada ? bravo.id : alfa.id, d1, aplicada ? vaga1Depois : { guarnicao: base.guarnicao, funcao: funcao1 });
  const a10 = await alocar(aplicada ? alfa.id : bravo.id, d2, { guarnicao: base.guarnicao, funcao: base.combatente });
  // os dois itens entram na mesma transação da permuta: o banco confere, no fim dela, que são exatamente dois
  const permutaId = await api.banco.transacao(async (tx) => {
    const id = await inserir(tx, 'permuta', { mes: `${base.mes}-01`, unidade_id: base.secao, numero: ++proximoNumero, ano: Number(base.mes.slice(0, 4)), motivo: 'troca de teste', situacao, registrada_como: 'gestor' });
    const item = (alocacao: string, original: MilitarDeTeste, novo: MilitarDeTeste, dia: number, antes: { funcao: string }, depois: { guarnicao: string | null; funcao: string | null }) =>
      inserir(tx, 'permuta_item', {
        permuta_id: id, alocacao_id: alocacao, militar_original_id: original.id, militar_novo_id: novo.id, data: diaDoMes(base, dia), servico_id: base.servico, turno_id: base.turno, vigente,
        guarnicao_original_id: base.guarnicao, funcao_original_id: antes.funcao, guarnicao_depois_id: depois.guarnicao, funcao_depois_id: depois.funcao,
      });
    await item(a3, alfa, bravo, d1, { funcao: funcao1 }, vaga1Depois);
    await item(a10, bravo, alfa, d2, { funcao: base.combatente }, { guarnicao: base.guarnicao, funcao: base.combatente });
    return id;
  });
  return { alfa, bravo, permutaId, a3, a10 };
}
