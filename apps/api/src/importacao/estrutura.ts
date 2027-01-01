// A planilha da Estrutura (6.124): uma planilha só, para baixar e carregar, é o formato oficial da árvore de unidades. Uma aba, ESTRUTURA, com uma linha por unidade e estas colunas: SIGLA, NOME, TIPO (pelo nome do
// tipo), CAMINHO MÍNIMO (a posição: o rótulo da lotação, com a própria unidade; não há coluna de unidade de cima), DESDE (mês) e ATÉ (último dia; preenchido, extingue) e as sete colunas do endereço (vazio: vale o da
// unidade de cima). As competências ficam fora. A planilha mostra uma forma simplificada do que o sistema guarda, nunca um espelho do banco. Todas as células são texto: o Excel não converte "01/2027" em data.
import ExcelJS from 'exceljs';
import { ordemDaArvore } from '../arvore.ts';
import type { Consulta } from '../banco/banco.ts';
import { caminhoMinimoDas } from '../cadastros/caminho-minimo.ts';
import { cabecalho } from './modelo.ts';

export const ABA_DA_ESTRUTURA = 'ESTRUTURA';
/** As colunas, na ordem; o `rotulo` é o que a leitura procura. */
export const COLUNAS_DA_ESTRUTURA = [
  { rotulo: 'SIGLA', ajuda: 'A sigla da unidade (ex.: 1ª SB). Não se repete entre unidades irmãs. Uma sigla nova cria outra unidade: para mudar a sigla de uma que já existe, use Renomear na árvore.', obrigatoria: true },
  { rotulo: 'NOME', ajuda: 'O nome por extenso (ex.: 1ª Seção de Bombeiros).', obrigatoria: true },
  { rotulo: 'TIPO', ajuda: 'O nome do tipo de unidade, como está em Tipos de unidade (ex.: Seção de Bombeiros).', obrigatoria: true },
  { rotulo: 'CAMINHO MÍNIMO', ajuda: 'A posição da unidade: a sigla dela, uma barra e a unidade em que ela fica (ex.: 1ª SB / 2º GB). Para mudar uma unidade de posição, mude esta coluna.', obrigatoria: true },
  { rotulo: 'DESDE', ajuda: 'O mês em que a unidade passa a valer (mm/aaaa). Só vale para unidade nova.', obrigatoria: false },
  { rotulo: 'ATÉ', ajuda: 'O último dia da unidade (dd/mm/aaaa). Preenchido, a unidade é extinta nesse dia. Vazio, ela continua.', obrigatoria: false },
  { rotulo: 'CEP', ajuda: 'O endereço próprio da unidade. Vazio: vale o da unidade de cima.', obrigatoria: false },
  { rotulo: 'LOGRADOURO', ajuda: 'A rua ou avenida.', obrigatoria: false },
  { rotulo: 'NÚMERO', ajuda: 'O número.', obrigatoria: false },
  { rotulo: 'COMPLEMENTO', ajuda: 'O complemento.', obrigatoria: false },
  { rotulo: 'BAIRRO', ajuda: 'O bairro.', obrigatoria: false },
  { rotulo: 'CIDADE', ajuda: 'A cidade (é ela que sai nos documentos). Com o endereço próprio, é obrigatória.', obrigatoria: false },
  { rotulo: 'UF', ajuda: 'A sigla do estado (ex.: PE). Com o endereço próprio, é obrigatória.', obrigatoria: false },
] as const;

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const TIPO_DA_PLANILHA = XLSX;

/** O CEP como se lê numa planilha: 12345-678 (guardado só com os dígitos). */
const cepLegivel = (cep: string | null) => (cep && /^\d{8}$/.test(cep) ? `${cep.slice(0, 5)}-${cep.slice(5)}` : (cep ?? ''));

type Linha = {
  id: string; sigla: string; nome: string; tipo: string; desde: string; ate: string | null;
  cep: string | null; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null;
  /** as siglas do alto da árvore até a unidade */
  trilha: string[];
};

