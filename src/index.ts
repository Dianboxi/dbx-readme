import { asciiPreset } from './presets/ascii.js';
import { halftonePreset } from './presets/halftone.js';
import { scenePreset } from './presets/scene.js';
import { PresetRegistry } from './registry.js';

export function createRegistry(): PresetRegistry {
  return new PresetRegistry([asciiPreset, halftonePreset, scenePreset]);
}

export { PresetRegistry } from './registry.js';
export { asciiPreset } from './presets/ascii.js';
export { halftonePreset } from './presets/halftone.js';
export { scenePreset } from './presets/scene.js';
export { auditRepository, formatAudit } from './audit.js';
export type { AuditCategory, AuditFinding, AuditOptions, AuditReport, AuditSeverity, AuditSummary } from './audit.js';
export { generateBanner } from './generate.js';
export { parseConfig, readConfigText } from './config.js';
export { getTheme, themes } from './themes.js';
export { bannerSnippet, updateReadme } from './readme.js';
export { ASSET_FORMATS, FORMAT_EXT, MOTION_FORMATS, assetName } from './naming.js';
export {
  PRESENTATION_CONFIG, applyTopics, createGhRunner, detectRepository, formatPlan, parsePresentationConfig, parseRepoMetadata, planTopics, readMetadata,
} from './topics.js';
export type { GhRunner, PresentationConfig, RepoMetadata, TopicsPlan } from './topics.js';
export type { BannerSnippetOptions } from './readme.js';
export type {
  AssetFormat, AssetRole, BannerAsset, BannerConfig, BannerExportConfig, BannerMotion, BannerPreset, BannerTheme,
  GeneratedBanner, PresetExportDefaults, RenderContext, ThemePalette, ThemeVariant,
} from './types.js';
