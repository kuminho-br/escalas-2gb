// Entrada, versão 3: a animação do login em que o engate da mangueira decide.
// O desenho não está aqui. Ele vem do código da animação do site, em dois arquivos gerados:
//   motor-site.js  o código do site como está (origin/main de 30/12/2026), sem nenhuma mudança;
//   motor-novo.js  o mesmo código com as mudanças da versão 3 (fonte em motor/, marcadas com "V3").
// Esta página só monta o palco: a tela de entrar, o canvas da cena e a tela inicial (simplificada).
(function () {
  'use strict';
  const MODOS = { pc: { W: 1366, H: 768 }, cel: { W: 390, H: 780 } };
  const imagem = new Image(), semJato = new Image();
  let pronto = false, nPalco = 0;
  const entre = (v) => Math.max(0, Math.min(1, v));
  const suave = (a, b, x) => { const t = entre((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  const colunaNova = (id, cel) => `<div class="fundo-novo"><img src="img/combate-antes.jpg" alt=""></div>
    <div class="coluna k-vinho-escuro"><div class="desfaz">${conjunta(cel)}<form class="form" novalidate><header><b>Entrar</b><span>Use o e-mail cadastrado pela sua seção.</span></header><p class="erro" role="alert" hidden>E-mail ou senha incorretos.</p>${campos(id)}<button class="botao" type="submit">Entrar</button><span class="elos"><u>Esqueci minha senha</u><u>Primeiro acesso</u></span></form></div></div>`;
  const campos = (id) => `<label for="${id}e">E-mail<input id="${id}e" type="email" autocomplete="off" value="tavares@exemplo.com"></label><label for="${id}s">Senha<input id="${id}s" type="password" autocomplete="off" value="exemplo193"></label>`;
  const telaDeHoje = (id, cel) => `<div class="hoje"><img class="foto" src="../img/quartel.jpg" alt=""><div class="marca desfaz">${cel ? '' : '<img class="brasao-grande" src="../img/brasao-2gb.png" alt="">'}<p class="nome-antigo">Sistema de Gestão <span>- 2º GB</span></p><p class="linha">2º Grupamento de Bombeiros · Corpo de Bombeiros Militar de Pernambuco</p>${cel ? '<img class="lado" src="../img/brasao-2gb.png" alt="">' : ''}</div>
    <div class="login desfaz"><header><b>Entrar</b><span>Use o e-mail cadastrado pela sua seção.</span></header><form class="campos" novalidate><p class="erro" role="alert" hidden>E-mail ou senha incorretos.</p>${campos(id)}<button class="botao" type="submit">Entrar</button><span class="elos"><u>Esqueci minha senha</u><u>Primeiro acesso</u></span></form></div></div>`;
  const inicial = (cel) => `<div class="inicial"><div class="barra"><span class="assinatura l-caixa"><svg aria-hidden="true"><use href="#marca-p"/></svg><span class="nome">NEXUS</span></span><i class="f"></i><img src="../img/brasao-2gb.png" alt=""><span class="c"><em>CBMPE › 2º GB › </em><b>1ª SB</b></span><span class="quem">CB Tavares</span></div>
    <div class="alto"><div class="faixa"><img class="fundo" src="../img/boas-vindas.jpg" alt=""><div class="veu"></div><div class="saudacao" tabindex="-1"><b>Bom dia, CB Tavares</b><span>Quinta-feira, 31 de dezembro de 2026</span></div><div class="busca">Pesquisar militar, tela ou escala</div></div>${cel ? '' : '<div class="avisos entra"><b>Avisos</b><p>Voluntariado de janeiro aberto até o dia 5.</p><p>Escala de janeiro publicada.</p></div>'}</div>
    <div class="blocos">${['Minha escala', 'Escala do mês', 'Efetivo do dia', 'Militares'].map((n) => `<div class="bloquinho entra"><b>${n}</b><span>Abrir</span></div>`).join('')}</div></div>`;

  /** Um palco. `versao`: 'nova' ou 'site'. `desenhar(t, resposta)` põe a tela inteira no instante `t` (segundos desde o clique; antes do clique, -1). */
  function Palco(raiz, versao, modo, largura) {
    const { W, H } = MODOS[modo], id = `p${nPalco++}`, cel = modo === 'cel', M = versao === 'site' ? MotorDoSite : MotorNovo, T = M.TEMPOS;
    raiz.innerHTML = `<div class="vista ${modo}"><div class="palco" data-modo="${modo}" style="width:${W}px;height:${H}px">${inicial(cel)}<div class="entrada">${versao === 'site' ? telaDeHoje(id, cel) : colunaNova(id, cel)}</div><canvas class="cena" aria-hidden="true"></canvas><p class="aviso-espera" aria-hidden="true">Entrando…</p></div></div>`;
    const q = (x) => raiz.querySelector(x), palco = q('.palco'), tela = q('canvas'), entrada = q('.entrada'), casa = q('.inicial'), erro = q('.erro'), botao = q('button.botao'), saudacao = q('.saudacao');
    const desfaz = [...raiz.querySelectorAll('.desfaz')], entra = [...raiz.querySelectorAll('.entra')];
    // no palco reduzido, as medidas são as do tamanho real
    const dentro = (el) => { const r = { left: 0, top: 0, width: el.offsetWidth, height: el.offsetHeight }; for (let e = el; e && e !== palco; e = e.offsetParent) { r.left += e.offsetLeft; r.top += e.offsetTop; } return r; };
    const z = Math.min(1, largura / W), dens = z * Math.min(devicePixelRatio || 1, 2);
    q('.vista').style.cssText = `width:${W * z}px;height:${H * z}px`;
    palco.style.transform = `scale(${z})`;
    tela.width = Math.round(W * dens); tela.height = Math.round(H * dens);
    const faixa = dentro(q('.faixa')), quadroDaSaudacao = dentro(saudacao), b = dentro(botao), ctx = tela.getContext('2d');
    this.formulario = q('form'); this.senha = q('input[type=password]'); this.saudacao = saudacao;
    this.desenhar = (t, resposta) => {
      const r = resposta && t >= resposta.em ? resposta : null, quadro = t < 0 ? 'parada' : M.quadroEm(t, resposta), pouso = M.inicioDasBoasVindas(r), recuo = M.inicioDoRecuo(r), fimDoErro = recuo === null ? Infinity : recuo + T.recuo;
      const pousou = pouso !== null && t >= pouso, th = pousou ? t - pouso : -1, errou = t >= fimDoErro;
      // com o escuro fechado e o login aprovado, a tela de entrar dá lugar à inicial por baixo da cena
      const trocou = r?.tipo === 'aprovada' && t >= T.coberta;
      entrada.hidden = trocou; casa.style.visibility = trocou ? 'visible' : 'hidden'; casa.inert = !pousou;
      // a marca e o cartão crescem um pouco, desfocam e somem em 0,3 s; no erro, voltam
      const u = t < 0 ? 0 : errou ? 1 - suave(0, 0.3, t - fimDoErro) : suave(0, 0.3, t);
      for (const e of desfaz) { e.style.opacity = 1 - u; e.style.transform = u > 0 ? `scale(${1 + 0.05 * u})` : 'none'; e.style.filter = u > 0.01 ? `blur(${7 * u}px)` : 'none'; }
      // na tela inicial tudo espera o pouso: a saudação e, em fila, os avisos e os blocos
      const chega = (a, d) => suave(a, a + d, th);
      saudacao.style.opacity = q('.busca').style.opacity = q('.veu').style.opacity = th < 0 ? 0 : chega(0, 0.3);
      saudacao.style.transform = `scale(${1.16 - 0.16 * chega(0, 0.38)})`;
      entra.forEach((e, i) => { const k = th < 0 ? 0 : chega(0.15 + 0.135 * i, 0.48); e.style.opacity = k; e.style.transform = `translateY(${(1 - k) * 14}px)`; });
      erro.hidden = !errou;
      const ocupado = t >= 0 && !errou && !pousou;
      botao.disabled = ocupado; botao.textContent = ocupado ? 'Entrando…' : 'Entrar'; entrada.inert = ocupado;
      q('.aviso-espera').style.opacity = t >= 0 && M.mostraEntrando(t, resposta) ? suave(T.entrando, T.entrando + 0.3, t) : 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, tela.width, tela.height);
      const fim = t >= 0 && ((pousou && th >= T.brasas) || t >= fimDoErro + 0.3);
      if (pronto && t >= 0 && !fim) M.desenhar(ctx, { t, resposta: r, largura: W, altura: H, faixa, imagem, semJato, botao: { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width }, saudacao: quadroDaSaudacao });
      return { quadro, fim, pousou, errou };
    };
  }

  /* ---------- a página ---------- */
  const caixa = document.getElementById('palco'), estado = document.getElementById('estado'), tira = document.getElementById('tira');
  const vale = (n) => document.querySelector(`input[name=${n}]:checked`).value;
  const NOMES = {
    parada: 'Antes do login', clique: 'A tela de entrar se desfaz e escurece', chegada: 'As mangueiras entram pelos lados', batida: 'Os engates batem', espera: 'O engate espera a resposta do login',
    agua: 'Login certo: o engate travou e a água corre', afastamento: 'A câmera se afasta até a tela inicial', 'boas-vindas': 'A tela inicial', recuo: 'Login errado: o engate não trava e as mangueiras recuam', 'fim-do-erro': 'A tela de entrar volta, com a mensagem',
  };
  let palco = null, pedido = 0, inicio = 0, resposta = null, focou = false;
  const parar = () => { cancelAnimationFrame(pedido); pedido = 0; };
  const mostra = (t) => { const e = palco.desenhar(t, resposta), site = vale('versao') === 'site', n = site && e.quadro === 'recuo' ? 'Login errado: o engate destrava e as mangueiras recuam' : e.quadro === 'espera' && (site || (resposta.tipo === 'aprovada' && t >= resposta.em)) ? 'O engate trava' : NOMES[e.quadro]; if (estado.textContent !== n) estado.textContent = n; return e; };
  function montar() { parar(); palco = new Palco(caixa, vale('versao'), vale('modo'), caixa.clientWidth - (vale('modo') === 'cel' ? 16 : 0)); palco.formulario.addEventListener('submit', (e) => { e.preventDefault(); comecar(); }); resposta = null; mostra(-1); }
  function comecar() {
    if (pedido || !pronto) return;
    resposta = { tipo: vale('senha') === 'certa' ? 'aprovada' : 'recusada', em: vale('servidor') === 'lento' ? 3 : 0.45 };
    inicio = performance.now(); focou = false; pedido = requestAnimationFrame(quadro);
  }
  function quadro(agora) {
    const e = mostra(Math.max(0, (agora - inicio) / 1000));
    if (!focou && (e.pousou || e.errou)) { focou = true; (e.errou ? palco.senha : palco.saudacao).focus({ preventScroll: true }); }
    pedido = e.fim ? 0 : requestAnimationFrame(quadro);
  }
  document.getElementById('repetir').addEventListener('click', montar);
  document.querySelector('.controles').addEventListener('change', montar);

  const CERTA = { tipo: 'aprovada', em: 0.45 }, ERRADA = { tipo: 'recusada', em: 0.45 }, LENTA = { tipo: 'aprovada', em: 3 };
  const QUADROS = [
    [-1, CERTA, 'Antes do login', 'Só a mangueira, vazia. O engate não aparece, e do esguicho não sai água.'],
    [0.42, CERTA, '0,4 s: as mangueiras chegam', 'Igual à de hoje: a tela já fechou no escuro.'],
    [0.54, CERTA, '0,5 s: os engates batem', 'Igual à de hoje, com o clarão, a onda e as faíscas.'],
    [2.2, LENTA, 'Se o login demora', 'O engate fica encostado, sem travar. Hoje ele já estaria travado.'],
    [1.3, CERTA, 'Login certo: a água corre', 'O engate travou, e a mangueira enche.'],
    [2.08, CERTA, 'Login certo: o jato sai', 'A cena se abre sem água no esguicho, e o jato sai quando a água chega.'],
    [0.95, ERRADA, 'Login errado: não trava', 'O clarão vermelho, e as mangueiras recuam.'],
    [1.7, ERRADA, 'Login errado: de volta', 'A tela de entrar com a mensagem, ainda sem água.'],
  ];
  function montarTira() {
    tira.innerHTML = '';
    for (const [t, r, titulo, texto] of QUADROS) {
      const f = document.createElement('figure'), d = document.createElement('div');
      f.append(d); f.insertAdjacentHTML('beforeend', `<figcaption><b>${titulo}</b>${texto}</figcaption>`); tira.append(f);
      new Palco(d, 'nova', 'pc', f.clientWidth).desenhar(t, r); d.inert = true;
    }
  }
  let larg = caixa.clientWidth;
  addEventListener('resize', () => { if (caixa.clientWidth === larg) return; larg = caixa.clientWidth; if (!pedido) montar(); if (pronto) montarTira(); });
  montar();
  const carrega = (im, src) => new Promise((ok, nao) => { im.onload = ok; im.onerror = nao; im.src = src; });
  Promise.all([carrega(imagem, '../img/boas-vindas.jpg'), carrega(semJato, 'img/combate-sem-jato.jpg'), document.fonts.ready]).then(() => { pronto = true; montar(); montarTira(); document.body.dataset.pronto = ''; }).catch(() => { estado.textContent = 'As imagens da cena não carregaram.'; });
  window.EntradaV3 = { Palco, imagem, semJato };
})();
