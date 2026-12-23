// Levantamento da herança e das adaptações (6.299, etapa 0 da migração): só LEITURA. Gera um arquivo Markdown para o usuário revisar na etapa 2. O arquivo tem nomes de unidades, serviços e escalas e
// contagens (nenhum militar), mas é dado real: grave-o fora do repositório.
//   npx tsx --env-file=<arquivo .env> scripts/levantar-heranca.ts --saida <arquivo.md> [--esquema public|laboratorio]
// Rodar no banco REAL espera a autorização do usuário. Usa DATABASE_URL (sem ela, recusa). A transação abre com `set transaction read only`: o banco recusa qualquer escrita.
import { bancoPg } from '../src/banco/banco.ts';
import { argumentosDoLevantamento, gravarLevantamento } from '../src/heranca/executar.ts';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Defina DATABASE_URL.');
  process.exit(1);
}
let argumentos: ReturnType<typeof argumentosDoLevantamento>;
try {
  argumentos = argumentosDoLevantamento(process.argv.slice(2));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
const banco = bancoPg(url);
try {
  const l = await gravarLevantamento(banco, argumentos);
  console.log(`Levantamento gravado em ${argumentos.saida} (esquema ${argumentos.esquema}).`);
  console.log(`${l.copiasDosFixos.length} cópias de fixos, ${l.adaptacoes.length} adaptações, ${l.nomesRepetidos.length} nomes repetidos, ${l.travasDeItem.length} travas de item. Nada foi alterado no banco.`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await banco.fechar();
}
