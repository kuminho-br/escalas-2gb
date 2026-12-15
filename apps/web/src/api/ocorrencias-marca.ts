// A releitura barata das Ocorrências (6.216): a consulta devolve a marca que recebeu da API; se nada mudou, a API responde só `semMudanca` e a tela segue com o dado que já tem (o mesmo objeto, sem redesenhar).
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { SemMudanca } from 'contratos';
import { pedir } from './cliente';

/**
 * Lê o dia com a marca do dado guardado sob a mesma chave. `caminho` monta o endereço com (ou sem) a marca. Sem dado guardado, ou sem marca nele, não manda marca. Se a resposta for `semMudanca`
 * e ainda houver dado guardado, devolve esse mesmo dado; se não houver (a tela abriu depois), pede de novo, agora sem a marca.
 */
export async function lerComMarca<T extends { marca?: string }>(client: QueryClient, chave: QueryKey, caminho: (marca: string | undefined) => string): Promise<T> {
  const resposta = await pedir<T | SemMudanca>('GET', caminho(client.getQueryData<T>(chave)?.marca));
  if ((resposta as SemMudanca).semMudanca !== true) return resposta as T;
  // lido de novo depois da resposta: uma gravação da própria tela pode ter trocado o dado no meio do caminho
  return client.getQueryData<T>(chave) ?? pedir<T>('GET', caminho(undefined));
}

/** O `?marca=` (ou o `&marca=`) no fim do endereço. */
export const comMarca = (caminho: string, marca: string | undefined): string => (marca ? `${caminho}${caminho.includes('?') ? '&' : '?'}marca=${encodeURIComponent(marca)}` : caminho);
