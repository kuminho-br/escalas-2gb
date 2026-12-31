import { describe, expect, it } from 'vitest';
import { DESPACHO, TITULO_SEI, aberturaSei, assinaturaSei, cargoSei, dataPorExtenso, diaNaTabela, htmlDoSei, localEDataSei, nomeNoSei, textoDoSei, type DadosDoSei } from '../src/permutas/texto-do-sei.ts';

// 6.327: os textos fixos e as regras de nome e de data do documento da permuta para o SEI. Só nomes fictícios.

const ASSINANTE = { nome: 'José Carlos Santos Ferreira', nomeGuerra: 'SANTOS', posto: 'Asp', unidades: [{ sigla: '1ª SB', grupamento: false }, { sigla: '2º GB', grupamento: true }] };
const DADOS: DadosDoSei = {
  servico1: { data: '2027-01-05', nome: 'Pronto' },
  servico2: { data: '2027-01-08', nome: 'Pronto' },
  motivo: 'curso de capacitação no dia 7.',
  militares: [
    { posto: 'SD', matricula: '200001-1', nomeCompleto: 'JOÃO PEDRO CORREIA DA SILVA', nomeGuerra: 'CORREIA', assume: '2027-01-08' },
    { posto: 'CB', matricula: '200002-2', nomeCompleto: 'maria das dores silva neto', nomeGuerra: 'SILVA NETO', assume: '2027-01-05' },
  ],
  cidade: 'Caruaru',
  uf: 'PE',
  hoje: '2026-12-31',
  assinante: ASSINANTE,
};

describe('o nome no documento do SEI (decisão 7)', () => {
  it('o nome completo em letra normal, com o nome de guerra em caixa alta', () => {
    expect(nomeNoSei('JOSÉ CARLOS SANTOS FERREIRA', 'SANTOS')).toBe('José Carlos SANTOS Ferreira');
  });

  it('nome de guerra de duas palavras, e "das" em minúsculas', () => {
    expect(nomeNoSei('maria das dores silva neto', 'SILVA NETO')).toBe('Maria das Dores SILVA NETO');
  });

  it('a busca do nome de guerra ignora o acento, e a caixa alta mantém o acento do nome completo', () => {
    expect(nomeNoSei('Ana Lúcia Ribeiro', 'LUCIA')).toBe('Ana LÚCIA Ribeiro');
    expect(nomeNoSei('Ana Lucia Ribeiro', 'LÚCIA')).toBe('Ana LUCIA Ribeiro');
  });

  it('nome de guerra que não está no nome completo: o nome sai todo em letra normal', () => {
    expect(nomeNoSei('Pedro Alves', 'TONHO')).toBe('Pedro Alves');
    // o nome de guerra de duas palavras só vale se elas estão coladas
    expect(nomeNoSei('Carlos Silva Alves Neto', 'SILVA NETO')).toBe('Carlos Silva Alves Neto');
  });

  it('sem nome completo (nulo, vazio ou só espaços), vale o nome de guerra em caixa alta', () => {
    expect(nomeNoSei(null, 'TONHO')).toBe('TONHO');
    expect(nomeNoSei('', 'Tonho')).toBe('TONHO');
    expect(nomeNoSei('   ', 'SILVA NETO')).toBe('SILVA NETO');
  });

  it('o nome do meio com "de", "do" e "e" fica em minúsculas, e a primeira palavra sempre começa com maiúscula', () => {
    expect(nomeNoSei('ANA E SILVA DO NASCIMENTO DE ARAÚJO', 'ARAÚJO')).toBe('Ana e Silva do Nascimento de ARAÚJO');
    expect(nomeNoSei('DE ASSIS FILHO', 'FILHO')).toBe('De Assis FILHO');
  });

  it('espaços sobrando no nome não aparecem, e a palavra com hífen ou apóstrofo começa cada parte com maiúscula', () => {
    expect(nomeNoSei('  maria   clara  souza ', 'SOUZA')).toBe('Maria Clara SOUZA');
    expect(nomeNoSei("ANA-MARIA D'ÁVILA LIMA", 'LIMA')).toBe("Ana-Maria D'Ávila LIMA");
  });
});

