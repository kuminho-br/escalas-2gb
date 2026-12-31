// A carga da planilha da Estrutura (6.124): lê a aba ESTRUTURA, planeja o que cada linha pede e aplica pelas MESMAS operações da tela (`cadastros/estrutura-nucleo.ts`), para a planilha nunca ter regra própria.
// Contrato da importação: prévia e erro linha a linha, sem tolerância a formatos antigos, e tudo ou nada (uma linha com erro e nada é gravado). A prévia é a própria aplicação, feita numa transação que depois volta
// atrás: os erros que ela mostra são exatamente os que a gravação daria.
//
// Como uma linha aponta uma unidade: pelo CAMINHO MÍNIMO igual ao que o sistema escreve (a mesma unidade, sem mudança). Se nenhuma unidade tem esse caminho, a linha é da unidade de mesma sigla que a planilha
// não menciona por inteiro (uma só, em vigor): a linha MUDA o caminho mínimo dela, e isso é um "mover". Sem nenhuma, é unidade nova. Em qualquer caso, a unidade de cima vem do caminho: o que vem depois da sigla é o
// caminho mínimo dela ("SPW / DX": a unidade fica debaixo da DX). O que o caminho mínimo esconde (a divisão entre a seção e o grupamento) a planilha não escolhe: a unidade nova entra DIRETO debaixo da nomeada.
import { AlteracaoDeUnidade, EnderecoDaUnidade, NovaUnidade, type AcaoDaLinhaDaEstrutura, type EfeitoDeMover, type LinhaDaPreviaDaEstrutura, type PreviaDaEstrutura } from 'contratos';
import { normalizar } from 'dominio';
import { CADASTRO } from '../acesso.ts';
import { caminhoMinimoDas } from '../cadastros/caminho-minimo.ts';
import { alterarUnidade, conferirMovimento, criarUnidade, extinguirUnidade, gravarEnderecoDaUnidade, unidadePorId, type Falha } from '../cadastros/estrutura-nucleo.ts';
import { efeitoDeMover } from '../cadastros/estrutura.ts';
import type { Consulta } from '../banco/banco.ts';
import { normalizarSigla, separarCaminho } from './caminho-da-unidade.ts';
import { ABA_DA_ESTRUTURA, COLUNAS_DA_ESTRUTURA } from './estrutura.ts';
import { coluna, lerData, lerMes, type Aba } from './planilha.ts';

type Endereco = { cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string };
const CAMPOS_DO_ENDERECO = ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'] as const;
const vazioDoEndereco = (e: Endereco) => CAMPOS_DO_ENDERECO.every((k) => e[k] === '');

type Existente = {
  id: string; sigla: string; nome: string; tipoCodigo: string; tipoNome: string; maeId: string | null; desde: string; ate: string | null; caminhoMinimo: string; endereco: Endereco;
};
export type Lida = { linha: number; sigla: string; nome: string; tipo: string; caminho: string; desde: string; ate: string; endereco: Endereco };

/** Um alvo de unidade de cima: uma unidade que já existe, ou uma linha nova da própria planilha (pelo índice). */
type Alvo = { de: 'existente'; id: string } | { de: 'nova'; indice: number };

type Planejada = {
  lida: Lida;
  erro: string | null;
  existente: Existente | null;
  tipoCodigo: string | null;
  /** a unidade de cima pedida: nas novas, sempre; nas que já existem, só quando a linha muda o caminho mínimo */
  mae: Alvo | null;
  /** o mês (aaaa-mm-01) da unidade nova */
  desde: string | null;
  ate: string | null;
  /** o endereço próprio pedido: null = vazio (vale o da unidade de cima) */
  endereco: EnderecoDaUnidade | null;
  mudancas: string[];
  acoes: AcaoDaLinhaDaEstrutura[];
  /** os campos que a tela mudaria na unidade que já existe */
  campos: { sigla?: string; nome?: string; tipo?: string };
  mudaEndereco: boolean;
};

const para = (a: string, b: string) => `${a || '(vazio)'} → ${b || '(vazio)'}`;
const lista = (nomes: string[]) => nomes.join(', ');
const textoDoEndereco = (e: Endereco) => (vazioDoEndereco(e) ? '' : [[e.logradouro, e.numero, e.complemento].filter(Boolean).join(', '), e.bairro, [e.cidade, e.uf].filter(Boolean).join(' / '), e.cep].filter(Boolean).join(' — '));

