// 6.299: o texto do levantamento da herança, em Markdown, na linguagem do escalante (sem `adapta_id` nem nome de tabela solto). Só contagens e nomes de unidades, serviços e escalas: nenhum militar.
// O usuário lê este arquivo na etapa 2 e marca, adaptação por adaptação, se mantém ou funde no original.
import { horarioDoTurno } from 'contratos';
import type { Adaptacao, CadastroComNome, Levantamento, Reapontamento } from './levantamento.ts';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const mesBr = (d: string) => `${d.slice(5, 7)}/${d.slice(0, 4)}`;

const CADASTRO: Record<CadastroComNome, { um: string; varios: string }> = {
  servico: { um: 'Serviço', varios: 'Serviços' },
  escala: { um: 'Escala', varios: 'Escalas' },
  modelo_guarnicao: { um: 'Guarnição', varios: 'Guarnições' },
  funcao: { um: 'Função', varios: 'Funções' },
  equipe: { um: 'Equipe', varios: 'Equipes' },
};
const ASSUNTO_DA_TRAVA: Record<string, string> = { servicos: 'do serviço', guarnicoes: 'da guarnição', escalas: 'da escala' };

/** "na 1ª SB", "no 2º GB", "no CBMPE", "na DInter/1": a preposição acompanha o gênero da unidade (o último pedaço do rótulo). */
export const emUnidade = (rotulo: string) => {
  const ultimo = rotulo.split(' / ').pop()!;
  return `${/ª/.test(ultimo) || /^D(?!ª)[A-Za-z]*(\/|$)/.test(ultimo) ? 'na' : 'no'} ${rotulo}`;
};
const USO: Record<Adaptacao['tipo'], string> = { servico: 'do serviço', escala: 'na escala', modelo_guarnicao: 'na guarnição' };

/** O nome da tabela como o escalante a entende; a que não está aqui sai com o nome dela, sem os sublinhados. */
export const TABELA: Record<string, string> = {
  alocacao: 'alocações', cota: 'cotas', escala_servico: 'serviços dentro de escalas', turno: 'turnos', remocao: 'remoções', permuta_item: 'itens de permuta',
  oficiais_mes: 'meses da escala dos oficiais', escala_estado: 'estados do mês', escala_remessa: 'remessas', documento_gerado: 'documentos guardados', marca_de_blocos: 'marcas de blocos',
  funcao_padrao: 'funções padrão', funcao_padrao_mes: 'funções padrão do mês', escala_vinculo_versao: 'vínculos de guarnição com a escala', ordem_escala_versao: 'ordens da escala',
  ese_exportacao: 'exportações para o ESE', dia_vermelho: 'dias vermelhos', registro_de_alteracao: 'registros de alteração', escala_modelo_guarnicao: 'guarnições nas escalas',
  modelo_guarnicao_versao: 'versões da guarnição', meta_dia_item: 'metas dos dias', meta_padrao_item: 'meta padrão', ordem_escala_item: 'itens da ordem da escala',
  alocacao_acumulo: 'acúmulos de função', alocacao_acumulo_retirado: 'acúmulos retirados', cota_dia: 'dias das cotas', escala_previa: 'prévias da escala', funcao_padrao_acumulo: 'acúmulos das funções padrão',
  guarnicao: 'guarnições da unidade', guarnicao_baixa: 'baixas da guarnição', modelo_guarnicao_funcao_ese: 'funções da guarnição no ESE', modelo_guarnicao_ese: 'blocos do ESE da guarnição', modelo_guarnicao_ese_funcao: 'funções dos blocos do ESE', ocorrencia_empenho: 'empenhos em ocorrências', oficiais_memorial: 'memorial dos oficiais',
  servico_do_papel: 'o serviço de cada papel',
  oficiais_externo: 'oficiais de outras unidades',
  escala_desligada: 'escalas desligadas na unidade', equipe_desligada: 'equipes desligadas na unidade',
};
export const nomeDaTabela = (t: string) => TABELA[t] ?? t.replace(/_/g, ' ');

