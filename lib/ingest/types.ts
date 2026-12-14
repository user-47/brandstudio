/** What ingestion hands to extraction: everything found about a brand, already trimmed for the model. */

export interface ColorCandidate {
  hex: string;
  /** Weighted evidence: design-token variables count most, borders and shadows least. */
  score: number;
  count: number;
  contexts: string[];
}

export interface FontCandidate {
  family: string;
  score: number;
  count: number;
  sources: string[];
}

export interface PageDoc {
  url: string;
  title: string;
  description: string;
  headings: string[];
  text: string;
}

/** A logo or photo saved into the brand's files during ingestion. */
export interface SavedAsset {
  /** Served path, e.g. /api/brands/acme/files/sources/logo-1.svg */
  src: string;
  from: string;
  why: string;
  width?: number;
  height?: number;
}

export interface WebsiteSource {
  url: string;
  pages: PageDoc[];
  siteName: string;
  themeColor: string;
  socials: string[];
  /** Organization / LocalBusiness / Person JSON-LD, trimmed. */
  structured: unknown[];
  skipped: string[];
}

export interface RepoSource {
  url: string;
  description: string;
  homepage: string;
  files: { path: string; content: string }[];
  tree: string[];
}

export interface SourceBundle {
  website?: WebsiteSource;
  repo?: RepoSource;
  colors: ColorCandidate[];
  fonts: FontCandidate[];
  logos: SavedAsset[];
  images: SavedAsset[];
  captions?: string;
  notes?: string;
  warnings: string[];
}

export type Progress = (label: string) => void;