/**
 * As unidades em vigor da árvore de quem carrega (as que ele alcança pelo nível de cadastro, a de cima e as de baixo) com o que a carga compara, cada uma com o caminho mínimo. O caminho mínimo de cada uma é o de toda a
 * corporação (ele só vale se for único nela), mas a planilha só enxerga a árvore da pessoa: a sigla repetida em outra árvore não muda o que a linha é (a que está na planilha baixada), e a que só existe em outra árvore
 * não vira "mover" a unidade dos outros.
 */
async function lerExistentes(c: Consulta, hoje: string, usuarioId: string): Promise<Existente[]> {
  const { rows } = await c.query<{
    id: string; sigla: string; nome: string; tipo_codigo: string; tipo_nome: string; mae_id: string | null; desde: string; ate: string | null;
    cep: string | null; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null;
  }>(
    `select u.id, u.sigla, u.nome, u.tipo as tipo_codigo, t.nome as tipo_nome, u.mae_id, to_char(u.desde, 'YYYY-MM-DD') as desde, to_char(u.ate, 'YYYY-MM-DD') as ate,
            u.cep, u.logradouro, u.numero, u.complemento, u.bairro, u.cidade, u.uf
       from unidade u join tipo_unidade t on t.codigo = u.tipo where u.ate is null or u.ate >= $1::date`,
    [hoje],
  );
  const caminhos = await caminhoMinimoDas(c, rows.map((r) => r.id), hoje);
  const doEscopo = new Set(
    (
      await c.query<{ id: string }>(
        `select u.id from unidade u
          where exists (select 1 from papel_usuario pu join unidade a on a.id = pu.unidade_id
                         where pu.usuario_id = $1 and pu.desde <= $2::date and (pu.ate is null or pu.ate >= $2::date) and pu.papel = any($3) and a.caminho @> u.caminho)`,
        [usuarioId, hoje, CADASTRO],
      )
    ).rows.map((r) => r.id),
  );
  return rows.filter((r) => doEscopo.has(r.id)).map((r) => ({
    id: r.id, sigla: r.sigla, nome: r.nome, tipoCodigo: r.tipo_codigo, tipoNome: r.tipo_nome, maeId: r.mae_id, desde: r.desde, ate: r.ate, caminhoMinimo: caminhos.get(r.id) ?? r.sigla,
    endereco: { cep: r.cep ?? '', logradouro: r.logradouro ?? '', numero: r.numero ?? '', complemento: r.complemento ?? '', bairro: r.bairro ?? '', cidade: r.cidade ?? '', uf: r.uf ?? '' },
  }));
}

const chaveDoCaminho = (texto: string) => separarCaminho(texto).map(normalizarSigla).join(' / ');
const soDigitos = (s: string) => s.replace(/\D/g, '');

/** O erro que vale para a planilha inteira (aba ou coluna que falta): a rota o devolve como 400. */
export class PlanilhaInvalida extends Error {}

/** As linhas da aba ESTRUTURA, como texto, com o número da linha da planilha. Falta de aba ou de coluna obrigatória: `PlanilhaInvalida`. */
export function lerLinhas(abas: Record<string, Aba>): Lida[] {
  const nome = Object.keys(abas).find((n) => normalizar(n.trim()) === normalizar(ABA_DA_ESTRUTURA));
  const aba = nome ? abas[nome] : undefined;
  if (!aba) throw new PlanilhaInvalida(`A planilha não tem a aba "${ABA_DA_ESTRUTURA}". Baixe a planilha ou o modelo na tela da Estrutura e use a aba dele.`);
  const indice = Object.fromEntries(COLUNAS_DA_ESTRUTURA.map((c) => [c.rotulo, coluna(aba, c.rotulo)]));
  for (const c of COLUNAS_DA_ESTRUTURA) {
    if (c.obrigatoria && indice[c.rotulo]! < 0) throw new PlanilhaInvalida(`A planilha não tem a coluna "${c.rotulo}". Baixe a planilha ou o modelo na tela da Estrutura e não mude o cabeçalho.`);
  }
  return aba.linhas.map((l) => {
    const texto = (rotulo: string) => (indice[rotulo]! >= 0 ? (l.celulas[indice[rotulo]!] ?? '').trim() : '');
    return {
      linha: l.linha, sigla: texto('SIGLA'), nome: texto('NOME'), tipo: texto('TIPO'), caminho: texto('CAMINHO MÍNIMO'), desde: texto('DESDE'), ate: texto('ATÉ'),
      endereco: { cep: texto('CEP'), logradouro: texto('LOGRADOURO'), numero: texto('NÚMERO'), complemento: texto('COMPLEMENTO'), bairro: texto('BAIRRO'), cidade: texto('CIDADE'), uf: texto('UF') },
    };
  });
}

