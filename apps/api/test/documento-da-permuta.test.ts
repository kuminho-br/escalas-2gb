import { inflateRawSync } from 'node:zlib';
import { dataPorExtenso, unidadesDoCabecalho } from '../src/permutas/texto-do-documento.ts';
import type { Permuta } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.87, Task 8: o documento .docx de uma permuta autorizada. Dados fictícios (D7), dezembro de 2026: o 2º GB (gestorGb, que assina) e a 1ª SB abaixo dele; Pronto A 08–20 e B 20–08.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let escala: string;
let abt: string;
let combatente: string;
let servico: { id: string; a: string; b: string };
const militar: Record<string, string> = {};
const secao = () => `/api/unidades/${api.ids.secao}`;

/** Lê as entradas de um .docx (zip) sem biblioteca: acha o diretório central e descomprime cada arquivo. */
function lerZip(zip: Buffer): Map<string, string> {
  const fim = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const total = zip.readUInt16LE(fim + 10);
  let p = zip.readUInt32LE(fim + 16);
  const arquivos = new Map<string, string>();
  for (let i = 0; i < total; i++) {
    const metodo = zip.readUInt16LE(p + 10);
    const tamanho = zip.readUInt32LE(p + 20);
    const nomeTam = zip.readUInt16LE(p + 28);
    const extraTam = zip.readUInt16LE(p + 30);
    const comentTam = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const nome = zip.subarray(p + 46, p + 46 + nomeTam).toString('utf8');
    const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const dados = zip.subarray(inicio, inicio + tamanho);
    arquivos.set(nome, (metodo === 8 ? inflateRawSync(dados) : dados).toString('utf8'));
    p += 46 + nomeTam + extraTam + comentTam;
  }
  return arquivos;
}
/** O texto corrido de um XML do Word: os `<w:t>` de cada parágrafo, um parágrafo por linha. */
const texto = (xml: string) => [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map((p) => [...p[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((t) => t[1]).join('')).join('\n');

const alocar = (nome: string, letra: 'a' | 'b', data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico.id, turno_id: servico[letra], data, guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
const registrar = async (a: string, b: string, comoGestor?: 'autorizar' | 'so-registrar') => (await (await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'curso de capacitação no dia 7.', ...(comoGestor ? { comoGestor } : {}) })).json()) as Permuta;
const baixar = (id: string, quem: 'gestorGb' | 'escalante' | 'semPapel' = 'gestorGb') => api.pedir(quem, 'GET', `/api/permutas/${id}/documento`);
const documento = async (id: string) => lerZip(Buffer.from(await (await baixar(id)).arrayBuffer()));

beforeAll(async () => {
  api = await montarApi();
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  servico = { id, a: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '07:00', fim: '19:00' }), b: await inserir(api.banco, 'turno', { servico_id: id, letra: 'B', inicio: '19:00', fim: '07:00' }) };
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome: 'ABT', vigencia: '2026-11', versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 3, cnhExigida: null }] } });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.id] })).status).toBe(200);
  for (const mes of ['2026-11', '2026-12']) {
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '07:00', fim: '19:00' }, { guarnicaoId: abt, inicio: '19:00', fim: '07:00' }] })).status).toBe(200);
  }
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const alfa = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  for (const [k, [nome, completo]] of [['CORREIA', 'João Correia da Silva'], ['BRAGA', 'Pedro Braga Souza'], ['LIMA', 'Carlos Lima Pereira']].entries()) {
    militar[nome!] = await inserir(api.banco, 'militar', { matricula: `10099${k}-${k + 1}`, posto_grad_id: sd, nome_guerra: nome, nome_completo: completo });
    await inserir(api.banco, 'rastreio', { militar_id: militar[nome!], unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-10-01' });
  }
  // quem assina: o gestor do 2º GB, com nome completo e função no cadastro (o nome da conta é outro de propósito)
  const funcao = await inserir(api.banco, 'funcao_militar', { nome: 'Chefe da 1ª SB' });
  await api.banco.query("update militar set nome_completo = 'Maria Gestora Exemplo', funcao_militar_id = $2 where id = (select militar_id from usuario where id = $1)", [api.usuarios.gestorGb, funcao]);
  await api.banco.query("update usuario set nome = 'Nome da Conta' where id = $1", [api.usuarios.gestorGb]);
});
afterAll(async () => {
  await api.fechar();
});

