# Third-party asset notices

Talklith's geometric mark, interface composition and application code were created for this project. External libraries are installed through the lockfile; this file identifies redistributed visual/ML assets rather than claiming to be a complete legal audit of all dependencies.

- **MediaPipe Tasks Vision**: Google, Apache License 2.0. Version `0.10.32` is pinned. Locally served WASM files are copied from that npm package during setup. [Repository](https://github.com/google-ai-edge/mediapipe); [license copy](public/licenses/MediaPipe-Apache-2.0.txt).
- **Face Landmarker model** (face detector, 478-point face mesh with irises, blendshapes): Google's official MediaPipe Face Landmarker bundle, float16, artifact version 1, distributed by Google under the Apache License 2.0 (confirm on the model card before redistribution). [Download source](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task). SHA-256: `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`. Setup verifies this hash. It runs only in the browser to estimate when the speaker looks away or down; it is not used for identification, emotion or personality inference. [License copy](public/licenses/MediaPipe-Apache-2.0.txt).
- **faster-whisper** (MIT, SYSTRAN) with OpenAI Whisper large-v3-turbo weights (MIT), downloaded on first use by the worker; bundled **Silero VAD** v6 ONNX model (MIT).
- **Praat via praat-parselmouth** (GPL-3.0): used only inside the server-side worker for pitch measurement and not distributed to users. Review GPL obligations before shipping the worker image to third parties.
- **Manrope**: redistributed through `@fontsource-variable/manrope`, SIL Open Font License 1.1. [Copyright and license](public/licenses/Manrope-OFL.txt).
- **Geist**: redistributed through `@fontsource-variable/geist`, SIL Open Font License 1.1. [Copyright and license](public/licenses/Geist-OFL.txt).
- **Geist Mono**: redistributed through `@fontsource/geist-mono`, SIL Open Font License 1.1. [Copyright and license](public/licenses/Geist-Mono-OFL.txt).
- **Lucide icons**: ISC license; installed as `lucide-react`. Original attribution and license are available in the installed package.
- **FFmpeg**: invoked as a host-provided binary. License obligations depend on the build and enabled components/codecs. Review the distribution's corresponding source and license requirements before distributing a container image. [FFmpeg legal documentation](https://ffmpeg.org/legal.html).

Preserve these notices and the included asset license files when redistributing the application. Additional dependency licenses remain in the installed packages. Changes to models, fonts or distribution artifacts require a fresh review.
