import { CHAVES_DE_AJUDA, LIMITE_DO_TEXTO_DE_AJUDA } from 'contratos';
import { describe, expect, it } from 'vitest';
import { TEXTOS_INICIAIS } from '../src/ajuda/textos-iniciais.ts';

// 6.91, Tarefa 5: os textos iniciais da ajuda são um rascunho para o usuário conferir; aqui só se confere a forma. Texto simples, curto e sem marcação.
describe('os textos iniciais da ajuda', () => {
  it('toda chave tem texto inicial, e só as chaves da lista', () => {
    expect(Object.keys(TEXTOS_INICIAIS).sort()).toEqual([...CHAVES_DE_AJUDA].sort());
    for (const chave of CHAVES_DE_AJUDA) expect(TEXTOS_INICIAIS[chave].trim().length, chave).toBeGreaterThan(80);
  });

  it('a ajuda dos oficiais segue os passos de hoje: publicar calcula o saldo; "Fechar" e "Encerrar" não existem mais (6.142)', () => {
    const t = TEXTOS_INICIAIS.oficiais;
    expect(t).toMatch(/publicar a escala, as cotas param de mudar e o saldo do mês é calculado/);
    expect(t).toMatch(/Republi/);
    expect(t).not.toMatch(/Escala fechada|fechar a escala|encerrar o mês/i);
  });

  // 6.174 pôs no serviço a opção "Considera o voluntariado"; o texto de Turnos já não diz que o voluntariado vem do tipo (6.175, Tarefa 3)
  it('a ajuda de Turnos diz que o voluntariado vale no serviço com a opção "Considera o voluntariado" ligada', () => {
    const t = TEXTOS_INICIAIS.turnos;
    expect(t).toContain('O voluntariado vale no serviço com a opção "Considera o voluntariado" ligada, na ficha dele.');
    expect(t).not.toContain('cota e voluntariado');
  });

  it('a ajuda do quiz explica os pontos e quem não compete (6.205, decisões 15, 16 e 21)', () => {
    const t = TEXTOS_INICIAIS.quiz;
    expect(t).toContain('O acerto vale de 500 a 1000: quanto mais rápido, mais pontos.');
    expect(t).toContain('Errar ou não responder vale 0.');
    expect(t).toContain('A cada 3 acertos seguidos, mais 200.');
    expect(t).toMatch(/Quem montou o baralho, ou já conduziu uma sala dele ou de uma cópia dele, não compete nele/);
  });

  it('nenhum texto passa de 1200 caracteres (e todos cabem no limite do banco)', () => {
    for (const chave of CHAVES_DE_AJUDA) {
      expect(TEXTOS_INICIAIS[chave].length, chave).toBeLessThanOrEqual(1200);
      expect(TEXTOS_INICIAIS[chave].length, chave).toBeLessThanOrEqual(LIMITE_DO_TEXTO_DE_AJUDA);
    }
  });

  it('nenhum texto tem marcação (sinais de menor ou maior), nem Markdown de título, negrito ou link', () => {
    for (const chave of CHAVES_DE_AJUDA) {
      const t = TEXTOS_INICIAIS[chave];
      expect(t, chave).not.toMatch(/[<>]/);
      expect(t, chave).not.toMatch(/^#{1,6} /m);
      expect(t, chave).not.toMatch(/\*\*|__|\]\(/);
    }
  });

  it('cada texto termina com a linha que diz onde mudá-lo', () => {
    for (const chave of CHAVES_DE_AJUDA) expect(TEXTOS_INICIAIS[chave].endsWith('Este texto pode ser mudado em Configurações da escala.'), chave).toBe(true);
  });

  it('os itens são linhas que começam com "1." ou "- " (o formato do texto simples), e as linhas em branco separam os parágrafos', () => {
    for (const chave of CHAVES_DE_AJUDA) {
      const t = TEXTOS_INICIAIS[chave];
      expect(t, chave).not.toMatch(/\n\n\n/);
      expect(t.split('\n').every((l) => l === '' || !/^\s+[-\d]/.test(l)), chave).toBe(true);
    }
  });
});
