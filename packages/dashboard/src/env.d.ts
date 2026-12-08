// Values the build puts into the page's script (scripts/bundle.ts' define), each worked out from the token file or the
// build's own files by scripts/build.ts:
// - NARROW_MEDIA: the media query below the wide breakpoint, where the page shows the narrow cards;
// - ROOMY_MEDIA: the media query from the roomy breakpoint, where the Card studio shows its preset column;
// - LOGO_FILES: which languages have a logo, and each one's file in logos/ by its SHA-256, as JSON text of an object
//   from language name to SHA-256 (shippedLogos);
// - PRESET_WHEEL_STEP: how far a scroll over the Card studio's preset wheel moves it one preset, in px;
// - PRESET_TINTS: each preset's accent, play and page colors in each scheme (presetTints), as JSON text of an object
//   from preset to { light, dark }, each { accent, play, page }.
declare const NARROW_MEDIA: string;
declare const ROOMY_MEDIA: string;
declare const LOGO_FILES: string;
declare const PRESET_WHEEL_STEP: number;
declare const PRESET_TINTS: string;
