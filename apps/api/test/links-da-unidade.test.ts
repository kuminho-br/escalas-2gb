import type { LinkDaUnidade } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.128, Task 1: os links da unidade (`/api/links-da-unidade`): públicos, descem na hierarquia como os avisos, e quem cadastra é quem tem alcance de cadastro (hierarquia + competência).
// Cenário fictício (D7): a raiz (CBMPE) tem o 2º GB, que tem a 1ª SB (com a SUB embaixo) e a SEC-OUTRA, irmã dela.
let api: ApiDeTeste;
const ids: Record<string, string> = {};
const gente: Record<string, Pessoa> = {};
let seq = 0;
const SEM_NIVEL = 'Você não tem nível de acesso nesta unidade.';

/** Uma conta fictícia, lotada na unidade (ou sem lotação) e com ou sem nível de acesso. */
async function pessoa(nome: string, lotada: string | null, nivel?: { papel: string; unidade: string }) {
  seq++;
  const p = await entrarComo(api, { matricula: `100${String(800 + seq)}-${seq % 10}`, nome, nivel: nivel ? { papel: nivel.papel, unidadeId: ids[nivel.unidade]! } : undefined });
  if (lotada) await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: ids[lotada], jornada: 'pronto', desde: '2020-01-01' });
  gente[nome] = p;
  return p;
}
const galeria = (nome = 'Portal', endereco = 'https://portal.exemplo.test/') => ({ nome, endereco, icone: { tipo: 'galeria', galeria: 'portal' } });
const cadastrar = (quem: string, unidade: string, corpo: Record<string, unknown> = galeria()) => gente[quem]!.pedir('POST', '/api/links-da-unidade', { unidadeId: ids[unidade], ...corpo });
const novo = async (quem: string, unidade: string, corpo?: Record<string, unknown>) => {
  const r = await cadastrar(quem, unidade, corpo);
  expect(r.status, await r.clone().text()).toBe(201);
  return (await r.json()) as LinkDaUnidade;
};
const ver = async (quem: string) => (await (await gente[quem]!.pedir('GET', '/api/links-da-unidade')).json()) as LinkDaUnidade[];
const nomes = async (quem: string) => (await ver(quem)).map((l) => l.nome);
const unidades = async (quem: string) => (await (await gente[quem]!.pedir('GET', '/api/links-da-unidade/unidades')).json()) as { unidadeId: string; sigla: string; nome: string; maeId: string | null }[];
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;

/** Um PNG só com o que o servidor confere: a assinatura, o IHDR com as medidas e o IEND. */
function png(lado: number): Uint8Array {
  const base = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
  const medida = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const fim = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
  return new Uint8Array([...base, ...medida(lado), ...medida(lado), 8, 6, 0, 0, 0, 0, 0, 0, 0, ...fim]);
}

beforeAll(async () => {
  api = await montarApi();
  ids.RAIZ = api.ids.raiz;
  ids.GB = api.ids.gb;
  ids.SB = api.ids.secao;
  ids.SUB = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SUB', nome: 'Subseção', mae_id: ids.SB, desde: '2020-01-01' });
  ids.OUTRA = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SEC-OUTRA', nome: 'Seção ao lado', mae_id: ids.GB, desde: '2020-01-01' });
  ids.EXTINTA = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SEC-EXTINTA', nome: 'Seção extinta', mae_id: ids.GB, desde: '2019-01-01', ate: '2020-12-31' });
  await pessoa('NASB', 'SB');
  await pessoa('NASUB', 'SUB');
  await pessoa('NAOUTRA', 'OUTRA');
  await pessoa('NOGB', 'GB');
  await pessoa('NARAIZ', 'RAIZ');
  await pessoa('SEMLOTACAO', null);
  await pessoa('EXLOTADO', 'SB');
  await api.banco.query("update rastreio set ate = '2021-12-31' where militar_id = $1", [gente.EXLOTADO!.militarId]);
  await pessoa('GESTORSB', 'SB', { papel: 'gestor', unidade: 'SB' });
  await pessoa('GESTORDOGB', 'GB', { papel: 'gestor', unidade: 'GB' });
  await pessoa('EXAUTOR', 'SB', { papel: 'gestor', unidade: 'SB' });
  await pessoa('RAIZADM', 'RAIZ', { papel: 'administrador', unidade: 'RAIZ' });
  // só competência sobre a 1ª SB (de um assunto), mais o nível de acesso dela na SEC-OUTRA
  await pessoa('COMPETENTE', 'OUTRA', { papel: 'escalante', unidade: 'OUTRA' });
  await inserir(api.banco, 'competencia', { unidade_id: ids.OUTRA, assunto: 'peculio', alcance_unidade_id: ids.SB, inclui_abaixo: true, desde: '2020-01-01' });
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.exec('delete from link_da_unidade');
});

