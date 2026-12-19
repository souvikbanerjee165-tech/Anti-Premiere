import fs from 'node:fs/promises';
import path from 'node:path';
import { SAMPLE_BLUEPRINT } from '../shared/sampleBlueprint';
import {
  DocumentaryPlanSchema,
  SeriesPlanSchema,
  VideoBlueprintSchema,
  type DirectorBrief,
  type DocumentaryChapter,
  type DocumentaryPlan,
  type ProjectMeta,
  type SeriesPlan,
  type ShortEpisode,
  type VideoBlueprint,
} from '../shared/schema';

export const APP_ROOT = process.cwd();
export const WORKSPACE_ROOT = path.join(APP_ROOT, 'workspace');
export const PROJECTS_ROOT = path.join(WORKSPACE_ROOT, 'projects');
export const SETTINGS_PATH = path.join(WORKSPACE_ROOT, 'settings.json');

export interface AppSettings {
  geminiApiKey?: string;
  defaultModel: string;
  channelWatermark: string;
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultModel: process.env.DEFAULT_MODEL || 'gemini-3.8-flash',
  channelWatermark: 'Anti-premiere Studio',
};

export async function ensureWorkspaceDirs(): Promise<void> {
  await fs.mkdir(PROJECTS_ROOT, { recursive: true });
}

export async function getSettings(): Promise<AppSettings> {
  await ensureWorkspaceDirs();
  try {
    const raw = await fs.readFile(SETTINGS_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      geminiApiKey: parsed.geminiApiKey || process.env.GEMINI_API_KEY || '',
      defaultModel: parsed.defaultModel || DEFAULT_SETTINGS.defaultModel,
      channelWatermark: parsed.channelWatermark ?? DEFAULT_SETTINGS.channelWatermark,
    };
  } catch {
    return {
      geminiApiKey: process.env.GEMINI_API_KEY || '',
      defaultModel: DEFAULT_SETTINGS.defaultModel,
      channelWatermark: DEFAULT_SETTINGS.channelWatermark,
    };
  }
}

export async function saveSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next: AppSettings = {
    geminiApiKey:
      partial.geminiApiKey !== undefined ? partial.geminiApiKey.trim() : current.geminiApiKey,
    defaultModel: partial.defaultModel?.trim() || current.defaultModel,
    channelWatermark:
      partial.channelWatermark !== undefined
        ? partial.channelWatermark.trim()
        : current.channelWatermark,
  };
  await ensureWorkspaceDirs();
  await fs.writeFile(SETTINGS_PATH, JSON.stringify(next, null, 2), 'utf-8');
  return next;
}

export function getProjectDir(projectId: string): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) throw new Error('Invalid project id');
  return path.join(PROJECTS_ROOT, safeId);
}

export function getProjectUploadsDir(projectId: string): string {
  return path.join(getProjectDir(projectId), 'uploads');
}

export function getProjectPreviewsDir(projectId: string): string {
  return path.join(getProjectDir(projectId), 'previews');
}

export async function seedSampleProjectIfEmpty(): Promise<void> {
  await ensureWorkspaceDirs();
  const entries = await fs.readdir(PROJECTS_ROOT, { withFileTypes: true });
  const existingDirs = entries.filter((e) => e.isDirectory());
  if (existingDirs.length > 0) return;

  const sampleId = 'sample-south-asia';
  const dir = getProjectDir(sampleId);
  await fs.mkdir(path.join(dir, 'uploads'), { recursive: true });
  await fs.mkdir(path.join(dir, 'previews'), { recursive: true });

  const now = new Date().toISOString();
  const meta: ProjectMeta = {
    id: sampleId,
    name: 'Sample — দক্ষিণ এশিয়ার মানচিত্র (Bengali Map Explainer)',
    createdAt: now,
    updatedAt: now,
    referenceKind: 'none',
    status: 'ready',
    previewUrls: [],
    lastPrompt:
      'Create a viral 18-second Bengali vertical map explainer about how South Asia borders formed (1893 Durand Line, 1947 Partition, 1971 Bangladesh Liberation).',
  };

  await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf-8');
  await fs.writeFile(
    path.join(dir, 'blueprint.json'),
    JSON.stringify(SAMPLE_BLUEPRINT, null, 2),
    'utf-8',
  );
}

