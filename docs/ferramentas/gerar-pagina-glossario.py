"""Gera a página publicada do glossário a partir de docs/negocio/glossario.md.

A página é só uma vista do arquivo: vale o glossario.md da main (ver docs/LEIAME.md,
"Páginas publicadas"). Gerar de novo a cada mudança mesclada no glossário.

Uso, da raiz do repositório:
  python -X utf8 docs/ferramentas/gerar-pagina-glossario.py docs/negocio/glossario.md <saida.html>
O modelo da página fica ao lado: pagina-glossario.tpl.html. A saída não vai ao repositório;
é ela que se publica no artefato."""
import sys, re, json, html

md = open(sys.argv[1], encoding='utf-8').read()

def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', t)
    t = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', t)
    t = re.sub(r'`([^`]+)`', r'<code>\1</code>', t)
    return t

areas, como_ler, atual = [], [], None
for ln in md.split('\n'):
    if ln.startswith('## '):
        nome = ln[3:].strip()
        if nome == 'Como ler':
            atual = 'ler'
        else:
            atual = {'nome': nome, 'termos': []}
            areas.append(atual)
        continue
    if atual == 'ler' and ln.startswith('- '):
        como_ler.append(inline(ln[2:]))
    elif isinstance(atual, dict) and ln.startswith('| ') and not ln.startswith('| Termo') and not ln.startswith('|---'):
        cel = [c.strip() for c in ln.strip().strip('|').split(' | ')]
        assert len(cel) == 3, cel
        atual['termos'].append({'t': cel[0], 'd': inline(cel[1]), 's': inline(cel[2]), 'sp': cel[2]})

def slug(s):
    import unicodedata
    s = unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

for a in areas:
    a['id'] = slug(a['nome'])

total = sum(len(a['termos']) for a in areas)
dados = json.dumps(areas, ensure_ascii=False).replace('<', '\\u003c')
ler = ''.join(f'<li>{x}</li>' for x in como_ler)
nav = ''.join(f'<a href="#{a["id"]}">{html.escape(a["nome"])} <span>{len(a["termos"])}</span></a>' for a in areas)

import os
tpl = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pagina-glossario.tpl.html'), encoding='utf-8').read()
out = (tpl.replace('/*DADOS*/[]', dados)
          .replace('<!--LER-->', ler)
          .replace('<!--NAV-->', nav)
          .replace('<!--TOTAL-->', str(total))
          .replace('<!--AREAS-->', str(len(areas))))
open(sys.argv[2], 'w', encoding='utf-8', newline='\n').write(out)
print('ok', total, 'termos,', len(areas), 'áreas,', len(out.encode('utf-8')), 'bytes')