describe('cadastrar, editar e retirar', () => {
  it('cadastra, edita e retira na unidade do alcance', async () => {
    const a = await novo('GESTORSB', 'SB', galeria('  SEI  ', '  https://sei.exemplo.test/entrar  '));
    expect(a).toMatchObject({ nome: 'SEI', endereco: 'https://sei.exemplo.test/entrar', icone: { tipo: 'galeria', galeria: 'portal' }, unidadeId: ids.SB, unidadeSigla: '1ª SB', podeAlterar: true });
    expect(await nomes('GESTORSB')).toEqual(['SEI']);
    // editar muda o nome, o endereço e o ícone; a unidade fica
    const e = await gente.GESTORSB!.pedir('PUT', `/api/links-da-unidade/${a.id}`, { nome: 'Escalas', endereco: 'https://escalas.exemplo.test/', icone: { tipo: 'iniciais', cor: '#2F6FB0' } });
    expect(e.status, await e.clone().text()).toBe(200);
    expect(await e.json()).toMatchObject({ id: a.id, nome: 'Escalas', endereco: 'https://escalas.exemplo.test/', icone: { tipo: 'iniciais', iniciais: 'ES', cor: '#2F6FB0' }, unidadeId: ids.SB });
    // sem ícone no corpo, o ícone fica; as iniciais se refazem pelo nome novo
    const f = await gente.GESTORSB!.pedir('PUT', `/api/links-da-unidade/${a.id}`, { nome: 'Pecúlio do GB', endereco: 'https://escalas.exemplo.test/' });
    expect(await f.json()).toMatchObject({ nome: 'Pecúlio do GB', icone: { tipo: 'iniciais', iniciais: 'PG', cor: '#2F6FB0' } });
    expect((await gente.GESTORSB!.pedir('DELETE', `/api/links-da-unidade/${a.id}`)).status).toBe(204);
    expect(await ver('GESTORSB')).toEqual([]);
    expect((await gente.GESTORSB!.pedir('DELETE', `/api/links-da-unidade/${a.id}`)).status).toBe(404);
    expect((await gente.GESTORSB!.pedir('PUT', `/api/links-da-unidade/${a.id}`, galeria())).status).toBe(404);
  });

  it('o ícone PNG vai por formulário e só é lido por quem vê o link', async () => {
    const f = new FormData();
    f.append('unidadeId', ids.SB!);
    f.append('nome', 'Meu sistema');
    f.append('endereco', 'https://sistema.exemplo.test/');
    f.append('imagem', new File([png(64) as BlobPart], 'icone.png', { type: 'image/png' }));
    const r = await api.pedir('escalante', 'POST', '/api/links-da-unidade', f);
    expect(r.status, await r.clone().text()).toBe(201);
    const l = (await r.json()) as LinkDaUnidade;
    expect(l.icone).toEqual({ tipo: 'imagem' });
    const img = await gente.NASB!.pedir('GET', `/api/links-da-unidade/${l.id}/imagem`);
    expect(img.status).toBe(200);
    expect(img.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(png(64));
    // quem não vê o link não lê o ícone
    expect((await gente.NAOUTRA!.pedir('GET', `/api/links-da-unidade/${l.id}/imagem`)).status).toBe(404);
    // a imagem que não serve é recusada com a frase de sempre
    const ruim = new FormData();
    ruim.append('unidadeId', ids.SB!);
    ruim.append('nome', 'Meu sistema');
    ruim.append('endereco', 'https://sistema.exemplo.test/');
    ruim.append('imagem', new File([png(16) as BlobPart], 'icone.png', { type: 'image/png' }));
    const recusa = await api.pedir('escalante', 'POST', '/api/links-da-unidade', ruim);
    expect(recusa.status).toBe(400);
  });

  it('editar com PNG novo troca o ícone pelo formulário; a unidade e a ordem ficam, e a imagem tem resumo para o navegador conferir', async () => {
    const a = await novo('GESTORSB', 'SB', galeria('Antes'));
    await novo('GESTORSB', 'SB', galeria('Depois'));
    const f = new FormData();
    f.append('nome', 'Com imagem');
    f.append('endereco', 'https://imagem.exemplo.test/');
    f.append('imagem', new File([png(64) as BlobPart], 'icone.png', { type: 'image/png' }));
    const r = await api.pedir('escalante', 'PUT', `/api/links-da-unidade/${a.id}`, f);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await r.json()).toMatchObject({ id: a.id, nome: 'Com imagem', icone: { tipo: 'imagem' }, unidadeId: ids.SB });
    expect(await nomes('NASB')).toEqual(['Com imagem', 'Depois']);
    const img = await gente.NASB!.pedir('GET', `/api/links-da-unidade/${a.id}/imagem`);
    expect(img.status).toBe(200);
    expect(img.headers.get('etag')).toBeTruthy();
    expect(img.headers.get('cache-control')).toBe('private, no-cache');
  });

  it('Final (revisão): PUT por formulário sem imagem muda só o nome e o endereço e mantém o ícone', async () => {
    const a = await novo('GESTORSB', 'SB', galeria('Antes'));
    const f = new FormData();
    f.append('nome', 'Só o nome');
    f.append('endereco', 'https://novo.exemplo.test/');
    const r = await api.pedir('escalante', 'PUT', `/api/links-da-unidade/${a.id}`, f);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(await r.json()).toMatchObject({ id: a.id, nome: 'Só o nome', endereco: 'https://novo.exemplo.test/', icone: { tipo: 'galeria', galeria: 'portal' } });
  });

  it('Final (revisão): o ícone PNG leva uma versão que muda quando a imagem muda (o navegador não reaproveita a antiga)', async () => {
    const mandar = (lado: number) => {
      const f = new FormData();
      f.append('nome', 'Com imagem');
      f.append('endereco', 'https://imagem.exemplo.test/');
      f.append('imagem', new File([png(lado) as BlobPart], 'icone.png', { type: 'image/png' }));
      return f;
    };
    const f = mandar(64);
    f.append('unidadeId', ids.SB!);
    const criado = (await (await api.pedir('escalante', 'POST', '/api/links-da-unidade', f)).json()) as LinkDaUnidade;
    expect(criado.versaoDaImagem).toMatch(/^[0-9a-f]{12}$/);
    expect((await ver('NASB'))[0]!.versaoDaImagem).toBe(criado.versaoDaImagem);
    const trocado = (await (await api.pedir('escalante', 'PUT', `/api/links-da-unidade/${criado.id}`, mandar(128))).json()) as LinkDaUnidade;
    expect(trocado.versaoDaImagem).toMatch(/^[0-9a-f]{12}$/);
    expect(trocado.versaoDaImagem).not.toBe(criado.versaoDaImagem);
    // o link sem imagem não tem versão
    const galeriaNova = await novo('GESTORSB', 'SB', galeria('Sem imagem'));
    expect(galeriaNova.versaoDaImagem).toBeUndefined();
  });

  it('Final (revisão): editar um link que foi retirado no meio do pedido é 404, e não 500', async () => {
    const a = await novo('GESTORSB', 'SB', galeria('Some no meio'));
    // o gatilho tira o link e cancela a gravação: é o que sobra de uma retirada que chega entre a conferência e a gravação
    await api.banco.exec(`create function tira_antes_de_gravar() returns trigger language plpgsql as $$ begin delete from link_da_unidade where id = old.id; return null; end $$;
      create trigger tira_antes_de_gravar before update on link_da_unidade for each row execute function tira_antes_de_gravar();`);
    try {
      const r = await gente.GESTORSB!.pedir('PUT', `/api/links-da-unidade/${a.id}`, galeria('Novo nome'));
      expect(r.status, await r.clone().text()).toBe(404);
      expect(await erro(r)).toBe('Link não encontrado.');
    } finally {
      await api.banco.exec('drop trigger if exists tira_antes_de_gravar on link_da_unidade; drop function if exists tira_antes_de_gravar();');
    }
  });

  it('a conta de baixo vê, sem poder alterar', async () => {
    const a = await novo('GESTORSB', 'SB');
    for (const quem of ['NASB', 'NASUB']) {
      const [l] = await ver(quem);
      expect(l, quem).toMatchObject({ id: a.id, podeAlterar: false });
      expect((await gente[quem]!.pedir('PUT', `/api/links-da-unidade/${a.id}`, galeria('Outro'))).status, quem).toBe(403);
      expect((await gente[quem]!.pedir('DELETE', `/api/links-da-unidade/${a.id}`)).status, quem).toBe(403);
    }
    // o autor sozinho não basta: o cadastro é da unidade, não da pessoa (quem perdeu o nível de acesso não altera o que cadastrou)
    const ex = await novo('EXAUTOR', 'SB', galeria('Do ex-gestor'));
    await api.banco.query('delete from papel_usuario where usuario_id = $1', [gente.EXAUTOR!.usuarioId]);
    expect((await ver('EXAUTOR')).find((l) => l.id === ex.id)!.podeAlterar).toBe(false);
    expect((await gente.EXAUTOR!.pedir('DELETE', `/api/links-da-unidade/${ex.id}`)).status).toBe(403);
    expect(await nomes('NASB')).toEqual(['Portal', 'Do ex-gestor']);
  });

  it('quem tem alcance sobre a unidade altera; quem está acima altera o de baixo', async () => {
    const a = await novo('GESTORSB', 'SB', galeria('Da SB'));
    expect((await ver('GESTORDOGB'))).toEqual([]);
    const c = await novo('GESTORDOGB', 'SB', galeria('Do GB na SB'));
    expect(c.podeAlterar).toBe(true);
    expect((await gente.GESTORDOGB!.pedir('DELETE', `/api/links-da-unidade/${a.id}`)).status).toBe(204);
    expect((await gente.RAIZADM!.pedir('DELETE', `/api/links-da-unidade/${c.id}`)).status).toBe(204);
  });

  it('a unidade fora do alcance dá 403; sem nível nenhum, também; unidade que não existe é 404 e a extinta é 400', async () => {
    for (const unidade of ['GB', 'OUTRA', 'RAIZ']) {
      const r = await cadastrar('GESTORSB', unidade);
      expect(r.status, unidade).toBe(403);
      expect(await erro(r)).toBe(SEM_NIVEL);
    }
    expect((await cadastrar('NASB', 'SB')).status).toBe(403);
    expect((await gente.GESTORSB!.pedir('POST', '/api/links-da-unidade', { unidadeId: '00000000-0000-4000-8000-000000000000', ...galeria() })).status).toBe(404);
    const extinta = await cadastrar('RAIZADM', 'EXTINTA');
    expect(extinta.status).toBe(400);
    expect(await erro(extinta)).toBe('Esta unidade não existe mais.');
    expect((await gente.GESTORSB!.pedir('POST', '/api/links-da-unidade', { ...galeria() })).status).toBe(400);
    expect(await ver('NASB')).toEqual([]);
  });

  it('as validações dos pessoais valem aqui: nome em branco, endereço sem https e ícone fora da galeria são 400', async () => {
    expect((await cadastrar('GESTORSB', 'SB', galeria('   ', 'https://x.exemplo.test/'))).status).toBe(400);
    expect((await cadastrar('GESTORSB', 'SB', galeria('Sem esquema', 'sei.exemplo.test'))).status).toBe(400);
    expect((await cadastrar('GESTORSB', 'SB', { nome: 'X', endereco: 'https://x.exemplo.test/', icone: { tipo: 'galeria', galeria: 'inexistente' } })).status).toBe(400);
    expect(await ver('GESTORSB')).toEqual([]);
  });

  it('a auditoria registra o cadastro, a edição e a retirada, com a conta e a unidade', async () => {
    const a = await novo('GESTORSB', 'SB');
    await gente.GESTORSB!.pedir('PUT', `/api/links-da-unidade/${a.id}`, galeria('Novo nome'));
    await gente.GESTORSB!.pedir('DELETE', `/api/links-da-unidade/${a.id}`);
    const linhas = (await api.banco.query<{ acao: string; usuario_id: string; unidade_id: string }>("select acao, usuario_id, unidade_id from auditoria where tabela = 'link_da_unidade' and registro_id = $1 order by id", [a.id])).rows;
    expect(linhas.map((x) => x.acao)).toEqual(['insert', 'update', 'delete']);
    for (const x of linhas) expect([x.usuario_id, x.unidade_id]).toEqual([gente.GESTORSB!.usuarioId, ids.SB]);
  });
});

