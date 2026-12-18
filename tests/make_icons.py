"""Generate Edge extension icons for 小红书笔记原图提取器.

Usage: python tests/make_icons.py
Outputs icons/icon16.png, icon32.png, icon48.png, icon128.png
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "icons"
ICONS.mkdir(exist_ok=True)

S = 2048  # 4x of the 512 design grid


def sc(v):
    return int(round(v * S / 512.0))


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def four_point_star(cx, cy, r_out, r_in):
    pts = []
    for i in range(8):
        ang = -3.141592653589793 / 2 + i * 3.141592653589793 / 4
        r = r_out if i % 2 == 0 else r_in
        pts.append((sc(cx + r * __import__("math").cos(ang)), sc(cy + r * __import__("math").sin(ang))))
    return pts


def make_master():
    # 1) diagonal red gradient
    base = Image.new("RGBA", (S, S), (0, 0, 0, 255))
    px = base.load()
    c1, c2, c3 = (255, 92, 118), (255, 36, 66), (222, 14, 60)
    for y in range(S):
        for x in range(S):
            t = (x + y) / (2.0 * (S - 1))
            c = lerp(c1, c2, t / 0.5) if t < 0.5 else lerp(c2, c3, (t - 0.5) / 0.5)
            px[x, y] = (c[0], c[1], c[2], 255)

    r = sc(112)
    icon_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(icon_mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=r, fill=255)
    base.putalpha(icon_mask)

    # 2) top-left soft light
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([sc(-170), sc(-220), sc(360), sc(260)], fill=(255, 255, 255, 60))
    glow = glow.filter(ImageFilter.GaussianBlur(sc(80)))
    glow_a = ImageChops.multiply(glow.getchannel("A"), icon_mask)
    glow.putalpha(glow_a)
    img = Image.alpha_composite(base, glow)

    # 3) back photo card
    back = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bd = ImageDraw.Draw(back)
    bd.rounded_rectangle([sc(136), sc(92), sc(392), sc(336)], radius=sc(36), fill=(255, 255, 255, 108))
    back.putalpha(ImageChops.multiply(back.getchannel("A"), icon_mask))
    img = Image.alpha_composite(img, back)

    # 4) front card shadow
    front_box = [sc(98), sc(154), sc(366), sc(404)]
    sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([front_box[0], front_box[1] + sc(16), front_box[2], front_box[3] + sc(16)], radius=sc(40), fill=(92, 0, 18, 125))
    sh = sh.filter(ImageFilter.GaussianBlur(sc(22)))
    sh.putalpha(ImageChops.multiply(sh.getchannel("A"), icon_mask))
    img = Image.alpha_composite(img, sh)

    # 5) front white card
    front_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(front_mask).rounded_rectangle(front_box, radius=sc(40), fill=255)
    front = Image.new("RGBA", (S, S), (255, 255, 255, 0))
    fd = ImageDraw.Draw(front)
    top_c, bot_c = (255, 255, 255), (255, 239, 242)
    for y in range(front_box[1], front_box[3] + 1):
        t = (y - front_box[1]) / float(front_box[3] - front_box[1])
        fd.line([(front_box[0], y), (front_box[2], y)], fill=lerp(top_c, bot_c, t) + (255,))
    front.putalpha(front_mask)
    img = Image.alpha_composite(img, front)

    # 6) photo content clipped to inner rounded rect
    inner = [sc(124), sc(180), sc(340), sc(380)]
    inner_mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(inner_mask).rounded_rectangle(inner, radius=sc(24), fill=255)
    photo = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    pd = ImageDraw.Draw(photo)
    # warm sky gradient
    for y in range(inner[1], inner[3] + 1):
        t = (y - inner[1]) / float(inner[3] - inner[1])
        pd.line([(inner[0], y), (inner[2], y)], fill=lerp((255, 226, 206), (255, 196, 190), t) + (255,))
    # sun
    sun_cx, sun_cy, sun_r = sc(302), sc(222), sc(26)
    pd.ellipse([sun_cx - sun_r, sun_cy - sun_r, sun_cx + sun_r, sun_cy + sun_r], fill=(255, 142, 60, 255))
    # far mountain
    pd.polygon([(sc(232), sc(382)), (sc(300), sc(276)), (sc(372), sc(382))], fill=(255, 122, 92, 255))
    # front mountain
    pd.polygon([(sc(98), sc(386)), (sc(208), sc(248)), (sc(312), sc(386))], fill=(255, 38, 72, 255))
    # snow cap highlight on front mountain
    pd.polygon([(sc(208), sc(248)), (sc(236), sc(290)), (sc(210), sc(278)), (sc(188), sc(292))], fill=(255, 255, 255, 235))
    photo.putalpha(ImageChops.multiply(photo.getchannel("A"), inner_mask))
    img = Image.alpha_composite(img, photo)

    # 7) sparkles at top-right
    sp = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sp)
    sd.polygon(four_point_star(408, 112, 62, 15), fill=(255, 255, 255, 255))
    sd.polygon(four_point_star(452, 178, 25, 7), fill=(255, 255, 255, 235))
    sd.polygon(four_point_star(366, 64, 16, 5), fill=(255, 255, 255, 215))
    shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    shadow.paste((70, 0, 12, 110), (0, sc(5)), ImageChops.multiply(sp.getchannel("A"), icon_mask))
    shadow = shadow.filter(ImageFilter.GaussianBlur(sc(5)))
    shadow.putalpha(ImageChops.multiply(shadow.getchannel("A"), icon_mask))
    img = Image.alpha_composite(img, shadow)
    img = Image.alpha_composite(img, sp)

    # re-clip to rounded icon
    img.putalpha(ImageChops.multiply(img.getchannel("A"), icon_mask))
    return img


def main():
    master = make_master()
    for size in (128, 48, 32, 16):
        out = master.resize((size, size), Image.LANCZOS)
        out.save(ICONS / f"icon{size}.png")
        print("saved", ICONS / f"icon{size}.png")
    master.resize((256, 256), Image.LANCZOS).save(ROOT / "tests" / "icon-preview.png")


if __name__ == "__main__":
    main()
