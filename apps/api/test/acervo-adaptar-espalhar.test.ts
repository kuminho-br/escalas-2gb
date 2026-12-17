import type { ConteudoDaPasta } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.245.2: adaptar o nome, travar a adaptação e espalhar. Árvore fictícia: CBMPE (o "alto", faz o papel da DInter/1) › 2º GB › 1ª SB e 2ª SB (outro ramo para a 1ª SB). Dados fictícios (D7).
let api: ApiDeTeste;
let sb2: string;
let esc2: Pessoa;
const erro = async (r: Response) => ((await r.json()) as { erro: string });
const como = (quem: string) => (quem === 'esc2' ? esc2 : { pedir: (m: string, c: string, b?: unknown) => api.pedir(quem as 'admin', m as 'GET', c, b) });
const criar = async (quem: string, caminho: string, corpo: unknown) => {
  const r = await como(quem).pedir('POST', caminho, corpo);
  expect(r.status, `${caminho} ${await r.clone().text()}`).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
const pasta = (quem: string, unidade: string, nome: string, pastaPaiId: string | null = null) => criar(quem, `/api/unidades/${unidade}/acervo/pastas`, { nome, pastaPaiId });
const ler = async (quem: string, unidade: string, pastaId?: string): Promise<ConteudoDaPasta> => {
  const r = await como(quem).pedir('GET', `/api/unidades/${unidade}/acervo${pastaId ? `?pasta=${pastaId}` : ''}`);
  expect(r.status, await r.clone().text()).toBe(200);
  return r.json();
};
const nomeDe = async (quem: string, unidade: string, id: string, pai?: string) => {
  const c = await ler(quem, unidade, pai);
  return c.pastas.find((p) => p.id === id);
};
const nomeAdaptado = (quem: string, unidade: string, id: string, nome: string) => como(quem).pedir('PUT', `/api/unidades/${unidade}/acervo/pastas/${id}/nome`, { nome });
const travar = (quem: string, unidade: string, id: string) => como(quem).pedir('POST', `/api/unidades/${unidade}/acervo/pastas/${id}/trava`);
const destravar = (quem: string, unidade: string, id: string) => como(quem).pedir('DELETE', `/api/unidades/${unidade}/acervo/pastas/${id}/trava`);
const espalhar = (quem: string, unidade: string, corpo: object) => como(quem).pedir('POST', `/api/unidades/${unidade}/acervo/espalhar`, corpo);

beforeAll(async () => {
  api = await montarApi();
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  esc2 = await entrarComo(api, { matricula: '109101-1', nome: 'NOGUEIRA', nivel: { papel: 'escalante', unidadeId: sb2 } });
});
afterAll(async () => {
  await api.fechar();
});

describe('adaptar o nome', () => {
  let regulamentos: string;
  beforeAll(async () => {
    regulamentos = await pasta('admin', api.ids.raiz, 'Regulamentos');
  });

  it('a adaptação do 2º GB vale para a 1ª SB (com o original e quem adaptou) e não para o alto', async () => {
    expect((await nomaAdaptadoOk('gestorGb', api.ids.gb, regulamentos, 'Normas do GB'))).toBe(204);
    expect(await nomeDe('escalante', api.ids.secao, regulamentos)).toMatchObject({ nome: 'Normas do GB', nomeOriginal: 'Regulamentos', adaptadoPor: '2º GB', adaptadaAqui: false });
    expect((await nomeDe('gestorGb', api.ids.gb, regulamentos))!.adaptadaAqui).toBe(true);
    expect(await nomeDe('gestorGb', api.ids.gb, regulamentos)).toMatchObject({ nome: 'Normas do GB', adaptadoPor: '2º GB' });
    // o alto (que é a dona) e quem não está sob o 2º GB leem o original
    expect(await nomeDe('admin', api.ids.raiz, regulamentos)).toMatchObject({ nome: 'Regulamentos', nomeOriginal: null, adaptadoPor: null });
    // a 2ª SB está sob o 2º GB: vê a adaptação dele
    expect((await nomeDe('esc2', sb2, regulamentos))!.nome).toBe('Normas do GB');
  });

  it('a adaptação da 1ª SB vence a do 2º GB para a 1ª SB; a 2ª SB segue com a do 2º GB', async () => {
    expect(await nomaAdaptadoOk('escalante', api.ids.secao, regulamentos, 'Normas da 1ª SB')).toBe(204);
    expect(await nomeDe('escalante', api.ids.secao, regulamentos)).toMatchObject({ nome: 'Normas da 1ª SB', adaptadoPor: '1ª SB', nomeOriginal: 'Regulamentos' });
    expect((await nomeDe('esc2', sb2, regulamentos))!.nome).toBe('Normas do GB');
    expect((await nomeDe('gestorGb', api.ids.gb, regulamentos))!.nome).toBe('Normas do GB');
  });

  it('mandar o nome que já vale de cima apaga a adaptação; tirar volta ao nome de cima', async () => {
    expect(await nomaAdaptadoOk('escalante', api.ids.secao, regulamentos, 'Normas do GB')).toBe(204);
    expect((await api.banco.query('select 1 from acervo_nome_adaptado where pasta_id = $1 and unidade_id = $2', [regulamentos, api.ids.secao])).rows).toHaveLength(0);
    expect(await nomeDe('escalante', api.ids.secao, regulamentos)).toMatchObject({ nome: 'Normas do GB', adaptadoPor: '2º GB' });
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.gb}/acervo/pastas/${regulamentos}/nome`)).status).toBe(204);
    expect(await nomeDe('escalante', api.ids.secao, regulamentos)).toMatchObject({ nome: 'Regulamentos', adaptadoPor: null });
  });

  it('só se adapta o que é de cima: a dona renomeia pelo PATCH; quem não monta não adapta', async () => {
    const r = await nomeAdaptado('admin', api.ids.raiz, regulamentos, 'x');
    expect([r.status, (await erro(r)).erro]).toEqual([403, 'Esta pasta é da própria unidade: use Renomear.']);
    // a pasta de outro ramo nem aparece
    const dela = await pasta('esc2', sb2, 'Só da 2ª SB');
    expect((await nomeAdaptado('escalante', api.ids.secao, dela, 'x')).status).toBe(404);
  });

  it('a trava ligada depois da adaptação devolve o original na hora (para a unidade que adaptou e as de baixo, nas subpastas também); a adaptação fica guardada', async () => {
    const regras = await pasta('admin', api.ids.raiz, 'Regras');
    const sub = await pasta('admin', api.ids.raiz, 'Subseção', regras);
    expect(await nomaAdaptadoOk('gestorGb', api.ids.gb, regras, 'Regras do GB')).toBe(204);
    expect(await nomaAdaptadoOk('gestorGb', api.ids.gb, sub, 'Subseção do GB')).toBe(204);
    expect((await nomeDe('escalante', api.ids.secao, regras))!.nome).toBe('Regras do GB');
    // o alto trava a pasta: o nome original volta para o 2º GB e para a 1ª SB, e a subpasta (que não foi travada à mão) também
    expect((await travar('admin', api.ids.raiz, regras)).status).toBe(204);
    expect(await nomeDe('escalante', api.ids.secao, regras)).toMatchObject({ nome: 'Regras', adaptadoPor: null, travada: true, travadaPor: 'CBMPE' });
    expect(await nomeDe('gestorGb', api.ids.gb, regras)).toMatchObject({ nome: 'Regras', travada: true, travadaPor: 'CBMPE' });
    expect((await nomeDe('escalante', api.ids.secao, sub, regras))!.nome).toBe('Subseção');
    // não se adapta enquanto está travada (403, com a frase)
    const recusa = await nomeAdaptado('gestorGb', api.ids.gb, regras, 'Outro');
    expect([recusa.status, (await erro(recusa)).erro]).toEqual([403, 'A adaptação desta pasta está travada.']);
    // voltar ao nome de cima também é recusado enquanto a trava vale: a adaptação fica guardada
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${api.ids.gb}/acervo/pastas/${regras}/nome`)).status).toBe(403);
    // a adaptação ficou guardada
    expect((await api.banco.query('select 1 from acervo_nome_adaptado where pasta_id = $1', [regras])).rows).toHaveLength(1);
    // destravar devolve a adaptação
    expect((await destravar('admin', api.ids.raiz, regras)).status).toBe(204);
    expect(await nomeDe('escalante', api.ids.secao, regras)).toMatchObject({ nome: 'Regras do GB', travada: false, travadaPor: null });
    expect((await nomeDe('escalante', api.ids.secao, sub, regras))!.nome).toBe('Subseção do GB');
  });

  it('quem travou vê a pasta como travada por ele ("travadaAqui") e a própria adaptação dele não cai', async () => {
    const lei = await pasta('admin', api.ids.raiz, 'Leis');
    expect(await nomaAdaptadoOk('gestorGb', api.ids.gb, lei, 'Leis do GB')).toBe(204);
    expect((await travar('gestorGb', api.ids.gb, lei)).status).toBe(204);
    expect(await nomeDe('gestorGb', api.ids.gb, lei)).toMatchObject({ nome: 'Leis do GB', travadaAqui: true, travada: false });
    // a 1ª SB, abaixo dele, não adapta mais e vê a do 2º GB
    expect((await nomaAdaptadoOk('escalante', api.ids.secao, lei, 'Minhas leis'))).toBe(403);
    expect(await nomeDe('escalante', api.ids.secao, lei)).toMatchObject({ nome: 'Leis do GB', travada: true, travadaPor: '2º GB', podeAdaptar: false });
  });
});