describe('as datas do documento do SEI', () => {
  it('na tabela: dd/MMM/aa, com o mês em três letras maiúsculas', () => {
    expect(diaNaTabela('2027-01-08')).toBe('08/JAN/27');
    expect(diaNaTabela('2026-12-31')).toBe('31/DEZ/26');
    expect(diaNaTabela('2027-02-01')).toBe('01/FEV/27');
  });

  it('por extenso: o dia 1 é "1º"', () => {
    expect(dataPorExtenso('2026-12-01')).toBe('1º de dezembro de 2026');
    expect(dataPorExtenso('2027-01-01')).toBe('1º de janeiro de 2027');
    expect(dataPorExtenso('2026-12-10')).toBe('10 de dezembro de 2026');
  });

  it('a linha de local e data: cidade, UF e o dia (dd/mm/aa); sem cidade, o espaço para escrever; sem UF, PE', () => {
    expect(localEDataSei('Caruaru', 'PE', '2026-12-31')).toBe('Caruaru- PE - 31/12/26');
    expect(localEDataSei(null, 'PE', '2026-12-31')).toBe('____- PE - 31/12/26');
    expect(localEDataSei('  ', 'PE', '2026-12-31')).toBe('____- PE - 31/12/26');
    expect(localEDataSei('Recife', null, '2027-01-05')).toBe('Recife- PE - 05/01/27');
  });
});

describe('a abertura, a assinatura e o cargo', () => {
  it('a abertura leva as datas por extenso e os serviços em caixa alta', () => {
    expect(aberturaSei('2027-01-05', 'Pronto', '2027-01-08', 'Pronto')).toBe(
      'Os militares abaixo relacionados solicitam a permuta do serviço entre os dias 5 de janeiro de 2027 (PRONTO) pelo serviço do dia 8 de janeiro de 2027 (PRONTO).',
    );
    expect(aberturaSei('2027-02-01', 'JES', '2027-02-10', 'Pronto')).toContain('entre os dias 1º de fevereiro de 2027 (JES) pelo serviço do dia 10 de fevereiro de 2027 (PRONTO)');
  });

  it('quem assina: o nome, um hífen, o posto e "BM"', () => {
    expect(assinaturaSei('José Carlos SANTOS Ferreira', 'Asp')).toBe('José Carlos SANTOS Ferreira - Asp BM');
  });

  it('o cargo (D6): "Comandante da" e as siglas separadas por barra, sem a função cadastrada', () => {
    expect(cargoSei([{ sigla: '1ª SB', grupamento: false }, { sigla: '2º GB', grupamento: true }])).toBe('Comandante da 1ª SB / 2º GB');
  });

  it('o cargo (9.4.1, D1): "do" quando a unidade da permuta é um grupamento, e só ela entra (a de cima não)', () => {
    expect(cargoSei([{ sigla: '2º GB', grupamento: true }])).toBe('Comandante do 2º GB');
    expect(cargoSei([{ sigla: '2º GB', grupamento: true }, { sigla: 'DInter/1', grupamento: false }])).toBe('Comandante do 2º GB');
  });

  it('o artigo vem do tipo da unidade, e não do texto da sigla: "º" numa unidade que não é grupamento segue "da"', () => {
    expect(cargoSei([{ sigla: '3º Pel', grupamento: false }])).toBe('Comandante da 3º Pel');
    expect(cargoSei([{ sigla: '3º Pel', grupamento: false }, { sigla: '2º GB', grupamento: true }])).toBe('Comandante da 3º Pel / 2º GB');
    // e um grupamento sem "º" na sigla é "do" do mesmo jeito
    expect(cargoSei([{ sigla: 'GBMar', grupamento: true }])).toBe('Comandante do GBMar');
  });

  it('sem sigla nenhuma, o cargo é só "Comandante" (não sobra o "da" pendurado)', () => {
    expect(cargoSei([])).toBe('Comandante');
  });

  it('o despacho tem os quatro itens exatos, com o hífen no I e o travessão nos outros', () => {
    expect(DESPACHO).toEqual([
      'I - Ciente;',
      'II – Autorizo, conforme Portaria do CG nº 244/2023 de 03 de maio de 2023;',
      'III – Em tempo, informo que os militares interessados na presente permuta estão cientes e são inteiramente responsáveis por qualquer adversidade que porventura venha a acontecer devido ao regime de trabalho de 48 horas de serviço;',
      'IV – À SP para publicar em BGE, conforme Nota 62, publicada no BGE nº036 de 17FEV23.',
    ]);
    expect(TITULO_SEI).toBe('FORMULÁRIO DE SOLICITAÇÃO E AUTORIZAÇÃO DE PERMUTA DE SERVIÇO');
  });
});

