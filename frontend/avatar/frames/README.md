# Avatar frames

Put the real images here. While they are missing, the page draws a placeholder character.

```
frontend/avatar/frames/
  idle/idle_0001.webp ... idle_0024.webp
  think/think_0001.webp ... think_0016.webp
  talk/talk_0001.webp ... talk_0016.webp
  wave/wave_0001.webp ... wave_0020.webp
  point/point_0001.webp ... point_0016.webp
  tap/tap_0001.webp ... tap_0010.webp
  happy/happy_0001.webp ... happy_0016.webp
  turn/turn_0001.webp ... turn_0060.webp
```

- 4-digit numbering from 0001.
- WebP with a transparent background (or PNG: change `"format": "png"` in `../manifest.json`).
- All 768 x 1024 px, with the character's feet centered at the bottom and at the same point in every image.
- If you have a different number of frames, change `"frames"` for that animation in `../manifest.json`.
- `handAnchor` in the manifest is the fingertip (in pixels) in the last frame of `point`.
- Check with `npm run check-frames` from the project root.

You can add one animation at a time: those without images keep using the placeholder.