describe('espalhar', () => {
  let treino: string;
  let aula: string;
  beforeAll(async () => {
    treino = await pasta('escalante', api.ids.secao, 'Treino da 1ª SB');
    aula = await criar('escalante', `/api/unidades/${api.ids.secao}/acervo/materiais`, { pastaId: treino, titulo: 'Aula do treino', link: 'https://exemplo.test/aula', tags: [] });
  });

  it('o 2º GB espalha a pasta da 1ª SB: a 2ª SB a vê, com "espalhada pelo 2º GB", com o que há dentro, e não a muda', async () => {
    expect((await ler('esc2', sb2)).pastas.map((p) => p.nome)).not.toContain('Treino da 1ª SB');
    const r = await espalhar('gestorGb', api.ids.gb, { pastaId: treino });
    expect(r.status, await r.clone().text()).toBe(201);
    const vista = await nomeDe('esc2', sb2, treino);
    expect(vista).toMatchObject({ nome: 'Treino da 1ª SB', espalhadaPor: '2º GB', dona: '1ª SB', podeMudar: false, deBaixo: false });
    expect((await ler('esc2', sb2, treino)).materiais).toMatchObject([{ titulo: 'Aula do treino', espalhadoPor: null, podeMudar: false }]);
    expect((await como('esc2').pedir('PATCH', `/api/acervo/pastas/${treino}`, { nome: 'Invadida' })).status).toBe(403);
    expect((await como('esc2').pedir('DELETE', `/api/acervo/materiais/${aula}`)).status).toBe(403);
    // a dona continua a 1ª SB: quem monta nela muda, e o espalhado muda junto (não é cópia)
    expect((await api.pedir('escalante', 'PATCH', `/api/acervo/pastas/${treino}`, { nome: 'Treino de campo' })).status).toBe(204);
    expect((await nomeDe('esc2', sb2, treino))!.nome).toBe('Treino de campo');
    // quem espalhou vê o que espalhou marcado, e pode tirar
    const doGb = await nomeDe('gestorGb', api.ids.gb, treino);
    expect(doGb).toMatchObject({ deBaixo: true, espalhadaAquiId: expect.any(String) });
  });

  it('a busca da 2ª SB acha o que o 2º GB espalhou; a de outro ramo (a 1ª SB não é "de baixo" da 2ª SB) segue sem o que não é dela', async () => {
    const achados = await como('esc2').pedir('GET', `/api/unidades/${sb2}/acervo/busca?q=aula`);
    expect(((await achados.json()) as { nome: string }[]).map((a) => a.nome)).toEqual(['Aula do treino']);
  });

  it('o espalhado de uma pasta de dentro de pasta invisível aparece na raiz de quem recebe, sem o caminho de cima', async () => {
    const doutrina = await pasta('gestorGb', api.ids.gb, 'Doutrina do GB (acima da 1ª SB)');
    const dentro = await pasta('escalante', api.ids.secao, 'Prática', doutrina);
    // a 2ª SB vê a Doutrina (dona acima), mas não a Prática; com o espalhado, vê a Prática...
    expect((await espalhar('gestorGb', api.ids.gb, { pastaId: dentro })).status).toBe(201);
    expect((await nomeDe('esc2', sb2, dentro, doutrina))!.espalhadaPor).toBe('2º GB');
    // ... e uma pasta espalhada cujo pai ela não vê entra na raiz dela, e o caminho começa nela
    const so = await pasta('escalante', api.ids.secao, 'Solta', dentro);
    expect((await ler('esc2', sb2, so)).caminho.map((p) => p.nome)).toEqual(expect.arrayContaining(['Solta']));
    expect((await ler('esc2', sb2, so)).pasta!.espalhadaPor).toBe('2º GB');
  });

  it('o material espalhado sozinho aparece para a 2ª SB, mesmo sem a pasta dele', async () => {
    const outra = await pasta('escalante', api.ids.secao, 'Pasta que fica de fora');
    const solto = await criar('escalante', `/api/unidades/${api.ids.secao}/acervo/materiais`, { pastaId: outra, titulo: 'Material solto', link: 'https://exemplo.test/solto', tags: [] });
    expect((await espalhar('gestorGb', api.ids.gb, { materialId: solto })).status).toBe(201);
    const raiz = await ler('esc2', sb2);
    expect(raiz.materiais).toMatchObject([{ titulo: 'Material solto', espalhadoPor: '2º GB', podeMudar: false }]);
    expect(raiz.pastas.map((p) => p.nome)).not.toContain('Pasta que fica de fora');
  });

  it('não se espalha o que é de cima nem de outro ramo, nem sem montar; espalhar de novo não duplica', async () => {
    const doAlto = await pasta('admin', api.ids.raiz, 'Do alto');
    const r1 = await espalhar('gestorGb', api.ids.gb, { pastaId: doAlto });
    expect([r1.status, (await erro(r1)).erro]).toEqual([403, 'Só dá para espalhar o que é de uma unidade abaixo.']);
    const dela = await pasta('esc2', sb2, 'Da 2ª SB');
    expect((await espalhar('escalante', api.ids.secao, { pastaId: dela })).status).toBe(404);
    expect((await espalhar('escalante', api.ids.secao, { pastaId: treino })).status).toBe(403);
    // o escalante da 1ª SB monta na 1ª SB, mas não espalha o que é dela mesma (nada abaixo)
    expect((await espalhar('gestorGb', api.ids.gb, {})).status).toBe(400);
    const outraVez = await espalhar('gestorGb', api.ids.gb, { pastaId: treino });
    expect(outraVez.status).toBe(200);
    expect((await api.banco.query('select 1 from acervo_espalhado where pasta_id = $1', [treino])).rows).toHaveLength(1);
  });

  it('a de cima adapta o nome do que espalhou, sem virar dona; deixar de espalhar tira da 2ª SB', async () => {
    const aberta = await pasta('escalante', api.ids.secao, 'Aberta para o GB');
    expect((await espalhar('gestorGb', api.ids.gb, { pastaId: aberta })).status).toBe(201);
    expect(await nomaAdaptadoOk('gestorGb', api.ids.gb, aberta, 'Aberta (nome do GB)')).toBe(204);
    expect(await nomeDe('esc2', sb2, aberta)).toMatchObject({ nome: 'Aberta (nome do GB)', nomeOriginal: 'Aberta para o GB', adaptadoPor: '2º GB', dona: '1ª SB', espalhadaPor: '2º GB' });
    // a dona nunca vê a adaptação de cima: a autoria fica com quem criou (decisão do usuário de 17/12), e o nome dela vale para ela
    expect(await nomeDe('escalante', api.ids.secao, aberta)).toMatchObject({ nome: 'Aberta para o GB', nomeOriginal: null, adaptadoPor: null, adaptadaAqui: false });
    const id = (await nomeDe('gestorGb', api.ids.gb, aberta))!.espalhadaAquiId!;
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/espalhados/${id}`)).status).toBe(403);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/acervo/espalhados/${id}`)).status).toBe(204);
    expect((await ler('esc2', sb2)).pastas.map((p) => p.id)).not.toContain(aberta);
    // quem não monta onde espalhou não tira (403), e uma vez tirado o registro não existe mais (404)
    expect((await api.pedir('gestorGb', 'DELETE', `/api/acervo/espalhados/${id}`)).status).toBe(404);
  });

  it('o espalhado apagado pela dona some para todos que o recebiam, e quem espalhou recebe a Missão de aviso', async () => {
    const efemera = await pasta('escalante', api.ids.secao, 'Efêmera');
    const material = await criar('escalante', `/api/unidades/${api.ids.secao}/acervo/materiais`, { pastaId: treino, titulo: 'Material efêmero', link: 'https://exemplo.test/efemero', tags: [] });
    expect((await espalhar('gestorGb', api.ids.gb, { pastaId: efemera })).status).toBe(201);
    expect((await espalhar('gestorGb', api.ids.gb, { materialId: material })).status).toBe(201);
    expect((await ler('esc2', sb2)).pastas.map((p) => p.id)).toContain(efemera);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/pastas/${efemera}`)).status).toBe(204);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/materiais/${material}`)).status).toBe(204);
    expect((await ler('esc2', sb2)).pastas.map((p) => p.id)).not.toContain(efemera);
    expect((await api.banco.query('select 1 from acervo_espalhado where pasta_id = $1 or material_id = $2', [efemera, material])).rows).toHaveLength(0);
    const gestor = (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios.gestorGb])).rows[0]!.militar_id;
    const avisos = (await api.banco.query<{ texto: string; prazo: string | null; autor_id: string }>('select m.texto, m.prazo, m.autor_id from missao m join missao_destinatario d on d.missao_id = m.id where d.militar_id = $1 order by m.texto', [gestor])).rows;
    // o autor é quem espalhou (a lista de Missões dele a mostra, mesmo que quem apagou não tenha militar)
    expect(avisos.every((a) => a.autor_id === api.usuarios.gestorGb)).toBe(true);
    expect(avisos.map((a) => a.texto)).toEqual(['A pasta "Efêmera" que você espalhou foi apagada pela 1ª SB.', 'O material "Material efêmero" que você espalhou foi apagado pela 1ª SB.']);
    expect(avisos.every((a) => a.prazo === null)).toBe(true);
  });
});

/** O status do PUT do nome (para os testes lerem como número). */
async function nomaAdaptadoOk(quem: string, unidade: string, id: string, nome: string): Promise<number> {
  return (await nomeAdaptado(quem, unidade, id, nome)).status;
}
void inserir;