/**
 * O que cada linha pede, sem gravar: quem é a unidade da linha (a que já existe ou uma nova), o tipo, a unidade de cima, as datas, o endereço e o que muda. Os erros que só a gravação acha (poder, sigla repetida entre irmãs,
 * extinguir com gente ainda lá) vêm da aplicação, pelas mesmas operações da tela.
 */
export async function planejar(c: Consulta, linhas: Lida[], hoje: string, usuarioId: string): Promise<Planejada[]> {
  const existentes = await lerExistentes(c, hoje, usuarioId);
  const tipos = new Map((await c.query<{ codigo: string; nome: string }>('select codigo, nome from tipo_unidade order by ordem, nome')).rows.map((t) => [normalizar(t.nome), t] as const));
  const nomesDosTipos = [...tipos.values()].map((t) => t.nome);
  const porCaminho = new Map(existentes.map((u) => [chaveDoCaminho(u.caminhoMinimo), u] as const));
  const reclamadas = new Set<string>();
  const planejadas: Planejada[] = linhas.map((lida) => ({ lida, erro: null, existente: null, tipoCodigo: null, mae: null, desde: null, ate: null, endereco: null, mudancas: [], acoes: [], campos: {}, mudaEndereco: false }));
  const marcar = (p: Planejada, erro: string) => { p.erro ??= erro; };

  // 1. a linha de uma unidade que já existe: o caminho mínimo igual ao do sistema
  for (const p of planejadas) {
    const u = porCaminho.get(chaveDoCaminho(p.lida.caminho));
    if (!u || !p.lida.caminho) continue;
    if (normalizarSigla(p.lida.sigla) !== normalizarSigla(u.sigla)) continue;
    if (reclamadas.has(u.id)) { marcar(p, `A unidade ${u.sigla} aparece duas vezes na planilha.`); continue; }
    reclamadas.add(u.id);
    p.existente = u;
  }
  // 2. a de mesma sigla que nenhuma linha menciona por inteiro, quando é uma só: a linha muda o caminho mínimo dela (mover)
  for (const p of planejadas) {
    if (p.existente || p.erro || !p.lida.sigla) continue;
    const candidatas = existentes.filter((u) => normalizarSigla(u.sigla) === normalizarSigla(p.lida.sigla) && !reclamadas.has(u.id));
    if (candidatas.length === 1) {
      reclamadas.add(candidatas[0]!.id);
      p.existente = candidatas[0]!;
    }
  }
  // as linhas novas, pelo caminho que trazem: uma linha filha pode apontar uma delas como unidade de cima
  const novasPorCaminho = new Map<string, number>();
  planejadas.forEach((p, i) => {
    if (p.existente || p.erro || !p.lida.caminho) return;
    const chave = chaveDoCaminho(p.lida.caminho);
    if (novasPorCaminho.has(chave)) marcar(p, `A unidade ${p.lida.sigla} aparece duas vezes na planilha.`);
    else novasPorCaminho.set(chave, i);
  });

  /** A unidade de cima pelo texto: o caminho mínimo de uma que existe, o de uma linha nova da planilha, ou a única que o texto separa de todas as outras. */
  const acharMae = (texto: string): Alvo | string => {
    const chave = chaveDoCaminho(texto);
    const exata = porCaminho.get(chave);
    if (exata) return { de: 'existente', id: exata.id };
    const nova = novasPorCaminho.get(chave);
    if (nova !== undefined) return { de: 'nova', indice: nova };
    // o começo do caminho também aponta, se aponta uma só (entre as que existem e as novas da planilha)
    const parecidas = existentes.filter((u) => chaveDoCaminho(u.caminhoMinimo).startsWith(`${chave} / `));
    const novasParecidas = [...novasPorCaminho].filter(([k]) => k.startsWith(`${chave} / `));
    if (parecidas.length + novasParecidas.length === 1) return parecidas.length ? { de: 'existente', id: parecidas[0]!.id } : { de: 'nova', indice: novasParecidas[0]![1] };
    if (parecidas.length > 1) return `"${texto}" existe em mais de um lugar. Escreva o caminho que a separa das outras (${lista(parecidas.slice(0, 3).map((u) => `"${u.caminhoMinimo}"`))}).`;
    return `Não achei a unidade de cima "${texto}". Escreva a posição dela, como na planilha baixada.`;
  };

  for (const p of planejadas) {
    const l = p.lida;
    if (p.erro) continue;
    // o que toda linha precisa ter
    const faltam = ([['SIGLA', l.sigla], ['NOME', l.nome], ['TIPO', l.tipo], ['CAMINHO MÍNIMO', l.caminho]] as const).filter(([, v]) => v === '').map(([k]) => k);
    if (faltam.length) { marcar(p, `Falta preencher ${lista(faltam)}.`); continue; }
    const tipo = tipos.get(normalizar(l.tipo));
    if (!tipo) { marcar(p, `O tipo "${l.tipo}" não existe. Use um destes: ${lista(nomesDosTipos)}.`); continue; }
    p.tipoCodigo = tipo.codigo;
    // as datas
    const mesDaLinha = lerMes(l.desde);
    if (mesDaLinha === null) { marcar(p, 'DESDE: use o mês no formato mm/aaaa.'); continue; }
    const ateDaLinha = l.ate === '' ? '' : lerData(l.ate);
    if (ateDaLinha === null) { marcar(p, 'ATÉ: use o dia no formato dd/mm/aaaa.'); continue; }
    if (mesDaLinha && ateDaLinha && ateDaLinha < `${mesDaLinha}-01`) { marcar(p, 'O último dia (ATÉ) não pode ser antes do início (DESDE).'); continue; }
    p.ate = ateDaLinha || null;
    // o endereço: vazio, ou completo (cidade e UF obrigatórias, como na tela)
    if (!vazioDoEndereco(l.endereco)) {
      const lido = EnderecoDaUnidade.safeParse(Object.fromEntries(CAMPOS_DO_ENDERECO.map((k) => [k, l.endereco[k] === '' ? null : l.endereco[k]])));
      if (!lido.success) {
        const campo = String(lido.error.issues[0]!.path[0]);
        marcar(p, campo === 'cidade' || campo === 'uf' ? 'Endereço: com o endereço próprio, a cidade e a UF são obrigatórias.' : `Endereço: ${lido.error.issues[0]!.message}`);
        continue;
      }
      p.endereco = lido.data;
    }

    const u = p.existente;
    if (u) {
      // unidade que já existe: o que muda
      if (mesDaLinha && mesDaLinha !== u.desde.slice(0, 7)) { marcar(p, 'O início (DESDE) de uma unidade que já existe não muda pela planilha.'); continue; }
      if (l.sigla !== u.sigla) { p.campos.sigla = l.sigla; p.mudancas.push(`Sigla: ${para(u.sigla, l.sigla)}`); }
      if (l.nome !== u.nome) { p.campos.nome = l.nome; p.mudancas.push(`Nome: ${para(u.nome, l.nome)}`); }
      if (tipo.codigo !== u.tipoCodigo) { p.campos.tipo = tipo.codigo; p.mudancas.push(`Tipo: ${para(u.tipoNome, tipo.nome)}`); }
      if (Object.keys(p.campos).length) {
        // os mesmos limites da tela (sigla até 20 caracteres, nome até 80)
        const conferido = AlteracaoDeUnidade.safeParse(p.campos);
        if (!conferido.success) { marcar(p, conferido.error.issues[0]!.message); continue; }
        p.acoes.push('mudar');
      }
      const dele = u.endereco;
      const pedido = p.endereco;
      const igual = pedido
        ? CAMPOS_DO_ENDERECO.every((k) => (k === 'cep' ? soDigitos(pedido.cep ?? '') === soDigitos(dele.cep) : (pedido[k] ?? '') === dele[k]))
        : vazioDoEndereco(dele);
      if (!igual) {
        p.mudaEndereco = true;
        p.mudancas.push(pedido ? `Endereço: ${para(textoDoEndereco(dele), textoDoEndereco({ ...l.endereco }))}` : 'Endereço: tira o endereço próprio (passa a valer o da unidade de cima)');
        if (!p.acoes.includes('mudar')) p.acoes.push('mudar');
      }
      // onde fica: só se o caminho mínimo da linha não é o do sistema (a linha foi achada pela sigla)
      if (chaveDoCaminho(l.caminho) !== chaveDoCaminho(u.caminhoMinimo)) {
        const partes = separarCaminho(l.caminho);
        if (normalizarSigla(partes[0] ?? '') !== normalizarSigla(l.sigla)) { marcar(p, `A posição (coluna CAMINHO MÍNIMO) começa pela sigla da unidade (${l.sigla}), seguida da unidade de cima.`); continue; }
        if (partes.length < 2) { marcar(p, `Diga onde a unidade fica: ${l.sigla} / unidade de cima.`); continue; }
        const alvo = acharMae(partes.slice(1).join(' / '));
        if (typeof alvo === 'string') { marcar(p, alvo); continue; }
        if (alvo.de === 'existente' && alvo.id !== u.maeId) { p.mae = alvo; p.acoes.push('mover'); p.mudancas.push(`Posição: ${para(u.caminhoMinimo, l.caminho)}`); }
        if (alvo.de === 'nova') { p.mae = alvo; p.acoes.push('mover'); p.mudancas.push(`Posição: ${para(u.caminhoMinimo, l.caminho)}`); }
      }
      if (p.ate && p.ate !== u.ate) { p.acoes.push('extinguir'); p.mudancas.push(`Extinta no dia ${p.ate.split('-').reverse().join('/')}`); }
      else if (!p.ate && u.ate) { marcar(p, 'Tirar a data de extinção (ATÉ) de uma unidade não se faz pela planilha.'); continue; }
      continue;
    }
    // unidade nova
    const partes = separarCaminho(l.caminho);
    if (normalizarSigla(partes[0] ?? '') !== normalizarSigla(l.sigla)) { marcar(p, `A posição (coluna CAMINHO MÍNIMO) começa pela sigla da unidade (${l.sigla}), seguida da unidade de cima.`); continue; }
    if (partes.length < 2) { marcar(p, `Diga onde a unidade fica: ${l.sigla} / unidade de cima.`); continue; }
    const alvo = acharMae(partes.slice(1).join(' / '));
    if (typeof alvo === 'string') { marcar(p, alvo); continue; }
    if (alvo.de === 'nova' && planejadas[alvo.indice] === p) { marcar(p, 'A unidade não pode ficar abaixo de si mesma.'); continue; }
    p.mae = alvo;
    p.desde = `${mesDaLinha || hoje.slice(0, 7)}-01`;
    const nova = NovaUnidade.safeParse({ maeId: '00000000-0000-4000-8000-000000000000', tipo: tipo.codigo, sigla: l.sigla, nome: l.nome, desde: p.desde });
    if (!nova.success) { marcar(p, nova.error.issues[0]!.message); continue; }
    if (p.ate && p.ate < p.desde) { marcar(p, 'O último dia (ATÉ) não pode ser antes do início (DESDE).'); continue; }
    p.acoes.push('nova');
    p.mudancas.push(`Nova, debaixo de ${partes.slice(1).join(' / ')}`);
    if (p.ate) { p.acoes.push('extinguir'); p.mudancas.push(`Extinta no dia ${p.ate.split('-').reverse().join('/')}`); }
  }
  // uma linha nova que aponta uma unidade de cima que não pôde ser planejada herda o problema
  for (const p of planejadas) {
    if (p.erro || p.mae?.de !== 'nova') continue;
    const mae = planejadas[p.mae.indice]!;
    if (mae.erro) marcar(p, `A unidade de cima (linha ${mae.lida.linha}) tem erro.`);
  }
  // a ordem das novas: a de cima antes das de baixo (uma que aponta a outra, que aponta a primeira, é erro)
  for (const p of planejadas) {
    const visto = new Set<Planejada>();
    for (let q: Planejada | undefined = p; q?.mae?.de === 'nova'; q = planejadas[q.mae.indice]) {
      if (visto.has(q)) { marcar(p, 'As linhas apontam umas às outras como unidade de cima.'); break; }
      visto.add(q);
    }
  }
  return planejadas;
}

