// Os textos do documento da permuta (6.87), todos num lugar só: o usuário ainda vai ajustar o redação. O ponto de partida é o texto do mockup (docs/telas/refatoracao/permutas, seção 7).
// O que vem do cadastro (nomes, datas, serviço, cidade, número) entra pelas funções; o resto é texto fixo.

/** A letra do SEI (confirmada pelo PDF dele). Os tamanhos são em meios-pontos do Word: 12 pt = 24; o texto secundário do SEI é de 10,8 pt, que o Word não tem (só meios-pontos), então vale 11 pt = 22. */
export const LETRA = { fonte: 'DejaVu Sans', corpo: 24, secundario: 22 } as const;

/**
 * A segunda linha do cabeçalho (6.109): as duas últimas unidades da cadeia (da primeira abaixo da raiz até a da permuta), sem as que o tipo marca para não aparecer na lotação (como a divisão). A unidade da
 * permuta entra sempre.
 */
export const unidadesDoCabecalho = (cadeia: { nome: string; aparece: boolean }[]) => cadeia.filter((u, i) => u.aparece || i === cadeia.length - 1).map((u) => u.nome).slice(-2);

export const TITULO = 'TERMO DE PERMUTA DE SERVIÇO';

/** O que o parágrafo de abertura diz: o mês por extenso ("dezembro de 2026") e os serviços ("Pronto", ou "Pronto e JES"). */
export const abertura = (mesPorExtenso: string, servicos: string) =>
  `Fica autorizada a permuta de serviço entre os militares abaixo, no mês de ${mesPorExtenso}, no serviço ${servicos}, conforme o quadro:`;

export const COLUNAS = ['Militar', 'Deixa o serviço do dia', 'Assume o serviço do dia'] as const;

/** Um militar na tabela: posto, "BM", matrícula e nome completo (do cadastro). */
export const militarNaTabela = (posto: string, matricula: string, nome: string) => `${posto} BM ${matricula} ${nome}`;

/** Um serviço na tabela: "05/12/2026, 1º turno (A), 7h às 19h". */
export const servicoNaTabela = (data: string, turno: { ordem: string; letra: string }, horario: string) => `${data}, ${turno.ordem} turno (${turno.letra}), ${horario}`;
/** A ordem do turno pela letra: A é o 1º, B o 2º, C o 3º (o banco só tem essas três letras desde a migração 0011). */
export const ORDEM_DO_TURNO: Record<string, string> = { A: '1º', B: '2º', C: '3º' };

/** A linha do número SEI, quando a permuta já tem um (6.109). */
export const linhaDoSei = (numero: string) => `Documento SEI nº ${numero}`;

/** "2026-11-27" -> "27 de novembro de 2026"; o dia 1 é "1º" (6.109). O dia já vem calculado em Recife; ao meio-dia UTC ele não muda em fuso nenhum. */
export function dataPorExtenso(dia: string): string {
  const texto = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${dia}T12:00:00Z`));
  return dia.endsWith('-01') ? texto.replace(/^1 /, '1º ') : texto;
}

export const motivo = (texto: string) => `Motivo: ${texto}`;
export const REFERENCIAS = 'Referências: normas internas de escala de serviço do CBMPE (texto fixo, por enquanto).';

/** Sem endereço na unidade nem nas de cima, no lugar da cidade fica a linha para escrever à mão. */
export const SEM_CIDADE = '____';
export const localEData = (cidade: string | null, dataPorExtenso: string) => `${cidade ?? SEM_CIDADE}, ${dataPorExtenso}.`;

/** Quem assina: o nome completo, um travessão e o posto; embaixo, a função do militar (do cadastro). */
export const assinatura = (nome: string, posto: string) => `${nome} – ${posto}`;

export const rodape = (numero: string) => ({ esquerda: `Permuta nº ${numero}`, direita: 'Sistema de Gestão - 2º GB' });

/** O nome do arquivo: "12/2026" vira "permuta-12-2026.docx". */
export const nomeDoArquivo = (numero: string) => `permuta-${numero.replace('/', '-')}.docx`;
