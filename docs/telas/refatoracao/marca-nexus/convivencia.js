// A convivência da marca Nexus com os brasões, lugar por lugar: como está hoje e a proposta.
// Os trechos de tela são recriados com as medidas do site (origin/main de 30/12/2026); o que não é marca nem brasão está simplificado.
const s = (id, t) => `<svg ${t ? `width="${t}" height="${t}"` : ''} aria-hidden="true"><use href="#${id}"/></svg>`;
const B2 = '../img/brasao-2gb.png';
const BC = '../img/brasao-cbmpe.png';
// a assinatura no tamanho pedido (px da letra; o símbolo tem 1,12 vez isso). Com o símbolo de 32 px para baixo, o cabo é o liso
const assina = (px, cls = '') => `<span class="assinatura l-caixa ${cls}" style="font-size:${px}px">${s(px * 1.12 <= 32 ? 'marca-p' : 'marca')}<span class="nome">NEXUS</span></span>`;
const simbolo = (px) => s(px <= 32 ? 'marca-p' : 'marca', px);
const quadro = (selo, dentro, nota = '', cls = '') => `<figure class="quadro ${cls}"><figcaption class="selo ${/^Hoje/.test(selo) ? 'hoje' : ''}">${selo}</figcaption><div class="moldura">${dentro}</div>${nota ? `<p class="nota">${nota}</p>` : ''}</figure>`;

/* ---------- menu ---------- */
// os itens são os do módulo de Escalas no site; o desenho deles está simplificado
const ITENS = ['Efetivo do dia', 'Grade geral', 'Escala do mês', 'Painel do mês', 'Voluntariado', 'Militares'];
const listaDoMenu = (recolhido) => `<div class="t-botoes"><span>${recolhido ? 'Abrir' : 'Recolher'}</span><span>Esconder</span></div><div class="t-itens">${ITENS.map((n, i) => `<span class="t-item ${i === 1 ? 'ativo' : ''}"><i></i>${n}</span>`).join('')}</div>`;
const alto = (l1, l2 = '', cls = '') => `<div class="t-marca ${cls}"><img src="${B2}" alt=""><span><b>${l1}</b>${l2 ? `<small>${l2}</small>` : ''}</span></div>`;
const menu = (a, cls = '') => `<div class="trilho c-branco ${cls}">${a}${listaDoMenu(cls === 'recolhido')}</div>`;
const soAlto = (a, cls = '') => `<div class="trilho c-branco so-alto ${cls}">${cls === 'gaveta' ? `<div class="linha-do-alto">${a}<span class="fecha-gaveta">×</span></div>` : a}</div>`;
const menuHoje = menu(alto('1ª SB', 'Sistema de Gestão - 2º GB')) + menu(alto('1ª SB'), 'recolhido');
const menuNovo = menu(alto('Escalas', 'Sistema Nexus')) + menu(alto('Escalas'), 'recolhido');
const caso = (dentro, nota) => `<figure>${dentro}<figcaption class="nota">${nota}</figcaption></figure>`;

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
const folhaNova = folha(`<span class="c-mono">${s('marca-p', 13)}<span>Gerado pelo Sistema Nexus em <b>30/12/2026, 10h12</b>, por CB Tavares</span></span>`);

/* ---------- aba e celular ---------- */
const aba = (icone, titulo) => `<div class="aba larga"><span>${icone}<em>${titulo}</em></span></div>`;
const icone = (fundo, nome, cls = '') => `<figure><span class="app ${fundo} ${cls}">${s('marca', 48)}</span><figcaption>${nome}</figcaption></figure>`;