export async function listProjects(): Promise<ProjectMeta[]> {
  await seedSampleProjectIfEmpty();
  const entries = await fs.readdir(PROJECTS_ROOT, { withFileTypes: true });
  const projects: ProjectMeta[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const metaRaw = await fs.readFile(path.join(PROJECTS_ROOT, entry.name, 'meta.json'), 'utf-8');
      projects.push(JSON.parse(metaRaw) as ProjectMeta);
    } catch {
      // Skip malformed directory
    }
  }

  return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createProject(name?: string): Promise<ProjectMeta> {
  await ensureWorkspaceDirs();
  const id = `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const dir = getProjectDir(id);
  await fs.mkdir(path.join(dir, 'uploads'), { recursive: true });
  await fs.mkdir(path.join(dir, 'previews'), { recursive: true });

  const settings = await getSettings();
  const now = new Date().toISOString();
  const meta: ProjectMeta = {
    id,
    name: name?.trim() || `Bengali Video ${new Date().toLocaleTimeString('en-US', { hour12: false })}`,
    createdAt: now,
    updatedAt: now,
    referenceKind: 'none',
    status: 'draft',
    previewUrls: [],
  };

  const starterBlueprint: VideoBlueprint = {
    ...SAMPLE_BLUEPRINT,
    meta: {
      ...SAMPLE_BLUEPRINT.meta,
      title: meta.name,
      channelWatermark: settings.channelWatermark || undefined,
    },
  };

  await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf-8');
  await fs.writeFile(
    path.join(dir, 'blueprint.json'),
    JSON.stringify(starterBlueprint, null, 2),
    'utf-8',
  );
  return meta;
}

export async function getProjectMeta(projectId: string): Promise<ProjectMeta> {
  const metaPath = path.join(getProjectDir(projectId), 'meta.json');
  const raw = await fs.readFile(metaPath, 'utf-8');
  return JSON.parse(raw) as ProjectMeta;
}

export async function updateProjectMeta(
  projectId: string,
  patch: Partial<ProjectMeta>,
): Promise<ProjectMeta> {
  const current = await getProjectMeta(projectId);
  const updated: ProjectMeta = {
    ...current,
    ...patch,
    id: current.id,
    updatedAt: new Date().toISOString(),
  };
  await fs.writeFile(
    path.join(getProjectDir(projectId), 'meta.json'),
    JSON.stringify(updated, null, 2),
    'utf-8',
  );
  return updated;
}

export async function deleteProject(projectId: string): Promise<void> {
  const dir = getProjectDir(projectId);
  await fs.rm(dir, { recursive: true, force: true });
}

export async function getProjectBlueprint(projectId: string): Promise<VideoBlueprint> {
  const bpPath = path.join(getProjectDir(projectId), 'blueprint.json');
  const raw = await fs.readFile(bpPath, 'utf-8');
  return VideoBlueprintSchema.parse(JSON.parse(raw));
}

export async function saveProjectBlueprint(
  projectId: string,
  blueprint: VideoBlueprint,
): Promise<VideoBlueprint> {
  const validated = VideoBlueprintSchema.parse(blueprint);
  await fs.writeFile(
    path.join(getProjectDir(projectId), 'blueprint.json'),
    JSON.stringify(validated, null, 2),
    'utf-8',
  );
  return validated;
}

export async function getProjectBrief(projectId: string): Promise<DirectorBrief | null> {
  try {
    const raw = await fs.readFile(path.join(getProjectDir(projectId), 'brief.json'), 'utf-8');
    return JSON.parse(raw) as DirectorBrief;
  } catch {
    return null;
  }
}

export async function saveProjectBrief(
  projectId: string,
  brief: DirectorBrief,
): Promise<void> {
  await fs.writeFile(
    path.join(getProjectDir(projectId), 'brief.json'),
    JSON.stringify(brief, null, 2),
    'utf-8',
  );
}

export async function getProjectSeriesPlan(projectId: string): Promise<SeriesPlan | null> {
  try {
    const raw = await fs.readFile(path.join(getProjectDir(projectId), 'series.json'), 'utf-8');
    return SeriesPlanSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveProjectSeriesPlan(
  projectId: string,
  plan: SeriesPlan,
): Promise<SeriesPlan> {
  const validated = SeriesPlanSchema.parse(plan);
  await fs.writeFile(
    path.join(getProjectDir(projectId), 'series.json'),
    JSON.stringify(validated, null, 2),
    'utf-8',
  );
  return validated;
}

export async function syncShortStatusInParent(
  childMeta: ProjectMeta,
  patch: Partial<ShortEpisode>,
): Promise<void> {
  if (!childMeta.seriesParentId || !childMeta.shortId) return;
  try {
    const parentPlan = await getProjectSeriesPlan(childMeta.seriesParentId);
    if (!parentPlan) return;
    const updatedShorts = parentPlan.shorts.map((s) =>
      s.id === childMeta.shortId ? { ...s, ...patch } : s,
    );
    await saveProjectSeriesPlan(childMeta.seriesParentId, {
      ...parentPlan,
      shorts: updatedShorts,
    });
  } catch {
    // Ignore sync errors so child builds never fail on parent metadata
  }
}

export async function getProjectDocumentaryPlan(
  projectId: string,
): Promise<DocumentaryPlan | null> {
  try {
    const raw = await fs.readFile(path.join(getProjectDir(projectId), 'documentary.json'), 'utf-8');
    return DocumentaryPlanSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveProjectDocumentaryPlan(
  projectId: string,
  plan: DocumentaryPlan,
): Promise<DocumentaryPlan> {
  const validated = DocumentaryPlanSchema.parse(plan);
  await fs.writeFile(
    path.join(getProjectDir(projectId), 'documentary.json'),
    JSON.stringify(validated, null, 2),
    'utf-8',
  );
  return validated;
}

export async function syncChapterStatusInParent(
  childMeta: ProjectMeta,
  patch: Partial<DocumentaryChapter>,
): Promise<void> {
  if (!childMeta.docParentId || !childMeta.chapterId) return;
  try {
    const parentPlan = await getProjectDocumentaryPlan(childMeta.docParentId);
    if (!parentPlan) return;
    const updatedChapters = parentPlan.chapters.map((c) =>
      c.id === childMeta.chapterId ? { ...c, ...patch } : c,
    );
    await saveProjectDocumentaryPlan(childMeta.docParentId, {
      ...parentPlan,
      chapters: updatedChapters,
    });
  } catch {
    // Ignore sync errors so child builds never fail on parent metadata
  }
}
