"""Catálogo de regras: lê docs/negocio/regras/*.md e grava a página publicada "Catálogo de regras".

Uso, da raiz do repositório: python docs/ferramentas/regras/gerar-pagina-regras.py <pagina-de-saida.html>
O que vale são os arquivos de docs/negocio/regras/; a página é só uma vista deles.
"""
import json
import pathlib
import re
import subprocess
import sys

aqui = pathlib.Path(__file__).resolve().parent
raiz = aqui.parent.parent.parent
pasta = raiz / 'docs' / 'negocio' / 'regras'

# a ordem e o nome curto dos arquivos vêm da tabela do LEIAME
leiame = (pasta / 'LEIAME.md').read_text(encoding='utf-8')
arquivos = []
for m in re.finditer(r'^\| \[([a-z0-9-]+\.md)\]\([^)]+\) \| (.+?) \|$', leiame, re.M):
    arquivos.append({'f': m.group(1), 'desc': m.group(2)})


def celulas(linha):
    return [c.strip() for c in re.split(r'(?<!\\)\|', linha)[1:-1]]


regras, pendencias, sairam = [], [], []
for arq in arquivos:
    texto = (pasta / arq['f']).read_text(encoding='utf-8')
    titulo = re.search(r'^# (.+)$', texto, re.M).group(1)
    arq['titulo'] = re.sub(r'^Regras — ', '', titulo)
    secao = ''
    cab = None
    for linha in texto.split('\n'):
        if linha.startswith('## '):
            secao = linha[3:].strip()
            cab = None
            continue
        if not linha.startswith('|'):
            cab = None
            continue
        c = celulas(linha)
        if cab is None:
            cab = [x.lower() for x in c]
            continue
        if set(''.join(c)) <= set('-: '):
            continue
        if cab[:2] == ['id', 'regra'] and len(c) >= 5 and re.match(r'R[NS]-\d+', c[0]):
            regras.append({'id': c[0], 'r': c[1], 'sit': c[2], 'sis': c[3], 'bar': c[4], 'a': arq['f'], 's': secao})
        elif cab[:2] == ['nº', 'regra'] and len(c) >= 3:
            pendencias.append({'id': c[0], 'sobre': c[1], 'p': c[2], 'a': arq['f']})
        elif cab[:2] == ['id', 'era'] and len(c) >= 3:
            sairam.append({'id': c[0], 'era': c[1], 'porque': c[2], 'a': arq['f']})

# as barreiras e a próxima regra, do LEIAME
barreiras = []
m = re.search(r'## Barreiras de implementação\n(.*?)(?:\n## |\Z)', leiame, re.S)
if m:
    for linha in m.group(1).split('\n'):
        if linha.startswith('|'):
            c = celulas(linha)
            if len(c) >= 2 and c[0] in ('Base', 'Suporte', 'Automação', 'Ambas'):
                barreiras.append({'nome': re.sub(r'\*', '', c[0]), 'desc': c[1]})
proxima = (re.search(r'próxima regra nova é a \*\*(RN-\d+)\*\*', leiame) or [None, ''])[1]
como_ler = (re.search(r'(Regra de negócio \(RN\).+?)\n', leiame) or [None, ''])[1]

# quem cita quem
ids = {r['id'] for r in regras}
for r in regras:
    r['cita'] = sorted({x for x in re.findall(r'R[NS]-\d+', r['r'] + ' ' + r['sis']) if x in ids and x != r['id']},
                       key=lambda x: (x[:2], int(x[3:])))
citado = {}
for r in regras:
    for x in r['cita']:
        citado.setdefault(x, []).append(r['id'])
for r in regras:
    r['por'] = sorted(citado.get(r['id'], []), key=lambda x: (x[:2], int(x[3:])))

commit = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=raiz, capture_output=True, text=True).stdout.strip()
data = subprocess.run(['git', 'log', '-1', '--format=%ad', '--date=short', '--', 'docs/negocio/regras'], cwd=raiz, capture_output=True, text=True).stdout.strip()
dados = {'arquivos': arquivos, 'regras': regras, 'pendencias': pendencias, 'sairam': sairam, 'barreiras': barreiras,
         'proxima': proxima, 'comoLer': como_ler, 'commit': commit, 'data': data,
         'repo': 'https://github.com/kuminho-br/escalas-2gb/blob/main/docs/negocio/regras/'}

modelo = (aqui / 'pagina-regras.tpl.html').read_text(encoding='utf-8')
pagina = modelo.replace('/*DADOS*/null', json.dumps(dados, ensure_ascii=False).replace('</', '<\\/'))
if len(sys.argv) > 1:
    pathlib.Path(sys.argv[1]).write_text(pagina, encoding='utf-8', newline='\n')
print(f'{len(regras)} regras e requisitos, {len(pendencias)} pendências, {len(sairam)} que saíram, {len(arquivos)} arquivos (commit {commit})')
