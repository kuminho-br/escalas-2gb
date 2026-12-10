// O comandante da unidade, que assina o documento em PDF (6.161). O nome e o posto ainda não têm lugar no cadastro da unidade: a estrutura espera a decisão da DOMÍNIO e do usuário (Task 5).
// Até lá, sempre null, e a folha sai com a linha da assinatura e "Comandante da {sigla}", sem o nome.
import type { Consulta } from '../banco/banco.ts';

export async function comandanteDaUnidade(_c: Consulta, _unidadeId: string): Promise<{ nome: string; posto: string } | null> {
  return null;
}
