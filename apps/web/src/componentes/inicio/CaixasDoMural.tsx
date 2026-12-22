import type { OrigemNoMural } from 'contratos';
import { cn } from '@/lib/utils';

/** O que cada ficha diz (6.283, item 241): o rótulo curto na tela, e o resto da frase na dica e no nome acessível ("Avisos das unidades acima"). */
const FICHAS: { origem: OrigemNoMural; texto: string; dica: string }[] = [
  { origem: 'acima', texto: 'Acima', dica: 'das unidades acima' },
  { origem: 'minha', texto: 'Minha', dica: 'da minha unidade' },
  { origem: 'abaixo', texto: 'Abaixo', dica: 'das unidades abaixo' },
];

/**
 * As fichas de um painel do mural (6.283, antes eram caixas de marcar, 6.228): de onde vem o que aparece. Três fichas curtas numa linha só (Acima, Minha, Abaixo): a ligada é cheia, no vinho do sistema, e a
 * desligada só o contorno, com fundo próprio para não sumir sobre a foto dos Avisos nem no tema escuro. Somáveis; a "abaixo" só vem para quem tem nível de acesso. Um toque liga ou desliga, e a escolha fica na conta.
 * `assunto` é o que a dica e o leitor de tela dizem ("Avisos das unidades acima", "Publicações da minha unidade").
 */
export function CaixasDoMural({ origens, comAbaixo, aoMudar, rotulo, assunto }: { origens: OrigemNoMural[]; comAbaixo: boolean; aoMudar: (novas: OrigemNoMural[]) => void; /** o nome do grupo para o leitor de tela: "De onde vêm os avisos" */ rotulo: string; assunto: 'avisos' | 'publicacoes' }) {
  const prefixo = assunto === 'avisos' ? 'Avisos' : 'Publicações';
  return (
    <div role="group" aria-label={rotulo} data-caixas-do-mural className="flex flex-nowrap items-center gap-1.5">
      {FICHAS.filter((f) => comAbaixo || f.origem !== 'abaixo').map((f) => {
        const ligada = origens.includes(f.origem);
        const nome = `${prefixo} ${f.dica}`;
        return (
          <button
            key={f.origem}
            type="button"
            aria-pressed={ligada}
            aria-label={nome}
            title={nome}
            onClick={() => aoMudar(ligada ? origens.filter((o) => o !== f.origem) : [...origens, f.origem])}
            className={cn(
              'inline-flex min-h-[var(--altura-controle)] shrink-0 cursor-pointer items-center rounded-full border px-3 text-apoio font-medium whitespace-nowrap transition-colors',
              ligada ? 'border-vinho bg-vinho text-white' : 'border-vinho-texto/40 bg-superficie/80 text-vinho-texto hover:bg-superficie',
            )}
          >
            {f.texto}
          </button>
        );
      })}
    </div>
  );
}
