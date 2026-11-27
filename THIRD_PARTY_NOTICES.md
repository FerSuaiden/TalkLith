# Third-party asset notices

Talklith's geometric mark, interface composition and application code were created for this project. External libraries are installed through the lockfile; this file identifies redistributed visual/ML assets rather than claiming to be a complete legal audit of all dependencies.

- **MediaPipe Tasks Vision**: Google, Apache License 2.0. Version `0.10.32` is pinned. Locally served WASM files are copied from that npm package during setup. [Repository](https://github.com/google-ai-edge/mediapipe); [license copy](public/licenses/MediaPipe-Apache-2.0.txt).
- **BlazePose GHUM Lite model**: Google's official Pose Landmarker model bundle, float16, artifact version 1. Its [model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf), page 2, specifies Apache License 2.0. [Download source](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task). SHA-256: `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`. Setup verifies this hash. The model is an experimental observation input, not a communication evaluation model. [License copy](public/licenses/MediaPipe-Apache-2.0.txt).
- **Manrope**: redistributed through `@fontsource-variable/manrope`, SIL Open Font License 1.1. [Copyright and license](public/licenses/Manrope-OFL.txt).
- **Geist**: redistributed through `@fontsource-variable/geist`, SIL Open Font License 1.1. [Copyright and license](public/licenses/Geist-OFL.txt).
- **Geist Mono**: redistributed through `@fontsource/geist-mono`, SIL Open Font License 1.1. [Copyright and license](public/licenses/Geist-Mono-OFL.txt).
- **Lucide icons**: ISC license; installed as `lucide-react`. Original attribution and license are available in the installed package.
- **FFmpeg**: invoked as a host-provided binary. License obligations depend on the build and enabled components/codecs. Review the distribution's corresponding source and license requirements before distributing a container image. [FFmpeg legal documentation](https://ffmpeg.org/legal.html).

Preserve these notices and the included asset license files when redistributing the application. Additional dependency licenses remain in the installed packages. Changes to models, fonts or distribution artifacts require a fresh review.
