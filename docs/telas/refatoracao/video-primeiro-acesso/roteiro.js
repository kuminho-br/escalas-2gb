// O roteiro do vídeo "Primeiro acesso (e Esqueci minha senha)", passo a passo, no celular em pé. Parte do roteiro da UNIVERSIDADE (29/12/2026) e dos ajustes que ela registrou no mesmo dia; a lista dos desvios está em roteiro.md.
// Cenário (api/semente-primeiro-acesso.ts): 1ª SB, janeiro de 2027 em prévia, relógio em 12/01/2027. O Sd PAIVA e o Sd NERY ainda não têm acesso; cada um tem o e-mail institucional na ficha.
// Quem é da Seção de Pessoal é o 1º Sgt LEMOS. A senha provisória e o código do e-mail são os de verdade daquela gravação: a cena os lê da tela e da caixa de e-mail em memória do servidor do vídeo.
window.montaRoteiro = function (R) {
  var q = function (s) { return function () { return R.q(s); }; };
  var varios = function () { var fs = arguments; return function () { return Array.prototype.map.call(fs, function (f) { return f(); }); }; };
  var botao = function (txt, dentro) { return function () { var base = dentro ? dentro() : R.D(); if (!base) return null; return Array.from(base.querySelectorAll('button')).filter(function (b) { return b.textContent.trim() === txt && b.getClientRects().length; })[0] || null; }; };
  var nada = function () {};
  var EMAIL = { PAIVA: 'sd.paiva.exemplo@bombeiros.pe.gov.br', NERY: 'sd.nery.exemplo@bombeiros.pe.gov.br' };
  var NOVA = 'Bombeiro#2027';                               // a senha que os dois criam no vídeo (aparece em bolinhas)
  var S = { senha: '', mensagem: '', email: null, codigo: '' };   // o que só se conhece na hora: a senha provisória, a mensagem pronta e o e-mail com o código

  // ---------- a Seção de Pessoal ----------
  var cartao = function (rota) { return function () { return R.qq('main a[href="' + rota + '"]').filter(function (a) { return a.getClientRects().length; }).pop() || null; }; };
  var busca = q('#busca-peculio');
  var achado = function (nome) { return function () { return R.qq('a[href^="/peculio/militar/"]').filter(function (a) { return a.textContent.indexOf(nome) >= 0 && a.getClientRects().length; })[0] || null; }; };
  var acesso = q('#pf-sec-acesso');
  var gerar = botao('Gerar senha provisória', acesso);
  var janela = function () { var l = R.qq('[role="dialog"]'); return l[l.length - 1] || null; };
  var daSenha = function () { var j = janela(); return j ? j.querySelector('p.font-mono') : null; };
  var doZap = function () { var j = janela(); return j ? j.querySelector('[role="region"]') : null; };
  var guarda = function () { var s = daSenha(), z = doZap(); if (s) S.senha = s.textContent.trim(); if (z) S.mensagem = z.innerText.trim(); };

  // ---------- as telas de entrar ----------
  var titulo = function (txt) { return function () { var h = R.q('h1'); return !!h && h.textContent.indexOf(txt) >= 0; }; };
  var cartaoDeEntrar = function () { var f = R.q('form'); return f ? f.parentElement : null; };
  var ligacao = function (rota) { return q('a[href="' + rota + '"]'); };
  var enviar = function () { return R.q('form button[type="submit"]'); };
  var requisitos = q('ul[aria-label="Requisitos da senha"]');
  var cumpridos = function () { var u = requisitos(); return !!u && (u.textContent.match(/cumprido/g) || []).length === 2; };
  var aviso = function (txt) { return function () { return R.com(txt, 'p'); }; };
  var emCasa = function (quem) { return function () { var h = R.q('h1'); return R.W().location.pathname === '/' && !!h && h.textContent.indexOf(quem) >= 0; }; };

  // ---------- as ilustrações (fora do site) ----------
  var escapa = function (t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
  var encheOZap = function (e) { e.querySelector('.msg').innerHTML = escapa(S.mensagem).split(window.ENDERECO_DO_SITE).join('<a>' + window.ENDERECO_DO_SITE + '</a>'); };
  var linkDoZap = function () { return document.querySelector('#zap .msg a'); };
  var buscaOEmail = function () { fetch('/api/_video/email').then(function (r) { return r.json(); }).then(function (m) { if (m) { S.email = m; S.codigo = (m.texto.match(/\d{6}/) || [''])[0]; } }); };
  var encheOCorreio = function (e) { e.querySelector('h3').textContent = S.email.assunto; e.querySelector('.corpo').innerHTML = S.email.html; };

  // ---------- 1 ----------
  R.cap('Na Seção de Pessoal');
  R.diz('Primeira vez no sistema? Há dois jeitos de entrar: com a senha que a Seção de Pessoal manda, ou com um código no seu e-mail.');
  var daSp = 'A Seção de Pessoal gera a senha provisória na ficha do militar, no Pecúlio Digital.';
  R.toca(cartao('/peculio'), { texto: daSp, espera: function () { return !!busca(); } });
  R.digita(busca, 'PAIVA', { espera: function () { return !!achado('PAIVA')(); } });
  R.toca(achado('PAIVA'), { espera: function () { return !!gerar(); } });
  R.diz(daSp, { dur: 4.2, foco: acesso, rolaDur: 1.4 });
  R.toca(gerar, { espera: function () { return !!daSenha() && !!doZap(); } });
  R.diz('Ela vale 7 dias e aparece só uma vez.', { antes: guarda, esperaAntes: function () { return !!S.senha; }, foco: function () { var s = daSenha(); return s ? [s, s.nextElementSibling] : null; }, margem: 10 });
  var daMensagem = 'A mensagem para o WhatsApp já vem pronta: é só copiar e mandar.';
  R.diz(daMensagem, { foco: doZap, margem: 8 });
  R.toca(botao('Copiar', janela), { texto: daMensagem, espera: function () { return !!botao('Copiada', janela)(); } });
  R.toca(botao('Já entreguei', janela), { espera: function () { return !janela(); } });

  // ---------- 2 ----------
  R.cap('No celular do militar');
  R.conta(null, { texto: 'No celular do militar: a mensagem chegou.', quem: ['Agora, no celular do militar', 'Sd PAIVA', 'recebeu a mensagem da Seção de Pessoal'], abre: '/entrar', pronto: function () { return !!R.q('#email'); } });
  var doLink = 'Toque no link, entre com o e-mail e a senha provisória.';
  R.diz(doLink, { ilustra: 'zap', enche: encheOZap, dur: 5 });
  R.toca(linkDoZap, { ilustra: 'zap', texto: doLink, semRolar: true, faz: nada });
  R.digita(q('#email'), EMAIL.PAIVA, { texto: doLink, cada: .07 });
  R.digita(q('#senha'), function () { return S.senha; }, { letras: 14, cada: .1 });
  // o "Entrar" toca a animação de entrada do site: o passo não espera nada, e a pausa deixa a animação correr no tempo do vídeo
  R.toca(enviar, { nome: 'Entrar' });
  R.pausa(3.2);
  var daSenhaNova = 'Antes de tudo, o sistema pede a sua senha: no mínimo 10 caracteres, digitada duas vezes.';
  R.diz(daSenhaNova, { antes: nada, esperaAntes: function () { return !!R.q('#nova'); }, curto: true, foco: function () { var n = R.q('#nova'); return n ? n.closest('form') || n.parentElement : null; }, margem: 8 });
  R.digita(q('#nova'), NOVA, { texto: daSenhaNova, cada: .12 });
  R.digita(q('#repita'), NOVA, { cada: .12, espera: cumpridos });
  R.diz(daSenhaNova, { dur: 3.2, foco: requisitos, margem: 8 });
  R.toca(botao('Salvar senha'), { espera: emCasa('PAIVA') });
  R.diz('Pronto: o Sd PAIVA está dentro.', { dur: 3.2, foco: q('h1'), margem: 10 });

  // ---------- 3 ----------
  R.cap('Pelo código no e-mail');
  R.conta(null, { texto: 'Outro jeito: sozinho, pelo e-mail.', quem: ['Outro militar, outro jeito', 'Sd NERY', 'não recebeu senha: entra pelo e-mail'], abre: '/entrar', pronto: function () { return !!R.q('#email'); } });
  var doPrimeiro = 'Não recebeu senha? Na tela de entrar, toque em Primeiro acesso e digite o seu e-mail institucional.';
  R.diz(doPrimeiro, { curto: true, foco: ligacao('/primeiro-acesso'), margem: 10 });
  R.toca(ligacao('/primeiro-acesso'), { espera: function () { return titulo('Primeiro acesso')() && !!R.q('#email'); } });
  R.digita(q('#email'), EMAIL.NERY, { texto: doPrimeiro, cada: .07 });
  R.toca(botao('Enviar código'), { espera: function () { return !!R.q('#codigo'); } });
  R.diz('O e-mail pode levar até duas horas. Olhe também o spam.', { foco: varios(aviso('Se este e-mail estiver na ficha'), aviso('O e-mail pode levar até 2 horas')), margem: 8 });

  // ---------- 4 ----------
  R.cap('Criar a senha com o código');
  var doCodigo = 'Digite o código, crie a senha e pronto: você já entra.';
  R.diz('O código chega no e-mail institucional: são 6 números.', { ilustra: 'correio', antes: buscaOEmail, esperaAntes: function () { return !!S.codigo; }, enche: encheOCorreio, dur: 5.4 });
  R.digita(q('#codigo'), function () { return S.codigo; }, { texto: doCodigo, letras: 6, cada: .18 });
  R.digita(q('#senha-nova'), NOVA, { cada: .12 });
  R.digita(q('#senha-repita'), NOVA, { cada: .12, espera: cumpridos });
  R.diz('Pediu mais de uma vez? Qualquer um dos três últimos códigos serve. O código vale 7 dias.', { foco: varios(botao('Pedir outro código'), botao('Usar outro e-mail')), margem: 8 });
  R.toca(botao('Criar senha e entrar'), { texto: doCodigo, espera: emCasa('NERY') });
  R.diz(doCodigo, { dur: 3, foco: q('h1'), margem: 10 });

  // ---------- 5 ----------
  R.cap('Esqueci minha senha');
  var doEsqueci = 'Esqueceu a senha? É o mesmo caminho: Esqueci minha senha, o código no e-mail e a senha nova.';
  R.conta(null, { texto: doEsqueci, quem: ['Tempos depois', 'Sd NERY', 'esqueceu a senha'], abre: '/entrar', pronto: function () { return !!R.q('#email'); } });
  R.toca(ligacao('/esqueci-a-senha'), { texto: doEsqueci, espera: function () { return titulo('Esqueci minha senha')() && !!R.q('#email'); } });
  R.digita(q('#email'), EMAIL.NERY, { cada: .07 });
  R.toca(botao('Enviar código'), { espera: function () { return !!R.q('#codigo'); } });
  R.diz(doEsqueci, { dur: 4.4, foco: varios(q('#codigo'), q('#senha-repita')), margem: 10 });

  // ---------- 6 ----------
  R.cap('Lá dentro');
  var daCasa = 'Lá dentro, a tela inicial mostra os seus próximos serviços.';
  R.conta(EMAIL.NERY, { senha: NOVA, texto: daCasa, quem: ['Com a senha criada', 'Sd NERY', 'já está dentro'], abre: '/', pronto: emCasa('NERY') });
  R.diz(daCasa, { dur: 4.4, foco: function () { var a = R.q('main a[href="/minha-escala"]'); return a ? a.closest('section') : null; }, margem: 6 });
  var daEscala = 'Em Ver a minha escala ficam os serviços e as permutas.';
  R.toca(function () { return R.texto('Ver a minha escala', 'a'); }, { texto: daEscala, espera: function () { return !!R.q('#me-aba-servicos'); } });
  R.diz(daEscala, { dur: 4.2, foco: varios(q('#me-aba-servicos'), q('#me-aba-permutas')), margem: 8 });
  var daFicha = 'Na Minha ficha, os seus dados e, logo no começo, o Trocar senha.';
  // de volta à tela inicial: na Minha escala o celular mostra o botão do menu (o brasão que leva ao início só aparece nas telas sem menu)
  var aVista = function (e) { if (!e) return false; var b = e.getBoundingClientRect(); return b.width > 4 && b.height > 4 && b.left >= 0 && b.left < 390; };
  var umAVista = function (sel) { return R.qq(sel).filter(aVista)[0] || null; };
  R.toca(function () { return umAVista('a[aria-label="Ir para o início"]') || umAVista('button[aria-label="Abrir menu"]'); }, { texto: daFicha, espera: function () { return emCasa('NERY')() || !!umAVista('button[aria-label="Fechar menu"]'); } });
  R.toca(function () { return emCasa('NERY')() ? null : umAVista('nav a[href="/"]') || umAVista('a[href="/"]'); }, { opcional: true, espera: emCasa('NERY') });
  R.toca(cartao('/minha-ficha'), { espera: function () { return !!R.q('section[aria-label="Senha"]'); } });
  R.diz(daFicha, { dur: 4.6, foco: q('section[aria-label="Senha"]'), margem: 8 });

  // ---------- 7 ----------
  R.cap('Resumindo');
  R.diz('Resumindo: com a senha provisória, toque no link da mensagem, entre e crie a sua senha.', { dur: 6.5 });
  R.diz('Sem senha: Primeiro acesso, o e-mail institucional e o código, que pode levar até 2 horas. Olhe o spam.', { dur: 7.5 });
  R.diz('Esqueceu? Esqueci minha senha, pelo mesmo caminho. A senha tem no mínimo 10 caracteres. Não chegou o e-mail? Procure a Seção de Pessoal.', { dur: 9.5 });
};