describe('quem vê', () => {
  it('Review Focus 1: a conta da 1ª SB vê os da raiz, do 2º GB e da 1ª SB, da raiz para baixo; a da SEC-OUTRA não vê os da 1ª SB', async () => {
    await novo('GESTORSB', 'SB', galeria('Da SB'));
    await novo('GESTORDOGB', 'GB', galeria('Do GB'));
    await novo('RAIZADM', 'RAIZ', galeria('Da raiz'));
    expect(await nomes('NASB')).toEqual(['Da raiz', 'Do GB', 'Da SB']);
    expect(await nomes('NASUB')).toEqual(['Da raiz', 'Do GB', 'Da SB']);
    expect(await nomes('NAOUTRA')).toEqual(['Da raiz', 'Do GB']);
    expect(await nomes('NOGB')).toEqual(['Da raiz', 'Do GB']);
    expect(await nomes('NARAIZ')).toEqual(['Da raiz']);
    const [daRaiz] = await ver('NASB');
    expect(daRaiz).toMatchObject({ unidadeId: ids.RAIZ, unidadeSigla: 'CBMPE', podeAlterar: false });
  });

  it('dentro de uma unidade, na ordem em que foram cadastrados', async () => {
    await novo('GESTORSB', 'SB', galeria('Primeiro'));
    await novo('GESTORSB', 'SB', galeria('Segundo'));
    await novo('GESTORSB', 'SB', galeria('Terceiro'));
    expect(await nomes('NASB')).toEqual(['Primeiro', 'Segundo', 'Terceiro']);
  });

  it('retirado sai da lista de todos', async () => {
    const a = await novo('GESTORSB', 'SB', galeria('Some'));
    await novo('GESTORSB', 'SB', galeria('Fica'));
    expect((await gente.GESTORSB!.pedir('DELETE', `/api/links-da-unidade/${a.id}`)).status).toBe(204);
    expect(await nomes('NASB')).toEqual(['Fica']);
  });

  it('sem sessão, é 401', async () => {
    const r = await api.app.request('http://localhost:8787/api/links-da-unidade');
    expect(r.status).toBe(401);
  });
});

