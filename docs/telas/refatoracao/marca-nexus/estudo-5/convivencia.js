// A convivência da marca Nexus com os brasões, lugar por lugar: como está hoje e a proposta.
// Os trechos de tela são recriados com as medidas do site (origin/main de 30/12/2026); o que não é marca nem brasão está simplificado.
const s = (id, t) => `<svg ${t ? `width="${t}" height="${t}"` : ''} aria-hidden="true"><use href="#${id}"/></svg>`;
const B2 = '../../img/brasao-2gb.png';
const BC = '../../img/brasao-cbmpe.png';
// a assinatura no tamanho pedido (px da letra; o símbolo tem 1,12 vez isso). Com o símbolo de 32 px para baixo, o cabo é o liso
const assina = (px, cls = '') => `<span class="assinatura l-caixa ${cls}" style="font-size:${px}px">${s(px * 1.12 <= 32 ? 'marca-p' : 'marca')}<span class="nome">NEXUS</span></span>`;
const simbolo = (px) => s(px <= 32 ? 'marca-p' : 'marca', px);
const quadro = (selo, dentro, nota = '', cls = '') => `<figure class="quadro ${cls}"><figcaption class="selo ${/^Hoje/.test(selo) ? 'hoje' : ''}">${selo}</figcaption><div class="moldura">${dentro}</div>${nota ? `<p class="nota">${nota}</p>` : ''}</figure>`;

/* ---------- entrar ---------- */
const cartaoDeEntrar = `
  <div class="login">
    <header><b>Entrar</b><span>Use o e-mail cadastrado pela sua seção.</span></header>
    <div class="campos"><label>E-mail<i></i></label><label>Senha<i></i></label><span class="botao">Entrar</span><span class="elos"><u>Esqueci minha senha</u><u>Primeiro acesso</u></span></div>
  </div>`;
const entrar = (marca) => `<div class="entrar"><img class="foto" src="../../img/quartel.jpg" alt=""><div class="marca c-branco">${marca}</div>${cartaoDeEntrar}</div>`;
const entrarHoje = entrar(`<img class="brasao-grande" src="${B2}" alt=""><p class="nome-antigo">Sistema de Gestão - 2º GB</p><p class="linha">2º Grupamento de Bombeiros · Corpo de Bombeiros Militar de Pernambuco</p>`);
const entrarA = entrar(`${assina(76)}<p class="dono"><img src="${BC}" alt=""><span><b>Sistema Integrado de Gestão</b>Corpo de Bombeiros Militar de Pernambuco</span></p>`);
const entrarB = entrar(`<div class="lado-a-lado"><img src="${BC}" alt=""><i></i><span>${assina(60)}<span class="linha">Sistema Integrado de Gestão<br>Corpo de Bombeiros Militar de Pernambuco</span></span></div>`);

const celular = (marca) => `<div class="fone"><div class="entrar-cel"><img class="foto" src="../../img/quartel.jpg" alt=""><div class="marca c-branco">${marca}</div><div class="login"><header><b>Entrar</b><span>Use o e-mail cadastrado pela sua seção.</span></header><div class="campos"><label>E-mail<i></i></label><label>Senha<i></i></label><span class="botao">Entrar</span></div></div></div></div>`;
const celHoje = celular(`<p class="nome-antigo">Sistema de Gestão <span style="white-space:nowrap">- 2º GB</span></p><p class="linha">2º Grupamento de Bombeiros · Corpo de Bombeiros Militar de Pernambuco</p><img class="lado" src="${B2}" alt="">`);
const celA = celular(`<span class="nome-antigo">${assina(36)}</span><p class="linha">Sistema Integrado de Gestão · Corpo de Bombeiros Militar de Pernambuco</p><img class="lado" src="${BC}" alt="">`);

