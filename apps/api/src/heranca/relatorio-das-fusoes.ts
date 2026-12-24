// 6.301: o texto da prévia (e do registro) das fusões da herança, em Markdown, na linguagem do escalante: sem `adapta_id` e sem nome de tabela solto (o nome da tabela vem do `TABELA` do relatório da 6.299).
// O arquivo tem nomes de unidades, serviços, escalas e guarnições e contagens (nenhum militar), mas é dado real: grave-o fora do repositório.
import { ehJunta, type Cadastro, type Contagem, type Execucao, type Fusao, type Mantem, type Plano } from './fusoes.ts';
import type { TestesApagados } from './apagar-testes-antigos.ts';
import type { GrupoForaDaComposicao } from './fora-da-composicao.ts';
import type { Levantamento } from './levantamento.ts';
import { emUnidade, nomeDaTabela } from './relatorio.ts';

export type EntradaDoRelatorio = {
  esquema: string;
  /** o dia (aaaa-mm-dd) */
  geradoEm: string;
  aplicar: boolean;
  gravou: boolean;
  /** por que não gravou (vazio se gravou ou se foi só a prévia pedida) */
  motivos: string[];
  plano: Plano;
  execucao: Execucao;
  /** o levantamento depois de tudo (na prévia, o que ficaria) */
  depois: Levantamento;
  /** o que ainda se repete na linha, sem contar o que o usuário mandou manter com o nome */
  repetidosQueSobram: Levantamento['nomesRepetidos'];
  /** o que ainda se repete na linha por decisão do usuário (itens mantidos sem nome novo) */
  mantidosComoEstao: Levantamento['nomesRepetidos'];
  /** nomes repetidos de equipes: a 6.301 não mexe nelas */
  equipesRepetidas: number;
  /** 6.304: as alocações que passam a ficar fora da composição da guarnição que sobra (vazio: a seção não aparece) */
  foraDaComposicao: GrupoForaDaComposicao[];
  /** 6.304: das alocações que já estavam fora da composição antes das fusões, quantas passam a ficar dentro e quantas continuam fora */
  vagas: { passamParaDentro: number; continuamFora: number };
  /** 6.305: o que a limpeza de `apagarAntesDe` apagou (ausente: não houve limpeza, e o relatório fica como era) */
  apagados?: TestesApagados;
  /** 6.305: quantas alocações de antes da data restam depois de tudo (conferido com um `count`) */
  restantesAntesDe?: number;
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const CADASTRO: Record<Cadastro, { um: string; varios: string; artigo: 'o' | 'a' }> = {
  servico: { um: 'serviço', varios: 'Serviços', artigo: 'o' },
  escala: { um: 'escala', varios: 'Escalas', artigo: 'a' },
  guarnicao: { um: 'guarnição', varios: 'Guarnições', artigo: 'a' },
  funcao: { um: 'função', varios: 'Funções', artigo: 'a' },
};
const ORDEM: Cadastro[] = ['servico', 'escala', 'guarnicao', 'funcao'];
const MOTIVO: Record<Fusao['motivo'], string> = {
  copia_do_fixo: 'cópia de serviço fixo',
  nome_repetido: 'o nome se repete na mesma linha',
  subida: 'junta por causa da subida',
  parte_da_escala: 'parte de uma escala que sobe',
  juncao: 'você mandou juntar',
};

export function relatorioDasFusoes(e: EntradaDoRelatorio): string {
  const { plano, execucao: x, depois } = e;
  const l: string[] = [];
  const quando = e.gravou ? 'mudou' : 'mudaria';
  l.push('# Fusões da herança e nomes únicos', '');
  if (e.gravou) l.push(`**Gravado.** As fusões, as tomadas de posse e os nomes trocados abaixo foram gravados no banco${e.apagados ? ', e as alocações de teste de antes de ' + dataBr(e.apagados.antesDe) + ' foram apagadas' : ''}.`);
  else if (!e.aplicar) l.push('**Prévia: nada foi gravado.** O script rodou sem `--aplicar`: tudo o que está abaixo foi feito dentro de uma transação que foi desfeita no fim.');
  else l.push(`**Nada foi gravado**, mesmo com \`--aplicar\`: ${e.motivos.join('; ')}.`);
  l.push('', `Gerado em ${dataBr(e.geradoEm)} (${e.esquema === 'public' ? 'o banco real' : e.esquema === 'laboratorio' ? 'o espelho do Laboratório' : `o esquema ${e.esquema}`}). O arquivo só tem nomes de unidades, serviços, escalas e guarnições e contagens; nenhum militar.`, '');

  const porCadastro = <T extends { cadastro: Cadastro }>(itens: T[], c: Cadastro) => itens.filter((i) => i.cadastro === c);
  const mantemNaoAchados = plano.naoAchados.filter((n): n is Mantem => !ehJunta(n));
  const juntasNaoAchadas = plano.naoAchados.filter(ehJunta);
  const contagem = (c: Cadastro) => porCadastro(plano.fusoes, c).length;
  l.push(
    '## Resumo', '',
    ...(e.apagados ? [`- ${plural(e.apagados.alocacoes, 'alocação de teste de antes de', 'alocações de teste de antes de')} ${dataBr(e.apagados.antesDe)} ${e.gravou ? (e.apagados.alocacoes === 1 ? 'apagada' : 'apagadas') : e.apagados.alocacoes === 1 ? 'seria apagada' : 'seriam apagadas'}`] : []),
    `- ${plural(plano.fusoes.length, 'item se junta a outro', 'itens se juntam a outros')}${plano.fusoes.length ? ` (${ORDEM.filter(contagem).map((c) => `${contagem(c)} de ${CADASTRO[c].varios.toLowerCase()}`).join(', ')})` : ''}`,
    `- ${plural(plano.posses.length, 'item passa a ser do CBMPE (tomada de posse)', 'itens passam a ser do CBMPE (tomada de posse)')}`,
    `- ${plural(plano.renomeios.length, 'nome trocado', 'nomes trocados')}`,
    ...(e.vagas.passamParaDentro ? [`- ${plural(e.vagas.passamParaDentro, 'alocação que estava fora da composição passa a ficar dentro', 'alocações que estavam fora da composição passam a ficar dentro')}`] : []),
    ...(e.vagas.continuamFora ? [`- ${plural(e.vagas.continuamFora, 'alocação que já estava fora da composição continua fora', 'alocações que já estavam fora da composição continuam fora')} (não bloqueiam a gravação)`] : []),
    ...(e.foraDaComposicao.length ? [`- ${plural(e.foraDaComposicao.reduce((n, g) => n + g.alocacoes, 0), 'alocação fica fora', 'alocações ficam fora')} da composição da guarnição que sobra: com qualquer uma, \`--aplicar\` não grava nada`] : []),
    `- ${plural(x.recusas.length, 'recusa', 'recusas')}${x.recusas.length ? ': com qualquer recusa, `--aplicar` não grava nada' : ''}`,
    `- ${plural(mantemNaoAchados.length, 'decisão "mantém" que não se achou no banco', 'decisões "mantém" que não se acharam no banco')}`,
    ...(juntasNaoAchadas.length ? [`- ${plural(juntasNaoAchadas.length, 'junção que não se achou no banco', 'junções que não se acharam no banco')}`] : []),
    '',
  );

  if (e.apagados) {
    const a = e.apagados;
    l.push('## Apagado antes das fusões', '', `Alocações de teste de antes de ${dataBr(a.antesDe)}, com o que depende delas.${e.gravou ? '' : e.aplicar ? ' Nada disto foi apagado.' : ' Na prévia, nada disto é apagado de verdade.'}`, '');
    if (!a.alocacoes && !a.remocoes && !a.permutas) l.push(`Não havia nada de antes de ${dataBr(a.antesDe)}.`, '');
    else {
      l.push(`- alocações: ${a.alocacoes}`, `- acúmulos: ${a.acumulos} (saem junto com as alocações)`, `- remoções: ${a.remocoes}`, `- permutas: ${a.permutas} (com os itens delas)`, '');
      if (a.porUnidadeEMes.length) {
        l.push('Alocações apagadas por unidade e mês:', '');
        for (const u of a.porUnidadeEMes) l.push(`- ${emUnidade(u.unidade)}, ${u.mes.slice(5, 7)}/${u.mes.slice(0, 4)}: ${plural(u.alocacoes, 'alocação', 'alocações')}`);
        l.push('');
      }
    }
  }

  if (e.foraDaComposicao.length) {
    l.push('## Militares escalados que ficam fora da composição', '', 'Estas alocações, depois das fusões, ficariam numa função que a composição da guarnição que sobra não tem na data delas. Antes das fusões elas não estavam fora. Com qualquer uma, `--aplicar` não grava nada.', '');
    for (const g of e.foraDaComposicao) {
      const quantas = plural(g.alocacoes, 'alocação', 'alocações');
      const intervalo = `de ${dataBr(g.de)} a ${dataBr(g.ate)}`;
      const acumulo = g.acumulos ? `, sendo ${g.acumulos} de acúmulo` : '';
      l.push(`- "${g.guarnicao}" ${emUnidade(g.unidade)}, função "${g.funcao}": ${quantas} ${intervalo}${acumulo} (${g.semVersao ? 'a guarnição que sobra não tem versão nessa data' : g.desativada ? 'a guarnição que sobra está desativada nessa data' : 'a composição que sobra não tem essa função'})`);
    }
    l.push('');
  }

  if (x.recusas.length || plano.naoAchados.length) {
    l.push('## Recusas', '');
    for (const r of x.recusas) l.push(`- **${r.item}**, ${nomeDaTabela(r.tabela)}: ${r.motivo}. A fusão desse item não foi feita.`);
    for (const j of juntasNaoAchadas) {
      const onde = j.unidade ? ` ${emUnidade(j.unidade)}` : '';
      l.push(`- Junção não achada: nenhum item ${j.falta === 'em' ? `se chama "${j.em}"` : `se chama "${j.nome}"${onde}`} (a junção de "${j.nome}"${onde} em "${j.em}", em ${CADASTRO[j.cadastro].varios.toLowerCase()}).`);
    }
    for (const m of mantemNaoAchados) l.push(`- A decisão de manter ${CADASTRO[m.cadastro].artigo} ${CADASTRO[m.cadastro].um} "${m.nome}" ${emUnidade(m.unidade)} não foi achada no banco (ou há mais de um item com esse nome).`);
    l.push('');
  }

  if (plano.fusoes.length) {
    l.push('## Fusões', '', 'Cada item abaixo se junta ao que está depois da seta: tudo o que estava preso a ele (alocações, cotas, vínculos com escalas, turnos) passa para o outro, e ele some. O que sobra é o da unidade mais alta; no empate, o mais antigo.', '');
    for (const c of ORDEM) {
      const doCadastro = porCadastro(plano.fusoes, c).filter((f) => f.motivo !== 'subida');
      if (!doCadastro.length) continue;
      l.push(`**${CADASTRO[c].varios}**`, '');
      for (const f of doCadastro) l.push(`- "${f.de.nome}" ${emUnidade(f.de.unidade)} → "${f.para.nome}" ${emUnidade(f.para.unidade)} (${MOTIVO[f.motivo]})`);
      l.push('');
    }
    const subidas = plano.fusoes.filter((f) => f.motivo === 'subida');
    if (subidas.length) {
      l.push('## Juntam por causa da subida', '', 'Estes itens não repetiam o nome na linha deles. Mas o que sobra de cada grupo sobe para o CBMPE, que está acima de todos, e o nome passaria a se repetir: por isso se juntam.', '');
      for (const f of subidas) l.push(`- ${CADASTRO[f.cadastro].artigo === 'o' ? 'O' : 'A'} ${CADASTRO[f.cadastro].um} "${f.de.nome}" ${emUnidade(f.de.unidade)} se junta a "${f.para.nome}" ${emUnidade(f.para.unidade)}`);
      l.push('');
    }
  }

  if (plano.posses.length) {
    l.push('## Tomadas de posse', '', 'O CBMPE passa a ser o dono do item que sobrou de cada junção. O item é o mesmo (o que estava preso a ele continua preso); só muda a dona.', '');
    for (const c of ORDEM) {
      const doCadastro = porCadastro(plano.posses, c);
      if (!doCadastro.length) continue;
      l.push(`**${CADASTRO[c].varios}**`, '');
      for (const p of doCadastro) l.push(`- "${p.nome}", d${/^na /.test(emUnidade(p.de)) ? 'a' : 'o'} ${p.de}, passa a ser do ${p.para}`);
      l.push('');
    }
  }

  if (x.lancamentosDoEse.length) {
    l.push('## O lançamento do ESE que passa para a guarnição que sobra', '', 'A guarnição que sobra não tinha lançamento do ESE e fica com o da guarnição que se junta a ela, junto com as funções do ESE que ela tiver.', '');
    for (const g of x.lancamentosDoEse) l.push(`- "${g.item}" ${emUnidade(g.de)} leva o lançamento "${g.lancamento}" para "${g.paraNome}" ${emUnidade(g.para)}`);
    l.push('');
  }

  if (plano.renomeios.length) {
    l.push('## Nomes trocados', '');
    for (const r of plano.renomeios) l.push(`- ${CADASTRO[r.cadastro].artigo === 'o' ? 'O' : 'A'} ${CADASTRO[r.cadastro].um} "${r.de}" ${emUnidade(r.unidade)} passa a se chamar "${r.para}"`);
    l.push('');
  }

  if (x.deixaDeEstar.length) {
    l.push('## O que deixa de estar em cada escala', '', 'Vale a configuração da escala que sobra. O que a escala fundida tinha e a que sobra não tem deixa de estar nela (as alocações já lançadas passam para a que sobra).', '');
    const porEscala = new Map<string, string[]>();
    for (const d of x.deixaDeEstar) porEscala.set(d.escala, [...(porEscala.get(d.escala) ?? []), `${d.tipo === 'serviço' ? 'o serviço' : 'a guarnição'} ${d.item}`]);
    for (const [escala, itens] of porEscala) l.push(`- **${escala}** deixa de ter: ${itens.join(', ')}`);
    l.push('');
  }

  const tabelas = (titulo: string, linhas: Contagem[], vazio: string) => {
    l.push(`### ${titulo}`, '');
    if (!linhas.length) l.push(vazio, '');
    else {
      for (const c of ORDEM) {
        const doCadastro = linhas.filter((r) => r.cadastro === c);
        if (!doCadastro.length) continue;
        l.push(`**${CADASTRO[c].varios}**`, '');
        for (const r of doCadastro) l.push(`- ${nomeDaTabela(r.tabela)}: ${r.registros}`);
        l.push('');
      }
    }
  };
  l.push(`## O que ${quando} nos registros`, '');
  tabelas('Passam a apontar para o item que sobra', x.reapontados, 'Nenhum registro mudaria de item.');
  tabelas('Apagados (o vínculo já existia no item que sobra, ou o item fundido tinha configuração própria)', x.apagados, 'Nenhum registro seria apagado.');
  if (x.papeisIguaisAoDeCima) l.push(`- ${plural(x.papeisIguaisAoDeCima, 'linha de serviço do papel que ficou igual à da unidade de cima foi apagada', 'linhas de serviço do papel que ficaram iguais às da unidade de cima foram apagadas')}`, '');

  const nomeNaLinha = (n: Levantamento['nomesRepetidos'][number]) => `- ${CADASTRO[n.cadastro as Cadastro].artigo === 'o' ? 'O' : 'A'} ${CADASTRO[n.cadastro as Cadastro].um} "${n.nome}" ${emUnidade(n.unidade)} repete o nome de ${n.quantos - 1 === 1 ? 'outra' : `outras ${n.quantos - 1}`} na linha`;
  l.push(`## Como ${e.gravou ? 'ficou' : 'ficaria'} o banco depois`, '');
  l.push(`- ${plural(depois.copiasDosFixos.length, 'cópia de serviço fixo fora do CBMPE', 'cópias de serviços fixos fora do CBMPE')}`);
  l.push(`- ${plural(e.repetidosQueSobram.length, 'nome repetido na mesma linha da árvore', 'nomes repetidos na mesma linha da árvore')}`);
  l.push(`- ${plural(e.mantidosComoEstao.length, 'nome repetido que você mandou manter', 'nomes repetidos que você mandou manter')}`);
  if (e.apagados) l.push(`- ${plural(e.restantesAntesDe ?? 0, 'alocação', 'alocações')} antes de ${dataBr(e.apagados.antesDe)}`);
  if (e.equipesRepetidas) l.push(`- ${plural(e.equipesRepetidas, 'nome repetido de equipe', 'nomes repetidos de equipes')}: as equipes não entram nesta entrega`);
  l.push('');
  for (const c of depois.copiasDosFixos) l.push(`- Ainda há a cópia do serviço ${c.servico} ${emUnidade(c.unidade)}`);
  for (const n of e.repetidosQueSobram) l.push(nomeNaLinha(n));
  for (const n of e.mantidosComoEstao) l.push(`${nomeNaLinha(n)} (mantido por decisão sua)`);
  l.push('');
  return l.join('\n');
}