describe('o limite por unidade', () => {
  const encher = async (quantos: number) => {
    for (let i = 0; i < quantos; i++) {
      await api.banco.query("insert into link_da_unidade (unidade_id, ordem, nome, endereco, icone, galeria) values ($1, $2, $3, 'https://x.exemplo.test/', 'galeria', 'portal')", [ids.SB, i + 1, `Link ${i + 1}`]);
    }
  };

  it('Review Focus 2: o 21º link na unidade é 409 com a mensagem; tirar um abre vaga', async () => {
    await encher(20);
    const r = await cadastrar('GESTORSB', 'SB');
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('A 1ª SB já tem 20 links. Tire um para adicionar outro.');
    const [primeiro] = await ver('GESTORSB');
    expect((await gente.GESTORSB!.pedir('DELETE', `/api/links-da-unidade/${primeiro!.id}`)).status).toBe(204);
    expect((await cadastrar('GESTORSB', 'SB')).status).toBe(201);
    // outra unidade tem o seu limite
    expect((await cadastrar('GESTORDOGB', 'GB')).status).toBe(201);
  });

  it('Review Focus 2: dois pedidos ao mesmo tempo com 19 links não passam de 20', async () => {
    await encher(19);
    const respostas = await Promise.all([cadastrar('GESTORSB', 'SB', galeria('A')), cadastrar('GESTORDOGB', 'SB', galeria('B'))]);
    expect(respostas.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(Number((await api.banco.query<{ n: string }>('select count(*) as n from link_da_unidade where unidade_id = $1', [ids.SB])).rows[0]!.n)).toBe(20);
  });
});

describe('quem cadastra (o alcance de cadastro)', () => {
  it('Review Focus 3: quem só tem competência sobre a 1ª SB cadastra nela, mas não no 2º GB', async () => {
    expect((await cadastrar('COMPETENTE', 'SB', galeria('Pela competência'))).status).toBe(201);
    expect((await cadastrar('COMPETENTE', 'SUB', galeria('Na de baixo'))).status).toBe(201);
    const noGb = await cadastrar('COMPETENTE', 'GB');
    expect(noGb.status).toBe(403);
    expect(await erro(noGb)).toBe(SEM_NIVEL);
    // e o nível de acesso dela, na SEC-OUTRA, continua valendo
    expect((await cadastrar('COMPETENTE', 'OUTRA', galeria('Na própria'))).status).toBe(201);
  });

  it('a lista de unidades da conta é a do alcance dela, da raiz para baixo; sem alcance, vazia', async () => {
    expect((await unidades('GESTORSB')).map((u) => u.sigla)).toEqual(['1ª SB', 'SUB']);
    const doGb = (await unidades('GESTORDOGB')).map((u) => u.sigla);
    expect(doGb[0]).toBe('2º GB');
    expect(doGb).toEqual(expect.arrayContaining(['2º GB', '1ª SB', 'SUB', 'SEC-OUTRA']));
    expect(doGb).not.toContain('CBMPE');
    expect(await unidades('NASB')).toEqual([]);
    expect(await unidades('SEMLOTACAO')).toEqual([]);
    const competente = (await unidades('COMPETENTE')).map((u) => u.sigla);
    expect(competente).toEqual(expect.arrayContaining(['SEC-OUTRA', '1ª SB', 'SUB']));
    expect(competente).not.toContain('2º GB');
    const todas = (await unidades('RAIZADM')).map((u) => u.sigla);
    expect(todas).toEqual(expect.arrayContaining(['CBMPE', '2º GB', '1ª SB', 'SUB', 'SEC-OUTRA']));
    // a unidade extinta não se oferece: não se cadastra nela
    expect(todas).not.toContain('SEC-EXTINTA');
    // cada item leva o que a escolha mostra
    const gb = (await unidades('GESTORDOGB')).find((u) => u.sigla === '2º GB')!;
    const maeDoGb = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [ids.GB])).rows[0]!.mae_id;
    expect(gb).toMatchObject({ unidadeId: ids.GB, nome: expect.any(String), maeId: maeDoGb });
    expect((await unidades('GESTORSB')).map((u) => u.maeId)).toEqual([ids.GB, ids.SB]);
  });
});

