import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  FileText,
  Film,
  FolderOpen,
  Layers,
  Link2,
  Music,
  Play,
  Sparkles,
  Upload,
  Wand2,
  XCircle,
} from 'lucide-react';
import type { AspectRatio, ProjectMeta, StylePreset, VideoLanguage } from '../../shared/schema';
import { api, type AudioLibraryState, type ScannedVideoFile } from '../api';

export type WorkflowMode = 'series' | 'documentary' | 'single';

interface SetupPanelProps {
  project: ProjectMeta;
  workflowMode: WorkflowMode;
  shortCountMode: 'auto' | 1 | 2 | 3;
  docDurationMin: number;
  styleReferenceInput: string;
  bgMusicUrl: string;
  audioLibrary: AudioLibraryState;
  prompt: string;
  stylePreset: StylePreset;
  aspectRatio: AspectRatio;
  language: VideoLanguage;
  busy: boolean;
  onWorkflowModeChange: (val: WorkflowMode) => void;
  onShortCountModeChange: (val: 'auto' | 1 | 2 | 3) => void;
  onDocDurationMinChange: (val: number) => void;
  onStyleReferenceInputChange: (val: string) => void;
  onBgMusicUrlChange: (val: string) => void;
  onAudioLibraryUpdated: (lib: AudioLibraryState) => void;
  onPromptChange: (val: string) => void;
  onStylePresetChange: (val: StylePreset) => void;
  onAspectRatioChange: (val: AspectRatio) => void;
  onLanguageChange: (val: VideoLanguage) => void;
  onProjectUpdated: (next: ProjectMeta, audioUrl?: string) => void;
  onPlanSeries: () => void;
  onPlanDocumentary: () => void;
  onProposeBrief: () => void;
  onDirectBuild: () => void;
}

