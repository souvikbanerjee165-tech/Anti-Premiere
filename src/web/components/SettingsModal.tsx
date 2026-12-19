import React, { useEffect, useState } from 'react';
import { KeyRound, RefreshCw, X } from 'lucide-react';
import { api, type SettingsState } from '../api';

interface SettingsModalProps {
  open: boolean;
  settings: SettingsState;
  models: string[];
  onClose: () => void;
  onSaved: (next: SettingsState, nextModels: string[]) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  models,
  onClose,
  onSaved,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [defaultModel, setDefaultModel] = useState(settings.defaultModel);
  const [watermark, setWatermark] = useState(settings.channelWatermark);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setDefaultModel(settings.defaultModel);
      setWatermark(settings.channelWatermark);
      setApiKeyInput('');
      setError('');
    }
  }, [open, settings]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const next = await api.saveSettings({
        geminiApiKey: apiKeyInput.trim() ? apiKeyInput.trim() : undefined,
        defaultModel,
        channelWatermark: watermark,
      });
      const modRes = await api.getModels();
      onSaved(next, modRes.models);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ap-modal-backdrop" onClick={onClose}>
      <form
        className="ap-modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSave}
      >
        <div className="ap-card-title" style={{ fontSize: 15 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={17} color="#facc15" />
            Anti-premiere Settings
          </span>
          <button type="button" className="ap-btn" onClick={onClose} style={{ padding: '4px 8px' }}>
            <X size={15} />
          </button>
        </div>

        <div>
          <label className="ap-label">Gemini API Key (Google AI Studio)</label>
          <input
            type="password"
            className="ap-input"
            placeholder={
              settings.hasApiKey
                ? `Saved (${settings.maskedKey}) — enter new key to replace`
                : 'AIzaSy...'
            }
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
          />
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
            Stored locally in <code>workspace/settings.json</code>. Gemini only builds scripts &amp;
            JSON timelines; all video rendering runs on your RTX 3060 + local CPU/RAM.
          </div>
        </div>

        <div>
          <label className="ap-label">Default Gemini Model</label>
          <div style={{ display: 'flex', gap: 6 }}>
            <select
              className="ap-select"
              value={defaultModel}
              onChange={(e) => setDefaultModel(e.target.value)}
            >
              {Array.from(new Set([defaultModel, ...models])).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="ap-btn"
              title="Refresh models"
              onClick={async () => {
                const res = await api.getModels();
                onSaved(settings, res.models);
              }}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        <div>
          <label className="ap-label">Default Channel Watermark</label>
          <input
            type="text"
            className="ap-input"
            value={watermark}
            placeholder="e.g. Bangla History Lab"
            onChange={(e) => setWatermark(e.target.value)}
          />
        </div>

        {error ? (
          <div style={{ color: '#f87171', fontSize: 12 }}>{error}</div>
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="ap-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ap-btn ap-btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};
