// As fusões da herança e os nomes únicos (6.301, etapas 3 e 4 da migração): junta no CBMPE as cópias dos serviços fixos e os itens de nome repetido, e renomeia o que o usuário manda manter.
// SEM `--aplicar` é só a PRÉVIA: tudo roda dentro de uma transação que termina em `rollback`, e o relatório diz o que mudaria. Com `--aplicar`, grava (`commit`) só se nada foi recusado e, no fim,
// não sobrou cópia de serviço fixo nem nome repetido na linha; em qualquer outro caso, desfaz tudo.
//   npx tsx --env-file=<arquivo .env> scripts/fundir-heranca.ts --decisoes <arquivo.json> --saida <arquivo.md> [--esquema public|laboratorio] [--aplicar]
// O arquivo de decisões: `{"mantem": [...], "junta": [{"cadastro": "funcao", "nome": "A", "em": "B", "unidade": "opcional"}]}` (6.304: os itens chamados A entram no grupo de B; o que sobra com outro nome é renomeado).
// A conferência das vagas (6.304): se alguma alocação ou acúmulo passa a ficar fora da composição da guarnição que sobra, `--aplicar` não grava nada; a prévia lista todas.
// A limpeza (6.305): com `"apagarAntesDe": "AAAA-MM-01"` no arquivo, a mesma transação apaga antes das fusões as alocações de antes dessa data (e o que depende delas), as remoções e as permutas; a prévia só conta.
// O arquivo de decisões e o relatório têm nomes reais de unidades: ficam FORA do repositório.
// NUNCA rode com `--aplicar` fora do banco de teste sem a autorização do usuário e sem uma cópia de segurança. Usa DATABASE_URL (sem ela, recusa).
import { bancoPg } from '../src/banco/banco.ts';
import { argumentosDasFusoes, gravarFusoes } from '../src/heranca/executar.ts';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Defina DATABASE_URL.');
  process.exit(1);
}
let argumentos: ReturnType<typeof argumentosDasFusoes>;
try {
  argumentos = argumentosDasFusoes(process.argv.slice(2));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
const banco = bancoPg(url);
try {
  const r = await gravarFusoes(banco, argumentos);
  const p = r.plano;
  console.log(`Relatório gravado em ${argumentos.saida} (esquema ${argumentos.esquema}).`);
  console.log(`${p.fusoes.length} fusões, ${p.posses.length} tomadas de posse, ${p.renomeios.length} nomes trocados, ${r.execucao.recusas.length} recusas, ${p.naoAchados.length} decisões não achadas.`);
  if (r.apagados) console.log(`${r.apagados.alocacoes} alocações, ${r.apagados.remocoes} remoções e ${r.apagados.permutas} permutas de antes de ${r.apagados.antesDe} ${r.gravou ? 'apagadas' : 'seriam apagadas'}.`);
  console.log(r.gravou ? 'GRAVADO no banco.' : argumentos.aplicar ? `NADA foi gravado: ${r.motivos.join('; ')}.` : 'Prévia: nada foi gravado.');
  if (argumentos.aplicar && !r.gravou) process.exitCode = 2;
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await banco.fechar();
}