describe('a conta sem lotação hoje (Review Focus 4)', () => {
  it('não vê nenhum link da unidade e continua vendo os pessoais', async () => {
    await novo('GESTORSB', 'SB', galeria('Da SB'));
    await novo('GESTORDOGB', 'GB', galeria('Do GB'));
    await novo('RAIZADM', 'RAIZ', galeria('Da raiz'));
    for (const quem of ['SEMLOTACAO', 'EXLOTADO']) {
      expect(await ver(quem), quem).toEqual([]);
      const criou = await gente[quem]!.pedir('POST', '/api/eu/links', galeria('Meu portal', 'https://meu.exemplo.test/'));
      expect(criou.status, quem).toBe(201);
      const meus = (await (await gente[quem]!.pedir('GET', '/api/eu/links')).json()) as { nome: string }[];
      expect(meus.map((l) => l.nome), quem).toEqual(['Meu portal']);
      expect(await ver(quem), quem).toEqual([]);
      // e não tem onde cadastrar
      expect(await unidades(quem), quem).toEqual([]);
    }
  });

  it('o link pessoal de quem está lotado continua só dele, e a lista da unidade não o mistura', async () => {
    await novo('GESTORSB', 'SB', galeria('Da SB'));
    expect((await gente.NASB!.pedir('POST', '/api/eu/links', galeria('Pessoal da NASB', 'https://pessoal.exemplo.test/'))).status).toBe(201);
    expect(await nomes('NASB')).toEqual(['Da SB']);
    expect((await (await gente.NASUB!.pedir('GET', '/api/eu/links')).json()) as unknown[]).toEqual([]);
  });
});