describe('o documento da permuta (6.87)', () => {
  it('o documento sai desde o registro (aguardando aprovação) e autorizada; é 409 para as outras; só quem escala baixa', async () => {
    const p = await registrar(await alocar('CORREIA', 'a', '2026-12-05'), await alocar('BRAGA', 'b', '2026-12-07'), 'so-registrar');
    expect((await baixar(p.id)).status).toBe(200);
    const q = await registrar(await alocar('CORREIA', 'b', '2026-12-05'), await alocar('LIMA', 'a', '2026-12-07'), 'so-registrar');
    expect((await api.pedir('gestorGb', 'POST', `/api/permutas/${q.id}/recusar`, { motivo: 'Falta gente' })).status).toBe(200);
    const recusada = await baixar(q.id);
    expect(recusada.status).toBe(409);
    expect(((await recusada.json()) as { erro: string }).erro).toBe('Só se exporta o documento de uma permuta aguardando aprovação ou autorizada.');
    expect((await api.pedir('gestorGb', 'POST', `/api/permutas/${p.id}/autorizar`, {})).status).toBe(200);
    const ok = await baixar(p.id);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(ok.headers.get('content-disposition')).toContain(`permuta-${p.numero.replace('/', '-')}.docx`);
    expect((await baixar(p.id, 'semPapel')).status).toBe(403);
    expect((await baixar('00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });

  it('sem endereço em toda a cadeia, sai "____," no lugar da cidade, e o download não quebra', async () => {
    const p = await registrar(await alocar('CORREIA', 'a', '2026-12-09'), await alocar('BRAGA', 'a', '2026-12-10'), 'autorizar');
    await api.banco.query("update permuta set decidida_em = '2026-11-27T18:40:00Z' where id = $1", [p.id]);
    const corpo = texto((await documento(p.id)).get('word/document.xml')!);
    expect(corpo).toContain('____, 27 de novembro de 2026.');
  });

  it('o texto tem os nomes completos, os dois serviços, a cidade, o número e quem assinou', async () => {
    // a cidade vem do 2º GB (a 1ª SB não tem endereço): o endereço da unidade de cima vale
    expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.gb}/endereco`, { cidade: 'Caruaru', uf: 'PE' })).status).toBe(200);
    const p = await registrar(await alocar('LIMA', 'a', '2026-12-12'), await alocar('BRAGA', 'b', '2026-12-14'), 'autorizar');
    await api.banco.query("update permuta set decidida_em = '2026-11-27T18:40:00Z' where id = $1", [p.id]);
    const zip = await documento(p.id);
    const corpo = texto(zip.get('word/document.xml')!);
    // o cabeçalho: a raiz em maiúsculas e a cadeia até a unidade da permuta
    expect(corpo).toContain('CORPO DE BOMBEIROS MILITAR DE PERNAMBUCO');
    expect(corpo).toMatch(/2º GB|2º GRUPAMENTO/i);
    expect(corpo).toContain('TERMO DE PERMUTA DE SERVIÇO');
    expect(corpo).toContain('dezembro de 2026');
    expect(corpo).toContain('Pronto');
    // a tabela: posto, BM, matrícula e nome completo, do cadastro; cada serviço com turno e horário
    expect(corpo).toContain('SD BM 100992-3 CARLOS LIMA PEREIRA');
    expect(corpo).toContain('SD BM 100991-2 PEDRO BRAGA SOUZA');
    expect(corpo).toContain('12/12/2026, 1º turno (A), 7h às 19h');
    expect(corpo).toContain('14/12/2026, 2º turno (B), 19h às 7h');
    expect(corpo).toContain('Motivo: curso de capacitação no dia 7.');
    expect(corpo).toContain('Caruaru, 27 de novembro de 2026.');
    // quem assina: o militar do cadastro da conta que autorizou (e não o nome da conta), com a função na linha de baixo
    expect(corpo).toContain('MARIA GESTORA EXEMPLO – SD');
    expect(corpo).toContain('Chefe da 1ª SB');
    expect(corpo).not.toContain('Nome da Conta');
    // o rodapé
    const rodape = [...zip.entries()].filter(([nome]) => /word\/footer/.test(nome)).map(([, xml]) => texto(xml)).join('\n');
    expect(rodape).toContain(`Permuta nº ${p.numero}`);
    expect(rodape).toContain('Sistema de Gestão - 2º GB');
  });

  it('6.315.1: o turno que termina à meia-noite sai "16h às 24h" e o que começa à meia-noite, "0h às 8h"', async () => {
    const [antes] = (await api.banco.query<{ inicio: string; fim: string }>("select to_char(inicio, 'HH24:MI') as inicio, to_char(fim, 'HH24:MI') as fim from turno where id = $1", [servico.a])).rows;
    try {
      await api.banco.query("update turno set inicio = '16:00', fim = '00:00' where id = $1", [servico.a]);
      await api.banco.query("update turno set inicio = '00:00', fim = '08:00' where id = $1", [servico.b]);
      const p = await registrar(await alocar('LIMA', 'a', '2026-12-21'), await alocar('BRAGA', 'b', '2026-12-23'), 'autorizar');
      const corpo = texto((await documento(p.id)).get('word/document.xml')!);
      expect(corpo).toContain('21/12/2026, 1º turno (A), 16h às 24h');
      expect(corpo).toContain('23/12/2026, 2º turno (B), 0h às 8h');
    } finally {
      await api.banco.query('update turno set inicio = $2, fim = $3 where id = $1', [servico.a, antes!.inicio, antes!.fim]);
      await api.banco.query("update turno set inicio = '19:00', fim = '07:00' where id = $1", [servico.b]);
    }
  });

  it('o dia é o de Recife; caractere de controle e quebra de linha no motivo não quebram o arquivo', async () => {
    const a = await alocar('CORREIA', 'a', '2026-12-20');
    const b = await alocar('BRAGA', 'b', '2026-12-21');
    const r = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'linha um\nlinha dois\u0001 & <fim>', comoGestor: 'autorizar' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const p = (await r.json()) as Permuta;
    // 02h30 em UTC ainda é o dia anterior em Recife
    await api.banco.query("update permuta set decidida_em = '2026-11-28T02:30:00Z' where id = $1", [p.id]);
    const xml = (await documento(p.id)).get('word/document.xml')!;
    const corpo = texto(xml);
    // o XML escapa o & e os sinais de menor e maior
    expect(corpo).toContain('Motivo: linha um linha dois &amp; &lt;fim&gt;');
    expect(xml).not.toContain('\u0001');
    expect(corpo).toContain('Caruaru, 27 de novembro de 2026.');
  });

  it('a letra é DejaVu Sans, 12 pt no corpo e 11 pt (o mais perto de 10,8 que o Word aceita) na tabela', async () => {
    const p = await registrar(await alocar('LIMA', 'b', '2026-12-16'), await alocar('CORREIA', 'b', '2026-12-18'), 'autorizar');
    const zip = await documento(p.id);
    const todo = [...zip.values()].join('\n');
    expect(todo).toMatch(/w:rFonts[^>]*w:ascii="DejaVu Sans"/);
    expect(todo).not.toMatch(/w:rFonts[^>]*w:ascii="Arial"/);
    // 12 pt = 24 meios-pontos no corpo e no título; 10,8 pt não existe no Word (só meios-pontos): vira 11 pt = 22
    const styles = zip.get('word/styles.xml')!;
    expect(styles).toMatch(/w:sz w:val="24"/);
    const corpo = zip.get('word/document.xml')!;
    expect(corpo).toMatch(/w:sz w:val="22"/);
    expect(corpo).not.toMatch(/w:sz w:val="21[.,]6"/);
  });
});

// 6.109 (itens 121, 73 e 74): o número SEI, o documento desde o registro, o cabeçalho e o dia primeiro
describe('o número SEI e o documento (6.109)', () => {
  const mudar = (id: string, numeroSei: string | null, quem: 'gestorGb' | 'escalante' | 'semPapel' = 'gestorGb') => api.pedir(quem, 'PATCH', `/api/permutas/${id}`, { numeroSei });

  it('registrar grava o número; depois muda; vazio vira nenhum; quem não escala não muda', async () => {
    const a = await alocar('CORREIA', 'a', '2026-12-22');
    const b = await alocar('BRAGA', 'a', '2026-12-23');
    const r = await api.pedir('escalante', 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'curso de capacitação', numeroSei: ' 12345.000123/2026-01 ' });
    expect(r.status, await r.clone().text()).toBe(201);
    const p = (await r.json()) as Permuta;
    expect(p.numeroSei).toBe('12345.000123/2026-01');
    expect((await mudar(p.id, '99999.000001/2026-02', 'semPapel')).status).toBe(403);
    expect(((await (await mudar(p.id, '99999.000001/2026-02', 'escalante')).json()) as Permuta).numeroSei).toBe('99999.000001/2026-02');
    const doc = texto((await documento(p.id)).get('word/document.xml')!);
    expect(doc).toContain('Documento SEI nº 99999.000001/2026-02');
    // aguardando: o dia é o da exportação (hoje fixo) e ninguém assina ainda
    expect(doc).toContain('17 de novembro de 2026.');
    expect(doc).not.toContain('MARIA GESTORA EXEMPLO');
    expect(((await (await mudar(p.id, '   ')).json()) as Permuta).numeroSei).toBeNull();
    expect(texto((await documento(p.id)).get('word/document.xml')!)).not.toContain('SEI');
    expect((await mudar(p.id, 'x'.repeat(61))).status).toBe(400);
    expect((await mudar('00000000-0000-4000-8000-000000000000', 'x')).status).toBe(404);
  });

  it('o cabeçalho leva as duas últimas unidades que aparecem na lotação', () => {
    const u = (nome: string, aparece = true) => ({ nome, aparece });
    expect(unidadesDoCabecalho([u('DGO'), u('DInter/1'), u('2º GB'), u('DivOp', false), u('1ª SB')])).toEqual(['2º GB', '1ª SB']);
    // a própria unidade da permuta entra, mesmo que o tipo dela não apareça na lotação
    expect(unidadesDoCabecalho([u('2º GB'), u('DivOp', false)])).toEqual(['2º GB', 'DivOp']);
    expect(unidadesDoCabecalho([u('2º GB')])).toEqual(['2º GB']);
  });

  it('no documento, a segunda linha do cabeçalho é a das duas últimas unidades', async () => {
    const nomes = (await api.banco.query<{ nome: string }>('select nome from unidade where id = any($1::uuid[]) order by nlevel(caminho)', [[api.ids.gb, api.ids.secao]])).rows.map((x) => x.nome.toUpperCase());
    const p = await registrar(await alocar('CORREIA', 'b', '2026-12-24'), await alocar('LIMA', 'b', '2026-12-26'), 'so-registrar');
    const linhas = texto((await documento(p.id)).get('word/document.xml')!).split('\n');
    expect(linhas).toContain(nomes.join(' · '));
  });

  // Review Focus 4
  it('o dia primeiro é "1º"; os outros dias como antes', () => {
    expect(dataPorExtenso('2026-12-01')).toBe('1º de dezembro de 2026');
    expect(dataPorExtenso('2027-01-01')).toBe('1º de janeiro de 2027');
    expect(dataPorExtenso('2026-12-10')).toBe('10 de dezembro de 2026');
    expect(dataPorExtenso('2026-12-11')).toBe('11 de dezembro de 2026');
  });
});
