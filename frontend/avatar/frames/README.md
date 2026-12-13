# Frames del avatar

Coloca aquí las imágenes reales. Mientras falten, la página dibuja un personaje placeholder.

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

- Numeración de 4 dígitos desde 0001.
- WebP con fondo transparente (o PNG: cambia `"format": "png"` en `../manifest.json`).
- Todas de 768 x 1024 px, personaje con los pies centrados abajo y en el mismo punto en todas.
- Si tienes otra cantidad de frames, cambia `"frames"` de esa animación en `../manifest.json`.
- `handAnchor` en el manifest es la punta del dedo (en píxeles) en el último frame de `point`.
- Verifica con `npm run check-frames` desde la raíz del proyecto.

Puedes agregar una animación a la vez: las que no tengan imágenes siguen con placeholder.
