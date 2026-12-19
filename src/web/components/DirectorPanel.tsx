import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Cpu,
  Play,
  RefreshCw,
  Send,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { AgentEvent, DirectorBrief } from '../../shared/schema';
import { CastingCard } from './CastingCard';

interface DirectorPanelProps {
  brief: DirectorBrief | null;
  events: AgentEvent[];
  previewUrls: string[];
  isPlanning: boolean;
  isBuilding: boolean;
  hasBlueprint: boolean;
  renderProgress: number | null;
  renderStage: string;
  autoRender: boolean;
  hideHeader?: boolean;
  onAutoRenderChange: (v: boolean) => void;
  onReviseBrief: (feedback: string) => void;
  onApproveAndBuild: () => void;
  onRefineExisting: (instruction: string) => void;
  onOpenVault: () => void;
}

export const DirectorPanel: React.FC<DirectorPanelProps> = ({
  brief,
  events,
  previewUrls,
  isPlanning,
  isBuilding,
  hasBlueprint,
  renderProgress,
  renderStage,
  autoRender,
  hideHeader = false,
  onAutoRenderChange,
  onReviseBrief,
  onApproveAndBuild,
  onRefineExisting,
  onOpenVault,
}) => {
  const [feedback, setFeedback] = useState('');
  const [refineText, setRefineText] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  const handleCopyScript = async () => {
    if (!brief?.script) return;
    await navigator.clipboard.writeText(brief.script);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  };

  return (
    <div className="ap-pane" style={{ flex: 1, minHeight: 0 }}>
      {!hideHeader ? (
        <div className="ap-pane-header">
          <span>2. Director Plan &amp; Tool Calling</span>
          {isBuilding ? (
            <span className="ap-badge">Agent Running...</span>
          ) : isPlanning ? (
            <span className="ap-badge amber">Planning...</span>
          ) : (
            <span className="ap-badge green">Ready</span>
          )}
        </div>
      ) : null}

      <div className="ap-pane-scroll">
        {/* Stage 1: Director Brief Card */}
        {brief ? (
          <div className="ap-card" style={{ borderColor: '#33405c' }}>
            <div className="ap-card-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={15} color="#10b981" />
                Stage 1 — Proposed Video Plan
              </span>
              <span className="ap-badge amber">
                {brief.recommendedPreset} · {brief.estimatedDurationSec}s
              </span>
            </div>

            <div style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.45 }}>
              {brief.summary}
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
              <strong>Style Detected:</strong> {brief.detectedStyle}
            </div>

            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 4,
                }}
              >
                <span className="ap-label" style={{ marginBottom: 0 }}>
                  Generated Script (Copy to AI Studio TTS if needed)
                </span>
                <button
                  type="button"
                  className="ap-chip"
                  onClick={handleCopyScript}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <ClipboardCopy size={11} />
                  {copiedScript ? 'Copied!' : 'Copy Script'}
                </button>
              </div>
              <div
                className="ap-code"
                style={{
                  fontFamily: "'Noto Sans Bengali', sans-serif",
                  fontSize: 13,
                  lineHeight: 1.55,
                  color: '#f8fafc',
                }}
              >
                {brief.script}
              </div>
            </div>

            <div>
              <span className="ap-label">Scene Beats ({brief.scenesPlan.length})</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {brief.scenesPlan.map((s, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: '#0d111b',
                      border: '1px solid #242b3d',
                      borderRadius: 7,
                      padding: '7px 9px',
                      fontSize: 12,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        color: '#facc15',
                        fontWeight: 600,
                        marginBottom: 2,
                      }}
                    >
                      <span>
                        Scene {idx + 1} ({s.startSec}s – {s.endSec}s)
                      </span>
                      <span style={{ color: '#38bdf8' }}>{s.regions.join(', ')}</span>
                    </div>
                    <div style={{ color: '#cbd5e1' }}>{s.visualGoal}</div>
                    <div style={{ color: '#94a3b8', fontSize: 11.5, marginTop: 2 }}>
                      “{s.narration}”
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <CastingCard suggestions={brief.castingSuggestions} onOpenVault={onOpenVault} />

            {/* Revision + Approve */}
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="ap-input"
                placeholder="Want changes before building? e.g. Make hook punchier or focus on 1971..."
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
              <button
                type="button"
                className="ap-btn"
                disabled={isPlanning || isBuilding || !feedback.trim()}
                onClick={() => {
                  onReviseBrief(feedback.trim());
                  setFeedback('');
                }}
              >
                <RefreshCw size={13} /> Revise
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                paddingTop: 4,
              }}
            >
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  color: '#cbd5e1',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={autoRender}
                  onChange={(e) => onAutoRenderChange(e.target.checked)}
                />
                Auto-render final MP4
              </label>

              <button
                type="button"
                className="ap-btn ap-btn-green"
                disabled={isBuilding || isPlanning}
                onClick={onApproveAndBuild}
              >
                <Play size={14} />
                Step 2: Approve &amp; Start Tool Calling
              </button>
            </div>
          </div>
        ) : (
          <div className="ap-card" style={{ borderStyle: 'dashed', alignItems: 'center', textAlign: 'center', padding: 20 }}>
            <Cpu size={24} color="#38bdf8" />
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              Show Anti-premiere How You Want Your Video
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', maxWidth: 380, lineHeight: 1.45 }}>
              Optionally attach a reference video/folder and voiceover on the left, then click{' '}
              <strong>Step 1: Show Plan First</strong>. You can review the Bengali script &amp;
              scenes before Gemini starts tool calling.
            </div>
          </div>
        )}

        {/* Render Progress Bar */}
        {renderProgress !== null ? (
          <div className="ap-card">
            <div className="ap-card-title">
              <span>Local Remotion Render</span>
              <span className="ap-badge">{renderProgress}%</span>
            </div>
            <div className="ap-progress-track">
              <div className="ap-progress-fill" style={{ width: `${renderProgress}%` }} />
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8' }}>{renderStage}</div>
          </div>
        ) : null}

        {/* Preview Frames */}
        {previewUrls.length > 0 ? (
          <div className="ap-card">
            <div className="ap-card-title">
              <span>Rendered Preview Frames</span>
              <span className="ap-badge green">{previewUrls.length} stills</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8 }}>
              {previewUrls.map((url, idx) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    border: '1px solid #242b3d',
                    borderRadius: 8,
                    overflow: 'hidden',
                    display: 'block',
                    background: '#090d14',
                  }}
                >
                  <img
                    src={url}
                    alt={`Preview frame ${idx + 1}`}
                    style={{ width: '100%', height: 140, objectFit: 'contain', display: 'block' }}
                  />
                </a>
              ))}
            </div>
          </div>
        ) : null}

        {/* Live Agent Tool-Calling Trace */}
        {events.length > 0 ? (
          <div className="ap-card">
            <div className="ap-card-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Terminal size={14} color="#38bdf8" />
                Agent Tool-Calling Trace
              </span>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>{events.length} events</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {events.map((ev, i) => {
                if (ev.type === 'tool_call') {
                  return (
                    <details
                      key={i}
                      style={{
                        background: '#0c101a',
                        border: '1px solid #28324a',
                        borderRadius: 7,
                        padding: '6px 9px',
                      }}
                    >
                      <summary
                        style={{
                          cursor: 'pointer',
                          fontSize: 12,
                          fontWeight: 600,
                          color: '#38bdf8',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <Wrench size={12} /> Calling tool: {ev.toolName}
                      </summary>
                      <pre className="ap-code" style={{ marginTop: 6, maxHeight: 160 }}>
                        {JSON.stringify(ev.args, null, 2)}
                      </pre>
                    </details>
                  );
                }

                if (ev.type === 'tool_result') {
                  return (
                    <div
                      key={i}
                      style={{
                        fontSize: 12,
                        padding: '6px 9px',
                        borderRadius: 7,
                        background: ev.ok ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.1)',
                        border: `1px solid ${ev.ok ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.4)'}`,
                        color: ev.ok ? '#a7f3d0' : '#fca5a5',
                      }}
                    >
                      <strong>{ev.toolName}:</strong> {ev.summary}
                    </div>
                  );
                }

                if (ev.type === 'thought') {
                  return (
                    <div key={i} style={{ fontSize: 12, color: '#cbd5e1', paddingLeft: 6, borderLeft: '2px solid #facc15' }}>
                      {ev.text}
                    </div>
                  );
                }

                if (ev.type === 'error') {
                  return (
                    <div key={i} style={{ fontSize: 12, color: '#f87171', fontWeight: 600 }}>
                      Error: {ev.message}
                    </div>
                  );
                }

                if (ev.type === 'done') {
                  return (
                    <div key={i} style={{ fontSize: 12, color: '#34d399', fontWeight: 600 }}>
                      ✓ {ev.summary}
                    </div>
                  );
                }

                if (ev.type === 'status') {
                  return (
                    <div key={i} style={{ fontSize: 11.5, color: '#94a3b8' }}>
                      {ev.message}
                    </div>
                  );
                }

                return null;
              })}
            </div>
          </div>
        ) : null}

        {/* Post-build Iterative Refinement */}
        {hasBlueprint ? (
          <div className="ap-card">
            <span className="ap-label">Quick Agent Tweak on Current Video</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="ap-input"
                placeholder="e.g. Zoom closer on Bangladesh in scene 4 & make border bright cyan"
                value={refineText}
                onChange={(e) => setRefineText(e.target.value)}
              />
              <button
                type="button"
                className="ap-btn ap-btn-primary"
                disabled={isBuilding || !refineText.trim()}
                onClick={() => {
                  onRefineExisting(refineText.trim());
                  setRefineText('');
                }}
              >
                <Send size={13} /> Apply
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