/* ---------- menu ---------- */
const itens = ['Início', 'Minha escala', 'Escala do mês', 'Efetivo do dia', 'Grade geral', 'Militares'];
const listaDoMenu = (recolhido) => `<div class="t-botoes">${recolhido ? '<span>Abrir</span>' : '<span>Recolher</span><span>Esconder</span>'}</div><div class="t-itens">${itens.map((n, i) => `<span class="t-item ${i === 2 ? 'ativo' : ''}"><i></i>${recolhido ? '' : n}</span>`).join('')}</div>`;
const unidade = (linha) => `<div class="t-marca"><img src="${B2}" alt=""><span><b>1ª SB</b>${linha ? `<small>${linha}</small>` : ''}</span></div>`;
const menu = (alto, baixo = '') => `<div class="trilho c-branco">${alto}${listaDoMenu(false)}${baixo}</div>`;
const menuRecolhido = (alto, baixo = '') => `<div class="trilho recolhido c-branco">${alto}${listaDoMenu(true)}${baixo}</div>`;
const menuHoje = menu(unidade('Sistema de Gestão - 2º GB')) + menuRecolhido(unidade(''));
const menuA = menu(`<div class="t-nexus">${assina(23)}</div>${unidade('2º GB')}`) + menuRecolhido(`<div class="t-nexus">${simbolo(30)}</div>${unidade('')}`);
const menuB = menu(unidade('2º GB'), `<div class="t-nexus pe">${assina(19)}</div>`) + menuRecolhido(unidade(''), `<div class="t-nexus pe">${simbolo(26)}</div>`);

/* ---------- barra do topo ---------- */
const caminho = (comBrasao) => `<span class="caminho">${comBrasao ? `<img src="${B2}" alt="">` : ''}<span>CBMPE</span><em>›</em><span>2º GB</span><em>›</em><b>1ª SB</b></span>`;
const conta = '<span class="conta"><i>TA</i><span><b>CB Tavares</b><small>Escalante</small></span></span>';
const topoHoje = `<div class="topo c-claro"><span class="t-esq"><img src="${B2}" alt=""><strong>Sistema de Gestão - 2º GB</strong></span><span class="fio"></span>${caminho(false)}${conta}</div>`;
const topo = (cls, largura = '') => `<div class="topo ${cls} ${largura}"><span class="t-esq">${largura ? simbolo(30) : assina(23)}</span><span class="fio"></span>${caminho(true)}${conta}</div>`;

/* ---------- rodapé ---------- */
const endereco = '<span>Rua do Exemplo, 100, Centro</span><span>Cidade Modelo, PE</span>';
const rodapeHoje = `<div class="rodape"><i class="refletiva"></i><div class="r-bloco"><img src="${BC}" alt=""><div><b>Sistema de Gestão - 2º GB</b><span>2º Grupamento de Bombeiros</span>${endereco}</div></div></div>`;
const rodapeNovo = `<div class="rodape c-escuro"><i class="refletiva"></i><div class="r-bloco"><img src="${BC}" alt=""><div><b>2º Grupamento de Bombeiros</b><span>Corpo de Bombeiros Militar de Pernambuco</span>${endereco}</div></div><div class="r-pe">${assina(18)}<span>Sistema Integrado de Gestão do CBMPE</span></div></div>`;

/* ---------- documentos ---------- */
const folha = (pe) => `
  <div class="folha">
    <header><img src="${BC}" alt=""><div><span>ESTADO DE PERNAMBUCO</span><span>SECRETARIA DE DEFESA SOCIAL</span><b>Corpo de Bombeiros Militar de Pernambuco</b><b class="menor">2º Grupamento de Bombeiros · 1ª Seção de Bombeiros</b></div><p><b>Publicada</b>em 30/12/2026</p></header>
    <h4>Escala de serviço</h4><p class="sub">Dezembro de 2026</p>
    <div class="linhas"><i></i><i></i><i></i><i></i></div>
    <footer>${pe}<span>Página 1 de 2</span></footer>
  </div>`;
const folhaHoje = folha('<span><span>Gerado pelo Sistema de Escalas em <b>30/12/2026, 10h12</b>, por CB Tavares</span></span>');
const folhaNova = folha(`<span class="c-mono">${s('marca-p', 13)}<span>Gerado pelo Nexus em <b>30/12/2026, 10h12</b>, por CB Tavares</span></span>`);

/* ---------- aba e celular ---------- */
const aba = (icone, titulo) => `<div class="aba larga"><span>${icone}<em>${titulo}</em></span></div>`;
const icone = (fundo, nome, cls = '') => `<figure><span class="app ${fundo} ${cls}">${s('marca', 48)}</span><figcaption>${nome}</figcaption></figure>`;