document.getElementById('prancha').innerHTML = `
  <header class="abre">
    <h1>Nexus e os brasões: a convivência</h1>
    <p>Hoje o brasão do 2º GB faz o papel de marca do sistema: está na tela de entrar, no menu e na barra do topo. Com o Nexus valendo para todo o CBMPE, cada desenho passa a dizer uma coisa só. Esta prancha mostra, lugar por lugar, como está hoje e como ficou decidido em 30/12/2026.</p>
    <p>Os trechos de tela usam as medidas do site. O que não é marca nem brasão está simplificado, e os nomes são inventados. A marca está na <a href="index.html">prancha da marca</a>.</p>
  </header>

  <section class="papeis">
    <article class="claro"><div class="c-claro">${s('marca', 76)}</div><h3>O Nexus é o sistema</h3><p>Aparece onde a pessoa precisa reconhecer a ferramenta: tela de entrar, barra do topo, rodapé, aba do navegador e ícone do celular.</p></article>
    <article class="claro"><div><img src="${BC}" alt="" width="76" height="76"></div><h3>O brasão do CBMPE é a Corporação</h3><p>Diz de quem é o sistema e quem assina o papel: tela de entrar, rodapé e cabeçalho dos documentos.</p></article>
    <article class="claro"><div><img src="${B2}" alt="" width="76" height="76"></div><h3>O brasão da unidade é onde a pessoa trabalha</h3><p>Fica no alto do menu e no caminho da unidade, na barra do topo. O nome da unidade aparece só no caminho.</p></article>
  </section>
  <p class="regra-geral"><b>A regra:</b> a marca e os brasões nunca se fundem num desenho só. Quando ficam lado a lado, um fio os separa, e cada um guarda o seu respiro. Na tela de entrar e no documento, o brasão do CBMPE vem primeiro; na barra do topo, a marca.</p>

  <section class="lugar">
    <header><h2>Tela de entrar</h2><p>O brasão do CBMPE, um traço e o Nexus com a descrição, numa coluna vinho escuro ao lado da cena do combate. Antes do login aparece só a mangueira, vazia, e não sai água do esguicho: o engate e a água só aparecem depois do Entrar, na <a href="../entrada-v3/index.html">animação de entrada</a>. Saem a foto do quartel, o brasão e o nome do 2º GB. Vale também para o primeiro acesso e para “Esqueci minha senha”. As outras combinações estão no <a href="entrar.html">estudo da tela de entrar</a>.</p></header>
    <div class="quadro largo"><p class="selo">Aprovada, no computador e no celular</p><div class="moldura solta">${par('foto', 'vinho-escuro')}</div></div>
  </section>

  <section class="lugar">
    <header><h2>Menu</h2><p>O brasão da unidade continua. A primeira linha passa a dizer em que módulo a pessoa está, e a segunda troca “Sistema de Gestão - 2º GB” por “Sistema Nexus”. A unidade sai do menu: ela já está no caminho da barra do topo. Cada quadro traz o menu aberto e o recolhido.</p></header>
    <div class="trinca dois">
      ${quadro('Hoje', menuHoje, 'A unidade em destaque e o nome antigo do sistema embaixo. O menu não diz em que módulo a pessoa está.', 'menus')}
      ${quadro('Novo, como você pediu', menuNovo, 'As duas linhas ficam na letra e no tamanho de hoje, e sobra espaço. Recolhido, fica o brasão com o nome do módulo.', 'menus')}
    </div>
    <div class="quadro"><p class="selo">Outros casos</p><div class="casos">
      ${caso(soAlto(alto('Configurações', 'Sistema Nexus')), 'O nome curto mais comprido.')}
      ${caso(soAlto(alto('Escalas', 'Sistema Nexus'), 'gaveta'), 'No celular, com o botão de fechar.')}
      ${caso(soAlto(alto('Confecção de escalas', 'Sistema Nexus')), 'A outra possibilidade: o nome inteiro, igual ao da tela inicial. Este cabe; “Visualização de escalas” passa 5 px da largura e sairia cortado.')}
    </div></div>
    <div class="quadro"><p class="selo">O nome de cada módulo no menu</p><div class="nomes"><table>
      <thead><tr><th>Na tela inicial</th><th>No menu</th></tr></thead>
      <tbody>
        <tr><td>Confecção de escalas</td><td><b>Escalas</b></td></tr>
        <tr><td>Visualização de escalas</td><td><b>Visualização</b></td></tr>
        <tr><td>Pecúlio Digital</td><td><b>Pecúlio</b></td></tr>
        <tr><td>Meu voluntariado</td><td><b>Voluntariado</b></td></tr>
        <tr><td>Instruções, Ocorrências, Minha ficha, Configurações</td><td>O nome que já têm</td></tr>
      </tbody>
    </table></div><p class="nota">Os nomes curtos são proposta minha, a partir do “Escalas” que você escreveu. Um detalhe: o menu do módulo Escalas já tem um item chamado “Escalas” (o cadastro das escalas), que fica com o mesmo nome do alto do menu.</p></div>
  </section>

  <section class="lugar">
    <header><h2>Barra do topo</h2><p>O brasão com o nome do sistema aparece na barra do topo na tela inicial, na Minha ficha e quando o menu está escondido. O Nexus passa a ocupar esse lugar, e o brasão vai para junto do caminho da unidade.</p></header>
    ${quadro('Hoje', topoHoje, '', 'largo')}
    ${quadro('Aprovada', topo('c-claro'), 'A marca deitada, o fio e, depois dele, o brasão da unidade abrindo o caminho.', 'largo')}
    ${quadro('Aprovada, no tema escuro', topo('c-escuro noite'), 'A tela inicial abre no tema escuro: o cabo vai para a cor brasa e o mosquetão para a prata.', 'largo')}
    ${quadro('Aprovada, em tela estreita', topo('c-claro', 'estreita'), 'Quando falta largura, fica só o símbolo, como hoje fica só o brasão.', 'largo')}
  </section>

  <section class="lugar">
    <header><h2>Rodapé da tela inicial</h2><p>O rodapé já usa o brasão do CBMPE, e ele continua. Muda o texto ao lado: hoje o título é o nome do sistema; com a mudança, o brasão fica com o nome e o endereço da unidade, e o Nexus assina numa linha própria.</p></header>
    <div class="trinca dois">
      ${quadro('Hoje', rodapeHoje)}
      ${quadro('Aprovada', rodapeNovo, 'O brasão fala da unidade e da Corporação; a marca fala do sistema.')}
    </div>
  </section>

  <section class="lugar">
    <header><h2>Documentos</h2><p>O cabeçalho dos documentos é da Corporação e não muda: nem nos PDFs do servidor (brasão do CBMPE), nem na ficha do militar (CBMPE e 2º GB). O Nexus entra só no pé, onde hoje está escrito o nome do sistema, pequeno e em uma cor.</p></header>
    <div class="trinca dois">
      ${quadro('Hoje', folhaHoje, 'No pé: “Gerado pelo Sistema de Escalas em…”.')}
      ${quadro('Aprovada', folhaNova, 'No pé: o símbolo em uma cor e “Gerado pelo Sistema Nexus em…”. Na ficha do militar, a frase do pé troca “no Sistema de Gestão do 2º GB” por “no Sistema Nexus”.')}
    </div>
  </section>

  <section class="lugar">
    <header><h2>Aba do navegador e ícone do celular</h2><p>Hoje a aba não tem ícone nenhum, e o sistema não tem ícone para a tela do celular. Aqui a marca entra sozinha, sem brasão.</p></header>
    <div class="trinca dois">
      ${quadro('Hoje', aba('<i class="globo"></i>', 'Escala do mês · Sistema de Gestão - 2º GB'), 'O navegador mostra o ícone genérico dele.')}
      ${quadro('Aprovada', `<div class="c-claro">${aba(s('marca-p', 16), 'Escala do mês · Nexus')}</div>`, 'O símbolo com o cabo liso e o nome curto.')}
    </div>
    <div class="quadro"><p class="selo">Ícone do celular: fundo vinho</p><div class="moldura icones"><div class="celular">${icone('vinho', 'Nexus')}</div></div><p class="nota">A marca toda branca sobre o vinho do sistema.</p></div>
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
        <li><b>O nome escrito.</b> “Sistema de Gestão - 2º GB” também está no título da aba, no remetente dos e-mails e no pé dos PDFs. Trocar por Nexus só com a sua ordem.</li>
        <li><b>Arquivo do brasão do CBMPE.</b> O que o sistema tem é pequeno (96 px). Na tela de entrar ele aparece no limite, e em tela de alta definição sai borrado: precisa de um arquivo melhor.</li>
      </ul></div>
    </div>
  </section>

  <section class="fecho"><h2>O que falta decidir</h2><p>Só os nomes curtos dos módulos no menu. A <a href="../entrada-v3/index.html">animação de entrada, versão 3</a>, foi aprovada em 31/12/2026.</p></section>`;
