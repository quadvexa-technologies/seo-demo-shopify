import os
import csv
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

DEMO_ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = DEMO_ROOT / "theme" / "assets"
EXPORTS_DIR = DEMO_ROOT / "exports"
BASELINE_CSV = EXPORTS_DIR / "products-baseline.csv"
REMEDIATED_CSV = EXPORTS_DIR / "products-remediated.csv"

ASSETS_DIR.mkdir(parents=True, exist_ok=True)


def build_svg_favicon_and_logo():
    favicon_svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="#0F2942"/>
  <path d="M10 49 L27 17 L37 33 L44 23 L55 49 Z" fill="#E8F1F8"/>
  <path d="M27 17 L33 27 L27 29 L22 26 Z" fill="#38BDF8"/>
  <circle cx="49" cy="15" r="4" fill="#F59E0B"/>
</svg>
"""
    (ASSETS_DIR / "qv-favicon.svg").write_text(favicon_svg, encoding="utf-8")

    # 96x96 PNG favicon
    fav_img = Image.new("RGBA", (96, 96), (15, 41, 66, 255))
    d = ImageDraw.Draw(fav_img)
    d.polygon([(14, 74), (40, 24), (56, 48), (66, 33), (82, 74)], fill=(232, 241, 248, 255))
    d.polygon([(40, 24), (49, 39), (40, 43), (32, 37)], fill=(56, 189, 248, 255))
    d.ellipse([68, 16, 80, 28], fill=(245, 158, 11, 255))
    fav_img.save(ASSETS_DIR / "qv-favicon-96.png", "PNG", optimize=True)

    # Wide crisp transparent brand logo PNG (360x72)
    logo = Image.new("RGBA", (360, 72), (0, 0, 0, 0))
    dl = ImageDraw.Draw(logo)
    dl.rounded_rectangle([4, 8, 60, 64], radius=12, fill=(15, 41, 66, 255))
    dl.polygon([(12, 54), (29, 20), (38, 36), (44, 27), (52, 54)], fill=(232, 241, 248, 255))
    dl.polygon([(29, 20), (35, 31), (29, 34), (23, 29)], fill=(56, 189, 248, 255))
    try:
        font_lg = ImageFont.truetype(os.environ.get("FONT_segoeuib.ttf", "segoeuib.ttf"), 24)
        font_sm = ImageFont.truetype(os.environ.get("FONT_segoeui.ttf", "segoeui.ttf"), 12)
    except Exception:
        font_lg = ImageFont.load_default()
        font_sm = ImageFont.load_default()
    dl.text((74, 14), "PeakDrift Alpine Co.", fill=(15, 23, 42, 255), font=font_lg)
    dl.text((75, 44), "QUADVEXA DEMO STORE", fill=(71, 85, 105, 255), font=font_sm)
    logo.save(ASSETS_DIR / "qv-peakdrift-logo.png", "PNG", optimize=True)


def build_alpine_hero_images():
    # Crisp 1600x760 alpine slope + geometric snowboard illustration (compressed WebP + OG PNG)
    w, h = 1600, 760
    img = Image.new("RGB", (w, h), (12, 31, 51))
    draw = ImageDraw.Draw(img)

    # Vertical alpine twilight sky gradient
    for y in range(h):
        t = y / (h - 1)
        r = int(10 + 18 * (1 - t))
        g = int(28 + 42 * (1 - t))
        b = int(52 + 64 * (1 - t))
        draw.line([(0, y), (w, y)], fill=(r, g, b))

    # Distant alpine peaks
    draw.polygon([(0, 610), (220, 290), (460, 500), (740, 210), (1030, 470), (1320, 250), (1600, 460), (1600, 760), (0, 760)], fill=(22, 52, 82))
    draw.polygon([(0, 660), (160, 420), (390, 560), (640, 340), (920, 540), (1210, 320), (1490, 540), (1600, 470), (1600, 760), (0, 760)], fill=(30, 72, 110))
    # Sunlit snow crest accents
    draw.polygon([(740, 210), (850, 315), (775, 320), (740, 265)], fill=(186, 224, 248))
    draw.polygon([(1320, 250), (1425, 345), (1355, 355), (1320, 295)], fill=(186, 224, 248))
    # Foreground powder slope
    draw.polygon([(0, 640), (450, 585), (1020, 625), (1600, 560), (1600, 760), (0, 760)], fill=(226, 238, 248))

    # Stylized stylized pair of carving snowboards on right side (visually clear of left text)
    def draw_board(cx, cy, bw, bh, body_color, stripe_color, angle_deg):
        board = Image.new("RGBA", (bw + 40, bh + 40), (0, 0, 0, 0))
        bd = ImageDraw.Draw(board)
        x0, y0, x1, y1 = 20, 20, 20 + bw, 20 + bh
        bd.rounded_rectangle([x0, y0, x1, y1], radius=bw // 2, fill=body_color, outline=(255, 255, 255, 210), width=4)
        bd.rectangle([x0 + 6, (y0 + y1) // 2 - 22, x1 - 6, (y0 + y1) // 2 + 22], fill=stripe_color)
        # Binding screw pattern
        for dy in (-60, 60):
            for dx in (-10, 10):
                bd.ellipse([cx_off := (x0 + x1) // 2 + dx - 3, cy_off := (y0 + y1) // 2 + dy - 3, cx_off + 6, cy_off + 6], fill=(241, 245, 249, 255))
        rot = board.rotate(angle_deg, expand=True, resample=Image.Resampling.BICUBIC)
        img.paste(rot, (cx - rot.width // 2, cy - rot.height // 2), rot)

    draw_board(1180, 390, 92, 410, (14, 116, 144, 255), (245, 158, 11, 255), 11)
    draw_board(1330, 395, 92, 410, (30, 41, 59, 255), (56, 189, 248, 255), -7)

    # Smooth horizontal gradient scrim on left side so hero copy has >10:1 contrast with no hard seam
    scrim = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ds = ImageDraw.Draw(scrim)
    for x in range(1120):
        alpha = int(145 * max(0.0, 1.0 - (x / 1120) ** 1.35))
        ds.line([(x, 0), (x, h)], fill=(10, 24, 42, alpha))
    img_rgba = Image.alpha_composite(img.convert("RGBA"), scrim).convert("RGB")

    hero_webp = ASSETS_DIR / "hero-alpine-snowboard.webp"
    img_rgba.save(hero_webp, "WEBP", quality=82, method=6)

    # 1200x630 OG Social Share image (with clear brand overlay text)
    og = img_rgba.resize((1200, 630), Image.Resampling.LANCZOS)
    do = ImageDraw.Draw(og)
    try:
        f_title = ImageFont.truetype(os.environ.get("FONT_segoeuib.ttf", "segoeuib.ttf"), 48)
        f_sub = ImageFont.truetype(os.environ.get("FONT_segoeui.ttf", "segoeui.ttf"), 26)
    except Exception:
        f_title = ImageFont.load_default()
        f_sub = ImageFont.load_default()
    do.text((70, 220), "PeakDrift Alpine Co.", fill=(255, 255, 255), font=f_title)
    do.text((70, 290), "All-Mountain Snowboards, Alpine Gear & Wax", fill=(186, 230, 253), font=f_sub)
    do.text((70, 336), "Quadvexa SEO, GEO & AEO Shopify Demonstration Store", fill=(226, 232, 240), font=f_sub)
    og.save(ASSETS_DIR / "qv-social-share.png", "PNG", optimize=True)


CATALOG_ENRICHMENT = {
    "gift-card": {
        "Body (HTML)": "<p>Give riders flexibility across boards, temperature-tuned ski wax, and seasonal tuning essentials with the <strong>PeakDrift Alpine Gift Card</strong> (Quadvexa demo catalog).</p><ul><li>Digital delivery code valid toward snowboards, maintenance wax, and alpine accessories.</li><li>Available in $10, $25, $50, and $100 denomination variants displayed in store currency.</li><li>Ideal when sizing stance width, riding style, or binding pattern preferences remain undecided.</li></ul>",
        "SEO Title": "Alpine Gear Gift Card ($10–$100) | PeakDrift Demo",
        "SEO Description": "Flexible digital gift card redeemable for snowboards, ski wax, and winter sports equipment at PeakDrift Alpine Co. Available in four values.",
        "Image Alt Text": "Digital PeakDrift Alpine Gift Card artwork featuring a ribbon motif",
        "Binding": "",
        "Length": "",
    },
    "selling-plans-ski-wax": {
        "Body (HTML)": "<p>Maintain consistent glide speed and base durability across variable packed powder and damp spring snow with <strong>Selling Plans Ski Wax</strong>.</p><ul><li><strong>Golden All-Temp Block:</strong> Balanced hydrocarbon blend for cold and mid-winter resort runs.</li><li><strong>Special Purple Blend:</strong> Formulated for colder sub-zero crystal friction reduction.</li><li><strong>Trial Cube Sample:</strong> Compact travel portion for multi-day alpine weekend maintenance.</li></ul>",
        "SEO Title": "All-Temp & Cold Ski Wax Blocks | PeakDrift Alpine Co.",
        "SEO Description": "Shop all-temperature, purple cold-snow, and compact sample snowboard wax bars designed to protect sintered bases and boost resort glide.",
        "Image Alt Text": "Bar of golden yellow all-temperature snowboard and ski glide wax",
        "Binding": "",
        "Length": "",
    },
    "the-3p-fulfilled-snowboard": {
        "Body (HTML)": "<p>Built for confident high-speed resort carving and powder versatility, <strong>The 3p Fulfilled Snowboard</strong> pairs a stable directional-twin core with low-drag hexagon base graphics.</p><ul><li><strong>Terrain focus:</strong> Groomed all-mountain pistes and side-country stashes.</li><li><strong>Core feel:</strong> Medium-stiff torsion for steady edge hold on firm morning corduroy.</li><li><strong>Demo catalog note:</strong> Demonstrates third-party fulfillment inventory tracking configuration.</li></ul>",
        "SEO Title": "The 3p Fulfilled All-Mountain Snowboard | PeakDrift",
        "SEO Description": "Carve firm resort groomers and powder with The 3p Fulfilled Snowboard featuring a directional-twin core, 158 cm deck, and 4x4 mount.",
        "Image Alt Text": "Top and base view of The 3p Fulfilled Snowboard with green stacked hexagons",
        "Binding": "Standard 4x4",
        "Length": "158.0cm",
    },
    "the-archived-snowboard": {
        "Body (HTML)": "<p><strong>The Archived Snowboard</strong> represents a retired seasonal twin-tip deck preserved in inactive archive history for catalog lifecycle testing.</p><ul><li>Dual-layer geometric cube top sheet with octagonal sintered base profile.</li><li>Retained in draft/archived store administration without live merchandising clutter.</li></ul>",
        "SEO Title": "The Archived Snowboard (Retired Model) | PeakDrift",
        "SEO Description": "Archived seasonal twin-tip geometric snowboard model reference preserved inside PeakDrift Alpine catalog documentation.",
        "Image Alt Text": "Purple cube top sheet and blue octagon base design on The Archived Snowboard",
        "Binding": "Standard 4x4",
        "Length": "156.0cm",
    },
    "the-collection-snowboard-hydrogen": {
        "Body (HTML)": "<p>Lightweight and playful from park laps to side-hits, <strong>The Collection Snowboard: Hydrogen</strong> blends responsive true-twin geometry with effortless buttering flex.</p><ul><li><strong>Terrain:</strong> Freestyle park features, groomed cruisers, and switch progression.</li><li><strong>Flex profile:</strong> Medium-soft pop tuned for pressing boxes and agile edge transitions.</li><li><strong>Mount compatibility:</strong> Optimistic universal pattern pairing with common bindings.</li></ul>",
        "SEO Title": "Hydrogen Freestyle Twin Snowboard | PeakDrift Alpine",
        "SEO Description": "Explore The Collection Snowboard Hydrogen — a playful true-twin freestyle deck with medium-soft flex and all-mountain switch agility.",
        "Image Alt Text": "Black molecular top sheet and violet Hydrogen H2 base graphic snowboard",
        "Binding": "Optimistic",
        "Length": "155.0cm",
    },
    "the-collection-snowboard-liquid": {
        "Body (HTML)": "<p>Flow effortlessly across chop, bowls, and tree runs with <strong>The Collection Snowboard: Liquid</strong>, engineered for damp vibration absorption and predictable turn initiation.</p><ul><li><strong>Terrain:</strong> All-mountain freeride and mixed afternoon resort conditions.</li><li><strong>Edge grip:</strong> Blended sidecut radius stabilizes high-angle heelside carves.</li><li><strong>Pairing:</strong> Compatible with Optimistic and standard 4-bolt binding discs.</li></ul>",
        "SEO Title": "Liquid All-Mountain Freeride Snowboard | PeakDrift",
        "SEO Description": "Smooth out rough afternoon snow on The Collection Snowboard Liquid — a damp all-mountain freeride board built for confident carving.",
        "Image Alt Text": "Midnight alpine lake top sheet and script Liquid bottom graphic snowboard",
        "Binding": "Optimistic",
        "Length": "157.0cm",
    },
    "the-collection-snowboard-oxygen": {
        "Body (HTML)": "<p><strong>The Collection Snowboard: Oxygen</strong> delivers ultralight ascent responsiveness and precision edge hold for steeper alpine lines and fast fall-line transitions.</p><ul><li><strong>Terrain:</strong> Steep couloirs, backcountry bowls, and aggressive resort carving.</li><li><strong>Construction:</strong> High-energy camber arch enhances snap out of committed turns.</li><li><strong>Base finish:</strong> Stone-ground high-density base optimized for wax absorption.</li></ul>",
        "SEO Title": "Oxygen Lightweight Camber Snowboard | PeakDrift",
        "SEO Description": "Conquer steep alpine fall lines on The Collection Snowboard Oxygen — lightweight directional camber deck tuned for responsive edge hold.",
        "Image Alt Text": "Crimson mountain sunrise top sheet and striped Oxygen base graphic snowboard",
        "Binding": "Optimistic",
        "Length": "160.0cm",
    },
    "the-compare-at-price-snowboard": {
        "Body (HTML)": "<p>Get pro-level all-mountain float at seasonal clearance value with <strong>The Compare at Price Snowboard</strong>, pairing buoyant early-rise nose rocker with playful tail snap.</p><ul><li><strong>Terrain:</strong> Fresh morning storm days and resort tree glades.</li><li><strong>Clearance value:</strong> Reduced promotional pricing while retaining full warranty construction.</li><li><strong>Sizing:</strong> 156 cm versatile waist suits medium to large boots cleanly.</li></ul>",
        "SEO Title": "Compare at Price All-Mountain Snowboard | PeakDrift",
        "SEO Description": "Shop seasonal markdown value on The Compare at Price Snowboard featuring storm-day float nose rocker and responsive all-mountain tail.",
        "Image Alt Text": "Pixelated alpine cloud top sheet and blue sunset sky base view snowboard",
        "Binding": "Standard 4x4",
        "Length": "156.0cm",
    },
    "the-complete-snowboard": {
        "Body (HTML)": "<p>Designed as our flagship one-board quiver, <strong>The Complete Snowboard</strong> pairs a balanced hybrid camber-rocker profile with five distinct graphic editions for everyday resort riding.</p><ul><li><strong>Colorway editions:</strong> Ice, Dawn, Powder, Electric, and Sunset variants.</li><li><strong>Length & stance:</strong> 159.0 cm versatile waist with mid-wide stability for carves and landings.</li><li><strong>Terrain rating:</strong> Groomers, side-hits, and fresh 15 cm storm refills.</li></ul>",
        "SEO Title": "The Complete Snowboard (5 Editions, 159cm) | PeakDrift",
        "SEO Description": "Explore The Complete Snowboard in five graphic variants (Ice, Dawn, Powder, Electric, Sunset) — a 159 cm all-mountain hybrid deck.",
        "Image Alt Text": "Teal geometric circles top sheet and purple gradient base of The Complete Snowboard",
        "Binding": "Standard 4x4",
        "Length": "159.0cm",
    },
    "the-draft-snowboard": {
        "Body (HTML)": "<p><strong>The Draft Snowboard</strong> is a pre-release prototype twin deck configured to demonstrate staging and unpublished draft workflows inside Shopify Admin.</p><ul><li>Tri-tone overlapping graphic top sheet with reinforced triaxial fiberglass layup notes.</li><li>Kept in Draft status so unreleased catalog previews stay isolated from organic indexing.</li></ul>",
        "SEO Title": "The Draft Snowboard Prototype (Staging) | PeakDrift",
        "SEO Description": "Pre-release twin snowboard specification kept in Shopify Admin draft workflow for seasonal catalog staging verification.",
        "Image Alt Text": "Layered hydrogen typography top view and geometric gradient bottom view snowboard",
        "Binding": "Universal 4x2",
        "Length": "154.0cm",
    },
    "the-hidden-snowboard": {
        "Body (HTML)": "<p><strong>The Hidden Snowboard</strong> is an unlisted special-edition stealth deck used to verify non-published catalog behavior across navigation and product links.</p><ul><li>Minimal obsidian top finish paired with gradient prism base graphics.</li><li>Engineered for responsive switch edge control in firmer hardpack zones.</li></ul>",
        "SEO Title": "The Hidden Snowboard Special Edition | PeakDrift",
        "SEO Description": "Unlisted special-edition obsidian snowboard deck showcasing hidden storefront channel visibility controls on Shopify.",
        "Image Alt Text": "Matte black cube graphic top view and pastel block base view snowboard",
        "Binding": "Universal 4x2",
        "Length": "156.0cm",
    },
    "the-inventory-not-tracked-snowboard": {
        "Body (HTML)": "<p>Built for continuous seasonal availability, <strong>The Inventory Not Tracked Snowboard</strong> delivers dependable medium flex and forgiving catch-free bevels across groomed runs.</p><ul><li><strong>Terrain:</strong> Intermediate cruising, wide blues, and weekend resort trips.</li><li><strong>Shape:</strong> Symmetrical true-twin outline supports confident regular and switch turns.</li><li><strong>Finish:</strong> Radiating purple hexagon topsheet and angular speed base.</li></ul>",
        "SEO Title": "Purple Hexagon True-Twin Snowboard | PeakDrift Alpine",
        "SEO Description": "Forgiving intermediate all-mountain true-twin snowboard featuring catch-free bevels, radiant purple hexagon topsheet, and fast base.",
        "Image Alt Text": "Violet radiating hexagon graphic snowboard top and angular grid base view",
        "Binding": "Standard 4x4",
        "Length": "156.0cm",
    },
    "the-minimal-snowboard": {
        "Body (HTML)": "<p>Clean, distraction-free alpine engineering defines <strong>The Minimal Snowboard</strong>, tuned for riders seeking neutral flex, light swing weight, and understated styling.</p><ul><li>Poplar-paulownia lightweight wood core reduces lift-chair fatigue.</li><li>Maintained off-storefront in demonstration visibility tests.</li></ul>",
        "SEO Title": "Minimal Lightweight All-Mountain Snowboard | PeakDrift",
        "SEO Description": "Understated poplar-core Minimal Snowboard crafted for neutral all-mountain flex and low swing weight across groomed resort terrain.",
        "Image Alt Text": "",
        "Binding": "Universal 4x2",
        "Length": "155.0cm",
    },
    "the-multi-location-snowboard": {
        "Body (HTML)": "<p>Stocked across distributed fulfillment depots, <strong>The Multi-location Snowboard</strong> offers lively camber pop and rugged extruded base protection for busy peak-season weekends.</p><ul><li><strong>Terrain:</strong> Variable resort trails, early-season snowpack, and park jumps.</li><li><strong>Graphic design:</strong> Teal pixel-art motif with easy-repair extruded base material.</li><li><strong>Length:</strong> 157 cm nimble deck tuned for quick edge-to-edge agility.</li></ul>",
        "SEO Title": "Multi-Location All-Resort Snowboard | PeakDrift Alpine",
        "SEO Description": "Durable teal pixel-art resort snowboard with lively pop and low-maintenance extruded base, built for peak-season versatility.",
        "Image Alt Text": "Teal pixel character graphic top sheet and patterned base snowboard",
        "Binding": "Standard 4x4",
        "Length": "157.0cm",
    },
    "the-multi-managed-snowboard": {
        "Body (HTML)": "<p>Engineered for crisp precision turn initiation, <strong>The Multi-managed Snowboard</strong> uses a classic 159.0 cm profile and monochrome sketch artwork built for all-day groomer control.</p><ul><li><strong>Specs:</strong> 159.0 cm length with reinforced 4x4 binding insert pack.</li><li><strong>Character:</strong> Predictable mid-stiff longitudinal flex minimizes chatter at speed.</li><li><strong>Base:</strong> Low-friction matte base retains hot wax evenly.</li></ul>",
        "SEO Title": "Multi-Managed 159cm Precision Snowboard | PeakDrift",
        "SEO Description": "Monochrome illustration 159 cm precision snowboard with mid-stiff longitudinal flex and reinforced 4x4 binding inserts.",
        "Image Alt Text": "Monochrome black outline illustration top and character H base snowboard",
        "Binding": "Standard 4x4",
        "Length": "159.0cm",
    },
    "the-out-of-stock-snowboard": {
        "Body (HTML)": "<p><strong>The Out of Stock Snowboard</strong> showcases sold-out seasonal inventory handling alongside PeakDrift's high-traction geometric freestyle deck specification.</p><ul><li><strong>Status behavior:</strong> Zero available stock keeps the checkout add button disabled without hiding the specification URL or schema.</li><li><strong>Alternative recommendation:</strong> Compare available 159 cm models like The Complete Snowboard.</li></ul>",
        "SEO Title": "The Out of Stock Snowboard (Sold Out) | PeakDrift",
        "SEO Description": "View specifications for The Out of Stock Snowboard and compare in-stock 159 cm all-mountain alternatives in the PeakDrift catalog.",
        "Image Alt Text": "Navy and turquoise geometric circle snowboard top and dark base deck",
        "Binding": "Standard 4x4",
        "Length": "158.0cm",
    },
    "the-videographer-snowboard": {
        "Body (HTML)": "<p>Stable enough for smooth follow-cam handheld lines at speed, <strong>The Videographer Snowboard</strong> combines damped torsion with forest-silhouette turquoise graphics.</p><ul><li><strong>Terrain:</strong> Smooth high-speed groomers, side-country traverses, and resort parks.</li><li><strong>Damping:</strong> Rubberized sidewall dampening reduces chatter for steadier chase runs.</li><li><strong>Design:</strong> Deep spruce forest artwork paired with cursive Hydrogen base art.</li></ul>",
        "SEO Title": "Videographer Smooth-Tracking Snowboard | PeakDrift",
        "SEO Description": "Carve steady high-speed resort chase lines on The Videographer Snowboard featuring damped torsion and turquoise tree artwork.",
        "Image Alt Text": "Turquoise pine forest top sheet and teal cursive base snowboard",
        "Binding": "Universal 4x2",
        "Length": "158.0cm",
    },
}


def build_remediated_csv():
    with open(BASELINE_CSV, "r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        fieldnames = reader.fieldnames
        rows = list(reader)

    seen = set()
    updated = []
    for row in rows:
        h = row["Handle"].strip()
        if h not in seen:
            seen.add(h)
            enr = CATALOG_ENRICHMENT.get(h)
            if enr:
                row["Body (HTML)"] = enr["Body (HTML)"]
                row["SEO Title"] = enr["SEO Title"]
                row["SEO Description"] = enr["SEO Description"]
                if row["Image Src"].strip() and enr["Image Alt Text"]:
                    row["Image Alt Text"] = enr["Image Alt Text"]
                if "Snowboard binding mount (product.metafields.test_data.binding_mount)" in row and enr["Binding"]:
                    row["Snowboard binding mount (product.metafields.test_data.binding_mount)"] = enr["Binding"]
                if "Snowboard length (product.metafields.test_data.snowboard_length)" in row and enr["Length"]:
                    row["Snowboard length (product.metafields.test_data.snowboard_length)"] = enr["Length"]
        updated.append(row)

    with open(REMEDIATED_CSV, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(updated)

    print(f"Wrote {len(updated)} rows across {len(seen)} unique handles to {REMEDIATED_CSV}")


if __name__ == "__main__":
    build_svg_favicon_and_logo()
    build_alpine_hero_images()
    build_remediated_csv()
    for p in sorted(ASSETS_DIR.glob("qv-*")) + [ASSETS_DIR / "hero-alpine-snowboard.webp"]:
        print("ASSET:", p.name, p.stat().st_size, "bytes")
