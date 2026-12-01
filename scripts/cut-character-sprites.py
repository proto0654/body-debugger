"""Cut transparent character sheets into keyed RGBA frames.

Run with no arguments to cut Desk Hulk, with `--packs` to cut all other
characters or with `--packs alt-girl punk` to cut selected characters.
Requires Pillow and NumPy.
"""

from __future__ import annotations

import json
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
CHARACTER_DIR = ROOT / "src" / "assets" / "character" / "desk-hulk"
OUT_DIR = CHARACTER_DIR / "frames"

COMPONENT_SCALE = 4
MIN_COMPONENT_AREA = 2_000
BUILDS = ("lean", "average", "stocky")
DESK_HULK_SHEETS = {
    "sprite-sheet-stages.png": [
        [f"stage-{stage}-{build}" for build in BUILDS] for stage in (0, 2, 4)
    ],
    "sprite-sheet-branches.png": [
        [f"pose-{branch}-{build}" for branch in ("neutral", "power", "mobility")]
        for build in BUILDS
    ],
    "sprite-sheet-neglect.png": [
        [f"neglect-{level}-{build}" for build in BUILDS] for level in (1, 2, 3)
    ],
    "sprite-sheet-emotions.png": [
        [f"emotion-{emotion}-{build}" for emotion in ("tired", "neutral", "focused", "happy", "proud")]
        for build in BUILDS
    ],
}


@dataclass(frozen=True)
class Box:
    x0: int
    y0: int
    x1: int
    y1: int

    @property
    def width(self) -> int:
        return self.x1 - self.x0

    @property
    def height(self) -> int:
        return self.y1 - self.y0

    @property
    def center(self) -> tuple[float, float]:
        return (self.x0 + self.x1) / 2, (self.y0 + self.y1) / 2


