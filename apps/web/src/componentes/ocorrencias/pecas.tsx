// As peças comuns das telas de ocorrências (6.210.2): o selo do estado (sempre cor, ícone e nome juntos) e o ícone da viatura.
import type { EstadoDaOcorrencia } from 'contratos';
import { Ambulance, Ban, Car, MapPinOff, Truck } from 'lucide-react';
import { Button } from '@/componentes/ui/button';
import { esquecerLimiteDoDia } from '@/lib/google-maps';
import { cn } from '@/lib/utils';
import { ESTADOS } from './formatos';

export function SeloDoEstado({ estado, pequeno }: { estado: EstadoDaOcorrencia; pequeno?: boolean }) {
  const { nome, Icone, selo } = ESTADOS[estado];
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-2 text-apoio leading-none font-semibold whitespace-nowrap', pequeno ? 'h-5.5' : 'h-6.5', selo)}>
      <Icone aria-hidden className={pequeno ? 'size-3.5' : 'size-4'} strokeWidth={1.8} />
      {nome}
    </span>
  );
}

/** O ícone sai do tipo de viatura do modelo de guarnição (texto livre): ambulância, carro leve ou caminhão. */
export function IconeDaViatura({ tipo, className }: { tipo: string | null; className?: string }) {
  const Icone = /^(AR|USA|USB|UR)\b|ambul/i.test(tipo ?? '') ? Ambulance : /^(ACO|APH|AP)\b|picape|pick-?up|4x4/i.test(tipo ?? '') ? Car : Truck;
  return <Icone aria-hidden className={cn('size-4.5 shrink-0', className)} strokeWidth={1.8} />;
}

/**
 * Quando o mapa não está disponível (6.210.3): sem a chave (o normal até a unidade criar a conta do Google Cloud), com o limite do dia atingido ou com o script que não carregou. O serviço segue pelo
 * endereço escrito e pelo "Traçar rota", que abre o aplicativo de mapas do aparelho e não gasta a cota.
 */
export function AvisoDeMapa({ motivo, aoTentarDeNovo }: { motivo: 'sem-chave' | 'limite' | 'falhou'; aoTentarDeNovo?: () => void }) {
  const { titulo, texto } = {
    'sem-chave': { titulo: 'O mapa ainda não está ligado', texto: 'As ocorrências continuam normais: use o endereço escrito e o "Traçar rota", que abre o aplicativo de mapas do celular. Quem cuida do sistema liga o mapa.' },
    limite: { titulo: 'O mapa volta amanhã', texto: 'O Google recusou o mapa hoje: o limite de uso do dia acabou ou a chave precisa de ajuste. As ocorrências continuam normais: use o endereço escrito e o "Traçar rota", que abre o aplicativo de mapas do celular.' },
    falhou: { titulo: 'Não deu para carregar o mapa', texto: 'Confira a conexão e tente de novo. Enquanto isso, use o endereço escrito e o "Traçar rota".' },
  }[motivo];
  return (
    <div role="status" className="grid justify-items-center gap-2.5 px-4 py-8 text-center">
      <MapPinOff aria-hidden className="size-11 text-apagado" strokeWidth={1.4} />
      <h3 className="font-cond text-bloco leading-6.5 font-semibold">{titulo}</h3>
      <p className="max-w-[52ch] text-apagado">{texto}</p>
      {aoTentarDeNovo && (motivo === 'falhou' || motivo === 'limite') && (
        <Button
          type="button"
          variant="secundario"
          onClick={() => {
            // o limite do dia pode ter sido uma chave ou uma restrição errada, já corrigida: esquece a marca e tenta; se o Google ainda recusar, a marca volta
            if (motivo === 'limite') esquecerLimiteDoDia();
            aoTentarDeNovo();
          }}
        >
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

/** A anulada: cinza, com o ícone e o nome (não conta em lugar nenhum). */
export function SeloDaAnulada({ pequeno }: { pequeno?: boolean }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full bg-passa pr-2.5 pl-2 text-apoio leading-none font-semibold whitespace-nowrap text-apagado ring-1 ring-encaixe ring-inset', pequeno ? 'h-5.5' : 'h-6.5')}>
      <Ban aria-hidden className={pequeno ? 'size-3.5' : 'size-4'} strokeWidth={1.8} />
      Anulada
    </span>
  );
}
