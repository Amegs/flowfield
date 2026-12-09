"""Build js/catalog.js: real human-made recordings from the Internet Archive (CC BY / CC BY-NC / CC0 / public domain).

Usage: python tools/build_catalog.py js/catalog.js
Item metadata is downloaded from archive.org into tools/.cache on first run.
"""
import json, os, re, sys, urllib.parse, urllib.request

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache')
OUT = sys.argv[1]

def fetch(ident, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with urllib.request.urlopen('https://archive.org/metadata/' + ident) as r, open(path, 'wb') as f: f.write(r.read())
    return json.load(open(path, encoding='utf-8'))

def load(i): return fetch(i, os.path.join(HERE, i + '.json'))

def secs(v):
    v = str(v or '0')
    if ':' in v:
        p = [float(x) for x in v.split(':')]
        return int(p[0] * 60 + p[1]) if len(p) == 2 else int(p[0] * 3600 + p[1] * 60 + p[2])
    return int(float(v))

ITEMS = {}  # short key -> (archive id, {lowercase title: (filename, secs)})
def index(key, ident, title_fn):
    d = load(ident); m = {}
    for f in d['files']:
        n = f['name']
        if not n.lower().endswith('.mp3'): continue
        t = title_fn(n)
        if t: m[t.lower()] = (n, secs(f.get('length')))
    ITEMS[key] = (ident, m)

def km_title(n):
    parts = n.split('/')
    if len(parts) < 3: return None
    return parts[1] + '|' + parts[2].split(' - ', 2)[-1][:-4]
index('km', 'KevinMacLeod_2019-04_Discography', km_title)
index('ch', 'musopen-chopin', lambda n: n[:-4])
index('gb', 'OpenGoldbergVariations', lambda n: n[:-4])
index('wtc', 'bach-well-tempered-clavier-book-1', lambda n: n[:-4])

ALBUM_GENRE = {
    'Light Electronic':'electronic', 'Medium Electronic':'electronic', 'Mesmerize':'electronic', 'Ethereal':'electronic',
    'Rollin’ at 5':'jazz', 'Groovy':'jazz', 'Teh Jazzes':'jazz',
    'Romance':'piano', 'Touching Moments':'piano', 'Wonders':'piano',
    'Traveller':'acoustic', 'Somewhere Sunny':'acoustic', 'Magic Scout- A Calm Experience':'acoustic', 'Atlantean Twilight':'acoustic',
    'Calming':'ambient', 'Healing':'ambient', 'Spirit':'ambient',
    'The Ambient':'atmos', 'Tranquility 5':'atmos', 'Organic Meditations':'atmos', 'Ever Mindful':'atmos',
    'Garden Music':'atmos', 'Dream Catcher':'atmos', 'Rains Will Fall':'atmos',
}
LIC = {'km':'CC BY 4.0', 'ch':'CC0 (public domain)', 'gb':'CC0 (public domain)', 'wtc':'Public domain'}
ARTIST = {'km':'Kevin MacLeod', 'ch':'Frédéric Chopin · Musopen', 'gb':'J.S. Bach · Kimiko Ishizaka', 'wtc':'J.S. Bach · Kimiko Ishizaka'}

BD_GENRE = {
  'lofi': 'chalice algea-fields fjell lemuel kajubaa lillehammer server-room potions',
  'jazz': 'switching-yard studio-j vermouth towboat high-horse darby sunday-at-slims caruthersville onesuch-village el-baul',
  'acoustic': 'barstool bayou-birds sketchbook illinois-and-maco zander grey-river desert-orchard idle-valley seven-rivers landsman-duets bitters speakeasy azalai resolute',
  'piano': 'the-nocturne the-mazurka sandcrafter reflections sungrazer the-cabinetmaker cosette lathe tres-leches',
}
BD_ALBUM_GENRE = {a: g for g, al in BD_GENRE.items() for a in al.split()}
BD_TITLE = lambda a: ' '.join(w if w in ('and', 'at', 'the') and i else w.capitalize() for i, w in enumerate(a.split('-'))).replace('Slims', "Slim's").replace('J', 'J')
for a in BD_ALBUM_GENRE:
    d = fetch('blue-dot-sessions-' + a, os.path.join(HERE, 'bds', a + '.json'))
    key = 'bd-' + a
    ITEMS[key] = ('blue-dot-sessions-' + a, {f['name'].lower(): (f['name'], secs(f.get('length'))) for f in d['files'] if f['name'].lower().endswith('.mp3')})
def bd(*albums, genre=None):
    out = []
    for a in albums:
        for fname, d in sorted(ITEMS['bd-' + a][1].values()):
            t = re.sub(r'^\d+ - ', '', fname[:-4])
            out.append(dict(src='bd-' + a, file=fname, dur=d, title=t, album=BD_TITLE(a), genre=genre or BD_ALBUM_GENRE[a]))
    return out

# Lo-fi hip hop from Jamendo (artist-licensed CC, mirrored on archive.org). Only releases dated before
# mid-2023, chosen by tags (chillhop / lo-fi hip hop, no rap or vocals); see the Jamendo search in git history.
JAMENDO = '''jamendo-469640 jamendo-469328 jamendo-469235 jamendo-463871 jamendo-469214 jamendo-469218 jamendo-483342 jamendo-513747 jamendo-492867 jamendo-136590 jamendo-238944 jamendo-508674 jamendo-469945 jamendo-469634 jamendo-190905 jamendo-469637 jamendo-381107 jamendo-469329 jamendo-458371 jamendo-136591 jamendo-469636 jamendo-178592 jamendo-197297 jamendo-510044 jamendo-458391 jamendo-469947 jamendo-505555 jamendo-473839 jamendo-470094 jamendo-309429 jamendo-469733 jamendo-505679 jamendo-472785 jamendo-469739 jamendo-449476 jamendo-150487 jamendo-510562 jamendo-469948 jamendo-175427 jamendo-469639 jamendo-469944 jamendo-159892 jamendo-469550 jamendo-469638 jamendo-469946 jamendo-467924 jamendo-453194 jamendo-129619 jamendo-469734 jamendo-351417 jamendo-463990 jamendo-499553 jamendo-463973 jamendo-254888 jamendo-469326 jamendo-328983 jamendo-465580 jamendo-265583 jamendo-222916 jamendo-469331 jamendo-469736 jamendo-321096 jamendo-455155 jamendo-470267 jamendo-471016 jamendo-469780 jamendo-364124 jamendo-173953 jamendo-146787 jamendo-260444 jamendo-417205 jamendo-449153 jamendo-449494 jamendo-273091 jamendo-171834 jamendo-453105'''.split()
def jam_load():
    out = []
    for ident in JAMENDO:
        d = fetch(ident, os.path.join(HERE, 'jam', ident + '.json'))
        md = d['metadata']; code = md.get('licenseurl', '').split('/licenses/')[-1].strip('/')
        key = 'jm-' + ident.split('-')[1]
        files = [f for f in d['files'] if f['name'].lower().endswith('.mp3') and f.get('source') == 'original']
        ITEMS[key] = (ident, {})
        ARTIST[key] = md.get('creator') or files[0].get('creator', 'Unknown')
        LIC[key] = 'CC ' + code.replace('/', ' ').upper().replace('BY-', 'BY-')
        for f in sorted(files, key=lambda f: f['name']):
            out.append(dict(src=key, file=f['name'], dur=secs(f.get('length')), title=f.get('title') or f['name'][:-4], album='', genre='lofi'))
    return out
LOFI = jam_load()

missing = []
def km(album, *titles, genre=None):
    out = []
    a = next((k for k in ALBUM_GENRE if k.startswith(album)), album)
    for t in titles:
        hit = ITEMS['km'][1].get((a + '|' + t).lower())
        if not hit: missing.append(a + '|' + t); continue
        out.append(dict(src='km', file=hit[0], dur=hit[1], title=t, album=a.replace('’', "'"), genre=genre or ALBUM_GENRE[a]))
    return out

def by_pattern(key, pats, title_fn, genre='piano'):
    out = []
    for p in pats:
        hits = [(k, v) for k, v in ITEMS[key][1].items() if re.search(p, k)]
        if not hits: missing.append(key + ':' + p); continue
        k, (fname, d) = sorted(hits)[0]
        out.append(dict(src=key, file=fname, dur=d, title=title_fn(fname), album='', genre=genre))
    return out

def gb_num(f):
    if 'AriaDaCapo' in f: return 99
    if re.search(r' 01 Aria', f): return 0
    v = re.search(r'Variatio ?(\d+)', f)
    return int(v.group(1)) if v else None
def gb_title(f):
    n = gb_num(f)
    return 'Goldberg Variations: ' + ('Aria' if n == 0 else 'Aria da capo' if n == 99 else f'Variation {n}')
def wtc_title(f):
    m = re.search(r'\d\d ((Prelude|Fugue) No\. \d+ in [^,]+)', f)
    return 'Well-Tempered Clavier: ' + m.group(1) if m else f
def ch_title(f):
    t = f[:-4]
    t = re.sub(r'Nocturne ?Op\.? ?(\d+) ?No\.? ?(\d)', r'Nocturne Op. \1 No. \2', t, flags=re.I)
    t = re.sub(r' in ([A-G])', r' in \1', t)
    t = re.sub(r'([a-z])In([A-Z])', r'\1 in \2', t)
    t = t.replace(' no. ', ' No. ').replace('InEMinor', ' in E minor').replace('InBFlatMinor', ' in B-flat minor')
    return 'Chopin: ' + re.sub(r'\s+', ' ', t).strip()

GB = lambda *ns: [dict(src='gb', file=f, dur=d, title=gb_title(f), album='', genre='piano') for n in ns for f, d in sorted(ITEMS['gb'][1].values()) if gb_num(f) == n][:len(ns)*2]
WTC = lambda *ns: by_pattern('wtc', [rf' {n:02d} (prelude|fugue)' for n in ns], wtc_title)
CH = lambda *pats: by_pattern('ch', list(pats), ch_title)

CAT = {
 'focus':
   km('Light Electronic', 'Deliberate Thought', 'Electrodoodle', 'How it Begins', 'Klockworx', 'New Friendly', 'One Sly Move', 'Pamgaea', 'Wallpaper', 'Cipher', 'Presenterator')
 + km('Medium Electronic', 'Cognitive Dissonance', 'Early Riser', 'Future Cha Cha', 'Hand Balance Redux', 'Intuit', 'Long Time Coming', 'Thinking Out Loud', 'Trips It', 'Overriding Concern', 'Killing Time')
 + km('Mesmerize', 'Fretless', 'Immersed', 'Mesmerize', 'Universal')
 + km('Rollin', 'Backed Vibes - Clear Version', 'Bass Vibes', 'Dispersion Relation', 'Groove Grove', 'Intractable', 'Just As Soon', 'Long Stroll', 'Opportunity Walks', 'Shades of Spring', 'Walking Along')
 + km('Groovy', 'Chill Wave', 'Local Forecast', 'Sidewalk Shade', 'Lobby Time', 'BossaBossa')
 + km('Teh Jazzes', 'Backbay Lounge', 'Bossa Antigua', 'Apero Hour', 'Jazz Brunch')
 + GB(0, 1, 2, 5, 7, 9, 10, 13, 14, 19, 22, 24)
 + WTC(1, 2, 5, 7, 13, 21, 29, 33, 37, 41)
 + CH(r'fantasie impromptu', r'impromptu no\. 1', r'impromptu no\. 2', r'impromptu no\. 3')
 + km('Traveller', 'Moorland', 'Skye Cuillin', 'Errigal', 'Arcane')
 + km('Somewhere Sunny', 'Clear Air', 'Sunshine')
 + km('Ethereal', 'Finding the Balance', 'Hypnothis', 'Orion 300XB')
 + bd('chalice', 'algea-fields', 'fjell', 'lemuel', 'kajubaa', 'lillehammer', 'server-room', 'potions')
 + bd('studio-j', 'switching-yard', 'vermouth', 'high-horse', 'onesuch-village')
 + bd('reflections', 'resolute', 'idle-valley')
 + LOFI,
 'relax':
   km('Calming', 'Autumn Day', 'Bathed in the Light', 'Calmant', 'Carefree', 'Clean Soul', 'Dream Culture', 'Enchanted Journey', 'Meditation Impromptu 01', 'On the Passing of Time', 'Silver Blue Light', 'Smoother Move', 'Sovereign Quarter', 'Windswept', 'Winter Reflections')
 + km('Healing', 'Aretes', 'Friday Morning', 'Numinous Shine', 'Simple Duet', 'Starry', 'There is Romance', 'Vision of Persistence', 'White')
 + km('Teh Jazzes', 'Crinoline Dreams', 'Samba Isobel', 'Smooth Lovin’')
 + km('Groovy', 'In Your Arms', 'Chill Wave')
 + km('Rollin', 'On the Cool Side', 'Long Stroll')
 + km('Romance', 'At Rest', 'Avec Soin', 'Facile', 'Gone Beyond', 'Heart of Nowhere', 'Love Song', "Pepper's Theme", 'Reawakening', 'The Parting', 'Water Lily')
 + km('Touching Moments', 'Circle', 'Deeper', 'Higher')
 + km('Wonders', 'Cherry Blossom', 'Frost Waltz', 'Moonlight Hall', 'Water Prelude', 'Enchanted Valley', 'Lasting Hope')
 + km('Mesmerize', 'Dreamer', 'Promises to Keep', 'Fresh Air', 'Soaring')
 + km('Ethereal', 'Finding the Balance', 'Mirage')
 + km('Somewhere Sunny', 'Clear Air', 'Sunshine')
 + km('Atlantean Twilight', 'Evening Fall (Harp)', 'With the Sea', 'Stoic Morning')
 + CH(r'nocturne op\. 15 no\. 1', r'nocturne op\. 32 no\. 2', r'^nocturne op\. 9 no\. 2 in')
 + bd('vermouth', 'towboat', 'darby', 'sunday-at-slims', 'caruthersville', 'el-baul', 'switching-yard')
 + bd('algea-fields', 'chalice') + LOFI
 + bd('barstool', 'bayou-birds', 'sketchbook', 'illinois-and-maco', 'bitters', 'landsman-duets', 'idle-valley')
 + bd('the-mazurka', 'sandcrafter', 'cosette', 'the-cabinetmaker', 'tres-leches'),
 'sleep':
   km('The Ambient', 'Ambiment', 'Lightless Dawn', 'Peace of Mind', 'Perspectives', 'Spacial Harvest')
 + km('Tranquility 5', 'White Lotus', 'Almost in F', 'Fluidscape', 'Drone in D', 'Tranquility Base')
 + km('Calming', 'Tranquility', 'Inner Light')
 + km('Healing', 'Light Awash', 'Wisps of Whorls', 'Healing')
 + km('Ethereal', 'Music for Manatees', 'New Direction')
 + km('Ever Mindful', 'Ever Mindful') + km('Garden Music', 'Garden Music') + km('Dream Catcher', 'Dream Catcher')
 + km('Organic Meditations', 'Organic Meditations One', 'Organic Meditations Two', 'Organic Meditations Three')
 + km('Mesmerize', 'Relaxing Piano Music', genre='piano') + km('Rains Will Fall', 'Rains Will Fall')
 + km('Magic Scout', 'Cottages', 'Farm', 'Manor', 'Northern Glade')
 + CH(r'^nocturne op\. 9 no\. 2 in', r'nocturneop\.9no\.1', r'nocturneop\.9no\.3', r'nocturne op\. 15 no\. 1', r'nocturne op\. 27 no\. 1', r'nocturneop27no2',
      r'nocturne op\. 32 no\. 1', r'nocturne op\. 32 no\. 2', r'nocturne op\. 48 no\. 1', r'nocturne op\. 48 no\. 2', r'nocturne op\. 55 no\. 1',
      r'nocturne op\. 55 no\. 2', r'nocturne op\. 62 no\. 2', r'nocturneop\.72', r'nocturne b\. 108', r"nocturne b\. 49 .*\(1\)")
 + GB(0, 13, 25, 99) + WTC(1)
 + bd('the-nocturne', 'sungrazer', 'lathe') + bd('speakeasy', 'seven-rivers', 'landsman-duets', genre='acoustic'),
 'meditate':
   km('Spirit', 'Nightdreams', 'River Fire', 'Sky of Our Ancestors', 'Spirit of the Girl', 'Silver Flame', 'Truth in the Stones')
 + km('Organic Meditations', 'Organic Meditations One', 'Organic Meditations Two', 'Organic Meditations Three')
 + km('Ever Mindful', 'Ever Mindful')
 + km('Healing', 'Healing', 'Light Awash', 'Wisps of Whorls', 'Numinous Shine', 'Aretes')
 + km('Calming', 'Meditation Impromptu 01', 'Meditation Impromptu 02', 'Meditation Impromptu 03', 'Inner Light', 'Tranquility', 'Clean Soul')
 + km('The Ambient', 'Peace of Mind', 'Perspectives', 'Ambiment', 'Lightless Dawn')
 + km('Tranquility 5', 'White Lotus', 'Almost in F', 'Fluidscape', 'Drone in D', 'Tranquility Base')
 + km('Atlantean Twilight', 'Moonstone', 'Sovereign', 'Revival', 'Parting of the Ways - Part 1', 'Parting of the Ways - Part 2', 'Evening Fall (Harp)', 'Evening Fall (Piano)', 'Luminous Rain', 'With the Sea', 'Stoic Morning')
 + km('Magic Scout', 'Cottages', 'Farm', 'Manor', 'Northern Glade')
 + km('Ethereal', 'Music for Manatees', 'New Direction', 'Finding the Balance')
 + km('Dream Catcher', 'Dream Catcher') + km('Garden Music', 'Garden Music')
 + km('Romance', 'At Rest', 'Water Lily')
 + GB(0, 13)
 + bd('sungrazer', 'lathe', 'the-nocturne', 'speakeasy', 'seven-rivers', 'zander', 'azalai'),
}

if missing:
    print('MISSING:', *missing, sep='\n  ')

# de-duplicate within a mode, drop very short pieces
for k in ITEMS:
    if k.startswith('bd-'): ARTIST[k] = 'Blue Dot Sessions'; LIC[k] = 'CC BY-NC 4.0'
    if k.startswith('jm-'): LIC[k] = LIC[k].replace(' 3.0', ' 3.0')
used = {it['src'] for items in CAT.values() for it in items}
srcs = {k: v[0] for k, v in ITEMS.items() if k in used}
cat = {}
for mode, items in CAT.items():
    seen, out = set(), []
    for it in items:
        if it['file'] in seen or it['dur'] < 60: continue
        seen.add(it['file'])
        out.append([it['src'], urllib.parse.quote(it['file']), it['dur'], it['title'], it['album'], it['genre']])
    cat[mode] = out
    gc = {}
    for x in out: gc[x[5]] = gc.get(x[5], 0) + 1
    print(mode, len(out), gc)

js = ("'use strict';\n/* Real, human-made recordings streamed from the Internet Archive (archive.org).\n"
      "   Kevin MacLeod (incompetech.com): CC BY 4.0. Blue Dot Sessions (sessions.blue): CC BY-NC 4.0. Lo-fi hip hop: Jamendo artists, CC BY / BY-SA / BY-NC / BY-NC-SA 3.0 (per track). Chopin recordings: Musopen, CC0. Bach: Kimiko Ishizaka, CC0 / public domain.\n"
      "   Generated by build_catalog.py. Row: [source, file, seconds, title, album, genre] */\n"
      "const CATALOG_SRC = " + json.dumps({k: {'item': srcs[k], 'artist': ARTIST[k], 'license': LIC[k]} for k in srcs}, ensure_ascii=False, indent=1) + ";\n"
      "const CATALOG_RAW = " + json.dumps(cat, ensure_ascii=False, separators=(',', ':')).replace('],[', '],\n[') + ";\n")
open(OUT, 'w', encoding='utf-8').write(js)
print('wrote', OUT, len(js), 'bytes')