def _label_small(mask_small: np.ndarray, scale: int = COMPONENT_SCALE) -> list[tuple[int, int, int, int]]:
    """4-connected labelling on a downscaled mask via union-find."""
    height, width = mask_small.shape
    parent: dict[int, int] = {}

    def find(node: int) -> int:
        while parent[node] != node:
            parent[node] = parent[parent[node]]
            node = parent[node]
        return node

    def union(a: int, b: int) -> None:
        root_a, root_b = find(a), find(b)
        if root_a != root_b:
            parent[root_b] = root_a

    for y in range(height):
        for x in range(width):
            if not mask_small[y, x]:
                continue
            here = y * width + x
            parent[here] = here
            if x > 0 and mask_small[y, x - 1]:
                union(here, here - 1)
            if y > 0 and mask_small[y - 1, x]:
                union(here, here - width)

    groups: dict[int, list[int]] = {}
    for node in parent:
        groups.setdefault(find(node), []).append(node)

    boxes: list[tuple[int, int, int, int]] = []
    for members in groups.values():
        if len(members) * scale * scale < MIN_COMPONENT_AREA:
            continue
        xs = [node % width for node in members]
        ys = [node // width for node in members]
        boxes.append(
            (
                min(xs) * scale,
                min(ys) * scale,
                (max(xs) + 1) * scale,
                (max(ys) + 1) * scale,
            )
        )
    return boxes


def _bbox_of(mask: np.ndarray, box: Box) -> Box | None:
    region = mask[box.y0 : box.y1, box.x0 : box.x1]
    rows = np.flatnonzero(region.any(axis=1))
    cols = np.flatnonzero(region.any(axis=0))
    if rows.size == 0 or cols.size == 0:
        return None
    return Box(
        box.x0 + int(cols[0]),
        box.y0 + int(rows[0]),
        box.x0 + int(cols[-1]) + 1,
        box.y0 + int(rows[-1]) + 1,
    )


def pack_grid(sheet: Image.Image, rows: int, columns: int) -> list[list[Box]]:
    """Find authored-alpha sprites without dilation joining neighbouring rows."""
    if sheet.mode != "RGBA" or sheet.getchannel("A").getextrema()[0] != 0:
        raise ValueError("Pack sheets must contain a transparent RGBA background")
    for scale in (COMPONENT_SCALE, 2, 1):
        alpha = sheet.getchannel("A").resize(
            (sheet.width // scale, sheet.height // scale), Image.Resampling.BOX
        )
        boxes = [Box(*raw) for raw in _label_small(np.asarray(alpha) > 128, scale)]
        if len(boxes) == rows * columns:
            break
    mask = np.asarray(sheet.getchannel("A")) > 128
    while boxes and len(boxes) < rows * columns:
        tallest = max(boxes, key=lambda box: box.height)
        median_height = float(np.median([box.height for box in boxes]))
        if tallest.height < median_height * 1.25:
            break
        region = mask[tallest.y0 : tallest.y1, tallest.x0 : tallest.x1]
        profile = region.sum(axis=1)
        low, high = int(tallest.height * 0.3), int(tallest.height * 0.7)
        cut = low + int(np.argmin(profile[low:high]))
        # Generated antialiasing can create a tiny bridge between two rows.
        # Split only an unusually tall component with a near-empty waist.
        if profile[cut] > max(4, tallest.width * 0.12):
            break
        top = Box(tallest.x0, tallest.y0, tallest.x1, tallest.y0 + cut)
        bottom = Box(tallest.x0, tallest.y0 + cut, tallest.x1, tallest.y1)
        if any(mask[part.y0 : part.y1, part.x0 : part.x1].sum() < MIN_COMPONENT_AREA
               for part in (top, bottom)):
            break
        parts = [_bbox_of(mask, part) for part in (top, bottom)]
        if not all(parts):
            break
        boxes.remove(tallest)
        boxes.extend(part for part in parts if part)
    if len(boxes) != rows * columns:
        raise ValueError(f"Expected {rows * columns} sprites, detected {len(boxes)}")
    # Each row has a fixed number of figures; sorting their centres handles sheets
    # whose body rows are taller than their portrait rows.
    ordered = sorted(boxes, key=lambda box: box.center[1])
    return [sorted(ordered[row * columns : (row + 1) * columns], key=lambda box: box.center[0])
            for row in range(rows)]


def cut_pack_frame(sheet: Image.Image, box: Box) -> Image.Image:
    """Isolate the selected connected figure so a neighbour cannot leak into its crop."""
    pad = 4
    frame = sheet.crop((
        max(0, box.x0 - pad),
        max(0, box.y0 - pad),
        min(sheet.width, box.x1 + pad),
        min(sheet.height, box.y1 + pad),
    ))
    alpha = np.asarray(frame.getchannel("A"))
    mask = Image.fromarray(np.where(alpha > 128, 255, 0).astype(np.uint8)).copy()
    points = np.argwhere(alpha > 128)
    center = np.array([frame.height / 2, frame.width / 2])
    seed_y, seed_x = points[np.argmin(((points - center) ** 2).sum(axis=1))]
    ImageDraw.floodfill(mask, (int(seed_x), int(seed_y)), 128)
    selected = Image.fromarray(np.where(np.asarray(mask) == 128, 255, 0).astype(np.uint8))
    # Restore low-alpha antialiased edges around the isolated figure.
    selected = selected.filter(ImageFilter.MaxFilter(7))
    frame.putalpha(Image.fromarray(np.where(np.asarray(selected) > 0, alpha, 0).astype(np.uint8)))
    bounds = frame.getbbox()
    if not bounds:
        raise ValueError("An extracted sprite is empty")
    return frame.crop(bounds)


def cut_sheet(path: Path, keys: list[list[str]]) -> dict[str, Image.Image]:
    with Image.open(path) as sheet:
        try:
            grid = pack_grid(sheet, len(keys), len(keys[0]))
            return {
                name: cut_pack_frame(sheet, box)
                for key_row, box_row in zip(keys, grid, strict=True)
                for name, box in zip(key_row, box_row, strict=True)
            }
        except ValueError as error:
            raise ValueError(f"{path}: {error}") from error


def write_frames(output: Path, frames: dict[str, Image.Image]) -> None:
    output.mkdir(parents=True, exist_ok=True)
    for name, frame in frames.items():
        frame.save(output / f"{name}.png", optimize=True)
    print(f"{output.parent.name}: wrote {len(frames)} frames")


def build() -> None:
    frames = {
        name: frame
        for filename, keys in DESK_HULK_SHEETS.items()
        for name, frame in cut_sheet(CHARACTER_DIR / filename, keys).items()
    }
    write_frames(OUT_DIR, frames)


def build_packs(pack_ids: list[str] | None = None) -> None:
    root = CHARACTER_DIR.parent
    manifest = json.loads((root / "packs.json").read_text(encoding="utf-8"))
    unknown = set(pack_ids or []) - {pack["id"] for pack in manifest["packs"]}
    if unknown:
        raise ValueError(f"Unknown character packs: {', '.join(sorted(unknown))}")

    columns = manifest["columns"]
    for pack in manifest["packs"]:
        if pack_ids and pack["id"] not in pack_ids:
            continue
        pack_dir = root / pack["id"]
        frames: dict[str, Image.Image] = {}
        for filename, builds in manifest["sheets"].items():
            keys = [f"{state}-{build}" for build in builds for state in manifest["frames"]]
            rows = [keys[index : index + columns] for index in range(0, len(keys), columns)]
            frames.update(cut_sheet(pack_dir / filename, rows))
        write_frames(pack_dir / "frames", frames)
    preview_pack_builds(root, manifest)


def preview_pack_builds(root: Path, manifest: dict) -> None:
    """Show the peak form of every character across the three builds."""
    cast = [("desk-hulk", "Desk Hulk", 4)]
    cast.extend((pack["id"], pack["label"], 5) for pack in manifest["packs"])
    cards = [
        (label, [root / pack_id / "frames" / f"stage-{stage}-{build}.png" for build in BUILDS])
        for pack_id, label, stage in cast
    ]
    if not all(path.exists() for _, paths in cards for path in paths):
        print("preview deferred until every pack has been cut")
        return

    def font(size: int) -> ImageFont.ImageFont:
        for name in ("arial.ttf", "DejaVuSans.ttf", "NotoSans-Regular.ttf", "LiberationSans-Regular.ttf"):
            try:
                return ImageFont.truetype(name, size)
            except OSError:
                continue
        return ImageFont.load_default(size=size)

    columns = 5
    rows = (len(cards) + columns - 1) // columns
    canvas = Image.new("RGBA", (columns * 472 + 24, 90 + rows * 376), (17, 24, 39, 255))
    draw = ImageDraw.Draw(canvas)
    title_font, label_font, build_font = font(34), font(25), font(16)
    draw.text((36, 24), f"BODY DEBUGGER / {len(cast)} ПЕРСОНАЖЕЙ × 3 БИЛДА", font=title_font, fill="#f8fafc")
    for index, (character, paths) in enumerate(cards):
        x, y = 24 + (index % columns) * 472, 90 + (index // columns) * 376
        draw.rounded_rectangle((x, y, x + 448, y + 352), radius=18, fill="#1e293b")
        draw.text((x + 20, y + 15), character, font=label_font, fill="#e2e8f0")
        for column, (path, label) in enumerate(zip(paths, ("Худой", "Обычный", "Плотный"), strict=True)):
            with Image.open(path) as source:
                frame = source.copy()
            frame.thumbnail((136, 274), Image.Resampling.LANCZOS)
            left = x + 9 + column * 144 + (136 - frame.width) // 2
            canvas.alpha_composite(frame, (left, y + 316 - frame.height))
            draw.text((x + 77 + column * 144, y + 330), label, anchor="mm", font=build_font, fill="#94a3b8")
    path = root / "character-builds-preview.png"
    canvas.convert("RGB").save(path, optimize=True)
    print(f"preview: {path.relative_to(ROOT)}")


if __name__ == "__main__":
    try:
        if len(sys.argv) > 1 and sys.argv[1] == "--packs":
            build_packs(sys.argv[2:] or None)
        elif not sys.argv[1:]:
            build()
        else:
            raise SystemExit("Usage: python scripts/cut-character-sprites.py [--packs [pack-id ...]]")
    except KeyboardInterrupt:
        sys.exit(130)
