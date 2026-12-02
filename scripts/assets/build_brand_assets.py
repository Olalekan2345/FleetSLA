"""Rebuild the FleetSLA logo assets from the supplied brand sheet.

Usage: python scripts/assets/build_brand_assets.py <brand-sheet.jpg> <out-dir>
  -> fleetsla-{lockup,wordmark,mark}.png (light backgrounds), fleetsla-{lockup,wordmark}-dark.png
     (dark backgrounds), icon.png and apple-icon.png. Copy the PNGs to public/brand and the icons to src/app.
Backgrounds are removed with a colour-to-alpha pass so the marks sit on any background.
Requires Pillow + numpy (dev only). The landing video was cut with ffmpeg; see docs/LANDING.md."""
from PIL import Image, ImageDraw; import numpy as np, sys, os
src, out = sys.argv[1], sys.argv[2]
A = np.asarray(Image.open(src).convert('RGB')).astype(float)

T = 0.05
def c2a(rgb, bg, brighter_only=False):
    """GIMP-style colour-to-alpha. rgb HxWx3, bg HxWx3 (or broadcastable)."""
    bg = np.broadcast_to(bg, rgb.shape).astype(float)
    d = rgb - bg
    if brighter_only: d = np.maximum(d, 0)
    lim = np.where(d > 0, 255 - bg, bg); lim = np.maximum(lim, 1)
    alpha = np.clip((np.abs(d) / lim).max(2), 0, 1)
    a3 = np.maximum(alpha[..., None], 1e-6)
    col = np.clip((rgb - bg * (1 - a3)) / a3, 0, 255)   # un-premultiply with the true alpha
    alpha = np.clip((alpha - T) / (1 - T), 0, 1)         # then ramp out JPEG noise in the background
    return np.dstack([col, alpha * 255]).astype(np.uint8)

def trim(img, pad=4):
    bb = img.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox()
    x0, y0, x1, y1 = bb
    return img.crop((max(x0 - pad, 0), max(y0 - pad, 0), min(x1 + pad, img.width), min(y1 + pad, img.height)))

def save(img, name, width=None):
    if width and img.width > width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    img.save(os.path.join(out, name), optimize=True); print(name, img.size)

# ---- light lockups (white sheet background) ----
WHITE = np.array([255.0, 255.0, 255.0])
reg = A[92:368, 4:1002].copy()
full = trim(Image.fromarray(c2a(reg, WHITE), 'RGBA'))
save(full, 'fleetsla-lockup.png', 900)
reg2 = reg.copy(); reg2[300 - 92:356 - 92, 352 - 4:1002 - 4] = WHITE   # drop tagline
save(trim(Image.fromarray(c2a(reg2, WHITE), 'RGBA')), 'fleetsla-wordmark.png', 900)
mark = trim(Image.fromarray(c2a(A[92:368, 4:340].copy(), WHITE), 'RGBA'))
save(mark, 'fleetsla-mark.png', 320)

# ---- dark lockups (navy card, vertical gradient: estimate bg per row from card margin) ----
y0, y1, x0, x1 = 498, 642, 40, 500
reg = A[y0:y1, x0:x1].copy()
rowbg = np.median(A[y0:y1, 22:36], axis=1)          # card margin left of the content
bg = np.repeat(rowbg[:, None, :], x1 - x0, axis=1)
save(trim(Image.fromarray(c2a(reg, bg, True), 'RGBA')), 'fleetsla-lockup-dark.png')
reg2 = reg.copy(); reg2[598 - y0:626 - y0, 208 - x0:] = bg[598 - y0:626 - y0, 208 - x0:]
save(trim(Image.fromarray(c2a(reg2, bg, True), 'RGBA')), 'fleetsla-wordmark-dark.png')

# ---- app icon (rounded square) ----
ic = Image.fromarray(A[724:996, 81:358].astype(np.uint8), 'RGB')
s = min(ic.size); ic = ic.crop((0, 0, s, s))
m = Image.new('L', (s * 4, s * 4), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, s * 4 - 1, s * 4 - 1), radius=int(s * 4 * 0.2), fill=255)
m = m.resize((s, s), Image.LANCZOS)
icon = ic.convert('RGBA'); icon.putalpha(m)
icon.resize((192, 192), Image.LANCZOS).save(os.path.join(out, 'icon.png'), optimize=True)
# apple icon: opaque, slightly inset so the platform mask does the rounding
inset = int(s * 0.06); ap = ic.crop((inset, inset, s - inset, s - inset)).resize((180, 180), Image.LANCZOS)
ap.save(os.path.join(out, 'apple-icon.png'), optimize=True)
print('icon done', s)