export class CargaDesfeita<T> extends Error {
  constructor(readonly valor: T) {
    super('carga desfeita');
  }
}

const textoDaFalha = (f: Falha) => f.corpo.erro;

/**
 * Aplica o plano pelas operações da tela, numa transação (a de quem chama: ela é desfeita na prévia e se o plano tem erro). A ordem: as novas, a de cima antes das de baixo; as mudanças, os movimentos e os endereços das que já
 * existem, na ordem da planilha; e, por último, as extinções, as de baixo antes das de cima. Cada linha roda num ponto de salvamento: a que falha volta atrás e vira o erro dela, e as outras seguem (a prévia mostra todos).
 */
export async function aplicar(tx: Consulta, usuarioId: string, hoje: string, planejadas: Planejada[]): Promise<{ linhas: LinhaDaPreviaDaEstrutura[]; gravadas: number }> {
  const linhas: LinhaDaPreviaDaEstrutura[] = planejadas.map((p) => ({
    linha: p.lida.linha, sigla: p.lida.sigla, caminhoMinimo: p.lida.caminho, acoes: [...p.acoes], mudancas: [...p.mudancas], efeito: null, avisos: [], erro: p.erro,
  }));
  const idsNovos = new Map<number, string>();
  const falhou = new Set<number>();
  let gravadas = 0;
  let sp = 0;
  /** Roda `fazer` num ponto de salvamento: se devolver uma recusa, volta atrás e guarda o erro da linha. */
  const linhaComSalvamento = async (i: number, fazer: () => Promise<Falha | string | null>) => {
    const nome = `carga_${++sp}`;
    await tx.query(`savepoint ${nome}`);
    const recusa = await fazer();
    if (recusa) {
      await tx.query(`rollback to savepoint ${nome}`);
      linhas[i]!.erro ??= typeof recusa === 'string' ? recusa : textoDaFalha(recusa);
      falhou.add(i);
    }
    await tx.query(`release savepoint ${nome}`);
  };
  const idDoAlvo = (alvo: Alvo): string | null => (alvo.de === 'existente' ? alvo.id : (idsNovos.get(alvo.indice) ?? null));

  // 1. as novas, a de cima antes das de baixo
  const profundidade = (p: Planejada): number => (p.mae?.de === 'nova' ? 1 + profundidade(planejadas[p.mae.indice]!) : 0);
  const novas = planejadas.map((p, i) => ({ p, i })).filter(({ p }) => !p.erro && p.acoes.includes('nova')).sort((a, b) => profundidade(a.p) - profundidade(b.p) || a.i - b.i);
  for (const { p, i } of novas) {
    await linhaComSalvamento(i, async () => {
      const maeId = idDoAlvo(p.mae!);
      if (!maeId) return `A unidade de cima (linha ${planejadas[(p.mae as { indice: number }).indice]!.lida.linha}) não foi criada.`;
      const criada = await criarUnidade(tx, usuarioId, hoje, { maeId, tipo: p.tipoCodigo!, sigla: p.lida.sigla, nome: p.lida.nome, desde: p.desde! });
      if (!criada.ok) return criada;
      idsNovos.set(i, criada.valor);
      gravadas++;
      if (p.endereco) {
        const un = (await unidadePorId(tx, criada.valor, hoje))!;
        const g = await gravarEnderecoDaUnidade(tx, usuarioId, hoje, un, p.endereco);
        if (!g.ok) return g;
      }
      return null;
    });
  }
  // 2. as que já existem: o nome, a sigla, o tipo e o lugar de uma vez (como a tela faz), e o endereço
  for (const [i, p] of planejadas.entries()) {
    const u = p.existente;
    if (!u || p.erro || !(p.acoes.includes('mudar') || p.acoes.includes('mover'))) continue;
    await linhaComSalvamento(i, async () => {
      const atual = await unidadePorId(tx, u.id, hoje);
      if (!atual) return 'A unidade não foi achada.';
      const d: { sigla?: string; nome?: string; tipo?: string; maeId?: string } = { ...p.campos };
      if (p.acoes.includes('mover')) {
        const maeId = idDoAlvo(p.mae!);
        if (!maeId) return `A unidade de cima (linha ${planejadas[(p.mae as { indice: number }).indice]!.lida.linha}) não foi criada.`;
        const destino = await unidadePorId(tx, maeId, hoje);
        if (!destino) return 'A unidade de cima não foi achada.';
        d.maeId = maeId;
        // o efeito é o de antes de mover, e só se mostra a quem a tela deixaria ver (a rota do efeito confere o movimento antes): quem não tem poder recebe o erro, sem o efeito
        const portao = await conferirMovimento(tx, usuarioId, atual, maeId, hoje);
        if (!portao.ok) return portao;
        const efeito: EfeitoDeMover = await efeitoDeMover(tx, atual, destino, hoje);
        linhas[i]!.efeito = efeito;
      }
      if (Object.keys(d).length) {
        const feito = await alterarUnidade(tx, usuarioId, hoje, atual, d);
        if (!feito.ok) return feito;
        gravadas++;
      }
      if (p.mudaEndereco) {
        const g = await gravarEnderecoDaUnidade(tx, usuarioId, hoje, atual, p.endereco);
        if (!g.ok) return g;
        if (!Object.keys(d).length) gravadas++;
      }
      return null;
    });
  }
  // 3. as extinções, as de baixo antes das de cima: a que extingue a de cima só pode depois que as de baixo (extintas na mesma planilha) saírem
  const profundidadeNoBanco = new Map((await tx.query<{ id: string; n: number }>('select id, nlevel(caminho)::int as n from unidade')).rows.map((r) => [r.id, r.n] as const));
  const idDaLinha = (p: Planejada, i: number) => p.existente?.id ?? idsNovos.get(i) ?? '';
  const extinguir = planejadas
    .map((p, i) => ({ p, i }))
    .filter(({ p, i }) => !p.erro && !falhou.has(i) && p.acoes.includes('extinguir'))
    .sort((a, b) => (profundidadeNoBanco.get(idDaLinha(b.p, b.i)) ?? 0) - (profundidadeNoBanco.get(idDaLinha(a.p, a.i)) ?? 0) || a.i - b.i);
  for (const { p, i } of extinguir) {
    await linhaComSalvamento(i, async () => {
      const id = p.existente?.id ?? idsNovos.get(i);
      const un = id ? await unidadePorId(tx, id, hoje) : undefined;
      if (!un) return 'A unidade não foi achada.';
      const feito = await extinguirUnidade(tx, usuarioId, hoje, un, p.ate!);
      if (!feito.ok) {
        // o que a tela diria ("Antes de extinguir, mova a unidade de baixo e os 2 militares lotados.") é o aviso da linha
        linhas[i]!.avisos.push(textoDaFalha(feito));
        return feito;
      }
      if (p.acoes.includes('nova') === false) gravadas++;
      return null;
    });
  }
  return { linhas, gravadas };
}

/** A prévia a partir das linhas já aplicadas (ou recusadas): o resumo e se pode gravar. */
export function resumir(linhas: LinhaDaPreviaDaEstrutura[]): PreviaDaEstrutura {
  const comErro = linhas.filter((l) => l.erro).length;
  const tem = (l: LinhaDaPreviaDaEstrutura, a: AcaoDaLinhaDaEstrutura) => !l.erro && l.acoes.includes(a);
  return {
    linhas,
    resumo: {
      novas: linhas.filter((l) => tem(l, 'nova')).length,
      iguais: linhas.filter((l) => !l.erro && l.acoes.length === 0).length,
      mudadas: linhas.filter((l) => tem(l, 'mudar')).length,
      movidas: linhas.filter((l) => tem(l, 'mover')).length,
      extintas: linhas.filter((l) => tem(l, 'extinguir')).length,
      comErro,
    },
    podeGravar: comErro === 0,
  };
}

