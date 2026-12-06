import { NOME_DO_CAMPO } from 'contratos';
import { mascararCep, mascararCpf } from '@/lib/militares';

const dois = (n: number) => String(n).padStart(2, '0');
/** "2026-12-06" -> "06/12". */
export const diaEMes = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export const nomeDoCampo = (campo: string) => NOME_DO_CAMPO[campo] ?? campo;

/** O valor de um campo do pedido como a tela o escreve (o que falta, ou o que o pedido apaga, é "—"). */
export function textoDoValor(campo: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  switch (campo) {
    case 'sexo':
      return valor === 'M' ? 'Masculino' : valor === 'F' ? 'Feminino' : '—';
    case 'cpf':
      return mascararCpf(String(valor));
    case 'motorista':
      return valor === true ? 'Sim' : 'Não';
    case 'cnh':
      return Array.isArray(valor) && valor.length ? valor.join(', ') : 'Nenhuma';
    case 'nascimento': {
      const n = valor as { dia: number; mes: number; ano?: number | null };
      return `${dois(n.dia)}/${dois(n.mes)}${n.ano ? `/${n.ano}` : ''}`;
    }
    case 'endereco': {
      const e = valor as Record<string, string | null>;
      const partes = [[e.logradouro, e.numero].filter(Boolean).join(', '), e.complemento, e.bairro, [e.cidade, e.uf].filter(Boolean).join(' / '), e.cep ? mascararCep(e.cep) : null].filter(Boolean);
      return partes.length ? partes.join(' · ') : '—';
    }
    default:
      return String(valor);
  }
}