// 9.4.6: as unidades onde a conta cadastra link saem na ordem da árvore (a de cima antes das de baixo, as irmãs pela sigla contando os números), e não na ordem dos ids: os ids abaixo
// põem a "10ª SB" no menor e a "2ª SB" no maior
describe('as unidades para cadastrar link, na ordem da árvore (9.4.6)', () => {
  const ESPERADAS = ['ZZ-MAE-ORD', '2ª SB', 'AA-FILHA-DA-2', '3ª SB', 'AA-FILHA-DA-3', '10ª SB', 'AA-FILHA-DA-10'];
  const criar = (id: string, tipo: string, sigla: string, maeId: string) => inserir(api.banco, 'unidade', { id, tipo, sigla, nome: `${sigla} (fictícia)`, mae_id: maeId, desde: '2026-02-01' });
  beforeAll(async () => {
    const mae = await criar('00000000-0000-4000-8000-0000000000f0', 'divisao', 'ZZ-MAE-ORD', ids.GB!);
    const dez = await criar('00000000-0000-4000-8000-0000000000a1', 'secao_administrativa', '10ª SB', mae);
    const tres = await criar('00000000-0000-4000-8000-0000000000b2', 'secao_administrativa', '3ª SB', mae);
    const dois = await criar('00000000-0000-4000-8000-0000000000c3', 'secao_administrativa', '2ª SB', mae);
    await criar('00000000-0000-4000-8000-0000000000d4', 'secao', 'AA-FILHA-DA-10', dez);
    await criar('00000000-0000-4000-8000-0000000000d5', 'secao', 'AA-FILHA-DA-3', tres);
    await criar('00000000-0000-4000-8000-0000000000d6', 'secao', 'AA-FILHA-DA-2', dois);
  });

  it('o gestor do 2º GB vê a mãe, a 2ª SB e a filha dela, a 3ª SB e a filha dela, a 10ª SB e a filha dela', async () => {
    const siglas = (await unidades('GESTORDOGB')).map((u) => u.sigla);
    const i = siglas.indexOf('ZZ-MAE-ORD');
    expect(siglas.slice(i, i + ESPERADAS.length)).toEqual(ESPERADAS);
  });
});
