// Configurações › Módulos (6.244.1): o administrador marca cada módulo como publicado ou em desenvolvimento e libera matrículas a ver o que está em desenvolvimento. Só do real; as quatro rotas são só do administrador.
// Nada aqui apaga o que o módulo gravou: a situação só decide quem vê.
import { ID_DOS_MODULOS, LiberarMatricula, MSG_LABORATORIO_SEMPRE_EM_DESENVOLVIMENTO, MudarSituacao, type IdDoModuloComSituacao, type MatriculaLiberada, type ModuloNaConfiguracao } from 'contratos';
import { Hono, type MiddlewareHandler } from 'hono';
import { exigirAdministradorRaiz, exigirSessao, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco } from '../banco/banco.ts';
import { lerCorpo } from '../erros.ts';
import { limparCacheDasSituacoes } from './guarda.ts';
import { situacoesDosModulos } from './situacao.ts';

const MSG_SO_O_ADMINISTRADOR = 'Só o administrador do sistema vê e altera os módulos.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ehModulo = (m: string): m is IdDoModuloComSituacao => (ID_DOS_MODULOS as readonly string[]).includes(m);

export function rotasModulos(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  r.use('/modulos', exigirSessao(dep.banco, dep.auth));
  r.use('/modulos/*', exigirSessao(dep.banco, dep.auth));
  const soOAdministrador: MiddlewareHandler<AmbienteApi> = async (c, next) => {
    const negado = await exigirAdministradorRaiz(c, MSG_SO_O_ADMINISTRADOR);
    if (negado) return negado;
    await next();
  };
  r.use('/modulos', soOAdministrador);
  r.use('/modulos/*', soOAdministrador);

  r.get('/modulos', async (c) => {
    const situacoes = await situacoesDosModulos(dep.banco);
    const { rows } = await dep.banco.query<{ modulo: IdDoModuloComSituacao; militar_id: string; posto: string; nome_guerra: string; matricula: string }>(
      `select l.modulo, m.id as militar_id, p.sigla as posto, m.nome_guerra, m.matricula
         from modulo_liberado l join militar m on m.id = l.militar_id join posto_grad p on p.id = m.posto_grad_id
        order by p.ordem, m.nome_guerra, m.matricula`,
    );
    const lista: ModuloNaConfiguracao[] = ID_DOS_MODULOS.map((modulo) => ({
      modulo,
      situacao: situacoes[modulo],
      liberados: rows.filter((l) => l.modulo === modulo).map((l) => ({ militarId: l.militar_id, posto: l.posto, nomeGuerra: l.nome_guerra, matricula: l.matricula })),
    }));
    return c.json(lista);
  });

  r.put('/modulos/:modulo/situacao', async (c) => {
    const modulo = c.req.param('modulo');
    if (!ehModulo(modulo)) return c.json({ erro: 'Módulo não encontrado.' }, 404);
    const corpo = await lerCorpo(c, MudarSituacao);
    if (!corpo.ok) return corpo.resposta;
    if (modulo === 'laboratorio' && corpo.dados.situacao === 'publicado') return c.json({ erro: MSG_LABORATORIO_SEMPRE_EM_DESENVOLVIMENTO }, 400);
    const usuarioId = c.get('usuarioId');
    await comUsuario(dep.banco, usuarioId, (tx) =>
      tx.query(
        `insert into modulo_situacao (modulo, situacao, mudado_por) values ($1, $2, $3)
         on conflict (modulo) do update set situacao = excluded.situacao, mudado_por = excluded.mudado_por, mudado_em = now()`,
        [modulo, corpo.dados.situacao, usuarioId],
      ),
    );
    // o guarda das rotas do módulo guarda a situação no processo: a mudança vale já
    limparCacheDasSituacoes();
    return c.body(null, 204);
  });

  r.post('/modulos/:modulo/liberados', async (c) => {
    const modulo = c.req.param('modulo');
    if (!ehModulo(modulo)) return c.json({ erro: 'Módulo não encontrado.' }, 404);
    const corpo = await lerCorpo(c, LiberarMatricula);
    if (!corpo.ok) return corpo.resposta;
    const usuarioId = c.get('usuarioId');
    const militar = (await dep.banco.query<{ id: string; posto: string; nome_guerra: string; matricula: string; conta_ativa: boolean }>(
      'select m.id, p.sigla as posto, m.nome_guerra, m.matricula, exists (select 1 from usuario u where u.militar_id = m.id and u.ativo) as conta_ativa from militar m join posto_grad p on p.id = m.posto_grad_id where m.matricula = $1',
      [corpo.dados.matricula],
    )).rows[0];
    if (!militar) return c.json({ erro: 'Militar não encontrado.' }, 404);
    const gravou = await comUsuario(dep.banco, usuarioId, async (tx) =>
      (await tx.query('insert into modulo_liberado (modulo, militar_id, liberado_por) values ($1, $2, $3) on conflict (modulo, militar_id) do nothing returning 1 as ok', [modulo, militar.id, usuarioId])).rows.length > 0,
    );
    if (!gravou) return c.json({ erro: 'Esta matrícula já está liberada.' }, 409);
    // a matrícula sem conta ativa é aceita: a liberação vale quando a pessoa entrar no sistema (a tela avisa)
    return c.json({ militarId: militar.id, posto: militar.posto, nomeGuerra: militar.nome_guerra, matricula: militar.matricula, contaAtiva: militar.conta_ativa } satisfies MatriculaLiberada, 201);
  });

  r.delete('/modulos/:modulo/liberados/:militarId', async (c) => {
    const modulo = c.req.param('modulo');
    if (!ehModulo(modulo)) return c.json({ erro: 'Módulo não encontrado.' }, 404);
    const militarId = c.req.param('militarId');
    // quem já saiu da lista, ou um id que não é id, também dá 204: o resultado é o mesmo (a matrícula não está liberada)
    if (UUID.test(militarId)) await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('delete from modulo_liberado where modulo = $1 and militar_id = $2', [modulo, militarId]));
    return c.body(null, 204);
  });

  return r;
}
