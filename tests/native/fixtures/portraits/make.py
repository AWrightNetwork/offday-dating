# Fictional test portraits for the private test backend: no real person, no photo of anyone.
# A soft lit background with blurred lights and a head-and-shoulders silhouette, so screens are reviewed
# with full-size images of real tone and contrast instead of a 1x1 white pixel.
import random, sys
from PIL import Image, ImageDraw, ImageFilter
W, H = 1080, 1350
PALETTES = {
  'bea':  ((214, 120, 92), (88, 40, 60), (255, 214, 170)),    # warm rooftop dusk
  'cal':  ((70, 110, 150), (20, 30, 52), (190, 220, 255)),    # blue city night
  'dee':  ((120, 150, 100), (34, 50, 36), (235, 240, 190)),   # green park daylight
  'boss': ((150, 120, 170), (40, 30, 60), (240, 210, 255)),   # violet venue light
}
def make(name, out):
  top, bottom, light = PALETTES[name]
  rnd = random.Random(name)
  img = Image.new('RGB', (W, H))
  px = img.load()
  for y in range(H):
    t = y / H
    c = tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
    for x in range(W): px[x, y] = c
  bokeh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(bokeh)
  for _ in range(26):
    r = rnd.randint(30, 120); x = rnd.randint(-50, W + 50); y = rnd.randint(0, int(H * 0.6))
    d.ellipse([x - r, y - r, x + r, y + r], fill=light + (rnd.randint(40, 110),))
  img = Image.alpha_composite(img.convert('RGBA'), bokeh.filter(ImageFilter.GaussianBlur(28)))
  fig = Image.new('RGBA', (W, H), (0, 0, 0, 0)); f = ImageDraw.Draw(fig)
  skin = tuple(int(v * 0.55) for v in bottom) + (255,)
  cx = W // 2 + rnd.randint(-60, 60)
  f.ellipse([cx - 190, 330, cx + 190, 790], fill=skin)                      # head
  f.rectangle([cx - 85, 740, cx + 85, 900], fill=skin)                       # neck
  f.ellipse([cx - 470, 840, cx + 470, 1700], fill=tuple(int(v * 0.4) for v in bottom) + (255,))  # shoulders
  img = Image.alpha_composite(img, fig.filter(ImageFilter.GaussianBlur(6)))
  rim = Image.new('RGBA', (W, H), (0, 0, 0, 0)); g = ImageDraw.Draw(rim)
  g.arc([cx - 196, 324, cx + 196, 796], 200, 320, fill=light + (150,), width=14)
  img = Image.alpha_composite(img, rim.filter(ImageFilter.GaussianBlur(10)))
  noise = Image.effect_noise((W, H), 18).convert('RGBA'); noise.putalpha(22)
  img = Image.alpha_composite(img, noise).convert('RGB')
  img.save(out, 'JPEG', quality=80, optimize=True)
for n in PALETTES: make(n, f'{sys.argv[1]}/{n}.jpg')
