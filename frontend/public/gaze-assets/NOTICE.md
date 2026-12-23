# MediaPipe assets

MediaPipe Tasks Vision 0.10.32 and its unmodified WebAssembly runtime files:
Copyright The MediaPipe Authors. Apache License, Version 2.0; see LICENSE.

Face Landmarker float16 version 1 model bundle: Google / MediaPipe.
Downloaded unchanged from the official Google-hosted versioned URL in manifest.json.
Model licensing is Apache 2.0, supported by the official FaceMesh V2 model card
and the MediaPipe team's response to the model bundle licensing question:

- https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Face%20Mesh%20V2.pdf
- https://github.com/google-ai-edge/mediapipe-samples/issues/407
- https://github.com/google-ai-edge/mediapipe/blob/v0.10.32/LICENSE

The application uses official FACE_LANDMARKS_LEFT_EYE, RIGHT_EYE, LEFT_IRIS
and RIGHT_IRIS definitions from the SDK rather than copied legacy geometry.
The source definitions carry Copyright 2023 The MediaPipe Authors, Apache 2.0:
https://github.com/google-ai-edge/mediapipe/blob/v0.10.32/mediapipe/tasks/web/vision/face_landmarker/face_landmarks_connections.ts

All distributed model, loader and WASM files are unmodified. SHA-256 hashes,
byte lengths, SDK version and origin URLs are recorded in manifest.json.
Preserve this notice, the LICENSE, and original runtime headers when redistributing.
