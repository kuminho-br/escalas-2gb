import { describe, expect, it } from 'vitest';
import { DESPACHO, TITULO_SEI, aberturaSei, assinaturaSei, cargoSei, dataPorExtenso, diaNaTabela, htmlDoSei, localEDataSei, nomeNoSei, textoDoSei, type DadosDoSei } from '../src/permutas/texto-do-sei.ts';

// 6.327: os textos fixos e as regras de nome e de data do documento da permuta para o SEI. Só nomes fictícios.

const ASSINANTE = { nome: 'José Carlos Santos Ferreira', nomeGuerra: 'SANTOS', posto: 'Asp', funcao: 'Subcomandante', siglas: ['1ª SB', '2º GB'] };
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

  it('o cargo: a função, "da" e as siglas separadas por barra; sem função, só as siglas', () => {
    expect(cargoSei('Subcomandante', ['1ª SB', '2º GB'])).toBe('Subcomandante da 1ª SB / 2º GB');
    expect(cargoSei('Subcomandante', ['2º GB'])).toBe('Subcomandante da 2º GB');
    expect(cargoSei(null, ['1ª SB', '2º GB'])).toBe('1ª SB / 2º GB');
    expect(cargoSei('  ', ['1ª SB'])).toBe('1ª SB');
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
    expect(html.trimEnd().endsWith('Subcomandante da 1ª SB / 2º GB</p>')).toBe(true);
  });

  it('o HTML tem as classes do SEI do formato, o motivo em negrito e uma tabela por militar', () => {
    expect(html).toContain('class="Texto_Centralizado"');
    expect(html).toContain('class="Texto_Justificado_Recuo_Primeira_Linha"');
    expect(html).toContain('class="Texto_Justificado"');
    expect(html).toContain('class="Tabela_Texto_Centralizado"');
    expect(html).toContain('<strong>Motivo:</strong> curso de capacitação no dia 7.');
    expect(html.match(/<table /g)).toHaveLength(2);
    // cada classe vem com o estilo equivalente, para colar certo e para a prévia ficar igual
    expect(html).toMatch(/class="Texto_Justificado_Recuo_Primeira_Linha" style="[^"]*text-indent/);
    expect(html).toMatch(/<table [^>]*border="1"/);
  });

  it('as tabelas: o cabeçalho em negrito, e o militar que deixa o 1º serviço vem primeiro, assumindo o 2º', () => {
    const cabecalho = ['Posto/Grad.', 'Matrícula', 'Nome Completo', 'Assume o serviço no dia:'];
    for (const c of cabecalho) expect(html).toContain(`<strong>${c}</strong>`);
    expect(html).toContain('>SD<');
    expect(html).toContain('>200001-1<');
    expect(html).toContain('>João Pedro CORREIA da Silva<');
    expect(html).toContain('>08/JAN/27<');
    expect(html).toContain('>Maria das Dores SILVA NETO<');
    expect(html).toContain('>05/JAN/27<');
    expect(html.indexOf('200001-1')).toBeLessThan(html.indexOf('200002-2'));
    // o nome de guerra em caixa alta, sem negrito (decisão 7)
    expect(html).not.toMatch(/<(strong|b)>[^<]*CORREIA/);
  });

  it('o HTML traz a abertura, o despacho com quebras de linha, o local e data e quem assina', () => {
    expect(html).toContain('Os militares abaixo relacionados solicitam a permuta do serviço entre os dias 5 de janeiro de 2027 (PRONTO) pelo serviço do dia 8 de janeiro de 2027 (PRONTO).');
    expect(html).toContain(DESPACHO.join('<br>'));
    expect(html).toContain('>Caruaru- PE - 31/12/26<');
    expect(html).toContain('>José Carlos SANTOS Ferreira - Asp BM<');
    expect(html).toContain('>Subcomandante da 1ª SB / 2º GB<');
  });

  it('antes da autorização o documento não traz o nome nem o cargo, mas traz o local e a data', () => {
    const sem = htmlDoSei({ ...DADOS, assinante: null });
    expect(sem).not.toContain('José Carlos');
    expect(sem).not.toContain(' BM</p>');
    expect(sem).not.toContain('Subcomandante');
    expect(sem.trimEnd().endsWith('Caruaru- PE - 31/12/26</p>')).toBe(true);
    const puro = textoDoSei({ ...DADOS, assinante: null });
    expect(puro.trimEnd().endsWith('Caruaru- PE - 31/12/26')).toBe(true);
    expect(puro).not.toContain('Subcomandante');
  });

  it('sem função cadastrada, a linha do cargo sai só com as siglas', () => {
    expect(htmlDoSei({ ...DADOS, assinante: { ...ASSINANTE, funcao: null } }).trimEnd().endsWith('>1ª SB / 2º GB</p>')).toBe(true);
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
      assinante: { ...ASSINANTE, funcao: 'Chefe & <Adjunto>' },
    });
    expect(mau).not.toContain('<script>');
    expect(mau).not.toContain('<b>');
    expect(mau).not.toContain('\u0001');
    expect(mau).toContain('<strong>Motivo:</strong> linha um linha dois &amp; &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(mau).toContain('São &lt;José&gt;- PE');
    expect(mau).toContain('Chefe &amp; &lt;Adjunto&gt; da 1ª SB / 2º GB');
    expect(mau).toContain('&quot;1&quot;&amp;2');
  });

  it('o texto puro traz o mesmo conteúdo, sem tags, do título ao cargo', () => {
    expect(texto.startsWith(`${TITULO_SEI}\n`)).toBe(true);
    expect(texto).not.toMatch(/<[a-z/]/i);
    expect(texto).toContain('Os militares abaixo relacionados solicitam a permuta do serviço entre os dias 5 de janeiro de 2027 (PRONTO)');
    expect(texto).toContain('Motivo: curso de capacitação no dia 7.');
    expect(texto).toContain('Posto/Grad.\tMatrícula\tNome Completo\tAssume o serviço no dia:');
    expect(texto).toContain('SD\t200001-1\tJoão Pedro CORREIA da Silva\t08/JAN/27');
    expect(texto).toContain('CB\t200002-2\tMaria das Dores SILVA NETO\t05/JAN/27');
    for (const linha of DESPACHO) expect(texto).toContain(linha);
    expect(texto.trimEnd().endsWith('Caruaru- PE - 31/12/26\nJosé Carlos SANTOS Ferreira - Asp BM\nSubcomandante da 1ª SB / 2º GB')).toBe(true);
  });

  it('o texto puro de quem tem texto com "&" ou "<" fica como está (não é HTML)', () => {
    const puro = textoDoSei({ ...DADOS, motivo: 'a & b <c>' });
    expect(puro).toContain('Motivo: a & b <c>');
  });
});
