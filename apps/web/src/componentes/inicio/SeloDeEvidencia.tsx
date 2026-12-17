import { Flame } from 'lucide-react';

/** O selo do módulo em evidência (6.183): "Em evidência", com a chama, no bloco e no alto das colunas de Missões e Publicações. Sem a data (6.243): ela só encerra a evidência e fica em Configurações › Módulos em evidência. */
export function SeloDeEvidencia() {
  return (
    <span className="v5-evid-tag">
      <Flame aria-hidden className="size-3.5" />
      Em evidência
    </span>
  );
}
