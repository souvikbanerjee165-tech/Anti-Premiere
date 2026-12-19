import React, { useMemo, useState } from 'react';
import { Player } from '@remotion/player';
import { Code2, Download, Film, MonitorPlay } from 'lucide-react';
import type { ProjectMeta, VideoBlueprint } from '../../shared/schema';
import { MainComposition } from '../../remotion/MainComposition';
import '../../remotion/fonts';

interface MonitorPanelProps {
  project: ProjectMeta;
  blueprint: VideoBlueprint;
  isRendering: boolean;
  onRenderMp4: () => void;
}

export const MonitorPanel: React.FC<MonitorPanelProps> = ({
  project,
  blueprint,
  isRendering,
  onRenderMp4,
}) => {
  const [tab, setTab] = useState<'player' | 'json'>('player');

  const isPortrait = blueprint.meta.aspectRatio !== '16:9';
  const width = isPortrait ? 1080 : 1920;
  const height = isPortrait ? 1920 : 1080;
  const fps = blueprint.meta.fps || 30;

  const durationInFrames = useMemo(() => {
    const maxEnd = blueprint.scenes.reduce(
      (acc, s) => Math.max(acc, s.endSec),
      blueprint.meta.durationSec,
    );
    return Math.max(30, Math.round(maxEnd * fps));
  }, [blueprint, fps]);

  return (
    <div className="ap-pane">
      <div className="ap-pane-header">
        <span>3. Live Monitor &amp; Export</span>
        <div className="ap-tabs" style={{ padding: 2 }}>
          <button
            type="button"
            className={`ap-tab ${tab === 'player' ? 'active' : ''}`}
            onClick={() => setTab('player')}
          >
            <MonitorPlay size={12} /> Monitor
          </button>
          <button
            type="button"
            className={`ap-tab ${tab === 'json' ? 'active' : ''}`}
            onClick={() => setTab('json')}
          >
            <Code2 size={12} /> Blueprint JSON
          </button>
        </div>
      </div>

      <div className="ap-pane-scroll">
        {tab === 'player' ? (
          <>
            <div
              style={{
                background: '#06080d',
                border: '1px solid #242b3d',
                borderRadius: 12,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'center',
                }}
              >
                <Player
                  component={MainComposition}
                  inputProps={{ blueprint }}
                  durationInFrames={durationInFrames}
                  fps={fps}
                  compositionWidth={width}
                  compositionHeight={height}
                  controls
                  style={{
                    width: isPortrait ? '275px' : '100%',
                    maxWidth: '100%',
                    aspectRatio: isPortrait ? '9 / 16' : '16 / 9',
                    borderRadius: 10,
                    overflow: 'hidden',
                    boxShadow: '0 14px 40px rgba(0,0,0,0.7)',
                  }}
                />
              </div>

              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 11.5,
                  color: '#94a3b8',
                }}
              >
                <span>
                  {width}×{height} @ {fps}fps
                </span>
                <span>
                  {blueprint.scenes.length} scenes · {(durationInFrames / fps).toFixed(1)}s
                </span>
              </div>
            </div>

            <div className="ap-card">
              <div className="ap-card-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Film size={15} color="#10b981" />
                  Export Local MP4
                </span>
                <span className="ap-badge">H.264 / 30fps</span>
              </div>

              <button
                type="button"
                className="ap-btn ap-btn-primary"
                disabled={isRendering}
                onClick={onRenderMp4}
                style={{ width: '100%' }}
              >
                <Film size={15} />
                {isRendering ? 'Rendering MP4 Locally...' : 'Render Final MP4'}
              </button>

              {project.outputUrl ? (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    paddingTop: 4,
                  }}
                >
                  <a
                    href={project.outputUrl}
                    download={`${project.id}.mp4`}
                    className="ap-btn ap-btn-green"
                    style={{ textDecoration: 'none', width: '100%' }}
                  >
                    <Download size={15} />
                    Download Rendered MP4
                  </a>
                  {project.outputPath ? (
                    <div style={{ fontSize: 11, color: '#94a3b8', wordBreak: 'break-all' }}>
                      Saved on disk: <code>{project.outputPath}</code>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <pre className="ap-code" style={{ flex: 1 }}>
            {JSON.stringify(blueprint, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
};
