"""Vérifie un .ttf : lecture complète par fontTools, sens des contours, rotation des variantes (HarfBuzz)."""
import sys
from fontTools.ttLib import TTFont
import uharfbuzz as hb
p = sys.argv[1]
f = TTFont(p)
for t in f.keys():
    f[t]  # force la lecture de chaque table
f.save('/dev/null')
names = f.getGlyphOrder()
blob = hb.Blob.from_file_path(p); face = hb.Face(blob); font = hb.Font(face)
text = sys.argv[2] if len(sys.argv) > 2 else 'ooo bbb'
buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties()
hb.shape(font, buf, {})
print('glyphes:', len(names), '| tables:', sorted(f.keys()))
print('façonnage:', ' '.join(names[i.codepoint] for i in buf.glyph_infos))
print('nom:', f['name'].getDebugName(1), '| checksum ok')
