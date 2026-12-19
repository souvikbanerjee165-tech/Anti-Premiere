import React, { useEffect, useState } from 'react';
import { Clapperboard, Plus, Settings, Trash2, Users } from 'lucide-react';
import { SAMPLE_BLUEPRINT } from '../shared/sampleBlueprint';
import type {
  AgentEvent,
  AspectRatio,
  DirectorBrief,
  DocumentaryChapter,
  DocumentaryPlan,
  ProjectMeta,
  SeriesPlan,
  ShortEpisode,
  StylePreset,
  VideoBlueprint,
  VideoLanguage,
} from '../shared/schema';
import { api, type AudioLibraryState, type SettingsState } from './api';
import { DirectorPanel } from './components/DirectorPanel';
import { DocumentaryPanel } from './components/DocumentaryPanel';
import { MonitorPanel } from './components/MonitorPanel';
import { SeriesPanel } from './components/SeriesPanel';
import { SettingsModal } from './components/SettingsModal';
import { SetupPanel, type WorkflowMode } from './components/SetupPanel';
import { VaultModal } from './components/VaultModal';

export const App: React.FC = () => {
  const [settings, setSettings] = useState<SettingsState>({
    hasApiKey: false,
    maskedKey: '',
    defaultModel: 'gemini-3.8-flash',
    channelWatermark: 'Anti-premiere Studio',
  });
  const [models, setModels] = useState<string[]>(['gemini-3.8-flash']);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);

  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectMeta | null>(null);
  const [monitorProject, setMonitorProject] = useState<ProjectMeta | null>(null);
  const [blueprint, setBlueprint] = useState<VideoBlueprint>(SAMPLE_BLUEPRINT);
  const [brief, setBrief] = useState<DirectorBrief | null>(null);
  const [seriesPlan, setSeriesPlan] = useState<SeriesPlan | null>(null);
  const [docPlan, setDocPlan] = useState<DocumentaryPlan | null>(null);

  const [workflowMode, setWorkflowMode] = useState<WorkflowMode>('series');
  const [shortCountMode, setShortCountMode] = useState<'auto' | 1 | 2 | 3>('auto');
  const [docDurationMin, setDocDurationMin] = useState(8);
  const [styleReferenceInput, setStyleReferenceInput] = useState('');
  const [bgMusicUrl, setBgMusicUrl] = useState('');
  const [audioLibrary, setAudioLibrary] = useState<AudioLibraryState>({ sfx: [], music: [] });

  const [centerTab, setCenterTab] = useState<'plan' | 'agent'>('plan');
  const [activeUnitId, setActiveUnitId] = useState<string | null>(null);

  const [prompt, setPrompt] = useState(
    'Compress the most important story & facts from this video into engaging Bengali explainers with strong opening hooks and crisp subtitles.',
  );
  const [stylePreset, setStylePreset] = useState<StylePreset>('map_explainer');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [language, setLanguage] = useState<VideoLanguage>('bn');
  const [autoRender, setAutoRender] = useState(false);

  const [isPlanning, setIsPlanning] = useState(false);
  const [isBuilding, setIsBuilding] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [isStitching, setIsStitching] = useState(false);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [renderProgress, setRenderProgress] = useState<number | null>(null);
  const [renderStage, setRenderStage] = useState('');
  const [bannerError, setBannerError] = useState('');

  const loadProjectDetails = async (projectId: string) => {
    const res = await api.getProject(projectId);
    setActiveProject(res.project);
    setMonitorProject(res.project);
    setBlueprint(res.blueprint);
    setBrief(res.brief);
    setSeriesPlan(res.seriesPlan);
    setDocPlan(res.documentaryPlan);
    setBgMusicUrl(res.project.bgMusicUrl || '');

    if (res.documentaryPlan) {
      setWorkflowMode('documentary');
      setCenterTab('plan');
      setAspectRatio('16:9');
    } else if (res.seriesPlan) {
      setWorkflowMode('series');
      setCenterTab('plan');
    } else if (res.brief) {
      setWorkflowMode('single');
      setCenterTab('agent');
    }
    if (res.project.lastPrompt) {
      setPrompt(res.project.lastPrompt);
    }
    setStylePreset(res.blueprint.meta.stylePreset);
    if (!res.documentaryPlan) {
      setAspectRatio(res.blueprint.meta.aspectRatio);
    }
    setLanguage(res.blueprint.meta.language);
  };

  useEffect(() => {
    void (async () => {
      try {
        const [setRes, modRes, projRes, libRes] = await Promise.all([
          api.getSettings(),
          api.getModels(),
          api.listProjects(),
          api.getAudioLibrary(),
        ]);
        setSettings(setRes);
        setModels(modRes.models);
        setProjects(projRes.projects);
        setAudioLibrary(libRes);
        if (projRes.projects.length > 0) {
          await loadProjectDetails(projRes.projects[0].id);
        }
      } catch (err) {
        setBannerError((err as Error).message);
      }
    })();
  }, []);

  const handleWorkflowModeChange = (mode: WorkflowMode) => {
    setWorkflowMode(mode);
    if (mode === 'documentary') {
      setAspectRatio('16:9');
      setStylePreset('kinetic_doc');
    } else if (mode === 'series') {
      setAspectRatio('9:16');
      setStylePreset('map_explainer');
    }
  };

  const handleNewProject = async () => {
    const res = await api.createProject();
    setProjects((prev) => [res.project, ...prev]);
    setActiveProject(res.project);
    setMonitorProject(res.project);
    setBlueprint(res.blueprint);
    setBrief(null);
    setSeriesPlan(null);
    setDocPlan(null);
    setEvents([]);
    setRenderProgress(null);
  };

  const handleDeleteProject = async () => {
    if (!activeProject || projects.length <= 1) return;
    await api.deleteProject(activeProject.id);
    const remaining = projects.filter((p) => p.id !== activeProject.id);
    setProjects(remaining);
    if (remaining[0]) {
      await loadProjectDetails(remaining[0].id);
    }
  };

  const handlePlanSeries = async (feedback = '') => {
    if (!activeProject) return;
    if (!settings.hasApiKey) {
      setSettingsOpen(true);
      setBannerError('Please enter your Gemini API key first.');
      return;
    }

    setBannerError('');
    setIsPlanning(true);
    setCenterTab('plan');
    try {
      const res = await api.generateSeriesPlan(activeProject.id, {
        prompt,
        feedback,
        shortCountMode,
        stylePreset,
        aspectRatio,
        language,
        model: settings.defaultModel,
        styleReferenceInput,
      });
      setSeriesPlan(res.seriesPlan);
      setDocPlan(null);
      setActiveProject(res.project);
    } catch (err) {
      setBannerError((err as Error).message);
    } finally {
      setIsPlanning(false);
    }
  };

  const handlePlanDocumentary = async (feedback = '') => {
    if (!activeProject) return;
    if (!settings.hasApiKey) {
      setSettingsOpen(true);
      setBannerError('Please enter your Gemini API key first.');
      return;
    }

    setBannerError('');
    setIsPlanning(true);
    setCenterTab('plan');
    try {
      const res = await api.generateDocumentaryPlan(activeProject.id, {
        prompt,
        feedback,
        targetDurationMin: docDurationMin,
        aspectRatio,
        language,
        stylePreset,
        model: settings.defaultModel,
        styleReferenceInput,
        bgMusicUrl,
      });
      setDocPlan(res.documentaryPlan);
      setSeriesPlan(null);
      setActiveProject(res.project);
    } catch (err) {
      setBannerError((err as Error).message);
    } finally {
      setIsPlanning(false);
    }
  };

  const handleProposeBrief = async (feedback = '') => {
    if (!activeProject) return;
    if (!settings.hasApiKey) {
      setSettingsOpen(true);
      setBannerError('Please enter your Gemini API key first.');
      return;
    }

    setBannerError('');
    setIsPlanning(true);
    setCenterTab('agent');
    try {
      const res = await api.generateBrief(activeProject.id, {
        prompt,
        feedback,
        stylePreset,
        aspectRatio,
        language,
        model: settings.defaultModel,
      });
      setBrief(res.brief);
      setActiveProject(res.project);
    } catch (err) {
      setBannerError((err as Error).message);
    } finally {
      setIsPlanning(false);
    }
  };

  const subscribeRun = (runId: string, targetProjectId: string, parentIdToRefresh?: string) => {
    api.subscribeToRun(runId, (ev) => {
      setEvents((prev) => [...prev, ev]);
      if (ev.type === 'blueprint_updated') {
        setBlueprint(ev.blueprint);
      } else if (ev.type === 'preview_ready') {
        setMonitorProject((p) => (p ? { ...p, previewUrls: ev.previewUrls } : p));
        if (!parentIdToRefresh) {
          setActiveProject((p) => (p ? { ...p, previewUrls: ev.previewUrls } : p));
        }
      } else if (ev.type === 'render_progress') {
        setRenderProgress(ev.progress);
        setRenderStage(ev.stage || '');
      } else if (ev.type === 'render_complete') {
        setMonitorProject((p) =>
          p ? { ...p, outputUrl: ev.outputUrl, outputPath: ev.outputPath, status: 'rendered' } : p,
        );
        setIsRendering(false);
      } else if (ev.type === 'error') {
        setBannerError(ev.message);
        setIsBuilding(false);
        setIsRendering(false);
        setActiveUnitId(null);
      } else if (ev.type === 'done') {
        setIsBuilding(false);
        setIsRendering(false);
        setActiveUnitId(null);
        void (async () => {
          const childRes = await api.getProject(targetProjectId);
          setMonitorProject(childRes.project);
          setBlueprint(childRes.blueprint);
          if (parentIdToRefresh) {
            const parentRes = await api.getProject(parentIdToRefresh);
            setActiveProject(parentRes.project);
            setSeriesPlan(parentRes.seriesPlan);
            setDocPlan(parentRes.documentaryPlan);
          } else {
            setActiveProject(childRes.project);
            setBrief(childRes.brief);
          }
        })();
      }
    });
  };

  const handleStartAgent = async (overridePrompt?: string, refineExisting = false) => {
    const targetProj = monitorProject || activeProject;
    if (!targetProj) return;
    if (!settings.hasApiKey) {
      setSettingsOpen(true);
      setBannerError('Please enter your Gemini API key first.');
      return;
    }

    setBannerError('');
    setIsBuilding(true);
    setCenterTab('agent');
    if (!refineExisting) {
      setEvents([]);
    }
    setRenderProgress(null);

    try {
      const { runId } = await api.startAgent(targetProj.id, {
        prompt: overridePrompt || prompt,
        stylePreset,
        aspectRatio,
        language,
        model: settings.defaultModel,
        autoRender,
        refineExisting,
      });
      subscribeRun(
        runId,
        targetProj.id,
        targetProj.id !== activeProject?.id ? activeProject?.id : undefined,
      );
    } catch (err) {
      setBannerError((err as Error).message);
      setIsBuilding(false);
    }
  };

  const handleUploadShortAudio = async (shortId: string, file: File) => {
    if (!activeProject) return;
    setBannerError('');
    try {
      const res = await api.uploadShortVoiceover(activeProject.id, shortId, file);
      setSeriesPlan(res.seriesPlan);
      setMonitorProject(res.childProject);
      setBlueprint(res.blueprint);
      const projList = await api.listProjects();
      setProjects(projList.projects);
    } catch (err) {
      setBannerError((err as Error).message);
    }
  };

  const handleBuildShort = async (shortId: string) => {
    if (!activeProject) return;
    if (!settings.hasApiKey) {
      setSettingsOpen(true);
      setBannerError('Please enter your Gemini API key first.');
      return;
    }

    setBannerError('');
    setIsBuilding(true);
    setActiveUnitId(shortId);
    setEvents([]);
    setRenderProgress(null);

    try {
      const res = await api.buildSeriesShort(activeProject.id, shortId, {
        stylePreset,
        aspectRatio,
        language,
        model: settings.defaultModel,
        autoRender,
      });
      setSeriesPlan(res.seriesPlan);
      const childRes = await api.getProject(res.childProjectId);
      setMonitorProject(childRes.project);
      setBlueprint(childRes.blueprint);
      setBrief(childRes.brief);
      setCenterTab('agent');
      subscribeRun(res.runId, res.childProjectId, activeProject.id);
    } catch (err) {
      setBannerError((err as Error).message);
      setIsBuilding(false);
      setActiveUnitId(null);
    }
  };

  const handleUploadChapterAudio = async (chapterId: string, file: File) => {
    if (!activeProject) return;
    setBannerError('');
    try {
      const res = await api.uploadChapterVoiceover(activeProject.id, chapterId, file);
      setDocPlan(res.documentaryPlan);
      setMonitorProject(res.childProject);
      setBlueprint(res.blueprint);
      const projList = await api.listProjects();
      setProjects(projList.projects);
    } catch (err) {
      setBannerError((err as Error).message);
    }
  };

  const handleBuildChapter = async (chapterId: string) => {
    if (!activeProject) return;
    if (!settings.hasApiKey) {
      setSettingsOpen(true);
      setBannerError('Please enter your Gemini API key first.');
      return;
    }

    setBannerError('');
    setIsBuilding(true);
    setActiveUnitId(chapterId);
    setEvents([]);
    setRenderProgress(null);

    try {
      const res = await api.buildDocumentaryChapter(activeProject.id, chapterId, {
        aspectRatio,
        language,
        stylePreset,
        model: settings.defaultModel,
        autoRender,
        bgMusicUrl,
      });
      setDocPlan(res.documentaryPlan);
      const childRes = await api.getProject(res.childProjectId);
      setMonitorProject(childRes.project);
      setBlueprint(childRes.blueprint);
      setBrief(childRes.brief);
      setCenterTab('agent');
      subscribeRun(res.runId, res.childProjectId, activeProject.id);
    } catch (err) {
      setBannerError((err as Error).message);
      setIsBuilding(false);
      setActiveUnitId(null);
    }
  };

  const handleStitchDocumentary = async () => {
    if (!activeProject) return;
    setBannerError('');
    setIsStitching(true);
    try {
      const res = await api.stitchDocumentary(activeProject.id);
      setDocPlan(res.documentaryPlan);
      setActiveProject((p) =>
        p ? { ...p, outputUrl: res.outputUrl, outputPath: res.outputPath, status: 'rendered' } : p,
      );
    } catch (err) {
      setBannerError((err as Error).message);
    } finally {
      setIsStitching(false);
    }
  };

  const handleLoadChildInMonitor = async (unit: ShortEpisode | DocumentaryChapter) => {
    if (!unit.linkedProjectId) return;
    const childRes = await api.getProject(unit.linkedProjectId);
    setMonitorProject(childRes.project);
    setBlueprint(childRes.blueprint);
    setBrief(childRes.brief);
  };

  const handleRenderMp4 = async () => {
    const targetProj = monitorProject || activeProject;
    if (!targetProj) return;
    setBannerError('');
    setIsRendering(true);
    setRenderProgress(2);
    setRenderStage('Starting Remotion local render...');
    try {
      const { runId } = await api.startRender(targetProj.id);
      subscribeRun(
        runId,
        targetProj.id,
        targetProj.id !== activeProject?.id ? activeProject?.id : undefined,
      );
    } catch (err) {
      setBannerError((err as Error).message);
      setIsRendering(false);
    }
  };

  const effectiveMonitorProject = monitorProject || activeProject;
  const hasMultiPlan = Boolean(docPlan || seriesPlan);

  return (
    <div className="ap-shell">
      <header className="ap-header">
        <div className="ap-brand">
          <div className="ap-brand-badge">
            <Clapperboard size={16} />
          </div>
          <span>Anti-premiere</span>
          <span className="ap-badge">Local Remotion + Gemini</span>
        </div>

        <div className="ap-header-controls">
          <select
            className="ap-select"
            style={{ width: 250 }}
            value={activeProject?.id || ''}
            onChange={(e) => void loadProjectDetails(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button type="button" className="ap-btn" onClick={handleNewProject}>
            <Plus size={14} /> New Project
          </button>

          {projects.length > 1 ? (
            <button
              type="button"
              className="ap-btn ap-btn-danger"
              title="Delete active project"
              onClick={handleDeleteProject}
            >
              <Trash2 size={14} />
            </button>
          ) : null}

          <button type="button" className="ap-btn" onClick={() => setVaultOpen(true)}>
            <Users size={14} color="#facc15" /> Characters &amp; Vault
          </button>

          <button
            type="button"
            className={`ap-btn ${!settings.hasApiKey ? 'ap-btn-primary' : ''}`}
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={14} />
            {settings.hasApiKey ? settings.defaultModel : 'Add Gemini API Key'}
          </button>
        </div>
      </header>

      {bannerError ? (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.16)',
            borderBottom: '1px solid rgba(239, 68, 68, 0.4)',
            color: '#fecaca',
            padding: '7px 18px',
            fontSize: 12.5,
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>{bannerError}</span>
          <button
            type="button"
            className="ap-chip"
            onClick={() => setBannerError('')}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {activeProject && effectiveMonitorProject ? (
        <main className="ap-workspace">
          <SetupPanel
            project={activeProject}
            workflowMode={workflowMode}
            shortCountMode={shortCountMode}
            docDurationMin={docDurationMin}
            styleReferenceInput={styleReferenceInput}
            bgMusicUrl={bgMusicUrl}
            audioLibrary={audioLibrary}
            prompt={prompt}
            stylePreset={stylePreset}
            aspectRatio={aspectRatio}
            language={language}
            busy={isPlanning || isBuilding}
            onWorkflowModeChange={handleWorkflowModeChange}
            onShortCountModeChange={setShortCountMode}
            onDocDurationMinChange={setDocDurationMin}
            onStyleReferenceInputChange={setStyleReferenceInput}
            onBgMusicUrlChange={setBgMusicUrl}
            onAudioLibraryUpdated={setAudioLibrary}
            onPromptChange={setPrompt}
            onStylePresetChange={setStylePreset}
            onAspectRatioChange={setAspectRatio}
            onLanguageChange={setLanguage}
            onProjectUpdated={(next, audioUrl) => {
              setActiveProject(next);
              if (effectiveMonitorProject.id === next.id) {
                setMonitorProject(next);
              }
              if (audioUrl) {
                setBlueprint((bp) => ({
                  ...bp,
                  meta: { ...bp.meta, audioUrl },
                }));
              }
            }}
            onPlanSeries={() => void handlePlanSeries('')}
            onPlanDocumentary={() => void handlePlanDocumentary('')}
            onProposeBrief={() => void handleProposeBrief('')}
            onDirectBuild={() => void handleStartAgent()}
          />

          <div className="ap-pane">
            {hasMultiPlan ? (
              <>
                <div className="ap-pane-header">
                  <span>
                    {docPlan ? '2. Documentary Studio' : '2. Series & Agent Workspace'}
                  </span>
                  <div className="ap-tabs" style={{ padding: 2 }}>
                    <button
                      type="button"
                      className={`ap-tab ${centerTab === 'plan' ? 'active' : ''}`}
                      onClick={() => setCenterTab('plan')}
                    >
                      {docPlan
                        ? `Chapters (${docPlan.chapters.length})`
                        : `Series (${seriesPlan?.shorts.length ?? 0})`}
                    </button>
                    <button
                      type="button"
                      className={`ap-tab ${centerTab === 'agent' ? 'active' : ''}`}
                      onClick={() => setCenterTab('agent')}
                    >
                      Tool Trace {isBuilding ? '●' : ''}
                    </button>
                  </div>
                </div>

                {centerTab === 'plan' ? (
                  <div className="ap-pane-scroll">
                    {docPlan ? (
                      <DocumentaryPanel
                        docPlan={docPlan}
                        isPlanning={isPlanning}
                        isBuilding={isBuilding}
                        isStitching={isStitching}
                        activeChapterId={activeUnitId}
                        autoRender={autoRender}
                        onAutoRenderChange={setAutoRender}
                        onRevisePlan={(fb) => void handlePlanDocumentary(fb)}
                        onUploadChapterAudio={(cid, file) => void handleUploadChapterAudio(cid, file)}
                        onBuildChapter={(cid) => void handleBuildChapter(cid)}
                        onLoadChapterInMonitor={(c) => void handleLoadChildInMonitor(c)}
                        onStitchAll={() => void handleStitchDocumentary()}
                        onOpenVault={() => setVaultOpen(true)}
                      />
                    ) : seriesPlan ? (
                      <SeriesPanel
                        seriesPlan={seriesPlan}
                        isPlanning={isPlanning}
                        isBuilding={isBuilding}
                        activeShortId={activeUnitId}
                        autoRender={autoRender}
                        onAutoRenderChange={setAutoRender}
                        onReviseSeries={(fb) => void handlePlanSeries(fb)}
                        onUploadShortAudio={(sid, file) => void handleUploadShortAudio(sid, file)}
                        onBuildShort={(sid) => void handleBuildShort(sid)}
                        onLoadShortInMonitor={(s) => void handleLoadChildInMonitor(s)}
                        onOpenVault={() => setVaultOpen(true)}
                      />
                    ) : null}
                  </div>
                ) : (
                  <DirectorPanel
                    hideHeader
                    brief={brief}
                    events={events}
                    previewUrls={effectiveMonitorProject.previewUrls || []}
                    isPlanning={isPlanning}
                    isBuilding={isBuilding}
                    hasBlueprint={Boolean(blueprint)}
                    renderProgress={renderProgress}
                    renderStage={renderStage}
                    autoRender={autoRender}
                    onAutoRenderChange={setAutoRender}
                    onReviseBrief={(fb) => void handleProposeBrief(fb)}
                    onApproveAndBuild={() => void handleStartAgent()}
                    onRefineExisting={(instr) => void handleStartAgent(instr, true)}
                    onOpenVault={() => setVaultOpen(true)}
                  />
                )}
              </>
            ) : (
              <DirectorPanel
                brief={brief}
                events={events}
                previewUrls={effectiveMonitorProject.previewUrls || []}
                isPlanning={isPlanning}
                isBuilding={isBuilding}
                hasBlueprint={Boolean(blueprint)}
                renderProgress={renderProgress}
                renderStage={renderStage}
                autoRender={autoRender}
                onAutoRenderChange={setAutoRender}
                onReviseBrief={(fb) => void handleProposeBrief(fb)}
                onApproveAndBuild={() => void handleStartAgent()}
                onRefineExisting={(instr) => void handleStartAgent(instr, true)}
                onOpenVault={() => setVaultOpen(true)}
              />
            )}
          </div>

          <MonitorPanel
            project={effectiveMonitorProject}
            blueprint={blueprint}
            isRendering={isRendering}
            onRenderMp4={() => void handleRenderMp4()}
          />
        </main>
      ) : null}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        models={models}
        onClose={() => setSettingsOpen(false)}
        onSaved={(next, nextModels) => {
          setSettings(next);
          setModels(nextModels);
        }}
      />

      <VaultModal open={vaultOpen} onClose={() => setVaultOpen(false)} />
    </div>
  );
};
