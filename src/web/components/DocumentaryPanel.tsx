import React, { useRef, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  ClipboardCopy,
  Download,
  Film,
  MonitorPlay,
  Play,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { DocumentaryChapter, DocumentaryPlan } from '../../shared/schema';
import { CastingCard } from './CastingCard';

interface DocumentaryPanelProps {
  docPlan: DocumentaryPlan;
  isPlanning: boolean;
  isBuilding: boolean;
  isStitching: boolean;
  activeChapterId: string | null;
  autoRender: boolean;
  onAutoRenderChange: (v: boolean) => void;
  onRevisePlan: (feedback: string) => void;
  onUploadChapterAudio: (chapterId: string, file: File) => void;
  onBuildChapter: (chapterId: string) => void;
  onLoadChapterInMonitor: (chapter: DocumentaryChapter) => void;
  onStitchAll: () => void;
  onOpenVault: () => void;
}

const CH_STATUS: Record<
  DocumentaryChapter['buildStatus'],
  { label: string; cls: string }
> = {
  script_ready: { label: 'Script Ready', cls: 'ap-badge amber' },
  audio_uploaded: { label: 'Audio Ready', cls: 'ap-badge' },
  building: { label: 'Building...', cls: 'ap-badge' },
  ready: { label: 'Preview Ready', cls: 'ap-badge green' },
  rendering: { label: 'Rendering...', cls: 'ap-badge' },
  rendered: { label: 'MP4 Rendered', cls: 'ap-badge green' },
  error: { label: 'Error', cls: 'ap-badge red' },
};

export const DocumentaryPanel: React.FC<DocumentaryPanelProps> = ({
  docPlan,
  isPlanning,
  isBuilding,
  isStitching,
  activeChapterId,
  autoRender,
  onAutoRenderChange,
  onRevisePlan,
  onUploadChapterAudio,
  onBuildChapter,
  onLoadChapterInMonitor,
  onStitchAll,
  onOpenVault,
}) => {
  const [feedback, setFeedback] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const renderedCount = docPlan.chapters.filter((c) => Boolean(c.outputPath)).length;
  const allRendered = renderedCount === docPlan.chapters.length && docPlan.chapters.length > 0;

  const copyChapterScript = async (ch: DocumentaryChapter) => {
    await navigator.clipboard.writeText(ch.voiceoverScript);
    setCopiedId(ch.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const copyFullScript = async () => {
    const combined = docPlan.chapters
      .map((c) => `--- Chapter ${c.index}: ${c.title} ---\n${c.voiceoverScript}`)
      .join('\n\n');
    await navigator.clipboard.writeText(combined);
    setCopiedId('__ALL__');
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Documentary Master Overview */}
      <div className="ap-card" style={{ borderColor: '#33405c' }}>
        <div className="ap-card-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <BookOpen size={15} color="#facc15" />
            {docPlan.title}
          </span>
          <span className="ap-badge amber">
            ~{docPlan.targetDurationMin} min · {docPlan.chapters.length} Chapters
          </span>
        </div>

        <div className="ap-chip-row">
          {docPlan.pdfFilename ? (
            <span className="ap-badge green">PDF: {docPlan.pdfFilename}</span>
          ) : null}
          {docPlan.sourceYoutubeUrl ? (
            <span className="ap-badge">YouTube Reference Linked</span>
          ) : null}
          <button
            type="button"
            className="ap-chip active"
            onClick={() => void copyFullScript()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <ClipboardCopy size={11} />
            {copiedId === '__ALL__' ? 'Full Script Copied!' : 'Copy Full Script'}
          </button>
        </div>

        <div style={{ fontSize: 12.5, color: '#e2e8f0', lineHeight: 1.48 }}>
          {docPlan.executiveSummary}
        </div>

        {docPlan.thumbnailIdeas.length > 0 ? (
          <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
            <strong style={{ color: '#facc15' }}>Thumbnail Ideas:</strong>{' '}
            {docPlan.thumbnailIdeas.join('  •  ')}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="ap-input"
            placeholder="Revise documentary outline or deepen a section..."
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
          />
          <button
            type="button"
            className="ap-btn"
            disabled={isPlanning || isBuilding || !feedback.trim()}
            onClick={() => {
              onRevisePlan(feedback.trim());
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
            flexWrap: 'wrap',
            gap: 10,
            background: '#0d111b',
            border: '1px solid #242b3d',
            borderRadius: 8,
            padding: '9px 10px',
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
            Auto-render each chapter MP4
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
              {renderedCount}/{docPlan.chapters.length} rendered
            </span>
            <button
              type="button"
              className="ap-btn ap-btn-primary"
              disabled={!allRendered || isStitching || isBuilding}
              onClick={onStitchAll}
            >
              <Film size={14} />
              {isStitching ? 'Stitching...' : 'Stitch Final Documentary MP4'}
            </button>
          </div>
        </div>

        {docPlan.stitchedOutputUrl ? (
          <a
            href={docPlan.stitchedOutputUrl}
            download="documentary-final.mp4"
            className="ap-btn ap-btn-green"
            style={{ textDecoration: 'none' }}
          >
            <Download size={15} />
            Download Complete Stitched Documentary MP4
          </a>
        ) : null}
      </div>

      <CastingCard suggestions={docPlan.castingSuggestions} onOpenVault={onOpenVault} />

      {/* Chapter Cards */}
      {docPlan.chapters.map((ch) => {
        const badge = CH_STATUS[ch.buildStatus] ?? CH_STATUS.script_ready;
        const isThisBuilding = isBuilding && activeChapterId === ch.id;

        return (
          <div
            key={ch.id}
            className="ap-card"
            style={{
              borderColor: isThisBuilding ? '#38bdf8' : '#283148',
            }}
          >
            <div className="ap-card-title">
              <span>
                Ch.{ch.index}: {ch.title}
              </span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span className="ap-badge" style={{ textTransform: 'uppercase' }}>
                  {ch.purpose}
                </span>
                <span className={badge.cls}>
                  {isThisBuilding
                    ? 'Building...'
                    : ch.voiceoverDurationSec
                      ? `${badge.label} · ${ch.voiceoverDurationSec}s`
                      : `${badge.label} · ~${ch.estimatedDurationSec}s`}
                </span>
              </div>
            </div>

            {ch.keyFactsFromPdf.length > 0 ? (
              <div
                style={{
                  background: 'rgba(168, 85, 247, 0.1)',
                  border: '1px solid rgba(168, 85, 247, 0.3)',
                  borderRadius: 7,
                  padding: '6px 9px',
                  fontSize: 11.5,
                  color: '#e9d5ff',
                }}
              >
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Sparkles size={11} /> PDF Evidence:
                </strong>{' '}
                {ch.keyFactsFromPdf.join('  •  ')}
              </div>
            ) : null}

            {/* Clean TTS Script */}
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
                  Chapter Script (Copy to AI Studio TTS)
                </span>
                <button
                  type="button"
                  className="ap-chip active"
                  onClick={() => void copyChapterScript(ch)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <ClipboardCopy size={11} />
                  {copiedId === ch.id ? 'Copied!' : `Copy Ch.${ch.index}`}
                </button>
              </div>
              <div
                className="ap-code"
                style={{
                  fontFamily: "'Noto Sans Bengali', sans-serif",
                  fontSize: 13,
                  lineHeight: 1.58,
                  color: '#f8fafc',
                  maxHeight: 200,
                }}
              >
                {ch.voiceoverScript}
              </div>
              {ch.ttsNotes ? (
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                  TTS Tip: {ch.ttsNotes}
                </div>
              ) : null}
            </div>

            <details>
              <summary style={{ cursor: 'pointer', fontSize: 12, color: '#38bdf8', fontWeight: 600 }}>
                Motion Graphics Scene Plan ({ch.scenesPlan.length} beats)
              </summary>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
                {ch.scenesPlan.map((b, idx) => (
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
                      {b.startSec}s – {b.endSec}s{' '}
                      {b.regions.length > 0 ? `· ${b.regions.join(', ')}` : ''}
                    </div>
                    <div style={{ color: '#cbd5e1' }}>{b.visualGoal}</div>
                  </div>
                ))}
              </div>
            </details>

            {/* Per-Chapter Voiceover Upload */}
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
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span
                  style={{
                    fontSize: 11.5,
                    color: '#cbd5e1',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <AudioLines size={13} color="#facc15" />
                  {ch.voiceoverFilename
                    ? `${ch.voiceoverFilename} (${ch.voiceoverDurationSec}s)`
                    : `Upload AI Studio Voiceover for Ch.${ch.index}`}
                </span>

                <input
                  ref={(el) => {
                    fileInputsRef.current[ch.id] = el;
                  }}
                  type="file"
                  accept="audio/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadChapterAudio(ch.id, f);
                  }}
                />
                <button
                  type="button"
                  className="ap-btn"
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={() => fileInputsRef.current[ch.id]?.click()}
                >
                  <Upload size={12} /> {ch.voiceoverUrl ? 'Replace Audio' : 'Upload Audio'}
                </button>
              </div>

              {ch.voiceoverUrl ? (
                <audio controls src={ch.voiceoverUrl} style={{ width: '100%', height: 32 }} />
              ) : null}
            </div>

            {/* Action Row */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="ap-btn ap-btn-green"
                disabled={isBuilding || isPlanning}
                onClick={() => onBuildChapter(ch.id)}
                style={{ flex: 1 }}
              >
                <Play size={13} />
                {isThisBuilding ? 'Building Chapter...' : `Build Ch.${ch.index} (Tool Calling)`}
              </button>

              {ch.linkedProjectId ? (
                <button
                  type="button"
                  className="ap-btn"
                  onClick={() => onLoadChapterInMonitor(ch)}
                >
                  <MonitorPlay size={13} /> Monitor
                </button>
              ) : null}

              {ch.outputUrl ? (
                <a
                  href={ch.outputUrl}
                  download={`${ch.id}.mp4`}
                  className="ap-btn ap-btn-primary"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={13} /> Ch.MP4
                </a>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};
