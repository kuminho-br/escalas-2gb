// A mensagem pronta para o WhatsApp do primeiro acesso (6.131, item 149): o auxiliar gera a senha provisória, copia e cola para a pessoa.
import { SISTEMA_NEXUS } from './titulo-da-aba';

const DATA_E_HORA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

/** Um instante como "01/12/2026, 12:00", na hora de Recife (a mesma data do "Vale até" da janela). */
export function dataEHoraDe(iso: string): string {
  const p = Object.fromEntries(DATA_E_HORA.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  // à meia-noite alguns motores escrevem "24"; a mensagem diz "00"
  const hora = p.hour === '24' ? '00' : p.hour;
  return `${p.day}/${p.month}/${p.year}, ${hora}:${p.minute}`;
}

/**
 * As cinco linhas da mensagem, com o texto decidido na 6.131: o link do sistema (o endereço do próprio site), o e-mail de entrada da pessoa, a senha com a validade,
 * a instrução de criar a senha e o caminho do "Primeiro acesso" se ela vencer. Só leva dados da própria pessoa.
 */
export function mensagemDoPrimeiroAcesso({ link, email, senha, validaAte }: { link: string; email: string; senha: string; validaAte: string }): string {
  return [
    `${SISTEMA_NEXUS}: ${link}`,
    `Entre com o e-mail: ${email}`,
    `Senha provisória: ${senha} (vale até ${dataEHoraDe(validaAte)})`,
    'Ao entrar, o sistema pede que você crie a sua senha.',
    'Se a senha vencer, use "Primeiro acesso" na tela de entrada: o código chega ao seu e-mail institucional (pode demorar e cair no spam).',
  ].join('\n');
}
