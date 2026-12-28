// 6.313.1: o JES próprio dos oficiais ("JES Oficiais") e o Saldo comum na escala dos oficiais. Uso único, como o das fusões da herança.
// SEM `--aplicar` é só a PRÉVIA: tudo roda dentro de uma transação que termina em `rollback`, e o relatório diz o que mudaria. Com `--aplicar`, grava (`commit`) só se nada foi recusado e as conferências do fim
// batem (as contagens de alocações e de cotas, antes e depois); em qualquer outro caso, desfaz tudo.
//   npx tsx --env-file=<arquivo .env> scripts/oficiais-jes-proprio.ts [--desde 2026-12] [--saida <arquivo.md>] [--esquema public|laboratorio] [--aplicar]
// O relatório tem nomes reais de unidades e de militares: fica FORA do repositório.
// Roda primeiro no espelho (`--esquema laboratorio`). No banco real, SÓ com o "pode gravar" do usuário e uma cópia de segurança da BACK-END. Usa DATABASE_URL (sem ela, recusa).
import { bancoPg } from '../src/banco/banco.ts';
import { argumentosDoJesProprio, gravarJesProprio } from '../src/heranca/oficiais-jes-proprio.ts';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Defina DATABASE_URL.');
  process.exit(1);
}
let argumentos: ReturnType<typeof argumentosDoJesProprio>;
try {
  argumentos = argumentosDoJesProprio(process.argv.slice(2));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
const banco = bancoPg(url);
try {
  const r = await gravarJesProprio(banco, argumentos);
  console.log(`Relatório gravado em ${argumentos.saida} (esquema ${argumentos.esquema}).`);
  console.log(`${r.plano.escalas.length} escalas de rodada de cotas, ${r.execucao.jesCriados.length} serviços novos, ${r.execucao.saldosTrocados.length} trocas de Saldo, ${r.plano.quadrosFora.length} militares fora dos três quadros.`);
  console.log(r.gravou ? 'GRAVADO no banco.' : argumentos.aplicar ? `NADA foi gravado: ${r.motivos.join('; ')}.` : r.motivos.length ? `Prévia: nada foi gravado. Com --aplicar, NÃO gravaria: ${r.motivos.join('; ')}.` : 'Prévia: nada foi gravado.');
  if (argumentos.aplicar && !r.gravou) process.exitCode = 2;
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await banco.fechar();
}
