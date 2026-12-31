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

  // 6.297: a tela Cotas refeita (lista e detalhe, reserva, dia sem cota, janela da cópia); a "meta" virou "reserva" nos textos
  it('a ajuda de Cotas descreve a tela de hoje: reserva, dia sem cota, quantidade 0 e a cópia que mostra antes o que vai entrar', () => {
    const t = TEXTOS_INICIAIS.cotas;
    expect(t).toContain('"Sem cota neste dia"');
    expect(t).toContain('"Salvar os dias"');
    expect(t).toContain('"Copiar cotas de" (e o mês anterior) mostra antes o que vai entrar');
    expect(t).toContain('"Copiar dias de" (e o mês anterior)');
    expect(t).toMatch(/quantidade pode ser 0/);
    expect(t).not.toContain('Copiar do mês anterior');
    expect(t).not.toMatch(/\bmeta\b/i);
  });

  // 6.309 (itens 102 e 104 do pool da VALIDAÇÃO, decididos em 27/12/2026): as frases revistas da Grade, dos Militares, de Turnos e das Permutas
  describe('os textos revistos na 6.309', () => {
    it('a ajuda da Grade diz "uma ordem que funciona", e os 9 passos ficam', () => {
      const t = TEXTOS_INICIAIS.grade;
      expect(t).toContain('Para produzir a escala do mês, uma ordem que funciona:');
      expect(t).not.toContain('na ordem do processo do mês');
      for (let n = 1; n <= 9; n++) expect(t, `passo ${n}`).toContain(`\n${n}. `);
      expect(t).not.toContain('\n10. ');
    });

    it('a ajuda dos Militares diz que a seção edita as Habilitações e os afastamentos, e que o afastamento deixa escolher manter ou remover os serviços', () => {
      const t = TEXTOS_INICIAIS.militares;
      expect(t).toContain('- A seção edita as Habilitações (o quadro de motoristas e a CNH) e os afastamentos. O resto da ficha vem do Pecúlio, e aqui só se vê.');
      expect(t).toContain('- Ao lançar um afastamento, a ficha mostra os serviços daqueles dias, e você escolhe manter ou remover.');
      expect(t).not.toContain('Lançar um afastamento tira o militar');
      expect(t).not.toContain('A seção edita só as Habilitações');
      expect(t).not.toContain('Os afastamentos aparecem na ficha');
    });

    it('a ajuda de Turnos diz que o turno da meia-noite conta no dia em que começa e aparece como continuação no seguinte', () => {
      const t = TEXTOS_INICIAIS.turnos;
      expect(t).toContain('O turno que passa da meia-noite termina no dia seguinte e conta no dia em que começa; no dia seguinte ele aparece como continuação.');
      expect(t).not.toMatch(/termina no dia seguinte\.(\s|$)/);
    });

    it('a ajuda de Turnos fala do serviço que cumpre um papel, e não mais de "serviços fixos" (6.311)', () => {
      const t = TEXTOS_INICIAIS.turnos;
      expect(t).toContain('- O serviço que cumpre um papel na unidade (o do rodízio das equipes, o Administrativo e o Operacional) não pode ser desativado e precisa ser do tipo Ordinário. O nome de qualquer serviço pode mudar.');
      expect(t).not.toContain('serviços fixos');
      expect(t).not.toContain('não mudam de nome nem de tipo');
    });

    it('a ajuda das Permutas tem o passo 5, "Documento para o SEI", depois do passo 4 (6.327)', () => {
      const t = TEXTOS_INICIAIS.permutas;
      const passo4 = t.indexOf('\n4. O militar também pode pedir');
      const passo5 = t.indexOf('\n5. No painel da permuta, "Documento para o SEI" abre o formulário pronto: copie e cole no SEI.');
      expect(passo4).toBeGreaterThan(0);
      expect(passo5).toBeGreaterThan(passo4);
      // o passo 5 fica colado ao 4, antes do parágrafo do gestor
      expect(t.indexOf('O gestor pode desfazer')).toBeGreaterThan(passo5);
      expect(t).not.toContain('.docx');
    });
  });

  it('nenhum texto passa de 1200 caracteres (e todos cabem no limite do banco)', () => {
    for (const chave of CHAVES_DE_AJUDA) {
      expect(TEXTOS_INICIAIS[chave].length, chave).toBeLessThanOrEqual(1200);
      expect(TEXTOS_INICIAIS[chave].length, chave).toBeLessThanOrEqual(LIMITE_DO_TEXTO_DE_AJUDA);
    }
  });

  it('nenhum texto tem marcação (sinais de menor ou maior), nem Markdown de título ou link; o negrito com ** vale (6.309)', () => {
    for (const chave of CHAVES_DE_AJUDA) {
      const t = TEXTOS_INICIAIS[chave];
      expect(t, chave).not.toMatch(/[<>]/);
      expect(t, chave).not.toMatch(/^#{1,6} /m);
      expect(t, chave).not.toMatch(/__|\]\(/);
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
