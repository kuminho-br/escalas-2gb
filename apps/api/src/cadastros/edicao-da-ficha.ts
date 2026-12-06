// A gravação da edição da ficha (o corpo do PATCH /militares/:id) numa peça só: a ficha completa grava por ela e, desde a 6.116, a aprovação de um campo do pedido de atualização
// também (o campo aprovado vale na hora, com a mesma regra e a mesma auditoria da edição do Pecúlio). O que vai dentro da transação de quem chama (`comUsuario`).
import type { Context } from 'hono';
import type { Comportamento, EdicaoMilitar } from 'contratos';
import type { AmbienteApi } from '../acesso.ts';
import type { Banco, Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { respostaDoErroDoBanco } from '../erros.ts';
import { mudarPeriodoAberto, periodoAberto } from './periodo-aberto.ts';
import { quadroParaOPosto } from './quadros.ts';

export const MSG_EMAIL_REPETIDO = 'Este e-mail já é de outro militar.';
export const MSG_EMAIL_PESSOAL_INSTITUCIONAL = 'Este é um e-mail institucional: use outro, pessoal.';
export const MSG_29_FEV = 'Informe o ano: 29/02 só existe em ano bissexto.';
export const MSG_EMAIL_COM_ACESSO = 'Desative o acesso antes de apagar o e-mail.';

/** Uma recusa de campo dentro da transação da ficha: vira 400 no campo, e a transação desfaz tudo. */
export class RecusaDeCampo extends Error {
  constructor(mensagem: string, readonly campo: string) {
    super(mensagem);
  }
}

/** As colunas de `militar` que a edição da ficha lê antes de gravar. */
type LinhaDaFicha = {
  posto_grad_id: string; nome_completo: string | null; nome_guerra: string; sexo: 'M' | 'F' | null; nascimento_dia: number | null; nascimento_mes: number | null; nascimento_ano: number | null;
  cpf: string | null; rg_funcional: string | null; cep: string | null; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; cidade: string | null;
  uf: string | null; telefone: string | null; email: string | null; email_pessoal: string | null; comportamento: Comportamento | null; comportamento_boletim: string | null;
  antiguidade: number | null; motorista: boolean; cnh: string[]; voluntario_pjes: boolean; funcao_militar_id: string | null; abono_permanencia: boolean; voluntario_pjes_processo: string | null;
};

/** Grava `d` na ficha de `id`, na transação `tx`: só o que veio (`undefined` mantém; `null` limpa). Lança `RecusaDeCampo` (400 no campo) ou o erro do banco (veja `respostaDoErroDaEdicao`). */
export async function aplicarEdicaoDaFicha(tx: Consulta, id: string, d: EdicaoMilitar): Promise<void> {
  // o estado atual é lido já dentro da transação, com a linha travada: duas edições ao mesmo tempo, em campos
  // diferentes, não se atropelam (a segunda parte do que a primeira gravou)
  const atual = (await tx.query<Pick<LinhaDaFicha, 'posto_grad_id' | 'nome_completo' | 'nome_guerra' | 'sexo' | 'nascimento_dia' | 'nascimento_mes' | 'nascimento_ano' | 'cpf' | 'rg_funcional' | 'cep' | 'logradouro' | 'numero' | 'complemento' | 'bairro' | 'cidade' | 'uf' | 'telefone' | 'email' | 'email_pessoal' | 'comportamento' | 'comportamento_boletim' | 'antiguidade' | 'motorista' | 'cnh' | 'voluntario_pjes' | 'funcao_militar_id' | 'abono_permanencia'> & { voluntario_pjes_processo: string | null }>(
    `select posto_grad_id, nome_completo, nome_guerra, sexo, nascimento_dia, nascimento_mes, nascimento_ano, cpf, rg_funcional, cep, logradouro, numero, complemento, bairro, cidade, uf,
            telefone, email, email_pessoal, comportamento, comportamento_boletim, antiguidade, motorista, cnh, voluntario_pjes, funcao_militar_id, abono_permanencia, voluntario_pjes_processo from militar where id = $1 for update`,
    [id],
  )).rows[0]!;
  // `undefined` mantém o que está gravado; `null` limpa
  const novo = <T,>(valor: T | undefined, gravado: T): T => (valor === undefined ? gravado : valor);
  const nascimentoDia = d.nascimento === undefined ? atual.nascimento_dia : (d.nascimento?.dia ?? null);
  const nascimentoMes = d.nascimento === undefined ? atual.nascimento_mes : (d.nascimento?.mes ?? null);
  // 29/02 sem ano (e sem um ano bissexto já gravado) não tem como ser conferido: o pedido é recusado e o que está gravado, inclusive o ano, fica como está
  if (d.nascimento && d.nascimento.dia === 29 && d.nascimento.mes === 2 && d.nascimento.ano == null) {
    const gravado = d.nascimento.ano === undefined ? atual.nascimento_ano : null;
    if (gravado === null || !((gravado % 4 === 0 && gravado % 100 !== 0) || gravado % 400 === 0)) throw new RecusaDeCampo(MSG_29_FEV, 'nascimento');
  }
  // sem o ano no pedido, o ano gravado continua (se a data ainda existe nele: 29/02 só em ano bissexto); `ano: null` limpa
  const anoMantido = atual.nascimento_ano !== null && !(d.nascimento?.dia === 29 && d.nascimento.mes === 2 && !((atual.nascimento_ano % 4 === 0 && atual.nascimento_ano % 100 !== 0) || atual.nascimento_ano % 400 === 0)) ? atual.nascimento_ano : null;
  const nascimentoAno = d.nascimento === undefined ? atual.nascimento_ano : d.nascimento === null ? null : d.nascimento.ano === undefined ? anoMantido : d.nascimento.ano;
  // o e-mail pessoal não pode ser o institucional de ninguém (nem o do próprio militar), sem diferenciar a caixa
  const emailPessoal = novo(d.emailPessoal, atual.email_pessoal);
  if (d.emailPessoal && (await tx.query('select 1 from militar where lower(email) = lower($1)', [d.emailPessoal])).rows.length) throw new RecusaDeCampo(MSG_EMAIL_PESSOAL_INSTITUCIONAL, 'emailPessoal');
  const endereco = d.endereco ?? {};
  // desmarcar o quadro de motoristas não apaga a CNH: ela só deixa de valer para a escala
  const motorista = d.motorista ?? atual.motorista;
  const cnh = d.cnh ?? atual.cnh;
  const postoGradId = d.postoGradId ?? atual.posto_grad_id;
  // o número do processo (6.115) e o "Conferido": mudar a caixa ou o processo desmarca o "Conferido", limpando quem e quando; gravar o mesmo valor não mexe
  const processo = d.voluntarioPjesProcesso === undefined ? atual.voluntario_pjes_processo : d.voluntarioPjesProcesso;
  const mudouOVoluntariado = (d.voluntarioPjes !== undefined && d.voluntarioPjes !== atual.voluntario_pjes) || processo !== atual.voluntario_pjes_processo;
  await tx.query(
    `update militar set posto_grad_id = $2, nome_guerra = $3, antiguidade = $4, motorista = $5, cnh = $6, voluntario_pjes = $7,
            nome_completo = $8, sexo = $9, nascimento_dia = $10, nascimento_mes = $11, nascimento_ano = $12, telefone = $13, email = $14, comportamento = $15, comportamento_boletim = $16,
            cpf = $17, cep = $18, logradouro = $19, numero = $20, complemento = $21, bairro = $22, cidade = $23, uf = $24,
            funcao_militar_id = $25, abono_permanencia = $26, email_pessoal = $27, rg_funcional = $28, voluntario_pjes_processo = $29,
            voluntario_pjes_conferido = case when $30::boolean then false else voluntario_pjes_conferido end,
            voluntario_pjes_conferido_por = case when $30::boolean then null else voluntario_pjes_conferido_por end,
            voluntario_pjes_conferido_em = case when $30::boolean then null else voluntario_pjes_conferido_em end
      where id = $1`,
    [
      id,
      postoGradId,
      d.nomeGuerra ?? atual.nome_guerra,
      d.antiguidade === undefined ? atual.antiguidade : d.antiguidade,
      motorista,
      cnh,
      d.voluntarioPjes ?? atual.voluntario_pjes,
      d.nomeCompleto ?? atual.nome_completo,
      novo(d.sexo, atual.sexo),
      nascimentoDia,
      nascimentoMes,
      nascimentoAno,
      novo(d.telefone, atual.telefone),
      novo(d.email, atual.email),
      novo(d.comportamento, atual.comportamento),
      novo(d.comportamentoBoletim, atual.comportamento_boletim),
      novo(d.cpf, atual.cpf),
      novo(endereco.cep, atual.cep),
      novo(endereco.logradouro, atual.logradouro),
      novo(endereco.numero, atual.numero),
      novo(endereco.complemento, atual.complemento),
      novo(endereco.bairro, atual.bairro),
      novo(endereco.cidade, atual.cidade),
      novo(endereco.uf, atual.uf),
      novo(d.funcaoMilitarId, atual.funcao_militar_id),
      d.abonoPermanencia ?? atual.abono_permanencia,
      emailPessoal,
      novo(d.rgFuncional, atual.rg_funcional),
      processo,
      mudouOVoluntariado,
    ],
  );
  // o quadro vale por período e acompanha o posto: trocar o MAJ do QOA por CEL leva o período aberto ao QOC (um período novo, a partir de hoje)
  if (d.postoGradId !== undefined && d.postoGradId !== atual.posto_grad_id) {
    const aberto = await periodoAberto(tx, id);
    if (aberto) {
      const quadro = await quadroParaOPosto(tx, postoGradId, undefined, aberto.quadro_id);
      if (!('erro' in quadro)) await mudarPeriodoAberto(tx, id, hojeRecife(), { quadroId: quadro.quadroId });
    }
  }
}

/** A resposta de um erro da gravação da ficha: a recusa de campo (400) e as chaves únicas e regras do banco (409 no campo); o resto cai na resposta padrão. */
export async function respostaDaEdicaoRecusada(c: Context<AmbienteApi>, banco: Banco, e: unknown, id: string, d: EdicaoMilitar, msgDoBanco: Record<string, string>): Promise<Response> {
  if (e instanceof RecusaDeCampo) return c.json({ erro: e.message, campos: { [e.campo]: e.message } }, 400);
  // o e-mail é único sem distinção de maiúsculas (índice militar_email_unico): o 409 vai no campo
  const doBanco = e as { code?: string; message?: string; constraint?: string } | null;
  // quem tem acesso ativo entra pelo e-mail da ficha (gatilho militar_email_para_usuario): apagá-lo pede desativar o acesso antes
  if (doBanco?.code === 'P0001' && /email_obrigatorio_com_acesso/.test(doBanco.message ?? '')) {
    return c.json({ erro: MSG_EMAIL_COM_ACESSO, campos: { email: MSG_EMAIL_COM_ACESSO } }, 409);
  }
  if (doBanco?.code === '23505' && /militar_cpf_unico/.test(`${doBanco.constraint ?? ''} ${doBanco.message ?? ''}`) && d.cpf) {
    const dono = (await banco.query<{ nome_guerra: string }>('select nome_guerra from militar where cpf = $1 and id <> $2', [d.cpf, id])).rows[0];
    const msg = `Este CPF já é de ${dono?.nome_guerra ?? 'outro militar'}.`;
    return c.json({ erro: msg, campos: { cpf: msg } }, 409);
  }
  if (doBanco?.code === '23505' && /militar_rg_funcional_unico/.test(`${doBanco.constraint ?? ''} ${doBanco.message ?? ''}`) && d.rgFuncional) {
    const dono = (await banco.query<{ nome_guerra: string }>('select nome_guerra from militar where rg_funcional = $1 and id <> $2', [d.rgFuncional, id])).rows[0];
    const msg = `Este RG funcional já é de ${dono?.nome_guerra ?? 'outro militar'}.`;
    return c.json({ erro: msg, campos: { rgFuncional: msg } }, 409);
  }
  if (doBanco?.code === '23505' && /militar_email_unico|usuario_email/.test(`${doBanco.constraint ?? ''} ${doBanco.message ?? ''}`)) {
    return c.json({ erro: MSG_EMAIL_REPETIDO, campos: { email: MSG_EMAIL_REPETIDO } }, 409);
  }
  return respostaDoErroDoBanco(c, e, msgDoBanco);
}