export function relatorioDoLevantamento(l: Levantamento): string {
  const linhas: string[] = [];
  const total = l.reapontamentos.reduce((soma, r) => soma + r.registros, 0);
  const comHorarioDiferente = l.copiasDosFixos.filter((c) => c.turnos.some((t) => !t.igualAoDoCbmpe)).length;
  linhas.push('# Levantamento da herança e das adaptações', '', `Gerado em ${dataBr(l.geradoEm)}. Foi só uma leitura do banco (${l.esquema === 'public' ? 'o banco real' : l.esquema === 'laboratorio' ? 'o espelho do Laboratório' : `o esquema ${l.esquema}`}): nada foi alterado. O arquivo só tem nomes de unidades, serviços e escalas e contagens; nenhum militar.`, '');

  if (!l.copiasDosFixos.length && !l.adaptacoes.length && !l.nomesRepetidos.length && !l.travasDeItem.length) {
    linhas.push('Nada a levantar: não há cópia de serviço fixo fora do CBMPE, adaptação, nome repetido nem trava de item.', '');
    return linhas.join('\n');
  }

  const porTipo = (t: Adaptacao['tipo']) => l.adaptacoes.filter((a) => a.tipo === t).length;
  linhas.push(
    '## Resumo', '',
    `- ${plural(l.copiasDosFixos.length, 'cópia de serviço fixo fora do CBMPE', 'cópias de serviços fixos fora do CBMPE')}${l.copiasDosFixos.length ? ` (${plural(comHorarioDiferente, 'com horário diferente do CBMPE', 'com horário diferente do CBMPE')})` : ''}`,
    `- ${plural(l.adaptacoes.length, 'adaptação', 'adaptações')}${l.adaptacoes.length ? ` (${porTipo('servico')} de serviço, ${porTipo('modelo_guarnicao')} de guarnição, ${porTipo('escala')} de escala)` : ''}`,
    `- ${plural(l.nomesRepetidos.length, 'nome repetido na mesma linha da árvore', 'nomes repetidos na mesma linha da árvore')}`,
    `- ${plural(l.travasDeItem.length, 'trava de item ativa', 'travas de item ativas')}`,
    `- ${plural(total, 'apontamento mudaria', 'apontamentos mudariam')} se todas as cópias e adaptações fossem fundidas (a mesma alocação conta em cada cadastro adaptado que ela usa)`,
    '',
  );

  if (l.copiasDosFixos.length) {
    linhas.push('## Cópias dos serviços fixos', '', 'Serviços como Pronto, Saldo, Expediente e JES que existem também fora do CBMPE. A fusão leva tudo para o do CBMPE; o horário diferente exige decisão, porque a fusão não muda o horário do passado.', '');
    for (const c of l.copiasDosFixos) {
      const tambemAdaptacao = l.adaptacoes.some((a) => a.id === c.id) ? ' (é também uma adaptação: veja a tabela abaixo)' : '';
      linhas.push(`- **Cópia do serviço ${c.servico} ${emUnidade(c.unidade)}: ${plural(c.cotas, 'cota', 'cotas')}, ${plural(c.alocacoes, 'alocação', 'alocações')}, ${plural(c.escalas, 'escala', 'escalas')}**${c.ativo ? '' : ' (desativado)'}${tambemAdaptacao}`);
      for (const t of c.turnos) {
        if (t.igualAoDoCbmpe) linhas.push(`  - Turno ${t.letra} ${horarioDoTurno(t.inicio, t.fim)}: igual ao do CBMPE`);
        else if (t.noCbmpe) linhas.push(`  - Turno ${t.letra}: horário diferente (${t.letra}: ${horarioDoTurno(t.inicio, t.fim)} aqui, ${horarioDoTurno(t.noCbmpe.inicio, t.noCbmpe.fim)} no CBMPE)`);
        else linhas.push(`  - Turno ${t.letra} ${horarioDoTurno(t.inicio, t.fim)}: o CBMPE não tem turno com essa letra`);
      }
    }
    linhas.push('');
  }

  if (l.adaptacoes.length) {
    linhas.push('## Adaptações', '', 'Cada adaptação é uma cópia que a unidade fez de um item de cima. Marque, na última coluna, **Mantém** (vira um item criado a partir do original, com nome próprio) ou **Funde** (volta para o original).', '');
    linhas.push('| Cadastro | Unidade | Nome | Original | Vigência | Uso | Mantém / Funde |', '|---|---|---|---|---|---|---|');
    for (const a of l.adaptacoes) {
      const vigencia = a.ate ? `de ${mesBr(a.desde)} até ${mesBr(a.ate)}` : `de ${mesBr(a.desde)} em diante`;
      linhas.push(`| ${CADASTRO[a.tipo].um} | ${a.unidade} | ${a.nome}${a.ativo ? '' : ' (desativado)'} | ${a.original} (${a.unidadeDoOriginal}) | ${vigencia} | ${plural(a.uso, 'alocação', 'alocações')} ${USO[a.tipo]} |  |`);
    }
    linhas.push('');
  }

  if (l.nomesRepetidos.length) {
    linhas.push('## Nomes repetidos na mesma linha', '', 'O mesmo nome (sem contar maiúsculas nem espaços nas pontas) na unidade e nas de cima dela. Contam também os itens desativados. As cópias de serviços fixos e as adaptações aparecem aqui porque repetem o nome do original: isso some com a fusão.', '');
    for (const cadastro of ['servico', 'escala', 'modelo_guarnicao', 'funcao', 'equipe'] as const) {
      const doCadastro = l.nomesRepetidos.filter((n) => n.cadastro === cadastro);
      if (!doCadastro.length) continue;
      linhas.push(`**${CADASTRO[cadastro].varios}**`, '');
      for (const n of doCadastro) {
        linhas.push(n.acima === 0 ? `- ${n.nome} aparece ${n.quantos} vezes ${emUnidade(n.unidade)}` : `- ${n.nome} aparece ${n.quantos} vezes na linha d${/^na /.test(emUnidade(n.unidade)) ? 'a' : 'o'} ${n.unidade} (${n.naUnidade} nela e ${n.acima} em unidade acima)`);
      }
      linhas.push('');
    }
  }

  if (l.travasDeItem.length) {
    linhas.push('## Travas de item ativas', '', 'Somem com o bloqueio do item; cada uma é revista na etapa 2, como as adaptações.', '');
    for (const t of l.travasDeItem) linhas.push(`- Trava ${ASSUNTO_DA_TRAVA[t.assunto] ?? `do assunto ${t.assunto}`} ${t.item}, ${emUnidade(t.unidade)}, desde ${dataBr(t.desde)}`);
    linhas.push('');
  }

  if (l.reapontamentos.length) {
    linhas.push('## O que cada fusão mudaria', '', 'Quantos registros passariam a apontar para o original, por tipo de cadastro. Só entram as tabelas com algum registro.', '');
    for (const cadastro of ['servico', 'escala', 'modelo_guarnicao'] as const) {
      const doCadastro: Reapontamento[] = l.reapontamentos.filter((r) => r.cadastro === cadastro);
      if (!doCadastro.length) continue;
      const comRegistro = doCadastro.filter((r) => r.registros > 0);
      linhas.push(`**${CADASTRO[cadastro].varios}**`, '');
      if (!comRegistro.length) linhas.push('- Nenhum registro mudaria.');
      for (const r of comRegistro) linhas.push(`- ${nomeDaTabela(r.tabela)}: ${r.registros}`);
      linhas.push('');
    }
  }

  return linhas.join('\n');
}
