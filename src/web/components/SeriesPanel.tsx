import React, { useRef, useState } from 'react';
import {
  AudioLines,
  ClipboardCopy,
  Download,
  Layers,
  MonitorPlay,
  Palette,
  Play,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { SeriesPlan, ShortEpisode } from '../../shared/schema';
import { CastingCard } from './CastingCard';

interface SeriesPanelProps {
  seriesPlan: SeriesPlan;
  isPlanning: boolean;
  isBuilding: boolean;
  activeShortId: string | null;
  autoRender: boolean;
  onAutoRenderChange: (v: boolean) => void;
  onReviseSeries: (feedback: string) => void;
  onUploadShortAudio: (shortId: string, file: File) => void;
  onBuildShort: (shortId: string) => void;
  onLoadShortInMonitor: (short: ShortEpisode) => void;
  onOpenVault: () => void;
}

const STATUS_BADGE: Record<
  ShortEpisode['buildStatus'],
  { label: string; cls: string }
> = {
  script_ready: { label: 'Script Ready', cls: 'ap-badge amber' },
  audio_uploaded: { label: 'Audio Ready', cls: 'ap-badge' },
  building: { label: 'Building...', cls: 'ap-badge' },
  ready: { label: 'Preview Ready', cls: 'ap-badge green' },
  rendered: { label: 'MP4 Rendered', cls: 'ap-badge green' },
  error: { label: 'Error', cls: 'ap-badge red' },
};

export const SeriesPanel: React.FC<SeriesPanelProps> = ({
  seriesPlan,
  isPlanning,
  isBuilding,
  activeShortId,
  autoRender,
  onAutoRenderChange,
  onReviseSeries,
  onUploadShortAudio,
  onBuildShort,
  onLoadShortInMonitor,
  onOpenVault,
}) => {
  const [feedback, setFeedback] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const copyScript = async (short: ShortEpisode) => {
    await navigator.clipboard.writeText(short.voiceoverScript);
    setCopiedId(short.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Series Summary & Extracted Style */}
      <div className="ap-card" style={{ borderColor: '#33405c' }}>
        <div className="ap-card-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Layers size={15} color="#facc15" />
            Series Plan ({seriesPlan.recommendedShortCount} Short
            {seriesPlan.recommendedShortCount > 1 ? 's' : ''})
          </span>
          <span className="ap-badge amber">{seriesPlan.sourceType}</span>
        </div>

        <div style={{ fontSize: 12.5, color: '#e2e8f0', lineHeight: 1.45 }}>
          {seriesPlan.overallSummary}
        </div>
        <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
          <strong>Why {seriesPlan.recommendedShortCount}:</strong> {seriesPlan.reasoningForCount}
        </div>

        <div
          style={{
            background: '#0d111b',
            border: '1px solid #242b3d',
            borderRadius: 8,
            padding: 9,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
            <Palette size={13} color="#38bdf8" />
            Extracted Editing Style
          </div>
          <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
            {seriesPlan.styleProfile.visualStyle} · ~{seriesPlan.styleProfile.pacingSecondsPerBeat}s/beat
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8' }}>
            <strong>Hook:</strong> {seriesPlan.styleProfile.hookTechnique}
          </div>
          {seriesPlan.styleProfile.colorPalette.length > 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {seriesPlan.styleProfile.colorPalette.slice(0, 6).map((hex, i) => (
                <span
                  key={i}
                  title={hex}
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 4,
                    background: hex,
                    border: '1px solid rgba(255,255,255,0.25)',
                    display: 'inline-block',
                  }}
                />
              ))}
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="ap-input"
            placeholder="Revise scripts or short count (e.g. Make Short 1 hook stronger)..."
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
          />
          <button
            type="button"
            className="ap-btn"
            disabled={isPlanning || isBuilding || !feedback.trim()}
            onClick={() => {
              onReviseSeries(feedback.trim());
              setFeedback('');
            }}
          >
            <RefreshCw size={13} /> Revise
          </button>
        </div>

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
          Auto-render final MP4 after tool calling
        </label>
      </div>

      <CastingCard suggestions={seriesPlan.castingSuggestions} onOpenVault={onOpenVault} />

      {/* 1–3 Short Cards */}
      {seriesPlan.shorts.map((short) => {
        const badge = STATUS_BADGE[short.buildStatus] ?? STATUS_BADGE.script_ready;
        const isThisBuilding = isBuilding && activeShortId === short.id;

        return (
          <div
            key={short.id}
            className="ap-card"
            style={{
              borderColor: isThisBuilding ? '#38bdf8' : '#283148',
            }}
          >
            <div className="ap-card-title">
              <span>
                Short #{short.index}: {short.title}
              </span>
              <span className={badge.cls}>
                {isThisBuilding
                  ? 'Building...'
                  : short.voiceoverDurationSec
                    ? `${badge.label} · ${short.voiceoverDurationSec}s`
                    : `${badge.label} · ~${short.estimatedDurationSec}s`}
              </span>
            </div>

            <div style={{ fontSize: 12, color: '#facc15' }}>
              <strong>Hook:</strong> {short.hookLine}
            </div>

            {/* Clean TTS Script Box */}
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
                  Voiceover Script (Ready for AI Studio TTS)
                </span>
                <button
                  type="button"
                  className="ap-chip active"
                  onClick={() => void copyScript(short)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <ClipboardCopy size={11} />
                  {copiedId === short.id ? 'Copied!' : 'Copy for AI Studio'}
                </button>
              </div>
              <div
                className="ap-code"
                style={{
                  fontFamily: "'Noto Sans Bengali', sans-serif",
                  fontSize: 13,
                  lineHeight: 1.58,
                  color: '#f8fafc',
                }}
              >
                {short.voiceoverScript}
              </div>
              {short.ttsNotes ? (
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                  TTS Tip: {short.ttsNotes}
                </div>
              ) : null}
            </div>

            {/* Collapsible Visual Beats */}
            <details>
              <summary style={{ cursor: 'pointer', fontSize: 12, color: '#38bdf8', fontWeight: 600 }}>
                Visual Scene Plan ({short.scenesPlan.length} beats)
              </summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
                {short.scenesPlan.map((b, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: '#0d111b',
                      border: '1px solid #242b3d',
                      borderRadius: 6,
                      padding: '6px 8px',
                      fontSize: 11.5,
                    }}
                  >
                    <div style={{ color: '#facc15', fontWeight: 600 }}>
                      {b.startSec}s – {b.endSec}s · {b.regions.join(', ')}
                    </div>
                    <div style={{ color: '#cbd5e1' }}>{b.visualGoal}</div>
                  </div>
                ))}
              </div>
            </details>

            {/* Per-Short Voiceover Upload */}
            <div
              style={{
                background: '#0d111b',
                border: '1px solid #242b3d',
                borderRadius: 8,
                padding: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 11.5, color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <AudioLines size={13} color="#facc15" />
                  {short.voiceoverFilename
                    ? `${short.voiceoverFilename} (${short.voiceoverDurationSec}s)`
                    : 'Upload AI Studio Voiceover for this Short'}
                </span>

                <input
                  ref={(el) => {
                    fileInputsRef.current[short.id] = el;
                  }}
                  type="file"
                  accept="audio/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadShortAudio(short.id, f);
                  }}
                />
                <button
                  type="button"
                  className="ap-btn"
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={() => fileInputsRef.current[short.id]?.click()}
                >
                  <Upload size={12} /> {short.voiceoverUrl ? 'Replace Audio' : 'Upload Audio'}
                </button>
              </div>

              {short.voiceoverUrl ? (
                <audio controls src={short.voiceoverUrl} style={{ width: '100%', height: 32 }} />
              ) : null}
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="ap-btn ap-btn-green"
                disabled={isBuilding || isPlanning}
                onClick={() => onBuildShort(short.id)}
                style={{ flex: 1 }}
              >
                <Play size={13} />
                {isThisBuilding
                  ? 'Building Short...'
                  : `Build Short #${short.index} (Tool Calling)`}
              </button>

              {short.linkedProjectId ? (
                <button
                  type="button"
                  className="ap-btn"
                  onClick={() => onLoadShortInMonitor(short)}
                >
                  <MonitorPlay size={13} /> Monitor
                </button>
              ) : null}

              {short.outputUrl ? (
                <a
                  href={short.outputUrl}
                  download={`${short.id}.mp4`}
                  className="ap-btn ap-btn-primary"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={13} /> MP4
                </a>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};
