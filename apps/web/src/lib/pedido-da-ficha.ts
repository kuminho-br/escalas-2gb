import { NOME_DO_CAMPO, type CampoDoPedido, type MeuPedidoDaFicha, type MinhaFicha } from 'contratos';
import { cnhHabilitadas } from 'dominio';
import { mascararCep, mascararCpf } from '@/lib/militares';

const dois = (n: number) => String(n).padStart(2, '0');
/** "2026-12-06" -> "06/12". */
export const diaEMes = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** "2026-12-06" -> "06/12/2026". */
export const diaMesEAno = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export const nomeDoCampo = (campo: string) => NOME_DO_CAMPO[campo] ?? campo;

/** O valor que falta (ou que o pedido apaga) é "Sem registro"; o sexo que falta, "Sem informação". */
export const SEM_REGISTRO = 'Sem registro';

/** O valor de um campo está vazio (nada registrado, ou o pedido que apaga)? O endereço sem nenhuma parte e o sexo que não é M nem F também são vazios. */
export function estaVazio(campo: string, valor: unknown): boolean {
  if (valor === null || valor === undefined || valor === '') return true;
  if (campo === 'sexo') return valor !== 'M' && valor !== 'F';
  if (campo === 'endereco') return Object.values(valor as Record<string, unknown>).every((v) => !v);
  return false;
}

/** A CNH como a tela a escreve: as categorias da pessoa e, entre parênteses, o que elas habilitam pela hierarquia ("D (e C e B pela hierarquia)"). */
export function textoDaCnh(letras: string[]): string {
  if (!letras.length) return 'Nenhuma';
  const pela = cnhHabilitadas(letras).filter((c) => !letras.includes(c));
  return pela.length ? `${letras.join(', ')} (e ${pela.join(' e ')} pela hierarquia)` : letras.join(', ');
}

/** O valor de um campo do pedido como a tela o escreve. */
export function textoDoValor(campo: string, valor: unknown): string {
  if (estaVazio(campo, valor)) return campo === 'sexo' ? 'Sem informação' : SEM_REGISTRO;
  switch (campo) {
    case 'sexo':
      return valor === 'M' ? 'Masculino' : 'Feminino';
    case 'cpf':
      return mascararCpf(String(valor));
    case 'motorista':
    case 'voluntarioPjes':
      return valor === true ? 'Sim' : 'Não';
    case 'cnh':
      return Array.isArray(valor) ? textoDaCnh(valor as string[]) : String(valor);
    case 'nascimento': {
      const n = valor as { dia: number; mes: number; ano?: number | null };
      return `${dois(n.dia)}/${dois(n.mes)}${n.ano ? `/${n.ano}` : ''}`;
    }
    case 'endereco': {
      const e = valor as Record<string, string | null>;
      return [[e.logradouro, e.numero].filter(Boolean).join(', '), e.complemento, e.bairro, [e.cidade, e.uf].filter(Boolean).join(' / '), e.cep ? mascararCep(e.cep) : null].filter(Boolean).join(', ');
    }
    default:
      return String(valor);
  }
}

/** O valor que a ficha tem agora para o campo, no mesmo formato do valor pedido (para escrever os dois do mesmo jeito). */
export function valorDaFicha(f: MinhaFicha, campo: string): unknown {
  switch (campo) {
    case 'nomeCompleto': return f.nomeCompleto;
    case 'nomeGuerra': return f.nomeGuerra;
    case 'sexo': return f.sexo;
    case 'telefone': return f.telefone;
    case 'email': return f.email;
    case 'emailPessoal': return f.emailPessoal ?? null;
    case 'nascimento': return f.nascimento;
    case 'cpf': return f.cpf;
    case 'rgFuncional': return f.rgFuncional;
    case 'endereco': return f.endereco;
    case 'motorista': return f.motorista;
    case 'cnh': return f.cnh;
    case 'voluntarioPjes': return f.voluntarioPjes;
    default: return null;
  }
}

/** Os quatro estados de um campo do pedido para o militar: aguardando, em análise (alguém assumiu), aprovado e recusado. */
export type EstadoDoCampo = 'aguarda' | 'analise' | 'aprovado' | 'recusado';
export const estadoDoCampo = (c: CampoDoPedido): EstadoDoCampo => (c.situacao === 'pendente' ? (c.emAnalise ? 'analise' : 'aguarda') : c.situacao);
/** O campo ainda espera a decisão (aguardando ou em análise)? */
export const campoEspera = (c: CampoDoPedido) => c.situacao === 'pendente';
/** O campo decidido que ainda pede o "Ciente" do militar. */
export const campoPedeCiente = (c: CampoDoPedido) => c.situacao !== 'pendente' && c.cienteEm === null;

/** O campo `campo` como o pedido do militar o tem: o do pedido que espera; senão, o do último concluído. */
export function campoDoPedido(pedido: MeuPedidoDaFicha | undefined, campo: string): CampoDoPedido | null {
  return pedido?.aguardando?.campos.find((c) => c.campo === campo) ?? pedido?.ultimo?.campos.find((c) => c.campo === campo) ?? null;
}
