# 요트 파라다이스 레이싱 — 디자인 개편용 이미지 (ChatGPT)

방향: **프리미엄 아케이드** (짙은 남색 + 금색, 광택 있는 반실사 3D 렌더). 지금 타이틀 그림과 같은 분위기.

- 한 대화 안에서 1번부터 차례로 만든다 (그림체가 이어진다).
- 첫 메시지에 지금 타이틀 그림을 붙이고 "스타일 참고용"이라고 알린다.
- 1·2·3·4·6번은 **배경이 투명**해야 한다. 흰색이나 체크무늬가 박혀 나오면 `Make the background fully transparent (PNG with alpha).` 한 줄을 다시 보낸다.
- 파일 이름은 바꾸지 않아도 된다. 번호 순서대로만 올리면 된다.

| # | 내용 | 쓰는 곳 | 모양 |
|---|---|---|---|
| 1 | 건물 9개 | 파라다이스 그림 타일 보드, 건설 카드 | 정사각형, 투명 |
| 2 | 제트스키 스킨 7대 | 상점 카드, 출전 버튼 | 가로, 투명 |
| 3 | 아이콘 16개 | CR·물고기·업그레이드·미션 등 | 정사각형, 투명 |
| 4 | 레이서 6명 | 순위표, 이름표, 출발 소개 | 가로, 투명 |
| 5 | 수평선 파노라마 | 3D 레이스의 하늘·먼 섬 | 가로 16:9 |
| 6 | 경치 6개 | 3D 레이스 코스 주변 섬·요트 | 가로, 투명 |
| 7 | 라군 배경 | 파라다이스 보드 바탕 | 가로 16:9 |
| 8 | 세로 타이틀 (선택) | 휴대폰 세로 화면 타이틀 | 세로 9:16 |

## 0. 첫 메시지 (타이틀 그림 첨부)

```
I'm making art assets for my jet ski racing game. Use the attached image ONLY as the style reference: the same glossy semi-realistic 3D render look, the same white-and-gold hero colors, the same turquoise tropical sea and bright midday light. I will ask for the assets one by one. Never add any text, letters, numbers, logos or watermark to any image.
```

## 1. 건물 9개 (정사각형, 투명 배경)

```
Create a square game-asset sprite sheet on a fully transparent background (PNG with alpha): 9 separate isometric building sprites in a clean 3x3 grid with wide empty gaps between them, nothing overlapping.
Every sprite uses the exact same true isometric view (camera rotated 45 degrees, looking down about 30 degrees), the same scale, the same light from the upper left, and stands on its own small diamond-shaped base. No ground plane, no background, no shadow outside the base.
Row 1: (1) three palm trees on a white sand base. (2) two white sun loungers under a white-and-gold parasol on a white sand base. (3) a stylish beach bar with a thatched roof, white counter and bar stools on a white sand base.
Row 2: (4) a rectangular infinity pool with glowing turquoise water set in a white stone deck. (5) a modern white luxury villa with a flat roof, large glass walls and thin gold trim on a white sand base. (6) a tall white lighthouse with a gold lantern room on a small rocky base.
Row 3: (7) a short wooden pier with rope posts standing on stilts, no sand. (8) a white sailing yacht with gold stripes floating on a small diamond of turquoise water. (9) a large three-deck white-and-gold superyacht floating on a small diamond of turquoise water.
Style: premium mobile game asset, glossy semi-realistic 3D render, crisp edges, same style as the reference. No text, no letters, no numbers, no logos, no watermark.
```

## 2. 제트스키 스킨 7대 (가로, 투명 배경)

```
Create a wide game-asset sheet on a fully transparent background (PNG with alpha): 7 separate jet skis, 4 in the top row and 3 in the bottom row, wide empty gaps between them, nothing overlapping.
All 7 are the exact same sleek sport jet ski model from the reference, shown in the exact same three-quarter front view from the left, same size, no rider, no water, no shadow, like a studio product render. Only the colors change:
Top row: (1) pure white hull with metallic gold trim lines. (2) sky blue hull with white trim. (3) coral pink hull with pale yellow trim. (4) carbon black hull with metallic gold trim.
Bottom row: (5) emerald green hull with white trim. (6) platinum silver hull with steel gray trim and a small cyan light strip. (7) royal purple hull with yellow gold trim.
Style: premium mobile racing game asset, glossy semi-realistic 3D render, sharp reflections, same style as the reference. No text, no letters, no numbers, no logos, no watermark.
```

## 3. 아이콘 16개 (정사각형, 투명 배경)

