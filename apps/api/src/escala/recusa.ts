/** A recusa de uma regra da escala: sai como 409 com a frase que a tela mostra (ficou aqui para quem só recusa, como o cadastro das guarnições, não importar a escala inteira). */
export class Recusa extends Error {
  /** `militarId`: na troca, o militar que impede (a Grade marca a linha dele no diálogo). */
  constructor(mensagem: string, readonly militarId?: string) {
    super(mensagem);
  }
}
