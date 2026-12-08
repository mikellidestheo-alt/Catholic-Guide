/** Loads the preprocessed avatar assets (see tools/preprocess_assets.py). */
export interface LayerInfo {
  name: string;
  region: "mouth" | "eyes" | "upper";
  file: string;
  flow?: string;
}
export interface Manifest {
  bust: { file: string; depth: string; size: [number, number]; bbox: [number, number, number, number]; pivot: [number, number];
    /** first row where the figure reaches the side edges of the photograph (a portrait that runs off the frame) */
    edgeY?: number;
    /** where the head pivots on the neck (bust px); about the chin when absent */
    neck?: [number, number] };
  crop: { x: number; y: number; w: number; h: number };
  flowLimit: number;
  backdrop: { file: string; size: [number, number] };
  layers: LayerInfo[];
  anchors: Record<string, [number, number]>;
  /** eyelid travel for the blink wipe, bust px (top of the open lid, closed lid line) */
  blink?: [number, number];
  /** lighting and staging overrides, see lookOf() in renderer.ts */
  look?: Partial<{ shade: number; tint: [number, number, number]; rim: number; plinth: number; lamp: number }>;
}
export interface LoadedAssets {
  manifest: Manifest;
  bust: ImageBitmap;
  depth: ImageBitmap;
  backdrop: ImageBitmap;
  layers: ImageBitmap[];
  /** one per layer; null if the layer has no flow */
  flows: Array<ImageBitmap | null>;
}

async function bitmap(url: string): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`asset ${url}: ${res.status}`);
  const blob = await res.blob();
  return createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none", imageOrientation: "none" });
}

export async function loadAssets(baseUrl: string): Promise<LoadedAssets> {
  const root = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
  const manifest: Manifest = await (await fetch(root + "manifest.json")).json();
  const [bust, depth, backdrop] = await Promise.all([
    bitmap(root + manifest.bust.file),
    bitmap(root + manifest.bust.depth),
    bitmap(root + manifest.backdrop.file),
  ]);
  const layers = await Promise.all(manifest.layers.map((l) => bitmap(root + l.file)));
  const flows = await Promise.all(manifest.layers.map((l) => (l.flow ? bitmap(root + l.flow) : Promise.resolve(null))));
  return { manifest, bust, depth, backdrop, layers, flows };
}