export const SetupPanel: React.FC<SetupPanelProps> = ({
  project,
  workflowMode,
  shortCountMode,
  docDurationMin,
  styleReferenceInput,
  bgMusicUrl,
  audioLibrary,
  prompt,
  stylePreset,
  aspectRatio,
  language,
  busy,
  onWorkflowModeChange,
  onShortCountModeChange,
  onDocDurationMinChange,
  onStyleReferenceInputChange,
  onBgMusicUrlChange,
  onAudioLibraryUpdated,
  onPromptChange,
  onStylePresetChange,
  onAspectRatioChange,
  onLanguageChange,
  onProjectUpdated,
  onPlanSeries,
  onPlanDocumentary,
  onProposeBrief,
  onDirectBuild,
}) => {
  const refInput = useRef<HTMLInputElement | null>(null);
  const audioInput = useRef<HTMLInputElement | null>(null);
  const pdfInput = useRef<HTMLInputElement | null>(null);
  const musicInput = useRef<HTMLInputElement | null>(null);
  const [pdfPathInput, setPdfPathInput] = useState('');

  const [refMode, setRefMode] = useState<'none' | 'youtube' | 'upload' | 'path'>(
    project.referenceKind === 'youtube'
      ? 'youtube'
      : project.referenceKind === 'folder' || project.referencePath
        ? 'path'
        : 'none',
  );
  const [youtubeInput, setYoutubeInput] = useState(project.referenceYoutubeUrl || '');
  const [localPathInput, setLocalPathInput] = useState(
    project.referenceFolder || project.referencePath || '',
  );
  const [scannedFiles, setScannedFiles] = useState<ScannedVideoFile[]>([]);
  const [audioPathInput, setAudioPathInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    setYoutubeInput(project.referenceYoutubeUrl || '');
    setLocalPathInput(project.referenceFolder || project.referencePath || '');
    if (project.referenceKind === 'youtube') setRefMode('youtube');
    else if (project.referenceKind === 'folder' || project.referencePath) setRefMode('path');
    else setRefMode('none');
  }, [project.id, project.referenceKind, project.referenceYoutubeUrl, project.referenceFolder, project.referencePath]);

  const handleLinkYoutube = async () => {
    if (!youtubeInput.trim()) return;
    setErrMsg('');
    setStatusMsg('Linking YouTube URL...');
    try {
      const res = await api.setReferencePathOrFolder(project.id, {
        youtubeUrl: youtubeInput.trim(),
      });
      setScannedFiles([]);
      onProjectUpdated(res.project);
      setStatusMsg('YouTube video linked (no download needed).');
    } catch (err) {
      setErrMsg((err as Error).message);
      setStatusMsg('');
    }
  };

  const handleUploadRef = async (file: File) => {
    setErrMsg('');
    setStatusMsg('Uploading reference video...');
    try {
      const res = await api.uploadReferenceFile(project.id, file);
      onProjectUpdated(res.project);
      setStatusMsg(`Reference attached: ${file.name}`);
    } catch (err) {
      setErrMsg((err as Error).message);
      setStatusMsg('');
    }
  };

  const handleScanOrSetPath = async () => {
    if (!localPathInput.trim()) return;
    setErrMsg('');
    setStatusMsg('Inspecting path...');
    try {
      const trimmed = localPathInput.trim();
      if (/\.(mp4|mov|mkv|webm|m4v|avi)$/i.test(trimmed)) {
        const res = await api.setReferencePathOrFolder(project.id, { localPath: trimmed });
        setScannedFiles([]);
        onProjectUpdated(res.project);
        setStatusMsg(`Reference video linked.`);
      } else {
        const res = await api.setReferencePathOrFolder(project.id, { folderPath: trimmed });
        setScannedFiles(res.files || []);
        onProjectUpdated(res.project);
        setStatusMsg(`Found ${(res.files || []).length} videos in folder.`);
      }
    } catch (err) {
      setErrMsg((err as Error).message);
      setStatusMsg('');
    }
  };

  const handlePickFolderVideo = async (file: ScannedVideoFile) => {
    setErrMsg('');
    try {
      const res = await api.setReferencePathOrFolder(project.id, {
        folderPath: localPathInput.trim(),
        selectedFilePath: file.path,
      });
      onProjectUpdated(res.project);
      setStatusMsg(`Selected from folder: ${file.name}`);
    } catch (err) {
      setErrMsg((err as Error).message);
    }
  };

  const handleUploadAudio = async (file: File) => {
    setErrMsg('');
    setStatusMsg('Uploading & analyzing voiceover duration...');
    try {
      const res = await api.uploadVoiceoverFile(project.id, file);
      onProjectUpdated(res.project, res.voiceoverUrl);
      setStatusMsg(`Voiceover ready (${res.durationSec}s)`);
    } catch (err) {
      setErrMsg((err as Error).message);
      setStatusMsg('');
    }
  };

  const handleLinkAudioPath = async () => {
    if (!audioPathInput.trim()) return;
    setErrMsg('');
    setStatusMsg('Reading audio file...');
    try {
      const res = await api.linkVoiceoverPath(project.id, audioPathInput.trim());
      onProjectUpdated(res.project, res.voiceoverUrl);
      setStatusMsg(`Voiceover ready (${res.durationSec}s)`);
    } catch (err) {
      setErrMsg((err as Error).message);
      setStatusMsg('');
    }
  };

  return (
    <div className="ap-pane">
      <div className="ap-pane-header">
        <span>1. Media &amp; Direction</span>
        <span className="ap-badge amber">{project.status}</span>
      </div>

      <div className="ap-pane-scroll">
        {/* Reference Video or Folder */}
        <div className="ap-card">
          <div className="ap-card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Film size={15} color="#38bdf8" />
              Reference Video / Folder (Optional)
            </span>
            {project.referenceKind && project.referenceKind !== 'none' ? (
              <button
                type="button"
                className="ap-chip"
                onClick={async () => {
                  const res = await api.setReferencePathOrFolder(project.id, { clear: true });
                  setScannedFiles([]);
                  setRefMode('none');
                  onProjectUpdated(res.project);
                }}
              >
                Clear
              </button>
            ) : null}
          </div>

          <div className="ap-tabs">
            <button
              type="button"
              className={`ap-tab ${refMode === 'none' ? 'active' : ''}`}
              onClick={async () => {
                setRefMode('none');
                const res = await api.setReferencePathOrFolder(project.id, { clear: true });
                onProjectUpdated(res.project);
              }}
            >
              Blank
            </button>
            <button
              type="button"
              className={`ap-tab ${refMode === 'youtube' ? 'active' : ''}`}
              onClick={() => setRefMode('youtube')}
            >
              <Link2 size={12} /> YouTube
            </button>
            <button
              type="button"
              className={`ap-tab ${refMode === 'upload' ? 'active' : ''}`}
              onClick={() => setRefMode('upload')}
            >
              <Upload size={12} /> Upload
            </button>
            <button
              type="button"
              className={`ap-tab ${refMode === 'path' ? 'active' : ''}`}
              onClick={() => setRefMode('path')}
            >
              <FolderOpen size={12} /> Folder
            </button>
          </div>

          {refMode === 'youtube' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="ap-input"
                  placeholder="https://www.youtube.com/watch?v=... or youtu.be/..."
                  value={youtubeInput}
                  onChange={(e) => setYoutubeInput(e.target.value)}
                />
                <button type="button" className="ap-btn" onClick={handleLinkYoutube}>
                  Link
                </button>
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8' }}>
                Public YouTube videos (up to ~5+ mins) are analyzed directly by Gemini — no
                downloading needed.
              </div>
            </div>
          ) : null}

          {refMode === 'upload' ? (
            <div>
              <input
                ref={refInput}
                type="file"
                accept="video/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadRef(f);
                }}
              />
              <button
                type="button"
                className="ap-btn"
                style={{ width: '100%' }}
                onClick={() => refInput.current?.click()}
              >
                <Upload size={14} /> Choose Reference MP4 / Video
              </button>
            </div>
          ) : null}

          {refMode === 'path' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="ap-input"
                  placeholder="e.g. H:\Videos\References or ...\clip.mp4"
                  value={localPathInput}
                  onChange={(e) => setLocalPathInput(e.target.value)}
                />
                <button type="button" className="ap-btn" onClick={handleScanOrSetPath}>
                  Load
                </button>
              </div>
              {scannedFiles.length > 0 ? (
                <div className="ap-chip-row">
                  {scannedFiles.map((f) => (
                    <button
                      key={f.path}
                      type="button"
                      className={`ap-chip ${project.referencePath === f.path ? 'active' : ''}`}
                      onClick={() => handlePickFolderVideo(f)}
                      title={f.path}
                    >
                      {f.name} ({f.sizeMb} MB)
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {project.referenceYoutubeUrl ? (
            <div style={{ fontSize: 11.5, color: '#34d399', wordBreak: 'break-all' }}>
              YouTube Linked: {project.referenceYoutubeUrl}
            </div>
          ) : project.referencePath ? (
            <div style={{ fontSize: 11.5, color: '#34d399', wordBreak: 'break-all' }}>
              Active Reference: {project.referencePath}
            </div>
          ) : project.referenceFolder ? (
            <div style={{ fontSize: 11.5, color: '#38bdf8', wordBreak: 'break-all' }}>
              Folder Linked: {project.referenceFolder}
            </div>
          ) : null}
        </div>

        {/* Voiceover Upload (used in Single Short mode; Series mode has per-Short uploaders) */}
        {workflowMode === 'single' ? (
        <div className="ap-card">
          <div className="ap-card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <AudioLines size={15} color="#facc15" />
              Voiceover Audio (Auto-Analyzed)
            </span>
            {project.voiceoverDurationSec ? (
              <span className="ap-badge green">{project.voiceoverDurationSec}s</span>
            ) : null}
          </div>

          <input
            ref={audioInput}
            type="file"
            accept="audio/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadAudio(f);
            }}
          />
          <button
            type="button"
            className="ap-btn"
            style={{ width: '100%' }}
            onClick={() => audioInput.current?.click()}
          >
            <Upload size={14} /> Upload Bengali / AI Studio Voiceover (.mp3 / .wav)
          </button>

          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="ap-input"
              placeholder="Or paste local audio path..."
              value={audioPathInput}
              onChange={(e) => setAudioPathInput(e.target.value)}
            />
            <button type="button" className="ap-btn" onClick={handleLinkAudioPath}>
              Link
            </button>
          </div>

          {project.voiceoverUrl ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                {project.voiceoverFilename} ({project.voiceoverDurationSec}s)
              </div>
              <audio
                controls
                src={project.voiceoverUrl}
                style={{ width: '100%', height: 34 }}
              />
            </div>
          ) : (
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
              Optional: You can generate a Bengali script in Step 1 first, synthesize it in Google
              AI Studio, then upload the audio here to auto-sync scenes.
            </div>
          )}
        </div>
        ) : null}

        {/* Deep Research PDF (for Long Documentary Mode) */}
        {workflowMode === 'documentary' ? (
          <div className="ap-card">
            <div className="ap-card-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileText size={15} color="#a855f7" />
                Deep Research PDF (Optional)
              </span>
              {project.researchPdfFilename ? (
                <button
                  type="button"
                  className="ap-chip"
                  onClick={async () => {
                    const res = await api.setResearchPdfPath(project.id, { clear: true });
                    onProjectUpdated(res.project);
                  }}
                >
                  Clear
                </button>
              ) : null}
            </div>

            <input
              ref={pdfInput}
              type="file"
              accept=".pdf,application/pdf"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setErrMsg('');
                setStatusMsg('Uploading Deep Research PDF...');
                try {
                  const res = await api.uploadResearchPdf(project.id, f);
                  onProjectUpdated(res.project);
                  setStatusMsg(`PDF attached: ${f.name}`);
                } catch (err) {
                  setErrMsg((err as Error).message);
                  setStatusMsg('');
                }
              }}
            />
            <button
              type="button"
              className="ap-btn"
              style={{ width: '100%' }}
              onClick={() => pdfInput.current?.click()}
            >
              <Upload size={14} /> Upload Google Deep Research PDF
            </button>

            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="ap-input"
                placeholder="Or paste local .pdf path..."
                value={pdfPathInput}
                onChange={(e) => setPdfPathInput(e.target.value)}
              />
              <button
                type="button"
                className="ap-btn"
                onClick={async () => {
                  if (!pdfPathInput.trim()) return;
                  setErrMsg('');
                  try {
                    const res = await api.setResearchPdfPath(project.id, {
                      localPath: pdfPathInput.trim(),
                    });
                    onProjectUpdated(res.project);
                    setStatusMsg('PDF linked.');
                  } catch (err) {
                    setErrMsg((err as Error).message);
                  }
                }}
              >
                Link
              </button>
            </div>

            {project.researchPdfFilename ? (
              <div style={{ fontSize: 11.5, color: '#34d399' }}>
                Attached PDF: {project.researchPdfFilename}
              </div>
            ) : (
              <div style={{ fontSize: 11, color: '#94a3b8' }}>
                Gemini reads the full PDF + YouTube reference together so every date, stat, and
                newspaper citation is fact-grounded.
              </div>
            )}
          </div>
        ) : null}

        {/* Creative Direction */}
        <div className="ap-card">
          <div className="ap-card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={15} color="#facc15" />
              Show How You Want Your Video
            </span>
          </div>

          <div>
            <label className="ap-label">Workflow Mode</label>
            <div className="ap-tabs">
              <button
                type="button"
                className={`ap-tab ${workflowMode === 'series' ? 'active' : ''}`}
                onClick={() => onWorkflowModeChange('series')}
              >
                <Layers size={12} /> 1–3 Shorts
              </button>
              <button
                type="button"
                className={`ap-tab ${workflowMode === 'documentary' ? 'active' : ''}`}
                onClick={() => onWorkflowModeChange('documentary')}
              >
                <BookOpen size={12} /> Long Doc
              </button>
              <button
                type="button"
                className={`ap-tab ${workflowMode === 'single' ? 'active' : ''}`}
                onClick={() => onWorkflowModeChange('single')}
              >
                Single
              </button>
            </div>
          </div>

          {workflowMode === 'series' ? (
            <>
              <div>
                <label className="ap-label">How Many Shorts?</label>
                <select
                  className="ap-select"
                  value={String(shortCountMode)}
                  onChange={(e) => {
                    const v = e.target.value;
                    onShortCountModeChange(
                      v === '1' ? 1 : v === '2' ? 2 : v === '3' ? 3 : 'auto',
                    );
                  }}
                >
                  <option value="auto">Auto (AI decides 1, 2, or 3 based on content)</option>
                  <option value="1">1 Short (Ultra-compressed)</option>
                  <option value="2">2 Shorts (Part 1 &amp; Part 2)</option>
                  <option value="3">3 Shorts (3-Part Mini Series)</option>
                </select>
              </div>
              <div>
                <label className="ap-label">
                  Separate Editing Style Reference (Optional)
                </label>
                <input
                  className="ap-input"
                  placeholder="Leave empty to learn from source, or paste Short YT URL / path"
                  value={styleReferenceInput}
                  onChange={(e) => onStyleReferenceInputChange(e.target.value)}
                />
              </div>
            </>
          ) : null}

          {workflowMode === 'documentary' ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label className="ap-label">Target Length</label>
                  <select
                    className="ap-select"
                    value={docDurationMin}
                    onChange={(e) => onDocDurationMinChange(Number(e.target.value))}
                  >
                    <option value={5}>~5 Minutes (4–5 Ch)</option>
                    <option value={8}>~8 Minutes (5–6 Ch)</option>
                    <option value={10}>~10 Minutes (6–7 Ch)</option>
                    <option value={12}>~12 Minutes (7–8 Ch)</option>
                    <option value={15}>~15 Minutes (8–9 Ch)</option>
                  </select>
                </div>
                <div>
                  <label className="ap-label">Background Music</label>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <select
                      className="ap-select"
                      value={bgMusicUrl}
                      onChange={(e) => onBgMusicUrlChange(e.target.value)}
                    >
                      <option value="">None (SFX only)</option>
                      {audioLibrary.music.map((m) => (
                        <option key={m.url} value={m.url}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <input
                      ref={musicInput}
                      type="file"
                      accept="audio/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const res = await api.uploadMusic(f);
                          onAudioLibraryUpdated({ sfx: res.sfx, music: res.music });
                          onBgMusicUrlChange(res.uploaded.url);
                        } catch (err) {
                          setErrMsg((err as Error).message);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="ap-btn"
                      title="Upload custom background music"
                      style={{ padding: '6px 8px' }}
                      onClick={() => musicInput.current?.click()}
                    >
                      <Music size={13} />
                    </button>
                  </div>
                </div>
              </div>
              <div>
                <label className="ap-label">
                  Separate Editing Style Reference (Optional)
                </label>
                <input
                  className="ap-input"
                  placeholder="Optional Nitish/Dhruv style YT URL or local clip"
                  value={styleReferenceInput}
                  onChange={(e) => onStyleReferenceInputChange(e.target.value)}
                />
              </div>
            </>
          ) : null}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="ap-label">Visual Preset</label>
              <select
                className="ap-select"
                value={stylePreset}
                onChange={(e) => onStylePresetChange(e.target.value as StylePreset)}
              >
                <option value="map_explainer">Map Explainer (StudyIQ/Vox)</option>
                <option value="paint_explainer">Paint / Stick-Figure Explainer (AXXOR Style)</option>
                <option value="cartoon_2d">2D Cartoon Story</option>
                <option value="kinetic_doc">Kinetic Documentary</option>
              </select>
            </div>
            <div>
              <label className="ap-label">Aspect Ratio</label>
              <select
                className="ap-select"
                value={aspectRatio}
                onChange={(e) => onAspectRatioChange(e.target.value as AspectRatio)}
              >
                <option value="9:16">9:16 (Shorts / Reels)</option>
                <option value="16:9">16:9 (YouTube Wide)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="ap-label">Language</label>
            <select
              className="ap-select"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as VideoLanguage)}
            >
              <option value="bn">Bengali (বাংলা)</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="en">English</option>
            </select>
          </div>

          <div>
            <label className="ap-label">Creative Direction / Prompt</label>
            <textarea
              className="ap-textarea"
              placeholder="Describe the hook, pacing, map zooms, colors, or how to adapt the reference video into Bengali..."
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
            />
            <div className="ap-chip-row" style={{ marginTop: 6 }}>
              <button
                type="button"
                className="ap-chip"
                onClick={() =>
                  onPromptChange(
                    'Extract the key facts from the reference video and create a fresh, hookable 45-second Bengali map explainer with bold yellow Bengali headlines, smooth map zooms, and glowing borders.',
                  )
                }
              >
                Adapt Reference → Bengali Map
              </button>
              <button
                type="button"
                className="ap-chip"
                onClick={() =>
                  onPromptChange(
                    'Make a 35-second Bengali YouTube Short explaining how Bangladesh & India share the Sundarbans, zooming into the Bay of Bengal with clean icons and subtitles.',
                  )
                }
              >
                Sundarbans Bengali Short
              </button>
              <button
                type="button"
                className="ap-chip"
                onClick={() => {
                  onStylePresetChange('paint_explainer');
                  onPromptChange(
                    'Create a witty AXXOR / Paint Explainer style Bengali video on #d4d4d4 canvas with expressive stick-figure characters, split comparisons, and simple doodle visuals that change every 2-3 seconds.',
                  );
                }}
              >
                AXXOR Bengali Stick-Figure Essay
              </button>
            </div>
          </div>

          {statusMsg ? (
            <div style={{ fontSize: 11.5, color: '#38bdf8' }}>{statusMsg}</div>
          ) : null}
          {errMsg ? (
            <div style={{ fontSize: 11.5, color: '#f87171', display: 'flex', gap: 5, alignItems: 'center' }}>
              <XCircle size={13} /> {errMsg}
            </div>
          ) : null}

          {workflowMode === 'series' ? (
            <button
              type="button"
              className="ap-btn ap-btn-primary"
              disabled={busy}
              onClick={onPlanSeries}
            >
              <Layers size={15} />
              Step 1: Compress &amp; Plan 1–3 Shorts
            </button>
          ) : workflowMode === 'documentary' ? (
            <button
              type="button"
              className="ap-btn ap-btn-primary"
              disabled={busy}
              onClick={onPlanDocumentary}
            >
              <BookOpen size={15} />
              Step 1: Research &amp; Plan Documentary Chapters
            </button>
          ) : (
            <>
              <button
                type="button"
                className="ap-btn ap-btn-primary"
                disabled={busy}
                onClick={onProposeBrief}
              >
                <Wand2 size={15} />
                Step 1: Show Plan First (Director Brief)
              </button>

              <button
                type="button"
                className="ap-btn"
                disabled={busy}
                onClick={onDirectBuild}
              >
                <Play size={14} />
                Skip to Direct Tool Calling
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
