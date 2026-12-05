"""Tile an option's desktop screenshots in page order into one image.
usage: python3.12 -I tools/contact_sheet.py <shots dir> <out.png>"""
import sys, os, re
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
PAGES = ['about-', 'story-', 'philosophy-', 'explore-', 'connect-', 'coming-soon-', '404-']
files = [f for f in os.listdir(src) if f.endswith('.png') and 'desktop' in f and '-full' not in f]
def key(f):
    m = re.match(r'(' + '|'.join(PAGES) + r')', f)
    page = PAGES.index(m.group(1)) + 1 if m else 0
    name = re.sub(r'^(' + '|'.join(PAGES) + r')?desktop-', '', f)[:-4]
    order = {'hero': 0, 'footer': 99}.get(name, 50)
    return (page, order, name)
files.sort(key=key)
TW, TH, COLS, LABEL = 352, 220, 4, 18
rows = (len(files) + COLS - 1) // COLS
sheet = Image.new('RGB', (COLS * TW, max(1, rows) * (TH + LABEL)), (235, 232, 226))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(os.path.join(src, f)).convert('RGB')
    im = im.resize((TW, round(im.height * TW / im.width)), Image.LANCZOS)
    im = im.crop((0, 0, TW, min(TH, im.height)))
    x, y = (i % COLS) * TW, (i // COLS) * (TH + LABEL)
    sheet.paste(im, (x, y + LABEL))
    d.text((x + 4, y + 3), f[:-4], fill=(60, 50, 70))
sheet.save(out)
print(out, sheet.size, len(files), 'shots')