```
Create a square game-icon sheet on a fully transparent background (PNG with alpha): 16 separate glossy 3D icons in a clean 4x4 grid with wide empty gaps between them, nothing overlapping. Every icon is the same size, centered in its cell, seen from the front, lit from the upper left, with a thin dark navy outline. No shadows, no background plates.
Row 1: (1) a thick gold coin with an embossed wave emblem. (2) a gold gift box with a white ribbon. (3) a gold trophy cup. (4) a gold medal with a navy ribbon.
Row 2: (5) a polished chrome jet engine turbine. (6) jet ski handlebars with gold grips. (7) a fishing net with gold floats. (8) a yellow lightning bolt.
Row 3: (9) a curling turquoise wave with a white arrow shape of foam, meaning speed boost. (10) a faceted cyan diamond gem. (11) a black-and-white checkered racing flag on a gold pole. (12) a gold padlock.
Row 4: (13) a small silver sardine fish. (14) a blue striped mackerel fish. (15) a big dark blue tuna fish. (16) a shining golden marlin with a long bill.
Style: premium mobile game UI icons, glossy semi-realistic 3D, saturated colors, crisp edges, same style as the reference. No text, no letters, no numbers, no logos, no watermark.
```

## 4. 레이서 6명 (가로, 투명 배경)

```
Create a wide character-portrait sheet on a fully transparent background (PNG with alpha): 6 separate bust portraits of jet ski racers in a clean 3x2 grid with wide empty gaps between them, nothing overlapping.
Each racer is shown from the chest up in the same three-quarter view facing slightly right, same size, wearing a full-face helmet with the mirrored visor closed so the face is not visible, and a fitted glossy racing suit. Fictional racers, no real people.
Row 1: (1) white suit and white helmet with metallic gold lines and a gold visor, the hero. (2) red suit and red helmet with a dark visor. (3) orange suit and orange helmet with a dark visor.
Row 2: (4) green suit and green helmet with a dark visor. (5) purple suit and purple helmet with a dark visor. (6) sky blue suit and sky blue helmet with a dark visor.
Style: premium mobile racing game character art, glossy semi-realistic 3D render, studio rim light, same style as the reference. No text, no letters, no numbers, no logos, no watermark.
```

## 5. 수평선 파노라마 (가로 16:9, 배경 있음)

```
Create a very wide 16:9 panoramic background for a jet ski racing game, seen from water level.
The horizon is a perfectly straight, perfectly level line exactly one quarter of the way up from the bottom edge. Below the horizon: flat calm deep turquoise sea with no waves, no boats and no objects. Above the horizon: a bright tropical midday sky, deep blue at the top fading to pale near the horizon, with big soft white cumulus clouds, and far away on the horizon line a few small hazy tropical islands and karst rock islands with palm trees.
Keep the far left edge and the far right edge of the image as plain sky and plain sea with no island and no cloud touching the edges, so the image can be tiled side by side.
No sun disc, no birds, no boats, no people. Style: same glossy semi-realistic 3D render as the reference. No text, no letters, no numbers, no logos, no watermark.
```

## 6. 경치 6개 (가로, 투명 배경)

```
Create a wide game-asset sheet on a fully transparent background (PNG with alpha): 6 separate scenery sprites in a clean 3x2 grid with wide empty gaps between them, nothing overlapping.
Every sprite is seen from the side at water level, as a jet ski rider would see it from far away, lit from the upper left. The bottom of each sprite is cut off in a straight flat line at the waterline: no water, no reflection, no shadow.
Row 1: (1) a small tropical island with white sand and tall palm trees. (2) a wider island with a luxury resort: white villas, parasols and palm trees. (3) a tall steep karst rock island covered in green jungle.
Row 2: (4) a large three-deck white-and-gold superyacht, side view. (5) a futuristic white marina club island with a round observation deck and a slim tower. (6) a white sailing catamaran with tall white sails, side view.
Style: premium mobile racing game scenery, glossy semi-realistic 3D render, crisp edges, same style as the reference. No text, no letters, no numbers, no logos, no watermark.
```

## 7. 라군 배경 (가로 16:9, 배경 있음)

```
Create a wide 16:9 background for an island-building game screen: a soft aerial three-quarter view straight over a calm tropical lagoon. Only water: clear turquoise shallows in the middle, slightly darker blue toward the edges, a few pale sandbar shapes and darker coral reef patches near the corners, gentle sun glitter and soft ripples.
The whole middle of the image is empty open water, because game tiles will be placed on top of it. No islands, no sand beach, no boats, no people, no sky, no horizon.
Style: same glossy semi-realistic 3D render as the reference, bright midday light. No text, no letters, no numbers, no logos, no watermark.
```

## 8. 세로 타이틀 (선택, 세로 9:16)

```
Create a tall 9:16 vertical version of the reference image for a phone title screen: the same hero in the white suit with gold lines and white helmet with gold visor, riding the same white-and-gold jet ski straight toward the camera, placed in the upper half of the image and fully visible, five rival racers in red, orange, green, purple and sky blue on their jet skis smaller behind the hero, orange buoys, white spray, tropical islands and a bright sky behind.
The lower third of the image is only dark turquoise water and spray with no important details, because the game title and the start button will be placed there.
Style: same glossy semi-realistic 3D render, same colors and lighting as the reference. No text, no letters, no numbers, no logos, no watermark.
```
