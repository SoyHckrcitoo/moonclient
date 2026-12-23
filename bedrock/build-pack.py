#!/usr/bin/env python3
"""Genera MoonClient-Bedrock.mcaddon (resource + behavior con Script API).

La app Android genera el mismo addon al momento según los toggles del
usuario (AddonGenerator.java); este script produce la versión de serie
con todos los módulos activos, para el repo y para probar sin la app.
Assets 100% propios y procedurales. UUIDs fijos.
"""
import io
import json
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
ADDON = ROOT / "addon"
SCRIPT_SRC = ROOT.parent / "android/app/src/main/assets/moon/main.js"
OUT = ROOT / "MoonClient-Bedrock.mcaddon"

RES_HEADER = "7c9e2a41-5b3d-4f6a-9c1e-2d8a4b6f0e51"
RES_MODULE = "a41d8c72-6e5f-4a9b-b2c3-8f1e5d7a9c04"
BEH_HEADER = "c8d3f5a1-2b6e-4f7a-9d1c-5e8a3b6f2d47"
BEH_MODULE = "e52a7b94-8c1d-4e6f-a3b9-7d2f5c8e1a60"
SCRIPT_MODULE = "f63b8ca5-9d2e-4f7a-b4c0-8e3a6d9f2b71"
SCRIPT_IDS = ["coords", "direction", "speed", "worldclock", "vitals",
              "armorhud", "potions", "helditem", "counters", "waypoints",
              "hits", "fullbright"]


def manifest(header, module, mtype):
    return {
        "format_version": 2,
        "header": {"name": "pack.name", "description": "pack.description",
                   "uuid": header, "version": [0, 3, 0],
                   "min_engine_version": [1, 21, 0]},
        "modules": [{"type": mtype, "uuid": module, "version": [0, 3, 0]}],
        "metadata": {"authors": ["SoyHckrcitoo"], "license": "MIT"},
    }


def behavior_manifest():
    m = manifest(BEH_HEADER, BEH_MODULE, "data")
    m["modules"].append({"type": "script", "language": "javascript",
                         "uuid": SCRIPT_MODULE, "version": [0, 3, 0],
                         "entry": "scripts/main.js"})
    m["dependencies"] = [
        {"module_name": "@minecraft/server", "version": "1.14.0"},
        {"uuid": RES_HEADER, "version": [0, 3, 0]},
    ]
    return m


def moon_icon(size=256):
    img = Image.new("RGBA", (size, size), (5, 7, 13, 255))
    d = ImageDraw.Draw(img)
    m = size // 5
    d.ellipse([m, m, size - m, size - m], fill=(232, 242, 255, 255))
    d.ellipse([m + size // 6, m - size // 14, size - m + size // 6,
               size - m - size // 14], fill=(5, 7, 13, 255))
    d.arc([size // 10, size // 3, size - size // 10, size - size // 8],
          start=15, end=165, fill=(157, 123, 255, 255),
          width=max(3, size // 42))
    cx, cy, r = size - size // 5, size - size // 3, max(4, size // 32)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(124, 196, 255, 255))
    return img


def crosshair(size=32):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = (124, 196, 255, 255)
    d.rectangle([15, 4, 16, 11], fill=c)
    d.rectangle([15, 20, 16, 27], fill=c)
    d.rectangle([4, 15, 11, 16], fill=c)
    d.rectangle([20, 15, 27, 16], fill=c)
    return img


def png_bytes(img):
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def hud_screen(text="MoonClient"):
    return {
        "namespace": "hud",
        "root_panel": {"modifications": [{
            "array_name": "controls", "operation": "insert_back",
            "value": [{"moonclient_label@hud.moonclient_label": {}}]}]},
        "moonclient_label": {
            "type": "label", "text": "§b🌙 " + text,
            "anchor_from": "top_left", "anchor_to": "top_left",
            "offset": [6, 6], "font_size": "normal",
            "color": [0.55, 0.8, 1.0], "shadow": True, "layer": 10},
    }


def pack_bytes(files):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)
    return buf.getvalue()


def lang(name, desc):
    return f"pack.name={name}\npack.description={desc}\n".encode()


def main():
    icon = png_bytes(moon_icon())
    languages = json.dumps(["es_ES", "en_US"]).encode() + b"\n"
    resource_files = {
        "manifest.json": json.dumps(
            manifest(RES_HEADER, RES_MODULE, "resources"), indent=2).encode() + b"\n",
        "pack_icon.png": icon,
        "texts/es_ES.lang": lang("MoonClient Bedrock",
                                 "Módulos integrados gratuitos de MoonClient."),
        "texts/en_US.lang": lang("MoonClient Bedrock",
                                 "Free integrated MoonClient modules."),
        "texts/languages.json": languages,
        "ui/hud_screen.json": json.dumps(
            hud_screen(), ensure_ascii=False, indent=2).encode() + b"\n",
        "textures/ui/crosshair.png": png_bytes(crosshair()),
    }
    config = {k: True for k in SCRIPT_IDS}
    # Cosméticos de serie: uno por tipo (en la app se eligen entre
    # 2.500 por tipo y viajan igual en el pack generado).
    cosmetics = {
        "aura": {"name": "Aura Lunar sin Contexto",
                 "particle": "minecraft:endrod", "sound": "random.levelup",
                 "line": "esto es cine"},
        "muerte": {"name": "Muerte Galaxia sin Contexto",
                   "particle": "minecraft:totem_particle",
                   "sound": "random.explode", "line": "modo tieso activado"},
        "kill": {"name": "Kill Neón sin Contexto",
                 "particle": "minecraft:crit_particle",
                 "sound": "random.levelup", "line": "esto se celebra"},
        "meme": {"name": "Meme Lunar sin Contexto",
                 "particle": "minecraft:heart_particle",
                 "sound": "random.pop", "line": "esto no estaba en el guion"},
        "emote": {"name": "Emote Lunar sin Contexto",
                  "particle": "minecraft:enchantment_table_particle",
                  "sound": "note.pling", "line": "confía en el proceso"},
        "badge": {"name": "Badge Lunar sin Contexto",
                  "particle": "minecraft:endrod", "sound": "random.orb",
                  "line": "respeto máximo"},
    }
    script = SCRIPT_SRC.read_text(encoding="utf-8").replace(
        "__MOON_CONFIG__", json.dumps(config)).replace(
        "__MOON_COSMETICS__", json.dumps(cosmetics, ensure_ascii=False))
    behavior_files = {
        "manifest.json": json.dumps(behavior_manifest(), indent=2).encode() + b"\n",
        "pack_icon.png": icon,
        "texts/es_ES.lang": lang("MoonClient Bedrock (módulos)",
                                 "HUD y módulos integrados con la Script API oficial."),
        "texts/en_US.lang": lang("MoonClient Bedrock (modules)",
                                 "Integrated HUD and modules via the official Script API."),
        "texts/languages.json": languages,
        "scripts/main.js": script.encode(),
    }
    # Fuentes legibles en el repo, iguales a lo que lleva el addon.
    for sub, files in (("resource", resource_files), ("behavior", behavior_files)):
        for name, data in files.items():
            target = ADDON / sub / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("MoonClient-Resources.mcpack", pack_bytes(resource_files))
        z.writestr("MoonClient-Behavior.mcpack", pack_bytes(behavior_files))
    print(OUT, OUT.stat().st_size)


if __name__ == "__main__":
    main()