/**
 * As unidades em vigor da árvore de `raizId` (ela e as de baixo), cada uma com as colunas da planilha, na ordem da árvore da tela (9.4.5): a de cima antes das de baixo e as irmãs pela sigla, contando os
 * números ("2ª SB" antes da "10ª SB"), como as Cotas. O `caminho` do banco é feito de ids e não serve de ordem: ele põe as irmãs numa ordem que muda de um banco para outro.
 */
export async function linhasDaEstrutura(c: Consulta, raizId: string, hoje: string): Promise<string[][]> {
  const { rows } = await c.query<Linha>(
    `select u.id, u.sigla, u.nome, t.nome as tipo, to_char(u.desde, 'MM/YYYY') as desde, to_char(u.ate, 'DD/MM/YYYY') as ate,
            u.cep, u.logradouro, u.numero, u.complemento, u.bairro, u.cidade, u.uf,
            array(select a.sigla::text from unidade a where u.caminho <@ a.caminho order by nlevel(a.caminho)) as trilha
       from unidade r join unidade u on u.caminho <@ r.caminho join tipo_unidade t on t.codigo = u.tipo
      where r.id = $1 and (u.id = r.id or u.ate is null or u.ate >= $2::date)`,
    [raizId, hoje],
  );
  rows.sort((a, b) => ordemDaArvore(a.trilha, b.trilha));
  const caminhos = await caminhoMinimoDas(c, rows.map((l) => l.id), hoje);
  return rows.map((l) => [
    l.sigla, l.nome, l.tipo, caminhos.get(l.id) ?? l.sigla, l.desde, l.ate ?? '',
    cepLegivel(l.cep), l.logradouro ?? '', l.numero ?? '', l.complemento ?? '', l.bairro ?? '', l.cidade ?? '', l.uf ?? '',
  ]);
}

async function paraArquivo(wb: ExcelJS.Workbook): Promise<ArrayBuffer> {
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer).slice().buffer;
}

function abaDaEstrutura(wb: ExcelJS.Workbook, linhas: string[][]) {
  const ws = wb.addWorksheet(ABA_DA_ESTRUTURA);
  cabecalho(ws, COLUNAS_DA_ESTRUTURA.map((c) => ({ rotulo: c.rotulo, texto: true })));
  for (const l of linhas) ws.addRow(l);
  return ws;
}

/** A planilha da árvore de `raizId`: o que o sistema guarda, na forma da planilha. Carregada de volta sem mexer em nada, não muda nada. */
export async function planilhaDaEstrutura(c: Consulta, raizId: string, hoje: string): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  abaDaEstrutura(wb, await linhasDaEstrutura(c, raizId, hoje));
  return paraArquivo(wb);
}

/** O modelo: o cabeçalho e uma linha de exemplo fictícia, mais uma aba AJUDA com o que escrever em cada coluna. */
export async function modeloDaEstrutura(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  abaDaEstrutura(wb, [['9ª SB', '9ª Seção de Bombeiros (exemplo)', 'Seção de Bombeiros', '9ª SB / 2º GB', '01/2027', '', '', '', '', '', '', '', '']]);
  const ajuda = wb.addWorksheet('AJUDA');
  [18, 16, 90].forEach((w, i) => (ajuda.getColumn(i + 1).width = w));
  ajuda.addRow(['COLUNA', 'PREENCHIMENTO', 'O QUE ESCREVER']).font = { bold: true };
  for (const c of COLUNAS_DA_ESTRUTURA) ajuda.addRow([c.rotulo, c.obrigatoria ? 'Obrigatória' : 'Opcional', c.ajuda]);
  ajuda.addRow([]);
  ajuda.addRow(['Como usar: baixe a planilha da sua árvore, mude o que precisar e carregue de volta. O sistema mostra o que vai mudar antes de gravar, e não grava nada se alguma linha tiver erro.']);
  return paraArquivo(wb);
}
