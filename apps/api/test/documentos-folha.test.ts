import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { desenharFolhas, type BlocoDaFolha, type DiaNaFolha, type FioNaFolha, type TextoNaFolha } from '../src/documentos/folha.ts';

// 6.161, Task 2: a folha A4 do documento, desenhada com o pdf-lib, sem banco. Os textos desenhados vão para um registro (página, texto, posição): é por ele que o teste lê a folha. Nomes fictícios.
const CABECALHO_PUBLICADA = { linhaDaUnidade: '1ª SB / 2º GB · Caruaru · DInter 1', estado: { previa: false as const, em: '28/11/2026' } };
const CABECALHO_PREVIA = { linhaDaUnidade: '1ª SB / 2º GB · Caruaru · DInter 1', estado: { previa: true as const, sigla: '1ª SB' } };
const RODAPE = { geradoEm: '09/12/2026 às 14:32', por: '2º SGT FICTICIO' };
const ASSINATURA = { nome: null, posto: null, cargo: 'Comandante da 1ª SB' };

const linha = (funcao: string, nome = 'ALMEIDA') => ({ funcao, posto: 'SD', nome, matricula: '102300-0' });
const dias = (n: number, linhas = 4): DiaNaFolha[] =>
  Array.from({ length: n }, (_, i) => ({
    dia: (i % 31) + 1, semana: 'terça', feriado: i === 24 ? 'Natal' : null, cinza: i % 7 === 5,
    turnos: [{ turno: '1º turno · 7h às 19h', linhas: Array.from({ length: linhas }, (_, k) => linha(['Chefe', 'Motorista', 'Socorrista', 'Auxiliar'][k % 4]!, `NOME${i}X${k}`)) }],
  }));

async function desenhar(blocos: BlocoDaFolha[], previa = false) {
  const registro: TextoNaFolha[] = [];
  const fios: FioNaFolha[] = [];
  const pdf = await desenharFolhas({ cabecalho: previa ? CABECALHO_PREVIA : CABECALHO_PUBLICADA, titulo: 'Escala Defensoria Pública Caruaru', subtitulo: 'Dezembro de 2026 · 21 dias com escalados', blocos, assinatura: ASSINATURA, rodape: RODAPE }, { registro, fios });
  return { pdf, registro, fios, doc: await PDFDocument.load(pdf) };
}
const textosDaPagina = (r: TextoNaFolha[], p: number) => r.filter((t) => t.pagina === p).map((t) => t.texto);

