// Values the build puts into the page's script (scripts/bundle.ts' define), each worked out from the token file or the
// build's own files by scripts/build.ts:
// - NARROW_MEDIA: the media query below the wide breakpoint, where the page shows the narrow cards;
// - ROOMY_MEDIA: the media query from the roomy breakpoint, where the Card studio shows its preset column and Help its
//   three columns;
// - LOGO_FILES: which languages have a logo, and each one's file in logos/ by its SHA-256, as JSON text of an object
//   from language name to SHA-256 (shippedLogos);
// - PRESET_WHEEL_STEP: how far a scroll over the Card studio's preset wheel moves it one preset, in px;
// - PRESET_TINTS: each preset's accent, play and page colors in each scheme (presetTints), as JSON text of an object
//   from preset to { light, dark }, each { accent, play, page };
// - MENU_OFFSET, MENU_EDGE: how far a menu or popover sits from its button and keeps from the window's edges, in px
//   (space.4 and space.5);
// - BACKDROP_FPS: the frames a second CRT warp and Shape waves draw at most (the other two draw every refresh);
// - SHAPE_WAVES_CELL: Shape waves' grid cell, in px.
declare const NARROW_MEDIA: string;
declare const ROOMY_MEDIA: string;
declare const LOGO_FILES: string;
declare const PRESET_WHEEL_STEP: number;
declare const PRESET_TINTS: string;
declare const MENU_OFFSET: number;
declare const MENU_EDGE: number;
declare const BACKDROP_FPS: number;
declare const SHAPE_WAVES_CELL: number;
