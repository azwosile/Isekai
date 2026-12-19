"""生成暗黑希尔薇娅 2D 图集。

保留原始 assets2d.json 的绿幕背景和 4×3 帧布局，只重映射角色主体颜色。
"""

import base64
import colorsys
import json
from io import BytesIO
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "experiments" / "season-ac-demo" / "assets2d.json"
TARGET = ROOT / "public" / "assets" / "world2d" / "mini-dark-sylvia.png"


def read_mini_image() -> Image.Image:
    payload = json.loads(SOURCE.read_text(encoding="utf-8"))["mini"]
    encoded = payload.get("src") or payload.get("data") or payload.get("image") if isinstance(payload, dict) else payload
    if encoded.startswith("data:"):
        encoded = encoded.split(",", 1)[1]
    return Image.open(BytesIO(base64.b64decode(encoded))).convert("RGBA")


def remap(image: Image.Image) -> Image.Image:
    output = Image.new("RGBA", image.size)
    source = image.load()
    target = output.load()
    for y in range(image.height):
        for x in range(image.width):
            red, green, blue, alpha = source[x, y]
            if green > max(red, blue) + 80:
                target[x, y] = (red, green, blue, alpha)
                continue
            hue, saturation, value = colorsys.rgb_to_hsv(red / 255, green / 255, blue / 255)
            if value < 0.18:
                mapped = (8, 6, 19)
            elif saturation < 0.22 and value > 0.72:
                mapped = (105, 126, 154) if (x + y) % 17 < 6 else (127, 103, 158)
            elif 0.42 < hue < 0.60:
                mapped = (22, 99, 110)
            elif 0.60 <= hue < 0.76:
                mapped = (38, 42, 108)
            elif 0.76 <= hue < 0.92:
                mapped = (83, 45, 125)
            elif hue >= 0.92 or hue < 0.08:
                mapped = (130, 35, 74)
            else:
                mapped = (116, 75, 36)
            blend = min(1.0, 0.68 + saturation * 0.32)
            target[x, y] = tuple(round(original * (1 - blend) + replacement * blend) for original, replacement in zip((red, green, blue), mapped)) + (alpha,)
    return output


if __name__ == "__main__":
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    result = remap(read_mini_image())
    result.save(TARGET, optimize=True)
    print(f"wrote {TARGET.relative_to(ROOT)} {result.width}x{result.height}")
