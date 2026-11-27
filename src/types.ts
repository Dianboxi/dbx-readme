export type ThemeVariant = 'light' | 'dark';

export interface ThemePalette {
  readonly foreground: string;
  readonly background: string;
  readonly colors: readonly string[];
}

export interface BannerTheme {
  readonly id: string;
  readonly description: string;
  readonly light: ThemePalette;
  readonly dark: ThemePalette;
}

/** Encoded asset formats. `svg`/`png`/`apng`/`gif` are images; `mp4`/`webm` are video; `js`/`html` are runtime payloads. */
export type AssetFormat = 'svg' | 'png' | 'apng' | 'gif' | 'mp4' | 'webm' | 'js' | 'html';

/** What an asset is for: a static image, a moving image, or a runtime payload (atlas/player data). */
export type AssetRole = 'still' | 'motion' | 'runtime';

/** Timing for animated exports. */
export interface BannerMotion {
  readonly fps?: number;
  readonly duration?: number;
}

/**
 * How generated content is delivered. Orthogonal to `preset`: any preset may target any supported format.
 * `readme` is the primary format inserted into the README; `still` is the reduced-motion fallback; `web` opts into runtime assets.
 */
export interface BannerExportConfig {
  readonly readme?: AssetFormat;
  readonly still?: AssetFormat;
  readonly motion?: BannerMotion;
  readonly web?: boolean;
}

/** Preset-specific settings stay in options; the core never interprets them. */
export interface BannerConfig {
  $schema?: string;
  schemaVersion: 1;
  preset: string;
  theme: string;
  title: string;
  tagline?: string;
  colors?: string[];
  outputDir: string;
  options: Record<string, unknown>;
  export?: BannerExportConfig;
}

export interface RenderContext {
  readonly config: BannerConfig;
  readonly palette: ThemePalette;
  readonly variant: ThemeVariant;
  /** Absolute path of the repository root, so presets can resolve source assets safely. */
  readonly root: string;
}

/** Everything a Canvas player needs to reconstruct a dot-field atlas. */
export interface BannerRuntimeMeta {
  readonly frames: number;
  readonly cols: number;
  readonly rows: number;
  readonly fps: number;
  readonly width: number;
  readonly height: number;
  readonly background: string;
}

/** One produced file, ready to be planned for writing. */
export interface BannerAsset {
  /** Repository-relative path, validated by the core before writing. */
  readonly path: string;
  readonly format: AssetFormat;
  readonly role: AssetRole;
  readonly variant: ThemeVariant;
  /** SVG/label/JS/HTML text as string; binary image formats as bytes. */
  readonly content: string | Uint8Array;
  /** Present on runtime atlas assets; the core uses it to build the embed snippet. */
  readonly runtime?: BannerRuntimeMeta;
}

/** Default formats a preset offers when the configuration does not override them. */
export interface PresetExportDefaults {
  readonly readme: AssetFormat;
  readonly still?: AssetFormat;
}

/** Register more renderers in code; no code is executed from a project's JSON. */
export interface BannerPreset {
  readonly id: string;
  readonly description: string;
  /** Options the preset proposes for `dbx init` (the user can override them). */
  defaultOptions?(): Record<string, unknown>;
  /** Formats the preset offers by default. */
  readonly exportDefaults?: PresetExportDefaults;
  validateOptions(options: Record<string, unknown>): void;
  /** Legacy single-SVG renderer. The core uses this when `renderAssets` is absent. */
  render(context: RenderContext): string | Promise<string>;
  /** Multi-asset renderer. When present the core uses it instead of `render`. */
  renderAssets?(context: RenderContext): Promise<readonly BannerAsset[]> | readonly BannerAsset[];
}

export interface GeneratedBanner {
  readonly config: BannerConfig;
  readonly files: ReadonlyArray<{ path: string; content: string | Uint8Array }>;
  readonly snippet: string;
  /** Present when `export.web` is true: an HTML fragment plus the player script tag. */
  readonly webSnippet?: string;
}
