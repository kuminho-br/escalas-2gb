// A "Gestão à vista" da tela inicial (6.102.6): quatro números grandes. Quem tem nível de acesso na unidade de trabalho vê os da unidade; quem não tem, os da própria pessoa. Nenhuma conta é feita aqui:
// cada número vem da função que já o calcula para a tela de onde ele nasceu (as vagas da missão automática, o efetivo do dia, as permutas, o painel das Instruções, a Minha escala).
import { nomeDoMes, type GestaoAVista, type NumeroDaVista } from 'contratos';
import { duracaoMinutos } from 'dominio';
import { CADASTRO, GESTAO, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { servicosDaMinhaEscala } from '../escala/visualizacao-rotas.ts';
import { deServicoNoDia } from '../instrucoes/aplicacao.ts';
import { minhasInstrucoes, vigentesNaUnidade } from '../instrucoes/cronograma.ts';
import { leitoresDaInstrucao } from '../instrucoes/painel.ts';
import { permutasAguardando, vagasDaUnidadeNoMes } from '../missoes/automaticas.ts';
import { minhasPermutas } from '../permutas/permutas.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "1 vaga vazia" e "2 vagas vazias": a legenda segue o número, no singular com 1 e no plural com o resto, inclusive o 0. */
const legenda = (n: number, singular: string, plural: string) => (n === 1 ? singular : plural);
const numero = (valor: number | string, texto: string, atencao = false): NumeroDaVista => ({ valor: String(valor), legenda: texto, atencao });
/** O número que vem das Instruções (6.188): continua sendo calculado, e a tela o esconde onde elas não existem. */
const daInstrucao = (n: NumeroDaVista): NumeroDaVista => ({ ...n, instrucao: true });

/**
 * Os números da conta na unidade de trabalho `unidadeId` em `hoje` (`aaaa-mm-dd`). Quem tem nível de acesso na unidade (ou numa de cima) vê a Gestão à vista dela, tenha ficha ou não; quem não tem, e tem
 * militar, vê "Você, no mês"; sem nível e sem militar (a conta desativada), `null`: a tela não mostra a seção. Sem unidade válida, só a versão da pessoa.
 */
export async function gestaoAVista(c: Consulta, usuarioId: string, unidadeId: string | undefined, hoje: string): Promise<GestaoAVista | null> {
  const unidade = unidadeId && UUID.test(unidadeId) ? unidadeId : null;
  const mes = hoje.slice(0, 7);
  const nome = nomeDoMes(mes);
  if (unidade && (await temPapel(c, usuarioId, unidade, CADASTRO, hoje))) {
    const sigla = (await c.query<{ sigla: string }>('select sigla from unidade where id = $1', [unidade])).rows[0]?.sigla;
    // as permutas aguardando só ficam em âmbar para quem pode aprová-las (6.176): o nível na unidade de trabalho, e não em qualquer unidade
    const podeAprovar = await temPapel(c, usuarioId, unidade, GESTAO, hoje);
    if (sigla) return { perfil: 'gestao', titulo: 'Gestão à vista', aoLado: `${sigla}, agora`, numeros: await numerosDaUnidade(c, usuarioId, unidade, mes, nome, hoje, podeAprovar) };
  }
  const militar = (await c.query<{ militar_id: string; quem: string }>(
    `select u.militar_id, po.sigla || ' ' || m.nome_guerra as quem
       from usuario u join militar m on m.id = u.militar_id join posto_grad po on po.id = m.posto_grad_id where u.id = $1 and u.ativo`,
    [usuarioId],
  )).rows[0];
  if (!militar) return null;
  return { perfil: 'militar', titulo: `Você, em ${nome}`, aoLado: militar.quem, numeros: await numerosDoMilitar(c, militar.militar_id, mes, nome, hoje) };
}

/** Vagas vazias de hoje em diante, de serviço hoje, permutas aguardando (em âmbar só para quem pode aprovar, `podeAprovar`) e quantos leram a instrução vigente. */
async function numerosDaUnidade(c: Consulta, usuarioId: string, unidadeId: string, mes: string, nome: string, hoje: string, podeAprovar: boolean): Promise<NumeroDaVista[]> {
  const [{ porVir }, deServico, permutas, vigentes] = await Promise.all([
    vagasDaUnidadeNoMes(c, usuarioId, unidadeId, mes, hoje),
    deServicoNoDia(c, unidadeId, hoje),
    permutasAguardando(c, unidadeId),
    vigentesNaUnidade(c, unidadeId, hoje),
  ]);
  const vagas = porVir.reduce((soma, e) => soma + e.vazias, 0);
  // com mais de uma vigente, a de início mais recente (a lista vem por início e título)
  const instrucao = vigentes.at(-1);
  const leitores = instrucao ? await leitoresDaInstrucao(c, unidadeId, instrucao, hoje) : [];
  const leram = daInstrucao(instrucao ? numero(`${leitores.filter((l) => l.leu).length}/${leitores.length}`, 'leram a instrução') : numero('—', 'sem instrução nesta semana'));
  return [
    numero(vagas, `${legenda(vagas, 'vaga vazia', 'vagas vazias')} em ${nome}`, vagas > 0),
    numero(deServico.length, 'de serviço hoje'),
    numero(permutas.length, legenda(permutas.length, 'permuta aguardando', 'permutas aguardando'), permutas.length > 0 && podeAprovar),
    leram,
  ];
}

/** Serviços seus no mês, as horas escaladas (em horas inteiras), as instruções para ler e as permutas pendentes. */
async function numerosDoMilitar(c: Consulta, militarId: string, mes: string, nome: string, hoje: string): Promise<NumeroDaVista[]> {
  const [servicos, instrucoes, permutas] = await Promise.all([servicosDaMinhaEscala(c, militarId, mes), minhasInstrucoes(c, militarId, hoje), minhasPermutas(c, militarId, null)]);
  const minutos = servicos.reduce((soma, s) => soma + duracaoMinutos(s.inicio, s.fim), 0);
  const pendentes = permutas.filter((p) => p.situacao === 'aguardando_aceite' || p.situacao === 'aguardando_aprovacao').length;
  const paraLer = instrucoes.naoLidas;
  return [
    numero(servicos.length, `${legenda(servicos.length, 'serviço seu', 'serviços seus')} em ${nome}`),
    numero(`${Math.round(minutos / 60)} h`, 'escaladas para você'),
    daInstrucao(numero(paraLer, legenda(paraLer, 'instrução para ler', 'instruções para ler'), paraLer > 0)),
    numero(pendentes, legenda(pendentes, 'permuta pendente', 'permutas pendentes')),
  ];
}