document.getElementById('prancha').innerHTML = `
  <header class="abre">
    <h1>Nexus e os brasões: a convivência</h1>
    <p>Hoje o brasão do 2º GB faz o papel de marca do sistema: está na tela de entrar, no menu e na barra do topo. Com o Nexus valendo para todo o CBMPE, cada desenho passa a dizer uma coisa só. Esta prancha mostra, lugar por lugar, como está hoje e como ficaria.</p>
    <p>Os trechos de tela usam as medidas do site. O que não é marca nem brasão está simplificado, e os nomes são inventados. A marca está na <a href="../index.html">prancha da marca</a>.</p>
  </header>

  <section class="papeis">
    <article class="claro"><div class="c-claro">${s('marca', 76)}</div><h3>O Nexus é o sistema</h3><p>Aparece onde a pessoa precisa reconhecer a ferramenta: tela de entrar, menu, barra do topo, aba do navegador e ícone do celular.</p></article>
    <article class="claro"><div><img src="${BC}" alt="" width="76" height="76"></div><h3>O brasão do CBMPE é a Corporação</h3><p>Diz de quem é o sistema e quem assina o papel: tela de entrar, rodapé e cabeçalho dos documentos.</p></article>
    <article class="claro"><div><img src="${B2}" alt="" width="76" height="76"></div><h3>O brasão da unidade é onde a pessoa trabalha</h3><p>Anda junto do nome da unidade: no menu e no caminho da unidade, na barra do topo.</p></article>
  </section>
  <p class="regra-geral"><b>A regra:</b> a marca e os brasões nunca se fundem num desenho só. Quando ficam lado a lado, um fio os separa, e cada um guarda o seu respiro. Na tela a marca vem primeiro; no documento, o brasão.</p>

  <section class="lugar">
    <header><h2>Tela de entrar</h2><p>Vale também para o primeiro acesso e para “Esqueci minha senha”. O brasão do 2º GB sai daqui, porque antes de entrar o sistema ainda não sabe de que unidade a pessoa é. Entram o Nexus e o brasão do CBMPE. São duas propostas.</p></header>
    ${quadro('Hoje', entrarHoje, 'O brasão do 2º GB e o nome “Sistema de Gestão - 2º GB”.', 'largo')}
    ${quadro('Proposta A: o Nexus conduz', entrarA, 'A marca grande. Embaixo, menor, o brasão do CBMPE com o nome da Corporação, como quem assina. É a que recomendo: a pessoa vê primeiro onde está entrando.', 'largo')}
    ${quadro('Proposta B: lado a lado', entrarB, 'O brasão e a marca na mesma altura, com um fio entre eles. A Corporação ganha mais peso; a marca perde tamanho e a linha fica mais cheia.', 'largo')}
    <div class="trinca fones">
      ${quadro('Hoje, no celular', celHoje)}
      ${quadro('Proposta A, no celular', celA, 'A marca à esquerda e o brasão do CBMPE no lugar onde hoje fica o do 2º GB.')}
    </div>
  </section>

  <section class="lugar">
    <header><h2>Menu</h2><p>Hoje o alto do menu mostra o brasão do 2º GB, a unidade da pessoa e o nome do sistema em letra pequena. Cada quadro traz o menu aberto e o recolhido. São duas propostas.</p></header>
    <div class="trinca">
      ${quadro('Hoje', menuHoje, 'O brasão, a unidade e “Sistema de Gestão - 2º GB”.')}
      ${quadro('Proposta A: a marca no alto', menuA, 'O Nexus em cima; logo abaixo, o brasão com a unidade. No lugar do nome do sistema, em letra pequena, entra a unidade de cima. É a que recomendo: o sistema e a unidade ficam em linhas separadas.')}
      ${quadro('Proposta B: a marca no pé', menuB, 'O alto continua só da unidade, como hoje, e o Nexus vai para o pé do menu. Mexe menos, mas a marca some quando o menu é longo e a tela é baixa.')}
    </div>
  </section>

  <section class="lugar">
    <header><h2>Barra do topo</h2><p>O brasão com o nome do sistema aparece na barra do topo na tela inicial, na Minha ficha e quando o menu está escondido. Na proposta, o Nexus ocupa esse lugar e o brasão passa para junto do caminho da unidade.</p></header>
    ${quadro('Hoje', topoHoje, '', 'largo')}
    ${quadro('Proposta', topo('c-claro'), 'A marca deitada, o fio e, depois dele, o brasão da unidade abrindo o caminho.', 'largo')}
    ${quadro('Proposta, no tema escuro', topo('c-escuro noite'), 'A tela inicial abre no tema escuro: o cabo vai para a cor brasa e o mosquetão para a prata.', 'largo')}
    ${quadro('Proposta, em tela estreita', topo('c-claro', 'estreita'), 'Quando falta largura, fica só o símbolo, como hoje fica só o brasão.', 'largo')}
  </section>

  <section class="lugar">
    <header><h2>Rodapé da tela inicial</h2><p>O rodapé já usa o brasão do CBMPE, e ele continua. Muda o texto ao lado: hoje o título é o nome do sistema; na proposta, o brasão fica com o nome e o endereço da unidade, e o Nexus assina numa linha própria.</p></header>
    <div class="trinca dois">
      ${quadro('Hoje', rodapeHoje)}
      ${quadro('Proposta', rodapeNovo, 'O brasão fala da unidade e da Corporação; a marca fala do sistema.')}
    </div>
  </section>

  <section class="lugar">
    <header><h2>Documentos</h2><p>O cabeçalho dos documentos é da Corporação e não muda: nem nos PDFs do servidor (brasão do CBMPE), nem na ficha do militar (CBMPE e 2º GB). O Nexus entra só no pé, onde hoje está escrito o nome do sistema, pequeno e em uma cor.</p></header>
    <div class="trinca dois">
      ${quadro('Hoje', folhaHoje, 'No pé: “Gerado pelo Sistema de Escalas em…”.')}
      ${quadro('Proposta', folhaNova, 'No pé: o símbolo em uma cor e “Gerado pelo Nexus em…”. Na ficha do militar, a frase do pé troca “no Sistema de Gestão do 2º GB” por “no Nexus”.')}
    </div>
  </section>

  <section class="lugar">
    <header><h2>Aba do navegador e ícone do celular</h2><p>Hoje a aba não tem ícone nenhum, e o sistema não tem ícone para a tela do celular. Aqui a marca entra sozinha, sem brasão.</p></header>
    <div class="trinca dois">
      ${quadro('Hoje', aba('<i class="globo"></i>', 'Escala do mês · Sistema de Gestão - 2º GB'), 'O navegador mostra o ícone genérico dele.')}
      ${quadro('Proposta', `<div class="c-claro">${aba(s('marca-p', 16), 'Escala do mês · Nexus')}</div>`, 'O símbolo com o cabo liso e o nome curto.')}
    </div>
    <div class="quadro"><p class="selo">Ícone do celular: três fundos</p><div class="moldura icones"><div class="celular">${icone('vinho', 'Vinho')}${icone('claro', 'Claro', 'borda')}${icone('escuro', 'Escuro')}</div></div><p class="nota">Recomendo o vinho: é a cor do sistema e a que mais se destaca entre os outros ícones do celular.</p></div>
  </section>

  <section class="lugar">
    <header><h2>O que não muda, e o que depende de outra entrega</h2></header>
    <div class="trinca dois listas">
      <div class="claro"><h3>Não muda</h3><ul>
        <li><b>Enquete dos destaques.</b> Ali o brasão do 2º GB é a medalha da unidade, e não a marca do sistema.</li>
        <li><b>Cabeçalho dos documentos.</b> Continua só com os brasões e os dizeres da Corporação.</li>
      </ul></div>
      <div class="claro"><h3>Depende de outra entrega</h3><ul>
        <li><b>Brasão por unidade.</b> Hoje o brasão do 2º GB é uma imagem fixa. Para outras unidades, o brasão precisa virar cadastro; enquanto a unidade não tiver o seu, entra o do CBMPE.</li>
        <li><b>Foto da tela de entrar.</b> É a do quartel do 2º GB. Com o sistema para todo o CBMPE, a foto pede outra decisão.</li>
        <li><b>O nome escrito.</b> “Sistema de Gestão - 2º GB” também está no título da aba, no remetente dos e-mails e no pé dos PDFs. Trocar por Nexus só com a sua ordem.</li>
        <li><b>Arquivo do brasão do CBMPE.</b> O que o sistema tem é pequeno (96 px). Na proposta B da tela de entrar ele já aparece no limite; para usos maiores, precisa de um arquivo melhor.</li>
      </ul></div>
    </div>
  </section>

  <section class="fecho"><h2>O que recomendo</h2><p>Tela de entrar: proposta A. Menu: proposta A. Barra do topo, rodapé, documentos e aba: a proposta única de cada um. Ícone do celular: fundo vinho. A frase “Sistema Integrado de Gestão” continua sendo proposta minha e espera a sua decisão.</p></section>`;
