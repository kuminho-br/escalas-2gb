// O medidor de tráfego do banco (6.214): depois de cada resposta, grava no contador do dia (de Recife) quantas chamadas, consultas, linhas e bytes a rota leu do banco e mandou ao navegador.
// A rota é o PADRÃO do Hono (`/api/militares/:id`), nunca o caminho com ids; nenhuma coluna guarda usuário, militar ou parâmetro. Medir nunca derruba nem atrasa o pedido: a gravação vem depois da
// resposta (`waitUntil` na Vercel) e o erro dela é engolido, com um aviso. A gravação em si não entra na conta.
import type { MiddlewareHandler } from 'hono';
import { routePath } from 'hono/route';
import { aposResponder } from '../acesso-por-email/enviar-email.ts';
import { hojeRecife } from '../datas.ts';
import type { Banco } from './banco.ts';
import { foraDoPedido, noPedido, type Medida } from './medidor.ts';

/** A rota do próprio medidor: a leitura do administrador não conta. */
export const ROTA_DA_LEITURA = '/api/administracao/trafego';

const SEM_ROTA = '(sem rota)';
const TABELA_AUSENTE = '42P01';
/** Sem a tabela (migração ainda não aplicada), a gravação espera este tempo antes de tentar de novo: nada de um aviso por pedido. */
const ESPERA_SEM_TABELA_MS = 60_000;

const pendentes = new Set<Promise<void>>();

/** Espera as gravações em curso (os testes; na Vercel, quem espera é o `waitUntil`). */
export async function esperarGravacoes(): Promise<void> {
  while (pendentes.size) await Promise.allSettled([...pendentes]);
}

function rotaCasada(c: Parameters<MiddlewareHandler>[0]): string {
  try {
    // depois do next(), o índice da rota é o do último handler que RODOU (o que respondeu); o -1 pegaria o último que casa com o endereço, mesmo um curinga registrado depois
    const r = routePath(c);
    return r ? r.slice(0, 200) : SEM_ROTA;
  } catch {
    return SEM_ROTA;
  }
}

const SQL_GRAVAR = `insert into trafego_por_rota (dia, rota, metodo, chamadas, consultas, linhas, bytes_lidos, bytes_enviados)
  values ($1::date, $2, $3, 1, $4, $5, $6, $7)
  on conflict (dia, rota, metodo) do update set
    chamadas = trafego_por_rota.chamadas + 1,
    consultas = trafego_por_rota.consultas + excluded.consultas,
    linhas = trafego_por_rota.linhas + excluded.linhas,
    bytes_lidos = trafego_por_rota.bytes_lidos + excluded.bytes_lidos,
    bytes_enviados = trafego_por_rota.bytes_enviados + excluded.bytes_enviados`;

/** O middleware: mede o pedido e grava depois da resposta. */
export function medidorDeTrafego(banco: Banco, opcoes: { agora?: () => Date } = {}): MiddlewareHandler {
  let semTabelaAte = 0;

  async function gravar(dados: { dia: string; rota: string; metodo: string; medida: Medida; bytesEnviados: number | null; copia: Response | null }): Promise<void> {
    try {
      if (Date.now() < semTabelaAte) {
        void dados.copia?.body?.cancel();
        return;
      }
      let enviados = dados.bytesEnviados;
      if (enviados === null) enviados = dados.copia ? (await dados.copia.arrayBuffer()).byteLength : 0;
      const m = dados.medida;
      await foraDoPedido(() => banco.query(SQL_GRAVAR, [dados.dia, dados.rota, dados.metodo, m.consultas, m.linhas, m.bytesLidos, enviados]));
    } catch (e) {
      void dados.copia?.body?.cancel().catch(() => {});
      if ((e as { code?: string } | null)?.code === TABELA_AUSENTE) {
        semTabelaAte = Date.now() + ESPERA_SEM_TABELA_MS;
        console.warn('Medidor de tráfego: a tabela trafego_por_rota ainda não existe (migração pendente).');
        return;
      }
      console.warn('Medidor de tráfego: não deu para gravar a medição.', e instanceof Error ? e.message : 'erro');
    }
  }

  return async (c, next) => {
    const { medida } = await noPedido(async () => {
      await next();
    });
    try {
      const rota = rotaCasada(c);
      if (rota === ROTA_DA_LEITURA && c.req.method === 'GET') return;
      const res = c.res;
      const comprimento = res.headers.get('content-length');
      const sabe = comprimento !== null && /^\d+$/.test(comprimento);
      // sem o comprimento no cabeçalho, o corpo se lê DEPOIS da resposta, de uma cópia (o fluxo de eventos e a resposta vazia não se leem)
      const lerCopia = !sabe && res.body !== null && !(res.headers.get('content-type') ?? '').includes('text/event-stream');
      const tarefa = gravar({
        dia: hojeRecife(opcoes.agora?.()),
        rota,
        metodo: c.req.method,
        medida,
        bytesEnviados: sabe ? Number(comprimento) : lerCopia ? null : 0,
        copia: lerCopia ? res.clone() : null,
      });
      pendentes.add(tarefa);
      void tarefa.finally(() => pendentes.delete(tarefa));
      aposResponder(tarefa);
    } catch (e) {
      console.warn('Medidor de tráfego: a medição falhou.', e instanceof Error ? e.message : 'erro');
    }
  };
}
