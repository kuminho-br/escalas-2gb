// A leitura do medidor de tráfego (6.214): as rotas que mais leram do banco, por dia ou na semana. Só o administrador. É do real: o Laboratório não tem o medidor (`noReal`).
import { Data, PERIODOS_DO_TRAFEGO, type DiaDoTrafego, type NumerosDoTrafego, type RotaDoTrafego, type TrafegoDoBanco } from 'contratos';
import { Hono } from 'hono';
import { exigirAdministradorRaiz, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import type { Banco } from '../banco/banco.ts';
import { hojeRecife, somarDias } from '../datas.ts';

const SO_ADMIN = 'Só o administrador do sistema vê o tráfego do banco.';
const PERIODO_INVALIDO = 'Período inválido: use 1 (o dia) ou 7 (a semana).';
const DIA_INVALIDO = 'Dia inválido: use o formato aaaa-mm-dd.';

type Soma = { chamadas: number; consultas: number; linhas: number; bytes_lidos: number; bytes_enviados: number };
const SOMAS = `sum(chamadas)::float8 as chamadas, sum(consultas)::float8 as consultas, sum(linhas)::float8 as linhas, sum(bytes_lidos)::float8 as bytes_lidos, sum(bytes_enviados)::float8 as bytes_enviados`;

const numeros = (s: Soma): NumerosDoTrafego => ({ chamadas: s.chamadas, consultas: s.consultas, linhas: s.linhas, bytesLidos: s.bytes_lidos, bytesEnviados: s.bytes_enviados });

export function rotasTrafego(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/administracao/trafego', exigirSessao(dep.banco, dep.auth));

  r.get('/administracao/trafego', async (c) => {
    const negado = await exigirAdministradorRaiz(c, SO_ADMIN);
    if (negado) return negado;
    const pedido = c.req.query('dias') ?? '1';
    const dias = PERIODOS_DO_TRAFEGO.find((p) => String(p) === pedido);
    if (!dias) return c.json({ erro: PERIODO_INVALIDO }, 400);
    const hoje = hojeRecife(dep.agora?.());
    const ate = c.req.query('ate') ?? hoje;
    if (!Data.safeParse(ate).success) return c.json({ erro: DIA_INVALIDO }, 400);
    const desde = somarDias(ate, -(dias - 1));
    const banco = dep.banco;

    const rotas = (
      await banco.query<Soma & { rota: string; metodo: string }>(
        `select rota, metodo, ${SOMAS} from trafego_por_rota where dia between $1::date and $2::date group by rota, metodo order by sum(bytes_lidos) desc, sum(chamadas) desc, rota, metodo`,
        [desde, ate],
      )
    ).rows.map((x): RotaDoTrafego => ({ rota: x.rota, metodo: x.metodo, ...numeros(x) }));
    const total = numeros(rotas.reduce<Soma>((t, x) => ({ chamadas: t.chamadas + x.chamadas, consultas: t.consultas + x.consultas, linhas: t.linhas + x.linhas, bytes_lidos: t.bytes_lidos + x.bytesLidos, bytes_enviados: t.bytes_enviados + x.bytesEnviados }), { chamadas: 0, consultas: 0, linhas: 0, bytes_lidos: 0, bytes_enviados: 0 }));

    // a semana que termina em `ate`, um item por dia (zeros nos dias sem pedido)
    const doBanco = new Map(
      (await banco.query<Soma & { dia: string }>(`select dia::text as dia, ${SOMAS} from trafego_por_rota where dia between $1::date and $2::date group by dia`, [somarDias(ate, -6), ate])).rows.map((x) => [x.dia, x]),
    );
    const semana: DiaDoTrafego[] = [];
    for (let n = -6; n <= 0; n++) {
      const dia = somarDias(ate, n);
      const x = doBanco.get(dia);
      semana.push({ dia, ...(x ? numeros(x) : { chamadas: 0, consultas: 0, linhas: 0, bytesLidos: 0, bytesEnviados: 0 }) });
    }
    const resposta: TrafegoDoBanco = { dias, desde, ate, total, rotas, semana };
    return c.json(resposta);
  });

  return r;
}
