# Character art library

The cast has **474 transparent frames** across ten characters and three builds.
Desk Hulk is the default. Nine additional characters each have 48 frames and
can be selected in the character profile or the laboratory.

See the [current build comparison](character-builds-preview.png) and the
[original casting reference](character-casting-sheet.png).

## Source art

The built-in `image_gen` tool generated the sheets. Generation prompts live next
to their PNGs as `.prompt.txt` files. Keep the same character's face, palette and
signature accessories recognizable from tired and neglect frames through to
peak and reaction poses. The clothes, scale of the props and way each character
handles them carry the joke at small sizes.

| Character | Average build | Lean and stocky builds | Signature props |
|-----------|---------------|------------------------|-----------------|
| Альтуха | [Average](alt-girl/sprite-sheet-average.png) | [Lean + stocky](alt-girl/sprite-sheet-builds.png) | Bat glasses, platform boots, frog on a chain |
| Нефор | [Average](punk/sprite-sheet-average.png) | [Lean + stocky](punk/sprite-sheet-builds.png) | Oversized green mohawk, patched vest, skateboard with a rubber duck |
| Зумер | [Average](zoomer/sprite-sheet-average.png) | [Lean + stocky](zoomer/sprite-sheet-builds.png) | RGB headphones, handheld console, pixel-heart bag charm |
| Милфа | [Average](cool-mom/sprite-sheet-average.png) | [Lean + stocky](cool-mom/sprite-sheet-builds.png) | Burgundy tracksuit, coach whistle, travel tumbler, dinosaur tote |
| Метро | [Average](metro/sprite-sheet-average.png) | [Lean + stocky](metro/sprite-sheet-builds.png) | Mint glasses, moisturizer, mirror, avocado socks |
| Стритвир | [Average](streetwear/sprite-sheet-average.png) | [Lean + stocky](streetwear/sprite-sheet-builds.png) | Immaculate high-tops, sneaker-care kit, potted monstera |
| Инстадива | [Average](insta-diva/sprite-sheet-average.png) | [Lean + stocky](insta-diva/sprite-sheet-builds.png) | Heart sunglasses, lime purse, handheld ring light |
| Инженер | [Average](engineer/sprite-sheet-average.png) | [Lean + stocky](engineer/sprite-sheet-builds.png) | Magnifying spectacles, multimeter, homemade robot |
| Хипстер | [Average](hipster/sprite-sheet-average.png) | [Lean + stocky](hipster/sprite-sheet-builds.png) | Tiny beanie, geometric beard, gooseneck kettle and pour-over |

[Desk Hulk](desk-hulk/sprite-sheet-stages.png) wears a lime headset, office ID
and keyboard-key badge. His mug, mechanical keyboard, desk-mat sandbag and
oversized mouse pillow appear in different states. Stages, [branch poses](desk-hulk/sprite-sheet-branches.png),
[neglect](desk-hulk/sprite-sheet-neglect.png) and [busts](desk-hulk/sprite-sheet-emotions.png)
have separate source sheets. The stage and neglect sheets use builds as columns.
The branch and emotion sheets use builds as rows. Build order is lean, average,
stocky on every Desk Hulk sheet.

## Frame contract

[packs.json](packs.json) defines the nine additional pack IDs, build
assignments and frame order. The average sheet has four rows of four cells.
The extended sheet contains the same grid twice, with lean in the top four rows
and stocky in the bottom four. Each build supplies these frames:

- `stage-{0..5}-{build}.png`, six sequential progression bodies.
- `neglect-{1..3}-{build}.png`, three temporary neglect bodies.
- `emotion-{tired,neutral,focused,happy,proud}-{build}.png`, five upper-chest busts.
- `pose-{power,mobility}-{build}.png`, two full-body exercise poses.

Desk Hulk uses three stage bodies shared by pairs of adjacent progression
stages and also has a neutral branch pose. This gives fourteen frames per
build. Busts use a straight chest edge so the portrait container can clip them.

The cutter detects contours on the source alpha, isolates figures from
neighbours and prepares a complete pack before writing its frames. Leave
transparent gutters between figures, keep important props attached to their
figures and preserve the original source alpha. Regenerate the frames from the
source sheets after any art change.

## Regeneration and checks

From the repository root with Pillow and NumPy installed:

```bash
python scripts/cut-character-sprites.py
python scripts/cut-character-sprites.py --packs
python scripts/cut-character-sprites.py --packs alt-girl punk
python -m unittest discover -s tests -p 'test_*.py'
npm test -- tests/unit/character-packs.test.ts tests/unit/character-resolver.test.ts
```

The `--packs` command also updates the build comparison for all ten characters.
Tests cover source completeness, frame resolution, alpha preservation,
neighbouring fragments, unequal row heights, incomplete sheets and thin bridges.

See [Architecture](../../../docs/ARCHITECTURE.md) for runtime identity selection
and frame fallback rules.