describe('o documento inteiro, em HTML e em texto puro', () => {
  const html = htmlDoSei(DADOS);
  const texto = textoDoSei(DADOS);

  it('o HTML começa no título e termina na linha do cargo', () => {
    expect(html.startsWith('<p class="Texto_Centralizado"')).toBe(true);
    expect(html.indexOf(TITULO_SEI)).toBeGreaterThan(0);
    expect(html.indexOf(TITULO_SEI)).toBeLessThan(200);
    expect(html.trimEnd().endsWith('Comandante da 1ª SB / 2º GB</p>')).toBe(true);
  });

  it('o HTML tem as classes do SEI do formato, o motivo em negrito e uma tabela só', () => {
    expect(html).toContain('class="Texto_Centralizado"');
    expect(html).toContain('class="Texto_Justificado_Recuo_Primeira_Linha"');
    expect(html).toContain('class="Texto_Justificado"');
    expect(html).toContain('class="Tabela_Texto_Centralizado"');
    expect(html).toContain('<strong>Motivo:</strong> curso de capacitação no dia 7.');
    expect(html.match(/<table /g)).toHaveLength(1);
    // cada classe vem com o estilo equivalente, para colar certo e para a prévia ficar igual
    expect(html).toMatch(/class="Texto_Justificado_Recuo_Primeira_Linha" style="[^"]*text-indent/);
    expect(html).toMatch(/<table [^>]*border="1"/);
  });

  it('a tabela é uma só: o cabeçalho e uma linha por militar, o que deixa o 1º serviço vem primeiro (D2)', () => {
    expect(html.match(/<tr>/g)).toHaveLength(3);
    const cabecalho = ['Posto/Grad.', 'Matrícula', 'Nome Completo', 'Assume o serviço no dia:'];
    for (const c of cabecalho) expect(html).toContain(`<strong>${c}</strong>`);
    expect(html).toContain('>SD<');
    expect(html).toContain('>200001-1<');
    expect(html).toContain('>João Pedro CORREIA da Silva<');
    expect(html).toContain('>08/JAN/27<');
    expect(html).toContain('>Maria das Dores SILVA NETO<');
    expect(html).toContain('>05/JAN/27<');
    expect(html.indexOf('200001-1')).toBeLessThan(html.indexOf('200002-2'));
    expect(html.indexOf('Assume o serviço')).toBeLessThan(html.indexOf('200001-1'));
    // o nome de guerra em caixa alta, sem negrito (decisão 7)
    expect(html).not.toMatch(/<(strong|b)>[^<]*CORREIA/);
  });

  it('a tabela fica centralizada e as colunas têm o tamanho do que precisam, sem largura (D3, P3)', () => {
    const tabela = html.match(/<table [^>]*>/)![0];
    expect(tabela).toContain('align="center"');
    expect(tabela).toContain('margin-left:auto');
    expect(tabela).toContain('margin-right:auto');
    expect(html).not.toMatch(/width:/);
    expect(html).not.toMatch(/table-layout/);
    expect(html).not.toMatch(/\bwidth=/);
  });

  it('as linhas em branco do modelo (D1): parágrafos com &nbsp; no lugar certo, nunca <p></p> vazio (P1)', () => {
    const topo = html.split('\n');
    const tipo = (b: string) => (b.startsWith('<table') ? 'tabela' : b.endsWith('>&nbsp;</p>') ? 'vazio' : b.includes('Motivo:') ? 'motivo' : b.includes(TITULO_SEI) ? 'titulo' : b.includes('Os militares') ? 'abertura' : b.includes('I - Ciente') ? 'despacho' : b.includes('Caruaru-') ? 'local' : b.includes('Asp BM') ? 'nome' : b.includes('Comandante da') ? 'cargo' : '?');
    expect(topo.map(tipo)).toEqual([
      'titulo', 'vazio', 'vazio', 'abertura', 'vazio', 'motivo', 'vazio', 'tabela', 'vazio', 'vazio', 'vazio', 'vazio', 'despacho', 'vazio', 'vazio', 'local', 'vazio', 'vazio', 'nome', 'cargo',
    ]);
    for (const b of topo.filter((x) => tipo(x) === 'vazio')) expect(b).toMatch(/^<p class="[A-Za-z_]+" style="[^"]+">&nbsp;<\/p>$/);
    expect(html).not.toMatch(/<p[^>]*><\/p>/);
  });

  it('o parágrafo vazio leva a classe e o estilo do parágrafo de antes (P1)', () => {
    const topo = html.split('\n');
    const classe = (b: string) => b.match(/^<p class="([A-Za-z_]+)"/)![1];
    // depois do título, depois da abertura, depois do motivo, depois do despacho, depois do local e data
    expect(classe(topo[1]!)).toBe(classe(topo[0]!));
    expect(classe(topo[4]!)).toBe(classe(topo[3]!));
    expect(classe(topo[6]!)).toBe(classe(topo[5]!));
    expect(classe(topo[13]!)).toBe(classe(topo[12]!));
    expect(classe(topo[16]!)).toBe(classe(topo[15]!));
    expect(topo[16]).toBe(topo[15]!.replace(/>[^<]*<\/p>$/, '>&nbsp;</p>'));
  });

  it('a fonte do modelo (D4, P2): Calibri com reserva, 12 pt no texto e 11 pt na tabela e nas três linhas de baixo', () => {
    expect(html).not.toContain('Times');
    const paragrafos = [...html.matchAll(/<p class="([A-Za-z_]+)" style="([^"]+)"/g)];
    expect(paragrafos.length).toBeGreaterThan(20);
    for (const [, classe, estilo] of paragrafos) {
      expect(estilo, classe).toContain("font-family:Calibri, Carlito, 'Segoe UI', Arial, sans-serif");
      expect(estilo, classe).toContain(classe === 'Tabela_Texto_Centralizado' ? 'font-size:11pt' : 'font-size:12pt');
      expect(estilo, classe).toContain(classe === 'Tabela_Texto_Centralizado' ? 'margin:0 3pt' : 'margin:6pt;');
    }
    const topo = html.split('\n');
    for (const i of [15, 18, 19]) expect(topo[i], `linha ${i}`).toContain('font-size:11pt');
    expect(topo[12]).toContain('font-size:12pt');
  });

  it('o HTML traz a abertura, o despacho com quebras de linha, o local e data e quem assina', () => {
    expect(html).toContain('Os militares abaixo relacionados solicitam a permuta do serviço entre os dias 5 de janeiro de 2027 (PRONTO) pelo serviço do dia 8 de janeiro de 2027 (PRONTO).');
    expect(html).toContain(DESPACHO.join('<br>'));
    expect(html).toContain('>Caruaru- PE - 31/12/26<');
    expect(html).toContain('>José Carlos SANTOS Ferreira - Asp BM<');
    expect(html).toContain('>Comandante da 1ª SB / 2º GB<');
  });

  it('antes da autorização o documento termina no local e data: sem nome, sem cargo e sem linhas em branco no fim', () => {
    const sem = htmlDoSei({ ...DADOS, assinante: null });
    expect(sem).not.toContain('José Carlos');
    expect(sem).not.toContain(' BM</p>');
    expect(sem).not.toContain('Comandante');
    expect(sem.trimEnd().endsWith('Caruaru- PE - 31/12/26</p>')).toBe(true);
    expect(sem.split('\n')).toHaveLength(16);
    const puro = textoDoSei({ ...DADOS, assinante: null });
    expect(puro.endsWith('Caruaru- PE - 31/12/26')).toBe(true);
    expect(puro).not.toContain('Comandante');
  });

  it('todo texto do cadastro e do motivo é escapado no HTML, e a quebra de linha do motivo vira espaço', () => {
    const mau = htmlDoSei({
      ...DADOS,
      motivo: 'linha um\nlinha dois\u0001 & <script>alert("x")</script>',
      cidade: 'São <José>',
      militares: [
        { ...DADOS.militares[0], nomeCompleto: 'Fulano <b>Tal</b> & Cia', nomeGuerra: 'TAL' },
        { ...DADOS.militares[1], matricula: '"1"&2' },
      ],
      assinante: { ...ASSINANTE, unidades: [{ sigla: '1ª <SB>', grupamento: false }, { sigla: '2º GB', grupamento: true }] },
    });
    expect(mau).not.toContain('<script>');
    expect(mau).not.toContain('<b>');
    expect(mau).not.toContain('\u0001');
    expect(mau).toContain('<strong>Motivo:</strong> linha um linha dois &amp; &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(mau).toContain('São &lt;José&gt;- PE');
    expect(mau).toContain('Comandante da 1ª &lt;SB&gt; / 2º GB');
    expect(mau).toContain('&quot;1&quot;&amp;2');
  });

  it('o texto puro traz o mesmo conteúdo, sem tags, do título ao cargo, com as linhas em branco do modelo (D4)', () => {
    expect(texto.startsWith(`${TITULO_SEI}\n`)).toBe(true);
    expect(texto).not.toMatch(/<[a-z/]/i);
    expect(texto).toContain('Os militares abaixo relacionados solicitam a permuta do serviço entre os dias 5 de janeiro de 2027 (PRONTO)');
    expect(texto).toContain('Motivo: curso de capacitação no dia 7.');
    expect(texto).toContain('Posto/Grad.\tMatrícula\tNome Completo\tAssume o serviço no dia:');
    expect(texto).toContain('SD\t200001-1\tJoão Pedro CORREIA da Silva\t08/JAN/27');
    expect(texto).toContain('CB\t200002-2\tMaria das Dores SILVA NETO\t05/JAN/27');
    for (const linha of DESPACHO) expect(texto).toContain(linha);
    const despacho = DESPACHO.join('\n');
    expect(texto).toBe(
      [
        `${TITULO_SEI}\n\n`,
        'Os militares abaixo relacionados solicitam a permuta do serviço entre os dias 5 de janeiro de 2027 (PRONTO) pelo serviço do dia 8 de janeiro de 2027 (PRONTO).\n',
        'Motivo: curso de capacitação no dia 7.\n',
        'Posto/Grad.\tMatrícula\tNome Completo\tAssume o serviço no dia:\nSD\t200001-1\tJoão Pedro CORREIA da Silva\t08/JAN/27\nCB\t200002-2\tMaria das Dores SILVA NETO\t05/JAN/27\n\n\n\n',
        `${despacho}\n\n`,
        'Caruaru- PE - 31/12/26\n\n',
        'José Carlos SANTOS Ferreira - Asp BM\nComandante da 1ª SB / 2º GB',
      ].join('\n'),
    );
  });

  it('o texto puro de quem tem texto com "&" ou "<" fica como está (não é HTML)', () => {
    const puro = textoDoSei({ ...DADOS, motivo: 'a & b <c>' });
    expect(puro).toContain('Motivo: a & b <c>');
  });
});
