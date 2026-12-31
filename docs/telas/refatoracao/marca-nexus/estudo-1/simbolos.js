// Os três símbolos em estudo, num quadro de 100 × 100. As cores vêm de fora: --a e --b (e --c, na Faixa).
document.body.insertAdjacentHTML('afterbegin', `
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>

  <!-- União: um disco cortado em duas peças iguais; a junta escreve o N -->
  <mask id="m-junta" maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120">
    <rect x="-10" y="-10" width="120" height="120" fill="#fff"/>
    <path fill="#000" d="M26 110 V23 H41 L62 58 V-10 H74 V77 H59 L38 42 V110 Z"/>
  </mask>
  <symbol id="uniao" viewBox="0 0 100 100">
    <g mask="url(#m-junta)">
      <path fill="var(--a)" d="M50 2 A48 48 0 0 0 32 94.5 V32 L68 68 V5.5 A48 48 0 0 0 50 2 Z"/>
      <path fill="var(--b)" d="M50 98 A48 48 0 0 0 68 5.5 V68 L32 32 V94.5 A48 48 0 0 0 50 98 Z"/>
    </g>
  </symbol>

  <!-- Elos: um n e o mesmo n virado (o u), um passando por dentro do outro -->
  <mask id="m-n" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
    <rect width="100" height="100" fill="#fff"/><path d="M40 6 V44" stroke="#000" stroke-width="19" fill="none"/>
  </mask>
  <mask id="m-u" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
    <rect width="100" height="100" fill="#fff"/><path d="M60 94 V56" stroke="#000" stroke-width="19" fill="none"/>
  </mask>
  <symbol id="elos" viewBox="0 0 100 100">
    <g fill="none" stroke-width="12.5" stroke-linecap="round">
      <path mask="url(#m-n)" stroke="var(--a)" d="M20 89 V45 a20 20 0 0 1 40 0 V89"/>
      <path mask="url(#m-u)" stroke="var(--b)" d="M40 11 V55 a20 20 0 0 0 40 0 V11"/>
    </g>
  </symbol>

  <!-- Faixa: a faixa refletiva da farda, três fios que fazem juntos o caminho do N -->
  <symbol id="faixa" viewBox="0 0 100 100">
    <g fill="none" stroke-linejoin="round">
      <path stroke="var(--a)" stroke-width="28" d="M19 95 V24 L81 76 V5"/>
      <path stroke="var(--c)" stroke-width="15" d="M19 96 V24 L81 76 V4"/>
      <path stroke="var(--b)" stroke-width="8" d="M19 95 V24 L81 76 V5"/>
    </g>
  </symbol>

  <!-- a Faixa para 24 px ou menos: os três fios viram dois -->
  <symbol id="faixa-p" viewBox="0 0 100 100">
    <g fill="none" stroke-linejoin="round">
      <path stroke="var(--a)" stroke-width="32" d="M18 97 V25 L82 75 V3"/>
      <path stroke="var(--c)" stroke-width="8" d="M18 98 V25 L82 75 V2"/>
    </g>
  </symbol>

  <!-- as peças soltas, para mostrar como cada símbolo se forma -->
  <symbol id="uniao-1" viewBox="0 0 100 100"><path mask="url(#m-junta)" fill="var(--a)" d="M50 2 A48 48 0 0 0 32 94.5 V32 L68 68 V5.5 A48 48 0 0 0 50 2 Z"/></symbol>
  <symbol id="uniao-2" viewBox="0 0 100 100"><path mask="url(#m-junta)" fill="var(--b)" d="M50 98 A48 48 0 0 0 68 5.5 V68 L32 32 V94.5 A48 48 0 0 0 50 98 Z"/></symbol>
  <symbol id="elos-1" viewBox="0 0 100 100"><path fill="none" stroke="var(--a)" stroke-width="12.5" stroke-linecap="round" d="M20 89 V45 a20 20 0 0 1 40 0 V89"/></symbol>
  <symbol id="elos-2" viewBox="0 0 100 100"><path fill="none" stroke="var(--b)" stroke-width="12.5" stroke-linecap="round" d="M40 11 V55 a20 20 0 0 0 40 0 V11"/></symbol>
  <symbol id="faixa-1" viewBox="0 0 100 100"><path stroke="var(--b)" stroke-width="8" d="M50 5 V95"/></symbol>
  <symbol id="faixa-2" viewBox="0 0 100 100"><path stroke="var(--a)" stroke-width="28" d="M50 5 V95"/><path stroke="var(--c)" stroke-width="15" d="M50 4 V96"/><path stroke="var(--b)" stroke-width="8" d="M50 5 V95"/></symbol>
</defs></svg>`);
