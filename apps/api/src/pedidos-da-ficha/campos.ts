// Os campos do pedido de atualização da ficha (6.116): como cada um é lido da ficha, conferido (as mesmas regras da edição da ficha, `EdicaoMilitar`) e comparado.
import { CAMPOS_DA_SECAO, EdicaoMilitar, MSG_CAMPO_NAO_PEDE, SECOES_DO_PEDIDO, type SecaoDoPedido } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { MSG_29_FEV } from '../cadastros/edicao-da-ficha.ts';

/** Um valor de campo, como vai e volta em JSON. */
export type Json = string | number | boolean | null | Json[] | { [chave: string]: Json };

export const secaoDoCampo = (campo: string): SecaoDoPedido | null => SECOES_DO_PEDIDO.find((s) => CAMPOS_DA_SECAO[s].includes(campo)) ?? null;

type Linha = {
  nome_completo: string | null; nome_guerra: string; sexo: 'M' | 'F' | null; telefone: string | null; email: string | null; email_pessoal: string | null;
  nascimento_dia: number | null; nascimento_mes: number | null; nascimento_ano: number | null; cpf: string | null; rg_funcional: string | null;
  cep: string | null; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null;
  motorista: boolean; cnh: string[]; voluntario_pjes: boolean; voluntario_pjes_processo: string | null;
};

/** O que a ficha tem agora de cada campo do pedido, no formato do pedido (o nascimento `{ dia, mes, ano }`, o endereço inteiro, a CNH em ordem). */
export async function valoresDaFicha(c: Consulta, militarId: string): Promise<Record<string, Json>> {
  const m = (await c.query<Linha>(
    `select nome_completo, nome_guerra, sexo, telefone, email, email_pessoal, nascimento_dia, nascimento_mes, nascimento_ano, cpf, rg_funcional,
            cep, logradouro, numero, complemento, bairro, cidade, uf, motorista, cnh, voluntario_pjes, voluntario_pjes_processo
       from militar where id = $1`,
    [militarId],
  )).rows[0];
  if (!m) return {};
  return {
    nomeCompleto: m.nome_completo,
    nomeGuerra: m.nome_guerra,
    sexo: m.sexo,
    telefone: m.telefone,
    email: m.email,
    emailPessoal: m.email_pessoal,
    nascimento: m.nascimento_dia !== null && m.nascimento_mes !== null ? { dia: m.nascimento_dia, mes: m.nascimento_mes, ano: m.nascimento_ano } : null,
    cpf: m.cpf,
    rgFuncional: m.rg_funcional,
    endereco: { cep: m.cep, logradouro: m.logradouro, numero: m.numero, complemento: m.complemento, bairro: m.bairro, cidade: m.cidade, uf: m.uf },
    motorista: m.motorista,
    cnh: [...m.cnh].sort(),
    voluntarioPjes: m.voluntario_pjes,
    // não é campo do pedido: é o processo que a ficha tem, para a fila preencher o campo de quem aprova o "sim" (6.272)
    voluntarioPjesProcesso: m.voluntario_pjes_processo,
  };
}

/** A comparação dos valores: o mesmo conteúdo é igual, em qualquer ordem das chaves. */
function estavel(v: Json): string {
  if (Array.isArray(v)) return `[${v.map(estavel).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${estavel(v[k]!)}`).join(',')}}`;
  return JSON.stringify(v);
}
export const iguais = (a: Json | undefined, b: Json | undefined): boolean => estavel(a ?? null) === estavel(b ?? null);

export type CampoConferido = { ok: true; valor: Json } | { ok: false; erro: string; campos: Record<string, string> };

/**
 * Confere o valor de um campo pedido pelas mesmas regras da edição da ficha (o contrato `EdicaoMilitar`) e o devolve normalizado, como a ficha o gravaria: o endereço inteiro (o que não veio fica como está),
 * o nascimento com o ano que a ficha já tem quando o pedido não traz, a CNH sem repetir e em ordem, o nome de guerra em maiúsculas. `atual` são os valores da ficha agora.
 */
export function conferirCampo(secao: SecaoDoPedido, campo: string, valor: Json, atual: Record<string, Json>): CampoConferido {
  if (!CAMPOS_DA_SECAO[secao].includes(campo)) return { ok: false, erro: MSG_CAMPO_NAO_PEDE, campos: { [campo]: MSG_CAMPO_NAO_PEDE } };
  const r = EdicaoMilitar.safeParse({ [campo]: valor });
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const p of r.error.issues) {
      const k = p.path.join('.') || campo;
      if (!(k in campos)) campos[k] = p.message;
    }
    return { ok: false, erro: 'Confira os campos destacados.', campos };
  }
  const dado = (r.data as Record<string, unknown>)[campo] as Json | undefined;
  if (dado === undefined) return { ok: false, erro: MSG_CAMPO_NAO_PEDE, campos: { [campo]: MSG_CAMPO_NAO_PEDE } };
  if (campo === 'nomeGuerra' && typeof dado === 'string') return { ok: true, valor: dado.toUpperCase() };
  if (campo === 'endereco' && dado && typeof dado === 'object' && !Array.isArray(dado)) {
    const atualDoEndereco = (atual.endereco ?? {}) as Record<string, Json>;
    const junto: Record<string, Json> = { ...atualDoEndereco };
    for (const [k, v] of Object.entries(dado)) if (v !== undefined) junto[k] = v as Json;
    return { ok: true, valor: junto };
  }
  if (campo === 'nascimento' && dado && typeof dado === 'object' && !Array.isArray(dado)) {
    const atualDoNascimento = (atual.nascimento ?? null) as { ano?: number | null } | null;
    const n = dado as { dia: number; mes: number; ano?: number | null };
    const ano = n.ano === undefined ? (atualDoNascimento?.ano ?? null) : n.ano;
    if (n.dia === 29 && n.mes === 2 && ano === null) return { ok: false, erro: MSG_29_FEV, campos: { nascimento: MSG_29_FEV } };
    return { ok: true, valor: { dia: n.dia, mes: n.mes, ano } };
  }
  return { ok: true, valor: dado };
}
