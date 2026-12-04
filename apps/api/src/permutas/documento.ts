// O documento .docx de uma permuta (6.87), desde o registro (aguardando a aprovação, 6.109) ou autorizada, para o SEI: o termo com os dois militares e os dois serviços, o motivo, o local e a data, e quem assinou. Os nomes, os horários e a cidade vêm do cadastro;
// os textos fixos ficam em `texto-do-documento.ts`. Quem chama confere a situação. Antes da autorização ninguém assina, e o dia é o da exportação.
import { mesPorExtenso } from 'contratos';
import { AlignmentType, BorderStyle, Document, Footer, Packer, Paragraph, Tab, TabStopType, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import type { Consulta } from '../banco/banco.ts';
import { enderecoEmVigor } from '../cadastros/endereco-da-unidade.ts';
import { hojeRecife } from '../datas.ts';
import { ORDEM_DO_TURNO, COLUNAS, LETRA, TITULO, abertura, assinatura, localEData, militarNaTabela, motivo, REFERENCIAS, rodape, servicoNaTabela, unidadesDoCabecalho, dataPorExtenso, linhaDoSei } from './texto-do-documento.ts';

type Item = { data: string; letra: string; inicio: string; fim: string; servico: string; posto: string; matricula: string; nome: string };

const dataCurta = (d: string) => d.split('-').reverse().join('/');
const hora = (h: string) => `${Number(h.slice(0, 2))}h${h.slice(3, 5) === '00' ? '' : h.slice(3, 5)}`;
/** Tira os caracteres de controle que o XML do Word não aceita (o arquivo viraria "corrompido"); a quebra de linha vira espaço. */
const limpar = (texto: string) => texto.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[\r\n]+/g, ' ');
const servicoDe = (i: Item) => servicoNaTabela(dataCurta(i.data), { ordem: ORDEM_DO_TURNO[i.letra] ?? `${i.letra}º`, letra: i.letra }, `${hora(i.inicio)} às ${hora(i.fim)}`);
const juntar = (nomes: string[]) => (nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`);

const run = (texto: string, extra: { negrito?: boolean; tamanho?: number } = {}) => new TextRun({ text: limpar(texto), font: LETRA.fonte, bold: extra.negrito, size: extra.tamanho ?? LETRA.corpo });
const paragrafo = (texto: string, extra: { negrito?: boolean; tamanho?: number; alinhar?: (typeof AlignmentType)[keyof typeof AlignmentType]; depois?: number } = {}) =>
  new Paragraph({ alignment: extra.alinhar, spacing: { after: extra.depois ?? 160 }, children: [run(texto, extra)] });

const BORDA = { style: BorderStyle.SINGLE, size: 4, color: '808080' };
const BORDAS = { top: BORDA, bottom: BORDA, left: BORDA, right: BORDA };
const LARGURAS = [3200, 3219, 3219];
const celula = (texto: string, i: number, negrito = false) =>
  new TableCell({ width: { size: LARGURAS[i]!, type: WidthType.DXA }, borders: BORDAS, margins: { top: 80, bottom: 80, left: 100, right: 100 }, children: [new Paragraph({ children: [run(texto, { negrito, tamanho: LETRA.secundario })] })] });

/** O documento da permuta como arquivo .docx. A permuta precisa existir; o gestor e o endereço podem faltar (o documento sai com o que há). */
export async function documentoDaPermuta(c: Consulta, permutaId: string): Promise<Buffer> {
  const p = (
    await c.query<{ numero: number; ano: number; mes: string; motivo: string; unidade_id: string; dia_da_decisao: string | null; decidida_por: string | null; situacao: string; numero_sei: string | null }>(
      "select numero, ano, to_char(mes, 'YYYY-MM') as mes, motivo, unidade_id, to_char(decidida_em at time zone 'America/Recife', 'YYYY-MM-DD') as dia_da_decisao, decidida_por, situacao, numero_sei from permuta where id = $1",
      [permutaId],
    )
  ).rows[0]!;
  const itens = (
    await c.query<Item>(
      `select to_char(i.data, 'YYYY-MM-DD') as data, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, s.nome as servico,
              po.sigla as posto, mo.matricula, coalesce(nullif(trim(mo.nome_completo), ''), mo.nome_guerra) as nome
         from permuta_item i join turno t on t.id = i.turno_id join servico s on s.id = i.servico_id
         join militar mo on mo.id = i.militar_original_id join posto_grad po on po.id = mo.posto_grad_id
        where i.permuta_id = $1 order by i.data, t.inicio, i.id`,
      [permutaId],
    )
  ).rows;
  // quem assinou: o militar do cadastro ligado à conta que autorizou (e não o nome da conta), com a função do militar
  const autorizada = p.situacao === 'autorizada';
  const gestor = autorizada && p.decidida_por
    ? (
        await c.query<{ nome: string; posto: string; funcao: string | null }>(
          `select coalesce(nullif(trim(m.nome_completo), ''), m.nome_guerra) as nome, po.sigla as posto, fm.nome as funcao
             from usuario u join militar m on m.id = u.militar_id join posto_grad po on po.id = m.posto_grad_id left join funcao_militar fm on fm.id = m.funcao_militar_id
            where u.id = $1`,
          [p.decidida_por],
        )
      ).rows[0]
    : undefined;
  const cadeia = (await c.query<{ nome: string; aparece: boolean }>('select a.nome, coalesce(t.aparece_na_lotacao, true) as aparece from unidade u join unidade a on a.caminho @> u.caminho left join tipo_unidade t on t.codigo = a.tipo where u.id = $1 order by nlevel(a.caminho)', [p.unidade_id])).rows;
  const cidade = (await enderecoEmVigor(c, p.unidade_id)).endereco?.cidade?.trim() || null;
  const numero = `${p.numero}/${p.ano}`;
  const [raiz, ...abaixo] = cadeia;
  const [a, b] = itens as [Item, Item];

  const linha = (quem: Item, deixa: Item, assume: Item) => new TableRow({ children: [militarNaTabela(quem.posto, quem.matricula, quem.nome.toUpperCase()), servicoDe(deixa), servicoDe(assume)].map((t, i) => celula(t, i)) });
  const doc = new Document({
    creator: 'Sistema de Gestão - 2º GB',
    title: `${TITULO} ${numero}`,
    styles: { default: { document: { run: { font: LETRA.fonte, size: LETRA.corpo } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: {
        default: new Footer({
          children: [new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: 9638 }], children: [run(rodape(numero).esquerda, { tamanho: LETRA.secundario }), new TextRun({ children: [new Tab(), rodape(numero).direita], font: LETRA.fonte, size: LETRA.secundario })] })],
        }),
      },
      children: [
        paragrafo((raiz?.nome ?? '').toUpperCase(), { negrito: true, alinhar: AlignmentType.CENTER, depois: 0 }),
        ...(abaixo.length ? [paragrafo(unidadesDoCabecalho(abaixo).map((n) => n.toUpperCase()).join(' · '), { tamanho: LETRA.secundario, alinhar: AlignmentType.CENTER, depois: 280 })] : []),
        paragrafo(TITULO, { negrito: true, alinhar: AlignmentType.CENTER, depois: p.numero_sei ? 0 : 240 }),
        ...(p.numero_sei ? [paragrafo(linhaDoSei(p.numero_sei), { tamanho: LETRA.secundario, alinhar: AlignmentType.CENTER, depois: 240 })] : []),
        paragrafo(abertura(mesPorExtenso(p.mes), juntar([...new Set(itens.map((i) => i.servico))])), { alinhar: AlignmentType.JUSTIFIED }),
        new Table({
          width: { size: 9638, type: WidthType.DXA },
          columnWidths: LARGURAS,
          rows: [
            new TableRow({ tableHeader: true, children: COLUNAS.map((t, i) => celula(t, i, true)) }),
            linha(a, a, b),
            linha(b, b, a),
          ],
        }),
        new Paragraph({ spacing: { before: 200 }, children: [] }),
        paragrafo(motivo(p.motivo)),
        paragrafo(REFERENCIAS, { tamanho: LETRA.secundario, depois: 320 }),
        paragrafo(localEData(cidade, dataPorExtenso((autorizada && p.dia_da_decisao) || hojeRecife())), { alinhar: AlignmentType.CENTER, depois: 560 }),
        ...(gestor
          ? [
              paragrafo(assinatura(gestor.nome.toUpperCase(), gestor.posto), { negrito: true, alinhar: AlignmentType.CENTER, depois: 0 }),
              ...(gestor.funcao ? [paragrafo(gestor.funcao, { alinhar: AlignmentType.CENTER, depois: 0 })] : []),
            ]
          : []),
      ],
    }],
  });
  return Packer.toBuffer(doc);
}
