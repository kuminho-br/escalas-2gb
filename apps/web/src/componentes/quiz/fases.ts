import type { EstadoDoQuiz } from 'contratos';

/** Em que ponto está a sala, na frase de quem conduz. */
export function tituloDaFase(e: Pick<EstadoDoQuiz, 'estado' | 'numero' | 'total'>): string {
  switch (e.estado) {
    case 'sala_aberta':
      return 'Na sala, esperando';
    case 'pergunta_no_ar':
      return `Pergunta ${e.numero} de ${e.total} no ar`;
    case 'respostas':
      return `Respostas da pergunta ${e.numero}`;
    case 'placar':
      return `Placar depois da pergunta ${e.numero}`;
    case 'podio':
      return 'Pódio';
    case 'encerrada':
      return 'Encerrado';
  }
}
