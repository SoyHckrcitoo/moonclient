#!/usr/bin/env python3
"""Genera el resource pack propio MoonClient Bedrock (.mcpack).

Assets 100% propios y procedurales: icono luna creciente + órbita y una
textura UI mínima. UUIDs fijos para que Minecraft lo reconozca como el
mismo pack en cada actualización.
"""
import json
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
PACK = ROOT / "pack"
OUTS = [
    ROOT / "MoonClient-Bedrock.mcpack",
    ROOT.parent / "android/app/src/main/assets/MoonClient-Bedrock.mcpack",
]

MANIFEST = {
    "format_version": 2,
    "header": {
        "name": "pack.name",
        "description": "pack.description",
        "uuid": "7c9e2a41-5b3d-4f6a-9c1e-2d8a4b6f0e51",
        "version": [0, 1, 0],
        "min_engine_version": [1, 20, 0],
    },
    "modules": [
        {
            "type": "resources",
            "uuid": "a41d8c72-6e5f-4a9b-b2c3-8f1e5d7a9c04",
            "version": [0, 1, 0],
        }
    ],
    "metadata": {"authors": ["SoyHckrcitoo"], "license": "MIT"},
}


def moon_icon(size=256):
    img = Image.new("RGBA", (size, size), (5, 7, 13, 255))
    d = ImageDraw.Draw(img)
    m = size // 5
    d.ellipse([m, m, size - m, size - m], fill=(232, 242, 255, 255))
    d.ellipse([m + size // 6, m - size // 14, size - m + size // 6, size - m - size // 14],
              fill=(5, 7, 13, 255))
    d.arc([size // 10, size // 3, size - size // 10, size - size // 8],
          start=15, end=165, fill=(157, 123, 255, 255), width=max(3, size // 42))
    cx, cy, r = size - size // 5, size - size // 3, max(4, size // 32)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(124, 196, 255, 255))
    return img


def main():
    (PACK / "texts").mkdir(parents=True, exist_ok=True)
    (PACK / "textures" / "ui").mkdir(parents=True, exist_ok=True)
    (PACK / "manifest.json").write_text(
        json.dumps(MANIFEST, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (PACK / "texts" / "es_ES.lang").write_text(
        "pack.name=MoonClient Bedrock\n"
        "pack.description=Pack oficial gratuito de MoonClient. Your Minecraft. Your Universe.\n",
        encoding="utf-8")
    (PACK / "texts" / "en_US.lang").write_text(
        "pack.name=MoonClient Bedrock\n"
        "pack.description=Official free MoonClient pack. Your Minecraft. Your Universe.\n",
        encoding="utf-8")
    (PACK / "texts" / "languages.json").write_text(
        json.dumps(["es_ES", "en_US"]) + "\n", encoding="utf-8")
    moon_icon(256).save(PACK / "pack_icon.png")
    # Textura UI propia mínima (fondo oscuro lunar) para futuras pantallas.
    ui = Image.new("RGBA", (64, 64), (10, 14, 24, 255))
    d = ImageDraw.Draw(ui)
    d.rectangle([0, 0, 63, 63], outline=(42, 58, 92, 255), width=2)
    d.ellipse([24, 18, 44, 38], fill=(232, 242, 255, 255))
    d.ellipse([31, 15, 51, 35], fill=(10, 14, 24, 255))
    ui.save(PACK / "textures" / "ui" / "moonclient_panel.png")

    for out in OUTS:
        out.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for f in sorted(PACK.rglob("*")):
                if f.is_file():
                    z.write(f, f.relative_to(PACK).as_posix())
        print(out, out.stat().st_size)


if __name__ == "__main__":
    main()
