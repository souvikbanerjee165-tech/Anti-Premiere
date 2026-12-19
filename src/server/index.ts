import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { searchGeoRegions } from '../shared/geoCatalog';
import {
  VideoBlueprintSchema,
  type AgentEvent,
  type DirectorBrief,
  type DocumentaryChapter,
  type DocumentaryPlan,
  type ProjectMeta,
  type SeriesPlan,
  type ShortEpisode,
  type StylePreset,
} from '../shared/schema';
import { runAgentToolLoop } from './agentTools';
import {
  ASSETS_PACK_ROOT,
  ensureStarterAudioLibrary,
  getAssetsPackInventory,
  LIBRARY_ROOT,
  listAudioLibrary,
  MUSIC_DIR,
  resolveCustomPackSfxPath,
} from './audioLibrary';
import {
  autoTagVaultAssetWithGemini,
  createLocalCutout,
  deleteVaultAsset,
  syncAndListVault,
  updateVaultAsset,
  VAULT_SUBDIRS,
} from './visualVault';
import { generateDirectorBrief, generateDocumentaryPlan, generateSeriesPlan, listAvailableModels } from './geminiClient';
import { getAudioDurationSec, isAudioFile, isPdfFile, isVideoFile, normalizeYoutubeUrl, scanReferenceFolder } from './mediaUtils';
import { renderFinalVideo, stitchChapterVideos } from './remotionRunner';
import {
  APP_ROOT,
  createProject,
  deleteProject,
  getProjectBlueprint,
  getProjectBrief,
  getProjectDocumentaryPlan,
  getProjectMeta,
  getProjectSeriesPlan,
  getProjectUploadsDir,
  getSettings,
  listProjects,
  PROJECTS_ROOT,
  saveProjectBlueprint,
  saveProjectBrief,
  saveProjectDocumentaryPlan,
  saveProjectSeriesPlan,
  saveSettings,
  seedSampleProjectIfEmpty,
  syncChapterStatusInParent,
  syncShortStatusInParent,
  updateProjectMeta,
} from './storage';

const PORT = Number(process.env.PORT || 4321);
const SERVER_ORIGIN = `http://127.0.0.1:${PORT}`;

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

const uploadStorage = multer.diskStorage({
  destination: async (req, _file, cb) => {
    try {
      const projectId = String(req.params.id);
      const dir = getProjectUploadsDir(projectId);
      await fsp.mkdir(dir, { recursive: true });
      cb(null, dir);
    } catch (err) {
      cb(err as Error, '');
    }
  },
  filename: (_req, file, cb) => {
    const clean = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${clean}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 500 * 1024 * 1024 },
});

const musicStorage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    try {
      await fsp.mkdir(MUSIC_DIR, { recursive: true });
      cb(null, MUSIC_DIR);
    } catch (err) {
      cb(err as Error, '');
    }
  },
  filename: (_req, file, cb) => {
    const clean = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${clean}`);
  },
});

const musicUpload = multer({
  storage: musicStorage,
  limits: { fileSize: 100 * 1024 * 1024 },
});

const vaultStorage = multer.diskStorage({
  destination: async (req, _file, cb) => {
    try {
      const rawKind = String(req.body?.kind || req.query?.kind || 'character');
      const kind = rawKind === 'photo' || rawKind === 'texture' ? rawKind : 'character';
      const dir = VAULT_SUBDIRS[kind];
      await fsp.mkdir(dir, { recursive: true });
      cb(null, dir);
    } catch (err) {
      cb(err as Error, '');
    }
  },
  filename: (_req, file, cb) => {
    const clean = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${clean}`);
  },
});

const vaultUpload = multer({
  storage: vaultStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
});

interface ActiveRun {
  events: AgentEvent[];
  clients: Set<express.Response>;
  finished: boolean;
}

const activeRuns = new Map<string, ActiveRun>();

function emitRunEvent(runId: string, event: AgentEvent): void {
  const run = activeRuns.get(runId);
  if (!run) return;
  run.events.push(event);
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of run.clients) {
    res.write(payload);
  }
  if (event.type === 'done' || event.type === 'error') {
    run.finished = true;
  }
}

// Health
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, app: 'Anti-premiere', port: PORT });
});

// Settings
app.get('/api/settings', async (_req, res) => {
  const settings = await getSettings();
  res.json({
    hasApiKey: Boolean(settings.geminiApiKey),
    maskedKey: settings.geminiApiKey
      ? `${settings.geminiApiKey.slice(0, 6)}...${settings.geminiApiKey.slice(-4)}`
      : '',
    defaultModel: settings.defaultModel,
    channelWatermark: settings.channelWatermark,
  });
});

app.post('/api/settings', async (req, res) => {
  const { geminiApiKey, defaultModel, channelWatermark } = req.body ?? {};
  const updated = await saveSettings({ geminiApiKey, defaultModel, channelWatermark });
  res.json({
    hasApiKey: Boolean(updated.geminiApiKey),
    maskedKey: updated.geminiApiKey
      ? `${updated.geminiApiKey.slice(0, 6)}...${updated.geminiApiKey.slice(-4)}`
      : '',
    defaultModel: updated.defaultModel,
    channelWatermark: updated.channelWatermark,
  });
});

// Available Gemini Models
app.get('/api/models', async (_req, res) => {
  const settings = await getSettings();
  const models = await listAvailableModels(settings.geminiApiKey || '');
  res.json({ models, defaultModel: settings.defaultModel });
});

// Geo Search
app.get('/api/geo/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ matches: [] });
    return;
  }
  const queries = q
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  res.json({ matches: searchGeoRegions(queries) });
});

