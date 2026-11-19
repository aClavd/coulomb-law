# MediaPipe: file serviti in locale

Il capitolo 05 ("Le tue mani") riconosce la mano nel browser con MediaPipe
Tasks Vision. Tutti i file sono serviti dal sito stesso: nessuna richiesta a
server esterni, e niente viene caricato prima che l'utente prema il pulsante
della webcam.

## hand_landmarker.task (nel repository)

| | |
|---|---|
| Modello | MediaPipe Hand Landmarker, float16, versione 1 |
| Provenienza | https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task |
| Scaricato il | 2026-11-19 |
| Dimensione | 7.819.105 byte |
| SHA-256 | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |
| Licenza | Apache License 2.0 (`LICENSE` in questa cartella) |

Per controllare il file: `shasum -a 256 public/mediapipe/hand_landmarker.task`.

## wasm/ (non nel repository)

I file `vision_wasm_internal.{js,wasm}` vengono copiati da
`node_modules/@mediapipe/tasks-vision/wasm/` con `npm run copy-mediapipe`,
che parte da solo prima di `npm run dev` e `npm run build`. Versione:
quella di `@mediapipe/tasks-vision` in `package.json` (Apache License 2.0).
