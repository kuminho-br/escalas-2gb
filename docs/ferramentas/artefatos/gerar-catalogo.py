"""Catálogo dos artefatos: lê artefatos.json e grava docs/artefatos.md e a página publicada.

Uso, da raiz do repositório: python docs/ferramentas/artefatos/gerar-catalogo.py <pagina-de-saida.html>
O arquivo que vale é artefatos.json (e o docs/artefatos.md que sai dele); a página é só uma vista.
"""
import json
import pathlib
import sys

aqui = pathlib.Path(__file__).resolve().parent
dados = json.loads((aqui / 'artefatos.json').read_text(encoding='utf-8'))
raiz = aqui.parent.parent.parent


def data_br(d):
    a, m, dia = d.split('-')
    return f'{dia}/{m}/{a}'


# 1. o docs/artefatos.md
linhas = [
    '# Catálogo dos artefatos',
    '',
    'As páginas do claude.ai (artefatos) que documentam o projeto: o que é cada uma, quem cuida, se ainda vale e qual arquivo do repositório vale no lugar dela. '
    'O repositório é a versão oficial; a página que é vista de um arquivo diz qual. Os artefatos pessoais ficam de fora.',
    '',
    f'Atualizado em {data_br(dados["atualizado"])}. Quem cuida deste catálogo é a DOCUMENTAÇÃO: artefato novo de documentação entra aqui, '
    'em `docs/ferramentas/artefatos/artefatos.json`, e a página do catálogo é gerada de novo com `gerar-catalogo.py`.',
    '',
]
for g in dados['grupos']:
    linhas += [f'## {g["nome"]}', '', g['desc'], '', '| Artefato | O que é | Quem cuida | Situação | Vale no repositório | Última mudança |', '|---|---|---|---|---|---|']
    for i in g['itens']:
        vale = f'[{i["vale"]}]({pathlib.PurePosixPath(i["vale"]).relative_to("docs") if i["vale"].startswith("docs/") else "../" + i["vale"]})' if i['vale'] else ''
        o = i['o'] + (f' {i["nota"]}' if i.get('nota') else '')
        aberto = ' (aberto a quem tem o link)' if i['aberto'] else ''
        linhas.append(f'| [{i["t"]}]({i["u"]}) | {o} | {i["dono"] or "sem dono"} | {i["sit"]}{aberto} | {vale} | {data_br(i["d"])} |')
    linhas.append('')
(raiz / 'docs' / 'artefatos.md').write_text('\n'.join(linhas), encoding='utf-8', newline='\n')

# 2. a página
modelo = (aqui / 'pagina-catalogo.tpl.html').read_text(encoding='utf-8')
json_seguro = json.dumps(dados, ensure_ascii=False).replace('</', '<\\/')
pagina = modelo.replace('/*DADOS*/null', json_seguro)
saida = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
if saida:
    saida.write_text(pagina, encoding='utf-8', newline='\n')
total = sum(len(g['itens']) for g in dados['grupos'])
print(f'{total} artefatos em {len(dados["grupos"])} grupos')
