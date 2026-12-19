import type {
  AgentEvent,
  AspectRatio,
  DirectorBrief,
  DocumentaryPlan,
  ProjectMeta,
  SeriesPlan,
  StylePreset,
  VaultAsset,
  VideoBlueprint,
  VideoLanguage,
} from '../shared/schema';

export interface AudioLibraryState {
  sfx: Array<{ id: string; name: string; url: string }>;
  music: Array<{ name: string; url: string }>;
}

export interface SettingsState {
  hasApiKey: boolean;
  maskedKey: string;
  defaultModel: string;
  channelWatermark: string;
}

export interface ScannedVideoFile {
  name: string;
  path: string;
  sizeMb: string;
  modifiedAt: string;
}

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getSettings: () => jsonFetch<SettingsState>('/api/settings'),
  saveSettings: (payload: {
    geminiApiKey?: string;
    defaultModel?: string;
    channelWatermark?: string;
  }) =>
    jsonFetch<SettingsState>('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getModels: () =>
    jsonFetch<{ models: string[]; defaultModel: string }>('/api/models'),

  listProjects: () => jsonFetch<{ projects: ProjectMeta[] }>('/api/projects'),

  createProject: (name?: string) =>
    jsonFetch<{
      project: ProjectMeta;
      blueprint: VideoBlueprint;
      brief: DirectorBrief | null;
      seriesPlan: SeriesPlan | null;
      documentaryPlan: DocumentaryPlan | null;
    }>('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }),

  getProject: (id: string) =>
    jsonFetch<{
      project: ProjectMeta;
      blueprint: VideoBlueprint;
      brief: DirectorBrief | null;
      seriesPlan: SeriesPlan | null;
      documentaryPlan: DocumentaryPlan | null;
    }>(`/api/projects/${id}`),

  deleteProject: (id: string) =>
    jsonFetch<{ ok: boolean }>(`/api/projects/${id}`, { method: 'DELETE' }),

  scanFolder: (folderPath: string) =>
    jsonFetch<{ folderPath: string; files: ScannedVideoFile[] }>('/api/fs/scan-folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderPath }),
    }),

  uploadVoiceoverFile: async (projectId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{
      project: ProjectMeta;
      blueprint: VideoBlueprint;
      durationSec: number;
      voiceoverUrl: string;
    }>(`/api/projects/${projectId}/upload-voiceover`, {
      method: 'POST',
      body: fd,
    });
  },

  linkVoiceoverPath: (projectId: string, localPath: string) =>
    jsonFetch<{
      project: ProjectMeta;
      blueprint: VideoBlueprint;
      durationSec: number;
      voiceoverUrl: string;
    }>(`/api/projects/${projectId}/upload-voiceover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPath }),
    }),

  uploadReferenceFile: async (projectId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{ project: ProjectMeta }>(`/api/projects/${projectId}/upload-reference`, {
      method: 'POST',
      body: fd,
    });
  },

  setReferencePathOrFolder: (
    projectId: string,
    payload: {
      youtubeUrl?: string;
      localPath?: string;
      folderPath?: string;
      selectedFilePath?: string;
      clear?: boolean;
    },
  ) =>
    jsonFetch<{ project: ProjectMeta; files?: ScannedVideoFile[] }>(
      `/api/projects/${projectId}/upload-reference`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    ),

  generateSeriesPlan: (
    projectId: string,
    payload: {
      prompt: string;
      feedback?: string;
      shortCountMode: 'auto' | 1 | 2 | 3;
      stylePreset: StylePreset;
      aspectRatio: AspectRatio;
      language: VideoLanguage;
      model?: string;
      styleReferenceInput?: string;
    },
  ) =>
    jsonFetch<{ seriesPlan: SeriesPlan; project: ProjectMeta }>(
      `/api/projects/${projectId}/series/plan`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    ),

  uploadShortVoiceover: async (projectId: string, shortId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{
      seriesPlan: SeriesPlan;
      childProject: ProjectMeta;
      blueprint: VideoBlueprint;
      durationSec: number;
    }>(`/api/projects/${projectId}/series/${shortId}/voiceover`, {
      method: 'POST',
      body: fd,
    });
  },

  buildSeriesShort: (
    projectId: string,
    shortId: string,
    payload: {
      stylePreset: StylePreset;
      aspectRatio: AspectRatio;
      language: VideoLanguage;
      model?: string;
      autoRender?: boolean;
    },
  ) =>
    jsonFetch<{ runId: string; childProjectId: string; seriesPlan: SeriesPlan }>(
      `/api/projects/${projectId}/series/${shortId}/build`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    ),

  getAudioLibrary: () => jsonFetch<AudioLibraryState>('/api/library/audio'),

  uploadMusic: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<AudioLibraryState & { uploaded: { name: string; url: string } }>(
      '/api/library/music',
      { method: 'POST', body: fd },
    );
  },

  uploadResearchPdf: async (projectId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{ project: ProjectMeta }>(`/api/projects/${projectId}/upload-pdf`, {
      method: 'POST',
      body: fd,
    });
  },

  setResearchPdfPath: (
    projectId: string,
    payload: { localPath?: string; clear?: boolean },
  ) =>
    jsonFetch<{ project: ProjectMeta }>(`/api/projects/${projectId}/upload-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  generateDocumentaryPlan: (
    projectId: string,
    payload: {
      prompt: string;
      feedback?: string;
      targetDurationMin: number;
      aspectRatio: AspectRatio;
      language: VideoLanguage;
      stylePreset?: StylePreset;
      model?: string;
      styleReferenceInput?: string;
      bgMusicUrl?: string;
    },
  ) =>
    jsonFetch<{ documentaryPlan: DocumentaryPlan; project: ProjectMeta }>(
      `/api/projects/${projectId}/documentary/plan`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    ),

  uploadChapterVoiceover: async (projectId: string, chapterId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{
      documentaryPlan: DocumentaryPlan;
      childProject: ProjectMeta;
      blueprint: VideoBlueprint;
      durationSec: number;
    }>(`/api/projects/${projectId}/documentary/${chapterId}/voiceover`, {
      method: 'POST',
      body: fd,
    });
  },

  buildDocumentaryChapter: (
    projectId: string,
    chapterId: string,
    payload: {
      aspectRatio: AspectRatio;
      language: VideoLanguage;
      stylePreset?: StylePreset;
      model?: string;
      autoRender?: boolean;
      bgMusicUrl?: string;
    },
  ) =>
    jsonFetch<{ runId: string; childProjectId: string; documentaryPlan: DocumentaryPlan }>(
      `/api/projects/${projectId}/documentary/${chapterId}/build`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    ),

  stitchDocumentary: (projectId: string) =>
    jsonFetch<{ documentaryPlan: DocumentaryPlan; outputPath: string; outputUrl: string }>(
      `/api/projects/${projectId}/documentary/stitch`,
      { method: 'POST' },
    ),

  generateBrief: (
    projectId: string,
    payload: {
      prompt: string;
      feedback?: string;
      stylePreset: StylePreset;
      aspectRatio: AspectRatio;
      language: VideoLanguage;
      model?: string;
    },
  ) =>
    jsonFetch<{ brief: DirectorBrief; project: ProjectMeta }>(`/api/projects/${projectId}/brief`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  startAgent: (
    projectId: string,
    payload: {
      prompt: string;
      stylePreset: StylePreset;
      aspectRatio: AspectRatio;
      language: VideoLanguage;
      model?: string;
      autoRender?: boolean;
      refineExisting?: boolean;
    },
  ) =>
    jsonFetch<{ runId: string }>(`/api/projects/${projectId}/agent/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  startRender: (projectId: string) =>
    jsonFetch<{ runId: string }>(`/api/projects/${projectId}/render`, {
      method: 'POST',
    }),

  saveBlueprint: (projectId: string, blueprint: VideoBlueprint) =>
    jsonFetch<{ blueprint: VideoBlueprint }>(`/api/projects/${projectId}/blueprint`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blueprint }),
    }),

  subscribeToRun: (runId: string, onEvent: (ev: AgentEvent) => void): (() => void) => {
    const es = new EventSource(`/api/agent/events/${runId}`);
    es.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data) as AgentEvent;
        onEvent(parsed);
        if (parsed.type === 'done' || parsed.type === 'error') {
          es.close();
        }
      } catch {
        // ignore malformed event
      }
    };
    es.onerror = () => {
      es.close();
    };
    return () => es.close();
  },

  getVault: () => jsonFetch<{ assets: VaultAsset[]; rootPath: string }>('/api/vault'),

  uploadVaultAsset: async (kind: 'character' | 'photo' | 'texture', file: File) => {
    const fd = new FormData();
    fd.append('kind', kind);
    fd.append('file', file);
    return jsonFetch<{ asset: VaultAsset }>(`/api/vault/upload?kind=${encodeURIComponent(kind)}`, {
      method: 'POST',
      body: fd,
    });
  },

  updateVaultAsset: (
    id: string,
    patch: Partial<Pick<VaultAsset, 'label' | 'gender' | 'ageGroup' | 'angle' | 'role' | 'tags'>>,
  ) =>
    jsonFetch<{ asset: VaultAsset }>(`/api/vault/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),

  deleteVaultAsset: (id: string) =>
    jsonFetch<{ ok: boolean }>(`/api/vault/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createCutout: (id: string) =>
    jsonFetch<{ asset: VaultAsset }>(`/api/vault/${encodeURIComponent(id)}/cutout`, {
      method: 'POST',
    }),

  autoTagAsset: (id: string) =>
    jsonFetch<{ asset: VaultAsset }>(`/api/vault/${encodeURIComponent(id)}/auto-tag`, {
      method: 'POST',
    }),

  autoTagAllAssets: () =>
    jsonFetch<{ taggedCount: number; assets: VaultAsset[] }>('/api/vault/auto-tag-all', {
      method: 'POST',
    }),
};
