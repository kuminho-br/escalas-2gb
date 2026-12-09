// O resumo do dia da Grade (6.110): a conta é feita aqui, a partir da Grade já carregada, e conta o que a Grade mostra naquele momento.
// O dia é o de serviço (6.143, item 147): o que começa em D a partir das 05h mais a madrugada de D+1.
import type { BlocoDaGrade, GrupoDaGrade, LinhaDaGrade } from 'contratos';
import { somarDias } from '@/lib/meses';

/** O turno que começa antes desta hora é a madrugada do dia de serviço anterior: o mesmo corte do "Dia" e "Noite" da escala dos oficiais. */
export const CORTE_DA_MADRUGADA = '05:00';

/** O item da legenda que filtra a Grade: um serviço, "Afastado" ou "Permuta". O serviço leva o nome e a cor: o item continua na legenda mesmo que ele suma dos dados. */
export type FiltroDaLegenda = { tipo: 'servico'; servicoId: string; nome: string; cor: string } | { tipo: 'afastado' } | { tipo: 'permuta' };

export type TipoDeServico = BlocoDaGrade['servico']['tipo'];

export type ResumoDoDia = {
  /** militares distintos com ao menos um serviço no dia */
  total: number;
  porTipo: { tipo: TipoDeServico; total: number; servicos: { id: string; nome: string; cor: string; total: number }[] }[];
  motoristas: { nome: string; cnh: string; servico: string; inicio: string }[];
  afastados: number;
  /** o último dia do mês: a madrugada do dia 1º está no mês seguinte, que a Grade não carregou */
  madrugadaDeFora: boolean;
};

const TIPOS: TipoDeServico[] = ['ordinario', 'pjes', 'diaria'];

/** O quadradinho continua claro com este filtro? "Afastado" não tem quadradinho: o registro dele é o traço do afastamento. */
export function passaNoFiltro(b: BlocoDaGrade, filtro: FiltroDaLegenda | null): boolean {
  if (!filtro) return true;
  if (b.deOutraUnidade || filtro.tipo === 'afastado') return false;
  // o serviço é o nome: com as unidades de baixo (6.111), cada seção pode ter o seu "Pronto"
  return filtro.tipo === 'permuta' ? !!b.permuta : b.servico.nome === filtro.nome;
}

/** Os serviços que aparecem nos grupos, um por nome, em ordem de nome (os da legenda). O de outra unidade não entra: a marca dele é uma só. */
export function servicosDosGrupos(grupos: GrupoDaGrade[]): { id: string; nome: string; cor: string }[] {
  const porNome = new Map<string, { id: string; nome: string; cor: string }>();
  for (const b of grupos.flatMap((g) => g.linhas.flatMap((l) => Object.values(l.dias).flat()))) {
    if (!b.deOutraUnidade && !porNome.has(b.servico.nome)) porNome.set(b.servico.nome, { id: b.servico.id, nome: b.servico.nome, cor: b.servico.cor });
  }
  return [...porNome.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** O nome do item da legenda que filtra. */
export const nomeDoFiltro = (f: FiltroDaLegenda) => (f.tipo === 'afastado' ? 'Afastado' : f.tipo === 'permuta' ? 'Permuta' : f.nome);

/** Os grupos sem os recolhidos: o que está fechado na tela não entra na conta. */
export const gruposAbertos = (grupos: GrupoDaGrade[], recolhidos: Set<string>) => grupos.filter((g) => !recolhidos.has(g.chave));

const afastadoNoDia = (l: LinhaDaGrade, data: string) => l.afastamentos.some((a) => a.inicio <= data && a.fim >= data);

/** `grupos`: o que a Grade mostra (sem os recolhidos). Só conta o serviço lançado pela unidade da Grade. */
export function resumoDoDia(grupos: GrupoDaGrade[], data: string, filtro: FiltroDaLegenda | null): ResumoDoDia {
  const escalados = new Set<string>();
  const afastados = new Set<string>();
  const porTipo = new Map<TipoDeServico, { militares: Set<string>; servicos: Map<string, { id: string; nome: string; cor: string; militares: Set<string> }> }>();
  const motoristas: (ResumoDoDia['motoristas'][number] & { ordem: string })[] = [];
  // o mesmo serviço pode estar em duas linhas do militar (externo aqui e numa unidade subordinada, 6.121): o motorista entra uma vez
  const jaListados = new Set<string>();
  const amanha = somarDias(data, 1);
  const linhas = grupos.flatMap((g) => g.linhas);
  for (const l of linhas) {
    // o afastamento só fica à mostra sem filtro ou no filtro "Afastado"; a contagem é pelo dia D do calendário
    if (afastadoNoDia(l, data) && (!filtro || filtro.tipo === 'afastado')) afastados.add(l.militarId);
    const doDia = [
      ...(l.dias[data] ?? []).filter((b) => b.inicio >= CORTE_DA_MADRUGADA).map((b) => ({ b, comecaEm: data })),
      ...(l.dias[amanha] ?? []).filter((b) => b.inicio < CORTE_DA_MADRUGADA).map((b) => ({ b, comecaEm: amanha })),
    ];
    for (const { b, comecaEm } of doDia.filter(({ b }) => !b.deOutraUnidade && passaNoFiltro(b, filtro))) {
      escalados.add(l.militarId);
      const tipo = porTipo.get(b.servico.tipo) ?? { militares: new Set<string>(), servicos: new Map() };
      porTipo.set(b.servico.tipo, tipo);
      tipo.militares.add(l.militarId);
      const servico = tipo.servicos.get(b.servico.nome) ?? { id: b.servico.id, nome: b.servico.nome, cor: b.servico.cor, militares: new Set<string>() };
      tipo.servicos.set(b.servico.nome, servico);
      servico.militares.add(l.militarId);
      // o afastamento do motorista é o do dia em que o turno começa
      if (l.motorista && !afastadoNoDia(l, comecaEm) && !jaListados.has(b.alocacaoId)) {
        jaListados.add(b.alocacaoId);
        // a ordem é a do dia de serviço: a madrugada vem depois da noite
        motoristas.push({ nome: `${l.posto} ${l.nomeGuerra}`, cnh: (l.cnh ?? []).join(', '), servico: `${b.servico.nome} ${b.letra}`, inicio: b.inicio, ordem: `${comecaEm} ${b.inicio}` });
      }
    }
  }
  return {
    total: escalados.size,
    porTipo: TIPOS.flatMap((tipo) => {
      const t = porTipo.get(tipo);
      if (!t) return [];
      const servicos = [...t.servicos.values()].map((s) => ({ id: s.id, nome: s.nome, cor: s.cor, total: s.militares.size })).sort((x, y) => x.nome.localeCompare(y.nome));
      return [{ tipo, total: t.militares.size, servicos }];
    }),
    motoristas: motoristas.sort((x, y) => x.ordem.localeCompare(y.ordem)).map(({ ordem: _, ...m }) => m),
    afastados: afastados.size,
    madrugadaDeFora: amanha.slice(0, 7) !== data.slice(0, 7) && !linhas.some((l) => amanha in l.dias),
  };
}