// Local Reference Folder Scanner
app.post('/api/fs/scan-folder', async (req, res) => {
  try {
    const folderPath = String(req.body?.folderPath || '').trim();
    if (!folderPath) {
      res.status(400).json({ error: 'folderPath is required' });
      return;
    }
    const files = await scanReferenceFolder(folderPath);
    res.json({ folderPath: path.resolve(folderPath), files });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Projects CRUD
app.get('/api/projects', async (_req, res) => {
  const projects = await listProjects();
  res.json({ projects });
});

app.post('/api/projects', async (req, res) => {
  const project = await createProject(req.body?.name);
  const blueprint = await getProjectBlueprint(project.id);
  res.json({ project, blueprint, brief: null, seriesPlan: null, documentaryPlan: null });
});

app.get('/api/projects/:id', async (req, res) => {
  try {
    const project = await getProjectMeta(req.params.id);
    const blueprint = await getProjectBlueprint(req.params.id);
    const brief = await getProjectBrief(req.params.id);
    const seriesPlan = await getProjectSeriesPlan(req.params.id);
    const documentaryPlan = await getProjectDocumentaryPlan(req.params.id);
    res.json({ project, blueprint, brief, seriesPlan, documentaryPlan });
  } catch {
    res.status(404).json({ error: 'Project not found' });
  }
});

app.delete('/api/projects/:id', async (req, res) => {
  await deleteProject(req.params.id);
  res.json({ ok: true });
});

// Upload or link Voiceover Audio
app.post('/api/projects/:id/upload-voiceover', upload.single('file'), async (req, res) => {
  try {
    const projectId = String(req.params.id);
    let audioPath = req.file?.path;
    let audioFilename = req.file?.filename;

    if (!audioPath && req.body?.localPath) {
      const localPath = path.resolve(String(req.body.localPath).trim());
      await fsp.access(localPath);
      if (!isAudioFile(localPath)) {
        res.status(400).json({ error: 'Unsupported audio file extension' });
        return;
      }
      const uploadsDir = getProjectUploadsDir(projectId);
      await fsp.mkdir(uploadsDir, { recursive: true });
      audioFilename = `${Date.now()}-${path.basename(localPath)}`;
      audioPath = path.join(uploadsDir, audioFilename);
      await fsp.copyFile(localPath, audioPath);
    }

    if (!audioPath || !audioFilename) {
      res.status(400).json({ error: 'Provide an uploaded audio file or localPath' });
      return;
    }

    const durationSec = await getAudioDurationSec(audioPath);
    const voiceoverUrl = `/media/${projectId}/uploads/${audioFilename}`;

    const project = await updateProjectMeta(projectId, {
      voiceoverPath: audioPath,
      voiceoverFilename: path.basename(audioFilename),
      voiceoverDurationSec: durationSec,
      voiceoverUrl,
    });

    // Attach audio URL directly to existing blueprint for live Remotion Player sync
    const bp = await getProjectBlueprint(projectId);
    const updatedBp = await saveProjectBlueprint(projectId, {
      ...bp,
      meta: {
        ...bp.meta,
        audioUrl: voiceoverUrl,
      },
    });

    res.json({ project, blueprint: updatedBp, durationSec, voiceoverUrl });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Upload or set Reference Video / Folder
app.post('/api/projects/:id/upload-reference', upload.single('file'), async (req, res) => {
  try {
    const projectId = String(req.params.id);

    if (req.body?.clear) {
      const project = await updateProjectMeta(projectId, {
        referenceKind: 'none',
        referencePath: undefined,
        referenceFolder: undefined,
        referenceYoutubeUrl: undefined,
      });
      res.json({ project });
      return;
    }

    if (req.body?.youtubeUrl) {
      const normalized = normalizeYoutubeUrl(String(req.body.youtubeUrl));
      if (!normalized) {
        res.status(400).json({
          error:
            'Please provide a valid public YouTube URL (youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/...)',
        });
        return;
      }
      const project = await updateProjectMeta(projectId, {
        referenceKind: 'youtube',
        referenceYoutubeUrl: normalized,
        referencePath: undefined,
        referenceFolder: undefined,
      });
      res.json({ project });
      return;
    }

    if (req.file) {
      const project = await updateProjectMeta(projectId, {
        referenceKind: 'file',
        referencePath: req.file.path,
        referenceFolder: undefined,
        referenceYoutubeUrl: undefined,
      });
      res.json({ project });
      return;
    }

    if (req.body?.localPath) {
      const resolved = path.resolve(String(req.body.localPath).trim());
      await fsp.access(resolved);
      if (!isVideoFile(resolved)) {
        res.status(400).json({ error: 'File is not a supported video format' });
        return;
      }
      const project = await updateProjectMeta(projectId, {
        referenceKind: 'file',
        referencePath: resolved,
        referenceFolder: undefined,
        referenceYoutubeUrl: undefined,
      });
      res.json({ project });
      return;
    }

    if (req.body?.folderPath) {
      const resolved = path.resolve(String(req.body.folderPath).trim());
      const files = await scanReferenceFolder(resolved);
      const project = await updateProjectMeta(projectId, {
        referenceKind: 'folder',
        referenceFolder: resolved,
        referencePath: req.body?.selectedFilePath
          ? path.resolve(String(req.body.selectedFilePath))
          : undefined,
        referenceYoutubeUrl: undefined,
      });
      res.json({ project, files });
      return;
    }

    res.status(400).json({ error: 'Provide a reference file, youtubeUrl, localPath, folderPath, or clear' });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Stage 1: Director Brief ("Show it how I want my video first")
app.post('/api/projects/:id/brief', async (req, res) => {
  try {
    const projectId = String(req.params.id);
    const settings = await getSettings();
    const apiKey = settings.geminiApiKey;
    if (!apiKey) {
      res.status(400).json({
        error: 'Gemini API key is not configured. Open Settings (top right) to add your API key.',
      });
      return;
    }

    const project = await getProjectMeta(projectId);
    const {
      prompt = '',
      feedback = '',
      stylePreset = 'map_explainer',
      aspectRatio = '9:16',
      language = 'bn',
      model,
    } = req.body ?? {};

    const previousBrief = feedback ? await getProjectBrief(projectId) : null;

    const brief = await generateDirectorBrief({
      apiKey,
      model: model || settings.defaultModel,
      prompt,
      feedback,
      previousBrief,
      stylePreset,
      aspectRatio,
      language,
      referencePath: project.referencePath,
      referenceFolder: project.referenceFolder,
      referenceYoutubeUrl: project.referenceYoutubeUrl,
      voiceoverPath: project.voiceoverPath,
      voiceoverDurationSec: project.voiceoverDurationSec,
    });

    await saveProjectBrief(projectId, brief);
    const updatedProject = await updateProjectMeta(projectId, {
      status: 'planned',
      lastPrompt: prompt || project.lastPrompt,
    });

    res.json({ brief, project: updatedProject });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Stage 2: Launch Agentic Tool-Calling Loop
app.post('/api/projects/:id/agent/start', async (req, res) => {
  try {
    const projectId = String(req.params.id);
    const settings = await getSettings();
    const apiKey = settings.geminiApiKey;
    if (!apiKey) {
      res.status(400).json({
        error: 'Gemini API key is not configured. Open Settings (top right) to add your API key.',
      });
      return;
    }

    const project = await getProjectMeta(projectId);
    const brief = await getProjectBrief(projectId);
    const currentBlueprint = req.body?.refineExisting
      ? await getProjectBlueprint(projectId)
      : null;

    const {
      prompt = project.lastPrompt || 'Create a Bengali map explainer video.',
      stylePreset = brief?.recommendedPreset || 'map_explainer',
      aspectRatio = '9:16',
      language = 'bn',
      model,
      autoRender = false,
    } = req.body ?? {};

    const runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    activeRuns.set(runId, {
      events: [],
      clients: new Set(),
      finished: false,
    });

    res.json({ runId });

    // Run asynchronously while streaming SSE events
    void runAgentToolLoop(
      {
        projectId,
        apiKey,
        model: model || settings.defaultModel,
        prompt,
        stylePreset,
        aspectRatio,
        language,
        channelWatermark: settings.channelWatermark,
        referencePath: project.referencePath,
        referenceFolder: project.referenceFolder,
        referenceYoutubeUrl: project.referenceYoutubeUrl,
        voiceoverPath: project.voiceoverPath,
        voiceoverUrl: project.voiceoverUrl,
        voiceoverDurationSec: project.voiceoverDurationSec,
        bgMusicUrl: req.body?.bgMusicUrl ?? project.bgMusicUrl,
        approvedBrief: brief,
        currentBlueprint,
        autoRender: Boolean(autoRender),
        serverOrigin: SERVER_ORIGIN,
      },
      (event) => emitRunEvent(runId, event),
    ).catch(async (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      await updateProjectMeta(projectId, { status: 'error', lastError: msg }).catch(() => {});
      emitRunEvent(runId, {
        type: 'error',
        timestamp: new Date().toISOString(),
        message: msg,
      });
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// SSE Event Stream for Agent Tool Calling
app.get('/api/agent/events/:runId', (req, res) => {
  const runId = String(req.params.runId);
  const run = activeRuns.get(runId);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  if (!run) {
    res.write(
      `data: ${JSON.stringify({
        type: 'error',
        timestamp: new Date().toISOString(),
        message: 'Run session not found',
      })}\n\n`,
    );
    res.end();
    return;
  }

  // Replay buffered events so client never misses early tool calls
  for (const ev of run.events) {
    res.write(`data: ${JSON.stringify(ev)}\n\n`);
  }

  if (run.finished) {
    res.end();
    return;
  }

  run.clients.add(res);
  req.on('close', () => {
    run.clients.delete(res);
  });
});

async function ensureLinkedShortProject(
  parentId: string,
  parentProject: ProjectMeta,
  seriesPlan: SeriesPlan,
  short: ShortEpisode,
  stylePresetFallback: 'map_explainer' | 'cartoon_2d' | 'kinetic_doc' = 'map_explainer',
): Promise<{ childProject: ProjectMeta; updatedPlan: SeriesPlan }> {
  let childProject: ProjectMeta | null = null;
  if (short.linkedProjectId) {
    childProject = await getProjectMeta(short.linkedProjectId).catch(() => null);
  }

  if (!childProject) {
    const created = await createProject(
      `${parentProject.name} — Short #${short.index}: ${short.title}`,
    );
    childProject = await updateProjectMeta(created.id, {
      seriesParentId: parentId,
      shortId: short.id,
      shortIndex: short.index,
      referenceKind: parentProject.referenceKind,
      referenceYoutubeUrl: parentProject.referenceYoutubeUrl,
      referencePath: parentProject.referencePath,
      referenceFolder: parentProject.referenceFolder,
      lastPrompt: `${short.title}\nHook: ${short.hookLine}`,
    });
  }

  const childBrief: DirectorBrief = {
    summary: `${short.title} — ${short.hookLine}`,
    detectedStyle: seriesPlan.styleProfile.visualStyle,
    recommendedPreset: stylePresetFallback,
    estimatedDurationSec: short.voiceoverDurationSec || short.estimatedDurationSec,
    script: short.voiceoverScript,
    scenesPlan: short.scenesPlan,
    castingSuggestions: seriesPlan.castingSuggestions ?? [],
    notes: `${short.whyItWorks} | ${seriesPlan.styleProfile.editingNotes}`.trim(),
  };
  await saveProjectBrief(childProject.id, childBrief);

  const updatedShorts = seriesPlan.shorts.map((s) =>
    s.id === short.id ? { ...s, linkedProjectId: childProject!.id } : s,
  );
  const updatedPlan = await saveProjectSeriesPlan(parentId, {
    ...seriesPlan,
    shorts: updatedShorts,
  });

  return { childProject, updatedPlan };
}

// Series Planner: Compress long video/URL into 1-3 organized Shorts
app.post('/api/projects/:id/series/plan', async (req, res) => {
  try {
    const projectId = String(req.params.id);
    const settings = await getSettings();
    const apiKey = settings.geminiApiKey;
    if (!apiKey) {
      res.status(400).json({
        error: 'Gemini API key is not configured. Open Settings (top right) to add your API key.',
      });
      return;
    }

    const project = await getProjectMeta(projectId);
    const {
      prompt = '',
      feedback = '',
      shortCountMode = 'auto',
      stylePreset = 'map_explainer',
      aspectRatio = '9:16',
      language = 'bn',
      model,
      styleReferenceInput = '',
      styleReferenceYoutubeUrl,
      styleReferencePath,
    } = req.body ?? {};

    let resolvedStyleYt: string | undefined = styleReferenceYoutubeUrl;
    let resolvedStylePath: string | undefined = styleReferencePath;

    if (typeof styleReferenceInput === 'string' && styleReferenceInput.trim()) {
      const rawStyle = styleReferenceInput.trim();
      if (/^https?:\/\//i.test(rawStyle)) {
        const norm = normalizeYoutubeUrl(rawStyle);
        if (!norm) {
          res.status(400).json({ error: 'Invalid Editing Style YouTube URL.' });
          return;
        }
        resolvedStyleYt = norm;
      } else {
        const resolved = path.resolve(rawStyle);
        await fsp.access(resolved);
        resolvedStylePath = resolved;
      }
    } else if (resolvedStyleYt) {
      const norm = normalizeYoutubeUrl(String(resolvedStyleYt));
      if (!norm) {
        res.status(400).json({ error: 'Invalid Editing Style YouTube URL.' });
        return;
      }
      resolvedStyleYt = norm;
    }

    const parsedCountMode: 'auto' | 1 | 2 | 3 =
      shortCountMode === 1 || shortCountMode === '1'
        ? 1
        : shortCountMode === 2 || shortCountMode === '2'
          ? 2
          : shortCountMode === 3 || shortCountMode === '3'
            ? 3
            : 'auto';

    const previousPlan = feedback ? await getProjectSeriesPlan(projectId) : null;

    const seriesPlan = await generateSeriesPlan({
      apiKey,
      model: model || settings.defaultModel,
      prompt,
      stylePreset,
      aspectRatio,
      language,
      shortCountMode: parsedCountMode,
      contentYoutubeUrl: project.referenceYoutubeUrl,
      contentFilePath: project.referencePath,
      contentFolder: project.referenceFolder,
      styleReferenceYoutubeUrl: resolvedStyleYt,
      styleReferencePath: resolvedStylePath,
      previousPlan,
      feedback,
    });

    await saveProjectSeriesPlan(projectId, seriesPlan);
    const updatedProject = await updateProjectMeta(projectId, {
      status: 'planned',
      lastPrompt: prompt || project.lastPrompt,
    });

    res.json({ seriesPlan, project: updatedProject });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Upload or link Voiceover for a specific Short in the Series
app.post('/api/projects/:id/series/:shortId/voiceover', upload.single('file'), async (req, res) => {
  try {
    const parentId = String(req.params.id);
    const shortId = String(req.params.shortId);
    const parentProject = await getProjectMeta(parentId);
    const seriesPlan = await getProjectSeriesPlan(parentId);
    if (!seriesPlan) {
      res.status(404).json({ error: 'Series plan not found for this project.' });
      return;
    }

    const targetShort = seriesPlan.shorts.find((s) => s.id === shortId);
    if (!targetShort) {
      res.status(404).json({ error: `Short "${shortId}" not found in series plan.` });
      return;
    }

    const { childProject, updatedPlan } = await ensureLinkedShortProject(
      parentId,
      parentProject,
      seriesPlan,
      targetShort,
    );

    const childUploadsDir = getProjectUploadsDir(childProject.id);
    await fsp.mkdir(childUploadsDir, { recursive: true });

    let audioPath: string;
    let audioFilename: string;

    if (req.file) {
      audioFilename = req.file.filename;
      audioPath = path.join(childUploadsDir, audioFilename);
      await fsp.rename(req.file.path, audioPath);
    } else if (req.body?.localPath) {
      const localPath = path.resolve(String(req.body.localPath).trim());
      await fsp.access(localPath);
      if (!isAudioFile(localPath)) {
        res.status(400).json({ error: 'Unsupported audio file extension' });
        return;
      }
      audioFilename = `${Date.now()}-${path.basename(localPath)}`;
      audioPath = path.join(childUploadsDir, audioFilename);
      await fsp.copyFile(localPath, audioPath);
    } else {
      res.status(400).json({ error: 'Provide an uploaded audio file or localPath' });
      return;
    }

    const durationSec = await getAudioDurationSec(audioPath);
    const voiceoverUrl = `/media/${childProject.id}/uploads/${audioFilename}`;

    const updatedChild = await updateProjectMeta(childProject.id, {
      voiceoverPath: audioPath,
      voiceoverFilename: path.basename(audioFilename),
      voiceoverDurationSec: durationSec,
      voiceoverUrl,
    });

    const bp = await getProjectBlueprint(childProject.id);
    const updatedBp = await saveProjectBlueprint(childProject.id, {
      ...bp,
      meta: {
        ...bp.meta,
        durationSec: Math.max(bp.meta.durationSec, durationSec),
        audioUrl: voiceoverUrl,
      },
    });

    const finalPlan = await saveProjectSeriesPlan(parentId, {
      ...updatedPlan,
      shorts: updatedPlan.shorts.map((s) =>
        s.id === shortId
          ? {
              ...s,
              linkedProjectId: updatedChild.id,
              voiceoverFilename: updatedChild.voiceoverFilename,
              voiceoverDurationSec: durationSec,
              voiceoverUrl,
              buildStatus: 'audio_uploaded',
            }
          : s,
      ),
    });

    res.json({
      seriesPlan: finalPlan,
      childProject: updatedChild,
      blueprint: updatedBp,
      durationSec,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Build a specific Short from the Series via Gemini Agent Tool Calling
app.post('/api/projects/:id/series/:shortId/build', async (req, res) => {
  try {
    const parentId = String(req.params.id);
    const shortId = String(req.params.shortId);
    const settings = await getSettings();
    const apiKey = settings.geminiApiKey;
    if (!apiKey) {
      res.status(400).json({
        error: 'Gemini API key is not configured. Open Settings (top right) to add your API key.',
      });
      return;
    }

    const parentProject = await getProjectMeta(parentId);
    const seriesPlan = await getProjectSeriesPlan(parentId);
    if (!seriesPlan) {
      res.status(404).json({ error: 'Series plan not found for this project.' });
      return;
    }

    const targetShort = seriesPlan.shorts.find((s) => s.id === shortId);
    if (!targetShort) {
      res.status(404).json({ error: `Short "${shortId}" not found in series plan.` });
      return;
    }

    const {
      stylePreset = 'map_explainer',
      aspectRatio = '9:16',
      language = 'bn',
      model,
      autoRender = false,
    } = req.body ?? {};

    const { childProject, updatedPlan } = await ensureLinkedShortProject(
      parentId,
      parentProject,
      seriesPlan,
      targetShort,
      stylePreset,
    );

    const brief = await getProjectBrief(childProject.id);
    const savingPlan = await saveProjectSeriesPlan(parentId, {
      ...updatedPlan,
      shorts: updatedPlan.shorts.map((s) =>
        s.id === shortId ? { ...s, buildStatus: 'building' } : s,
      ),
    });

    const runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    activeRuns.set(runId, {
      events: [],
      clients: new Set(),
      finished: false,
    });

    res.json({ runId, childProjectId: childProject.id, seriesPlan: savingPlan });

    void runAgentToolLoop(
      {
        projectId: childProject.id,
        apiKey,
        model: model || settings.defaultModel,
        prompt: `Build Short #${targetShort.index}: "${targetShort.title}". Hook: ${targetShort.hookLine}`,
        stylePreset,
        aspectRatio,
        language,
        channelWatermark: settings.channelWatermark,
        referencePath: childProject.referencePath,
        referenceFolder: childProject.referenceFolder,
        referenceYoutubeUrl: childProject.referenceYoutubeUrl,
        voiceoverPath: childProject.voiceoverPath,
        voiceoverUrl: childProject.voiceoverUrl,
        voiceoverDurationSec: childProject.voiceoverDurationSec,
        approvedBrief: brief,
        styleProfile: seriesPlan.styleProfile,
        currentBlueprint: null,
        autoRender: Boolean(autoRender),
        serverOrigin: SERVER_ORIGIN,
      },
      (event) => emitRunEvent(runId, event),
    ).catch(async (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      const errMeta = await updateProjectMeta(childProject.id, {
        status: 'error',
        lastError: msg,
      }).catch(() => null);
      if (errMeta) {
        await syncShortStatusInParent(errMeta, { buildStatus: 'error' });
      }
      emitRunEvent(runId, {
        type: 'error',
        timestamp: new Date().toISOString(),
        message: msg,
      });
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Audio Library (Starter SFX + Custom Background Music)
app.get('/api/library/audio', async (_req, res) => {
  const lib = await listAudioLibrary();
  res.json(lib);
});

app.post('/api/library/music', musicUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Provide an audio file' });
      return;
    }
    const lib = await listAudioLibrary();
    res.json({
      uploaded: {
        name: req.file.filename,
        url: `/library/music/${encodeURIComponent(req.file.filename)}`,
      },
      ...lib,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Inventory of H:\Anti-Premiere-Assets (GitHub motion packs, maps, flags, skills)
app.get('/api/assets-pack', async (_req, res) => {
  const inventory = await getAssetsPackInventory();
  res.json(inventory);
});

// Character, Photo & Texture Vault Routes
app.get('/api/vault', async (_req, res) => {
  try {
    const assets = await syncAndListVault();
    res.json({ assets, rootPath: ASSETS_PACK_ROOT });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/vault/upload', vaultUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Provide an image file' });
      return;
    }
    const assets = await syncAndListVault();
    const uploaded = assets.find((a) => a.filename === req.file!.filename);
    res.json({ uploaded, assets });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.patch('/api/vault/:id', async (req, res) => {
  try {
    const updated = await updateVaultAsset(String(req.params.id), req.body ?? {});
    res.json({ asset: updated });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/vault/:id', async (req, res) => {
  try {
    await deleteVaultAsset(String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/vault/:id/cutout', async (req, res) => {
  try {
    const asset = await createLocalCutout(String(req.params.id));
    res.json({ asset });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/vault/:id/auto-tag', async (req, res) => {
  try {
    const settings = await getSettings();
    if (!settings.geminiApiKey) {
      res.status(400).json({ error: 'Gemini API key is required for Auto-Tag.' });
      return;
    }
    const asset = await autoTagVaultAssetWithGemini(
      String(req.params.id),
      settings.geminiApiKey,
      settings.defaultModel,
    );
    res.json({ asset });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/vault/auto-tag-all', async (_req, res) => {
  try {
    const settings = await getSettings();
    if (!settings.geminiApiKey) {
      res.status(400).json({ error: 'Gemini API key is required for Auto-Tag.' });
      return;
    }
    const assets = await syncAndListVault();
    const targets = assets.filter(
      (a) => a.kind === 'character' && (a.gender === 'unknown' || a.angle === 'unknown'),
    );
    for (const t of targets) {
      await autoTagVaultAssetWithGemini(t.id, settings.geminiApiKey, settings.defaultModel);
    }
    const refreshed = await syncAndListVault();
    res.json({ taggedCount: targets.length, assets: refreshed });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Upload or link Deep Research PDF on a Project
app.post('/api/projects/:id/upload-pdf', upload.single('file'), async (req, res) => {
  try {
    const projectId = String(req.params.id);
    if (req.body?.clear) {
      const project = await updateProjectMeta(projectId, {
        researchPdfPath: undefined,
        researchPdfFilename: undefined,
      });
      res.json({ project });
      return;
    }

    if (req.file) {
      if (!isPdfFile(req.file.originalname) && !isPdfFile(req.file.path)) {
        res.status(400).json({ error: 'Uploaded file must be a .pdf document' });
        return;
      }
      const project = await updateProjectMeta(projectId, {
        researchPdfPath: req.file.path,
        researchPdfFilename: req.file.originalname,
      });
      res.json({ project });
      return;
    }

    if (req.body?.localPath) {
      const resolved = path.resolve(String(req.body.localPath).trim());
      await fsp.access(resolved);
      if (!isPdfFile(resolved)) {
        res.status(400).json({ error: 'File must be a .pdf document' });
        return;
      }
      const project = await updateProjectMeta(projectId, {
        researchPdfPath: resolved,
        researchPdfFilename: path.basename(resolved),
      });
      res.json({ project });
      return;
    }

    res.status(400).json({ error: 'Provide a PDF file, localPath, or clear' });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

async function ensureLinkedChapterProject(
  parentId: string,
  parentProject: ProjectMeta,
  docPlan: DocumentaryPlan,
  chapter: DocumentaryChapter,
  bgMusicUrl?: string,
  stylePreset: StylePreset = 'kinetic_doc',
): Promise<{ childProject: ProjectMeta; updatedPlan: DocumentaryPlan }> {
  let childProject: ProjectMeta | null = null;
  if (chapter.linkedProjectId) {
    childProject = await getProjectMeta(chapter.linkedProjectId).catch(() => null);
  }

  if (!childProject) {
    const created = await createProject(
      `${docPlan.title} — Ch.${chapter.index}: ${chapter.title}`,
    );
    childProject = await updateProjectMeta(created.id, {
      docParentId: parentId,
      chapterId: chapter.id,
      chapterIndex: chapter.index,
      referenceKind: parentProject.referenceKind,
      referenceYoutubeUrl: parentProject.referenceYoutubeUrl,
      referencePath: parentProject.referencePath,
      referenceFolder: parentProject.referenceFolder,
      researchPdfPath: parentProject.researchPdfPath,
      researchPdfFilename: parentProject.researchPdfFilename,
      bgMusicUrl: bgMusicUrl ?? parentProject.bgMusicUrl,
      lastPrompt: `${chapter.title}\nPurpose: ${chapter.purpose}`,
    });
  } else if (bgMusicUrl !== undefined) {
    childProject = await updateProjectMeta(childProject.id, { bgMusicUrl });
  }

  const childBrief: DirectorBrief = {
    summary: `Chapter ${chapter.index} (${chapter.purpose}): ${chapter.title}`,
    detectedStyle: docPlan.styleProfile.visualStyle,
    recommendedPreset: stylePreset,
    estimatedDurationSec: chapter.voiceoverDurationSec || chapter.estimatedDurationSec,
    script: chapter.voiceoverScript,
    scenesPlan: chapter.scenesPlan,
    castingSuggestions: docPlan.castingSuggestions ?? [],
    notes: [
      chapter.keyFactsFromPdf.length > 0
        ? `PDF Facts: ${chapter.keyFactsFromPdf.join(' | ')}`
        : '',
      docPlan.styleProfile.editingNotes,
    ]
      .filter(Boolean)
      .join(' | '),
  };
  await saveProjectBrief(childProject.id, childBrief);

  const updatedChapters = docPlan.chapters.map((c) =>
    c.id === chapter.id ? { ...c, linkedProjectId: childProject!.id } : c,
  );
  const updatedPlan = await saveProjectDocumentaryPlan(parentId, {
    ...docPlan,
    chapters: updatedChapters,
  });

  return { childProject, updatedPlan };
}

// Documentary Planner: YouTube URL + Deep Research PDF -> Chapters + TTS Scripts
app.post('/api/projects/:id/documentary/plan', async (req, res) => {
  try {
    const projectId = String(req.params.id);
    const settings = await getSettings();
    const apiKey = settings.geminiApiKey;
    if (!apiKey) {
      res.status(400).json({
        error: 'Gemini API key is not configured. Open Settings (top right) to add your API key.',
      });
      return;
    }

    const project = await getProjectMeta(projectId);
    const {
      prompt = '',
      feedback = '',
      targetDurationMin = 8,
      aspectRatio = '16:9',
      language = 'bn',
      stylePreset = 'kinetic_doc',
      model,
      styleReferenceInput = '',
      bgMusicUrl,
    } = req.body ?? {};

    let resolvedStyleYt: string | undefined;
    let resolvedStylePath: string | undefined;
    if (typeof styleReferenceInput === 'string' && styleReferenceInput.trim()) {
      const rawStyle = styleReferenceInput.trim();
      if (/^https?:\/\//i.test(rawStyle)) {
        const norm = normalizeYoutubeUrl(rawStyle);
        if (!norm) {
          res.status(400).json({ error: 'Invalid Editing Style YouTube URL.' });
          return;
        }
        resolvedStyleYt = norm;
      } else {
        const resolved = path.resolve(rawStyle);
        await fsp.access(resolved);
        resolvedStylePath = resolved;
      }
    }

    const previousPlan = feedback ? await getProjectDocumentaryPlan(projectId) : null;

    const documentaryPlan = await generateDocumentaryPlan({
      apiKey,
      model: model || settings.defaultModel,
      prompt,
      targetDurationMin: Number(targetDurationMin) || 8,
      aspectRatio,
      language,
      stylePreset,
      referenceYoutubeUrl: project.referenceYoutubeUrl,
      referencePath: project.referencePath,
      referenceFolder: project.referenceFolder,
      researchPdfPath: project.researchPdfPath,
      researchPdfFilename: project.researchPdfFilename,
      styleReferenceYoutubeUrl: resolvedStyleYt,
      styleReferencePath: resolvedStylePath,
      previousPlan,
      feedback,
    });

    await saveProjectDocumentaryPlan(projectId, documentaryPlan);
    const updatedProject = await updateProjectMeta(projectId, {
      status: 'planned',
      bgMusicUrl: bgMusicUrl !== undefined ? bgMusicUrl : project.bgMusicUrl,
      lastPrompt: prompt || project.lastPrompt,
    });

    res.json({ documentaryPlan, project: updatedProject });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Upload or link Voiceover for a Documentary Chapter
app.post('/api/projects/:id/documentary/:chapterId/voiceover', upload.single('file'), async (req, res) => {
  try {
    const parentId = String(req.params.id);
    const chapterId = String(req.params.chapterId);
    const parentProject = await getProjectMeta(parentId);
    const docPlan = await getProjectDocumentaryPlan(parentId);
    if (!docPlan) {
      res.status(404).json({ error: 'Documentary plan not found for this project.' });
      return;
    }

    const targetChapter = docPlan.chapters.find((c) => c.id === chapterId);
    if (!targetChapter) {
      res.status(404).json({ error: `Chapter "${chapterId}" not found.` });
      return;
    }

    const { childProject, updatedPlan } = await ensureLinkedChapterProject(
      parentId,
      parentProject,
      docPlan,
      targetChapter,
    );

    const childUploadsDir = getProjectUploadsDir(childProject.id);
    await fsp.mkdir(childUploadsDir, { recursive: true });

    let audioPath: string;
    let audioFilename: string;

    if (req.file) {
      audioFilename = req.file.filename;
      audioPath = path.join(childUploadsDir, audioFilename);
      await fsp.rename(req.file.path, audioPath);
    } else if (req.body?.localPath) {
      const localPath = path.resolve(String(req.body.localPath).trim());
      await fsp.access(localPath);
      if (!isAudioFile(localPath)) {
        res.status(400).json({ error: 'Unsupported audio file extension' });
        return;
      }
      audioFilename = `${Date.now()}-${path.basename(localPath)}`;
      audioPath = path.join(childUploadsDir, audioFilename);
      await fsp.copyFile(localPath, audioPath);
    } else {
      res.status(400).json({ error: 'Provide an uploaded audio file or localPath' });
      return;
    }

    const durationSec = await getAudioDurationSec(audioPath);
    const voiceoverUrl = `/media/${childProject.id}/uploads/${audioFilename}`;

    const updatedChild = await updateProjectMeta(childProject.id, {
      voiceoverPath: audioPath,
      voiceoverFilename: path.basename(audioFilename),
      voiceoverDurationSec: durationSec,
      voiceoverUrl,
    });

    const bp = await getProjectBlueprint(childProject.id);
    const updatedBp = await saveProjectBlueprint(childProject.id, {
      ...bp,
      meta: {
        ...bp.meta,
        aspectRatio: '16:9',
        durationSec: Math.max(bp.meta.durationSec, durationSec),
        audioUrl: voiceoverUrl,
      },
    });

    const finalPlan = await saveProjectDocumentaryPlan(parentId, {
      ...updatedPlan,
      chapters: updatedPlan.chapters.map((c) =>
        c.id === chapterId
          ? {
              ...c,
              linkedProjectId: updatedChild.id,
              voiceoverFilename: updatedChild.voiceoverFilename,
              voiceoverDurationSec: durationSec,
              voiceoverUrl,
              buildStatus: 'audio_uploaded',
            }
          : c,
      ),
    });

    res.json({
      documentaryPlan: finalPlan,
      childProject: updatedChild,
      blueprint: updatedBp,
      durationSec,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Build a Documentary Chapter via Agent Tool Calling
app.post('/api/projects/:id/documentary/:chapterId/build', async (req, res) => {
  try {
    const parentId = String(req.params.id);
    const chapterId = String(req.params.chapterId);
    const settings = await getSettings();
    const apiKey = settings.geminiApiKey;
    if (!apiKey) {
      res.status(400).json({
        error: 'Gemini API key is not configured. Open Settings (top right) to add your API key.',
      });
      return;
    }

    const parentProject = await getProjectMeta(parentId);
    const docPlan = await getProjectDocumentaryPlan(parentId);
    if (!docPlan) {
      res.status(404).json({ error: 'Documentary plan not found for this project.' });
      return;
    }

    const targetChapter = docPlan.chapters.find((c) => c.id === chapterId);
    if (!targetChapter) {
      res.status(404).json({ error: `Chapter "${chapterId}" not found.` });
      return;
    }

    const {
      aspectRatio = '16:9',
      language = 'bn',
      stylePreset = 'kinetic_doc',
      model,
      autoRender = false,
      bgMusicUrl,
    } = req.body ?? {};

    const { childProject, updatedPlan } = await ensureLinkedChapterProject(
      parentId,
      parentProject,
      docPlan,
      targetChapter,
      bgMusicUrl !== undefined ? bgMusicUrl : parentProject.bgMusicUrl,
      stylePreset,
    );

    const brief = await getProjectBrief(childProject.id);
    const savingPlan = await saveProjectDocumentaryPlan(parentId, {
      ...updatedPlan,
      chapters: updatedPlan.chapters.map((c) =>
        c.id === chapterId ? { ...c, buildStatus: 'building' } : c,
      ),
    });

    const runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    activeRuns.set(runId, {
      events: [],
      clients: new Set(),
      finished: false,
    });

    res.json({ runId, childProjectId: childProject.id, documentaryPlan: savingPlan });

    void runAgentToolLoop(
      {
        projectId: childProject.id,
        apiKey,
        model: model || settings.defaultModel,
        prompt: `Build Documentary Chapter ${targetChapter.index} (${targetChapter.purpose}): "${targetChapter.title}". ${stylePreset === 'paint_explainer' ? 'Use AXXOR / Paint Explainer style (kind="paint_panel", #d4d4d4 light-gray canvas, expressive stick-figure actors, split comparisons, and hand-drawn doodle props) updating beats every 2-4s.' : 'Use rich Nitish Rajput / Dhruv Rathee style motion graphics (mix newspaper clippings, stat_chart, timeline, comparison, quote_card, and animated maps as planned) with tasteful SFX.'}`,
        stylePreset,
        aspectRatio,
        language,
        channelWatermark: settings.channelWatermark,
        referencePath: childProject.referencePath,
        referenceFolder: childProject.referenceFolder,
        referenceYoutubeUrl: childProject.referenceYoutubeUrl,
        voiceoverPath: childProject.voiceoverPath,
        voiceoverUrl: childProject.voiceoverUrl,
        voiceoverDurationSec: childProject.voiceoverDurationSec,
        bgMusicUrl: childProject.bgMusicUrl,
        approvedBrief: brief,
        styleProfile: docPlan.styleProfile,
        currentBlueprint: null,
        autoRender: Boolean(autoRender),
        serverOrigin: SERVER_ORIGIN,
      },
      (event) => emitRunEvent(runId, event),
    ).catch(async (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      const errMeta = await updateProjectMeta(childProject.id, {
        status: 'error',
        lastError: msg,
      }).catch(() => null);
      if (errMeta) {
        await syncChapterStatusInParent(errMeta, { buildStatus: 'error' });
      }
      emitRunEvent(runId, {
        type: 'error',
        timestamp: new Date().toISOString(),
        message: msg,
      });
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Stitch all rendered Documentary chapters into final MP4
app.post('/api/projects/:id/documentary/stitch', async (req, res) => {
  try {
    const parentId = String(req.params.id);
    const docPlan = await getProjectDocumentaryPlan(parentId);
    if (!docPlan) {
      res.status(404).json({ error: 'Documentary plan not found for this project.' });
      return;
    }

    const missing = docPlan.chapters.filter((c) => !c.outputPath);
    if (missing.length > 0) {
      res.status(400).json({
        error: `Render all chapters first before stitching (missing: ${missing
          .map((m) => `Ch.${m.index}`)
          .join(', ')}).`,
      });
      return;
    }

    const chapterPaths = docPlan.chapters.map((c) => c.outputPath!);
    const { outputPath, outputUrl } = await stitchChapterVideos(parentId, chapterPaths);

    const updatedPlan = await saveProjectDocumentaryPlan(parentId, {
      ...docPlan,
      stitchedOutputPath: outputPath,
      stitchedOutputUrl: outputUrl,
    });
    await updateProjectMeta(parentId, {
      status: 'rendered',
      outputPath,
      outputUrl,
    });

    res.json({ documentaryPlan: updatedPlan, outputPath, outputUrl });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Direct Blueprint Save
app.put('/api/projects/:id/blueprint', async (req, res) => {
  try {
    const validated = VideoBlueprintSchema.parse(req.body?.blueprint ?? req.body);
    const saved = await saveProjectBlueprint(req.params.id, validated);
    res.json({ blueprint: saved });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// On-demand Final MP4 Render (SSE stream for live percentage progress)
app.post('/api/projects/:id/render', async (req, res) => {
  const projectId = String(req.params.id);
  const runId = `render-${Date.now().toString(36)}`;
  activeRuns.set(runId, {
    events: [],
    clients: new Set(),
    finished: false,
  });

  res.json({ runId });

  void (async () => {
    const nowIso = () => new Date().toISOString();
    try {
      const blueprint = await getProjectBlueprint(projectId);
      await updateProjectMeta(projectId, { status: 'rendering' });
      emitRunEvent(runId, {
        type: 'status',
        timestamp: nowIso(),
        message: 'Bundling & rendering MP4 locally via Remotion...',
      });

      const { outputPath, outputUrl } = await renderFinalVideo(
        projectId,
        blueprint,
        (progress, stage) => {
          emitRunEvent(runId, {
            type: 'render_progress',
            timestamp: nowIso(),
            progress,
            stage,
          });
        },
        SERVER_ORIGIN,
      );

      const renderedMeta = await updateProjectMeta(projectId, {
        status: 'rendered',
        outputPath,
        outputUrl,
      });
      await syncShortStatusInParent(renderedMeta, {
        buildStatus: 'rendered',
        outputPath,
        outputUrl,
      });
      await syncChapterStatusInParent(renderedMeta, {
        buildStatus: 'rendered',
        outputPath,
        outputUrl,
      });

      emitRunEvent(runId, {
        type: 'render_complete',
        timestamp: nowIso(),
        outputUrl,
        outputPath,
      });
      emitRunEvent(runId, {
        type: 'done',
        timestamp: nowIso(),
        summary: `MP4 ready at ${outputPath}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await updateProjectMeta(projectId, { status: 'error', lastError: msg }).catch(() => {});
      emitRunEvent(runId, { type: 'error', timestamp: nowIso(), message: msg });
    }
  })();
});

// Serve project media (uploads, preview stills, output.mp4)
app.use(
  '/media',
  express.static(PROJECTS_ROOT, {
    acceptRanges: true,
    setHeaders: (res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
    },
  }),
);

// Prefer real categorized SFX packs in H:\Anti-Premiere-Assets\audio\sfx\<category>\ over starter WAVs
app.get('/library/sfx/:filename', async (req, res, next) => {
  try {
    const customPath = await resolveCustomPackSfxPath(String(req.params.filename));
    if (customPath) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.sendFile(customPath);
      return;
    }
  } catch {
    // fall through to starter WAV
  }
  next();
});

// Serve audio library (starter SFX + custom BGM)
app.use(
  '/library',
  express.static(LIBRARY_ROOT, {
    acceptRanges: true,
    setHeaders: (res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
    },
  }),
);

// Serve H:\Anti-Premiere-Assets (circle-flags SVGs, India/Bangladesh maps, custom SFX/music)
if (fs.existsSync(ASSETS_PACK_ROOT)) {
  app.use(
    '/assets-pack',
    express.static(ASSETS_PACK_ROOT, {
      acceptRanges: true,
      setHeaders: (res) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
      },
    }),
  );
}

// Serve built React Studio UI in production
const DIST_WEB = path.join(APP_ROOT, 'dist-web');
if (fs.existsSync(DIST_WEB)) {
  app.use(express.static(DIST_WEB));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(DIST_WEB, 'index.html'));
  });
}

async function boot(): Promise<void> {
  await ensureStarterAudioLibrary();
  await seedSampleProjectIfEmpty();
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`\n🎬 Anti-premiere Studio server running at http://localhost:${PORT}\n`);
  });
}

boot().catch((err) => {
  console.error('Failed to boot Anti-premiere:', err);
  process.exit(1);
});