describe('a folha A4 do documento', () => {
  it('é A4 em retrato, e o PDF começa com %PDF', async () => {
    const { pdf, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(3) }]);
    expect(new TextDecoder().decode(pdf.slice(0, 4))).toBe('%PDF');
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(595.28, 1);
    expect(height).toBeCloseTo(841.89, 1);
  });

  it('40 dias de 4 linhas passam de uma folha, sem partir dia nenhum; o título e o cabeçalho da tabela se repetem, com "· continuação"', async () => {
    const { registro, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(40) }]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < 40; i++) {
      const paginas = new Set(registro.filter((t) => t.texto.startsWith(`NOME${i}X`)).map((t) => t.pagina));
      expect(paginas.size, `o dia ${i} ficou partido`).toBe(1);
    }
    for (let p = 1; p < doc.getPageCount(); p++) {
      const textos = textosDaPagina(registro, p);
      // como no mockup: o título se repete, e a linha de baixo diz "· continuação"
      expect(textos).toContain('Escala Defensoria Pública Caruaru');
      expect(textos).toContain('· continuação');
      expect(textos).toContain('Matrícula');
      expect(textos).toContain('Corpo de Bombeiros Militar de Pernambuco');
    }
  });

  it('o rodapé "Página p de N" e quem gerou estão em toda página', async () => {
    const { registro, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(40) }]);
    const n = doc.getPageCount();
    for (let p = 0; p < n; p++) {
      expect(textosDaPagina(registro, p)).toContain(`Página ${p + 1} de ${n}`);
      // a data e a hora vão em negrito, como no mockup: são três trechos na mesma linha
      expect(textosDaPagina(registro, p).join('|')).toContain('Gerado pelo Sistema de Escalas em |09/12/2026 às 14:32|, por 2º SGT FICTICIO');
    }
  });

  it('a prévia desenha o carimbo, a marca d\'água em toda página e o aviso; a publicada, não', async () => {
    const previa = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(40) }], true);
    for (let p = 0; p < previa.doc.getPageCount(); p++) expect(textosDaPagina(previa.registro, p)).toContain('PRÉVIA');
    const todos = previa.registro.map((t) => t.texto).join(' ');
    expect(todos).toContain('Prévia');
    expect(todos).toContain('Esta escala ainda pode mudar até o dia do serviço. Só quem é da 1ª SB ou das unidades de baixo recebe esta versão.');
    const publicada = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(3) }]);
    const textos = publicada.registro.map((t) => t.texto);
    expect(textos).not.toContain('PRÉVIA');
    expect(textos.join(' ')).not.toContain('Esta escala ainda pode mudar');
    expect(textos).toContain('Publicada');
    expect(textos).toContain('em 28/11/2026');
  });

  it('acentos e símbolos saem como são; o que está fora da fonte (o emoji) vira "?" e o desenho não quebra', async () => {
    const { registro } = await desenhar([{ tipo: 'tabela-do-mes', dias: [{ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [{ turno: '1º turno · 7h às 19h', linhas: [linha('Chefe', 'CONCEIÇÃO 🚒')] }] }] }]);
    const textos = registro.map((t) => t.texto);
    expect(textos).toContain('CONCEIÇÃO ?');
    expect(textos).toContain('1º turno · 7h às 19h');
  });

  it('o nome que não cabe na coluna é cortado com "…"', async () => {
    const comprido = 'NOMEDEGUERRAMUITOMUITOMUITOCOMPRIDODEMAISPARAACOLUNA';
    const { registro } = await desenhar([{ tipo: 'tabela-do-mes', dias: [{ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [{ turno: '1º turno · 7h às 19h', linhas: [linha('Chefe', comprido)] }] }] }]);
    const nome = registro.find((t) => t.texto.startsWith('NOMEDEGUERRA'))!;
    expect(nome.texto.endsWith('…')).toBe(true);
    const matricula = registro.find((t) => t.texto === '102300-0')!;
    expect(nome.x + nome.largura).toBeLessThan(matricula.x);
  });

  it('a função com o nome da guarnição ("ABT-01 · Socorrista") cabe inteira: a coluna da função cresce e o nome cede', async () => {
    const { registro } = await desenhar([{ tipo: 'tabela-do-mes', dias: [{ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [{ turno: '1º turno · 7h às 19h', linhas: [linha('ABT-01 · Socorrista', 'ALMEIDA')] }] }] }]);
    const funcao = registro.find((t) => t.texto.startsWith('ABT-01'))!;
    expect(funcao.texto).toBe('ABT-01 · Socorrista');
    const posto = registro.find((t) => t.texto === 'SD' && Math.abs(t.y - funcao.y) < 1)!;
    expect(funcao.x + funcao.largura).toBeLessThan(posto.x);
  });

  it('o dia que não cabe nem numa folha inteira continua na seguinte, com "(cont.)", e nada passa do pé da folha (revisão final, achado 3)', async () => {
    const { registro, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: dias(1, 70) }]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    const linhas = registro.filter((t) => t.texto.startsWith('NOME0X'));
    expect(linhas).toHaveLength(70);
    for (const t of linhas) expect(t.y, t.texto).toBeGreaterThanOrEqual(50);
    expect(registro.filter((t) => t.pagina === 1).map((t) => t.texto)).toContain('Terça (cont.)');
  });

  it('entre dois turnos do mesmo dia, o fio é cinza médio e mais grosso que o das linhas; num dia de um turno só, não há esse fio (6.161.2)', async () => {
    const turno = (nome: string, k: number) => ({ turno: nome, linhas: [linha('Chefe', `T${k}A`), linha('Motorista', `T${k}B`)] });
    const { registro, fios } = await desenhar([{ tipo: 'tabela-do-mes', dias: [
      { dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [turno('1º turno · 0h às 8h', 1), turno('2º turno · 8h às 16h', 2), turno('3º turno · 16h às 0h', 3)] },
      { dia: 2, semana: 'quarta', feriado: null, cinza: false, turnos: [turno('1º turno · 8h às 20h', 4)] },
    ] }]);
    const grossos = fios.filter((f) => f.espessura === 1.5 * 0.75);
    expect(grossos).toHaveLength(2); // só os dois do 1º dia
    for (const f of grossos) expect([f.cor.red, f.cor.green, f.cor.blue].map((c) => Math.round(c * 255))).toEqual([140, 140, 140]);
    const yTurno = (n: string) => registro.find((t) => t.texto.startsWith(n))!.y;
    expect(grossos.every((f) => f.y < yTurno('1º turno · 0h') && f.y > yTurno('3º turno'))).toBe(true);
  });

  it('o dia partido entre folhas não leva o fio grosso no pé nem no topo da folha (6.161.2)', async () => {
    const turno = (nome: string, k: number) => ({ turno: nome, linhas: Array.from({ length: 35 }, (_, i) => linha('Chefe', `P${k}X${i}`)) });
    const { registro, fios, doc } = await desenhar([{ tipo: 'tabela-do-mes', dias: [{ dia: 1, semana: 'terça', feriado: null, cinza: false, turnos: [turno('1º turno · 0h às 12h', 1), turno('2º turno · 12h às 0h', 2)] }] }]);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
    const grossos = fios.filter((f) => f.espessura === 1.5 * 0.75);
    expect(grossos.length).toBeGreaterThan(0);
    for (const f of grossos) {
      expect(f.y).toBeGreaterThanOrEqual(50);
      const linhasDaPagina = registro.filter((t) => t.pagina === f.pagina && /^P\dX/.test(t.texto)).map((t) => t.y);
      expect(f.y).toBeLessThan(Math.max(...linhasDaPagina));
      expect(f.y).toBeGreaterThan(Math.min(...linhasDaPagina));
    }
  });

  it('o dia vazio sai com o traço; o efetivo do dia e a nota também desenham, e não há a lista dos militares (6.161.2)', async () => {
    const { registro } = await desenhar([
      { tipo: 'tabela-do-mes', dias: [{ dia: 2, semana: 'quarta', feriado: null, cinza: false, turnos: [{ turno: '1º turno · 7h às 19h', linhas: [{ funcao: 'Chefe', posto: '', nome: '', matricula: '' }] }] }] },
      { tipo: 'turno', titulo: 'Turno A', horario: '8h às 20h', guarnicoes: [{ nome: 'ABT-01', descricao: 'Auto bomba tanque · ABT 01', ativada: true, linhas: [{ funcao: 'Chefe', posto: 'CB', nome: 'BARRETO', matricula: '102300-0', servico: 'Pronto', vaga: false }, { funcao: 'Socorrista', posto: '', nome: '', matricula: '', servico: '', vaga: true }] }] },
      { tipo: 'nota', texto: 'Escalas do dia: Escala ordinária (publicada em 28/11).' },
    ]);
    const textos = registro.map((t) => t.texto);
    expect(textos).toContain('—');
    expect(textos).toEqual(expect.arrayContaining(['Turno A', '8h às 20h', 'ABT-01', 'ATIVADA', 'vaga', 'Escalas do dia: Escala ordinária (publicada em 28/11).', 'Comandante da 1ª SB']));
    expect(textos).not.toContain('Militares da escala');
  });
});
