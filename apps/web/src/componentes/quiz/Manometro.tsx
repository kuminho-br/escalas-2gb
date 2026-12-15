import { useEffect, useState } from 'react';

// O manômetro da equipe (6.118), como os do painel da bomba: mostrador claro, escala de 270 graus, a faixa vermelha no fim e o ponteiro que sobe com a pressão (a média de pontos da equipe).
const ponto = (graus: number, raio: number) => {
  const a = (graus * Math.PI) / 180;
  return `${(100 + raio * Math.sin(a)).toFixed(2)} ${(100 - raio * Math.cos(a)).toFixed(2)}`;
};
const arco = (de: number, ate: number, raio: number) => `M${ponto(de, raio)} A${raio} ${raio} 0 ${ate - de > 180 ? 1 : 0} 1 ${ponto(ate, raio)}`;
const INICIO = -135;
const VOLTA = 270;

export function Manometro({ nome, pressao, teto, jogadores }: { nome: string; pressao: number; teto: number; jogadores: number }) {
  const fracao = teto > 0 ? Math.min(1, pressao / teto) : 0;
  // o ponteiro nasce no zero e sobe no quadro seguinte: é a pressão chegando
  const [graus, setGraus] = useState(INICIO);
  useEffect(() => {
    const f = requestAnimationFrame(() => setGraus(INICIO + fracao * VOLTA));
    return () => cancelAnimationFrame(f);
  }, [fracao]);
  return (
    <figure role="meter" aria-label={`Pressão da equipe ${nome}`} aria-valuemin={0} aria-valuemax={teto} aria-valuenow={pressao} aria-valuetext={`${pressao} pontos`} className="grid justify-items-center gap-[0.4cqw] text-center">
      <svg viewBox="0 0 200 200" aria-hidden className="w-full">
        <circle cx="100" cy="100" r="98" className="fill-quiz-aro" />
        <circle cx="100" cy="100" r="92" className="fill-prata" />
        <circle cx="100" cy="100" r="84" className="fill-quiz-mostrador" />
        <path d={arco(INICIO, INICIO + VOLTA, 70)} fill="none" className="stroke-quiz-escala" strokeWidth="9" />
        <path d={arco(INICIO + VOLTA * 0.75, INICIO + VOLTA, 70)} fill="none" className="stroke-alerta" strokeWidth="9" />
        {Array.from({ length: 21 }, (_, i) => {
          const g = INICIO + (VOLTA * i) / 20;
          const maior = i % 5 === 0;
          return <path key={i} d={`M${ponto(g, 80)} L${ponto(g, maior ? 63 : 72)}`} className="stroke-casco" strokeWidth={maior ? 3 : 1.2} />;
        })}
        <text x="100" y="152" textAnchor="middle" fontSize="38" fontWeight="800" className="fill-casco font-numero">{pressao}</text>
        <g style={{ transform: `rotate(${graus}deg)`, transformOrigin: '100px 100px', transition: 'transform 1.2s cubic-bezier(0.3, 1.35, 0.5, 1)' }}>
          <path d="M97 112 L99 34 L101 34 L103 112 Z" className="fill-vinho-texto" />
        </g>
        <circle cx="100" cy="100" r="9" className="fill-casco" />
        <circle cx="100" cy="100" r="3" className="fill-prata" />
      </svg>
      <figcaption className="grid leading-tight">
        <b className="font-cond text-palco-nome font-semibold">{nome}</b>
        <span className="text-palco-mini text-quiz-apagado">{jogadores} na linha</span>
      </figcaption>
    </figure>
  );
}
