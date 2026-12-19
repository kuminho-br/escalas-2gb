// O jsdom não traz tipos: só o que o teste do script do ESE usa (a página falsa da tela de Inclusão).
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string, opcoes?: Record<string, unknown>);
    window: unknown;
  }
}
