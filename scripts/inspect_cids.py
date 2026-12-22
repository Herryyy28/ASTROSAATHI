import pdfplumber
import re
import sys
import io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

with pdfplumber.open('assets/knowledge/bhrigusUtram-gu.pdf') as pdf:
    txt = pdf.pages[1].extract_text() or ''
    cids = sorted(list(set(re.findall(r'\(cid:\d+\)', txt))))
    print('Total distinct CIDs on page 2:', len(cids))
    for c in cids:
        matches = [m.start() for m in re.finditer(re.escape(c), txt)]
        for idx in matches[:1]:
            snippet = txt[max(0, idx-15):min(len(txt), idx+20)].replace('\n', ' ')
            print(f'  {c}: "{snippet}"')
