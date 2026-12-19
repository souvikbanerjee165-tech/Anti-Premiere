import React, { useEffect, useRef, useState } from 'react';
import {
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { VaultAsset } from '../../shared/schema';
import { api } from '../api';

type CharacterGender = VaultAsset['gender'];
type CharacterAge = VaultAsset['ageGroup'];
type CharacterAngle = VaultAsset['angle'];

interface VaultModalProps {
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

type VaultTab = 'character' | 'photo' | 'texture';

const GENDERS: CharacterGender[] = ['male', 'female', 'neutral', 'unknown'];
const AGES: CharacterAge[] = ['child', 'young', 'middle_aged', 'elderly', 'unknown'];
const ANGLES: CharacterAngle[] = [
  'front',
  'left_3q',
  'right_3q',
  'side',
  'closeup',
  'full_body',
  'unknown',
];

export const VaultModal: React.FC<VaultModalProps> = ({ open, onClose, onChanged }) => {
  const [tab, setTab] = useState<VaultTab>('character');
  const [assets, setAssets] = useState<VaultAsset[]>([]);
  const [rootPath, setRootPath] = useState('H:\\Anti-Premiere-Assets');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [autoTagAllBusy, setAutoTagAllBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadVault = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.getVault();
      setAssets(res.assets);
      setRootPath(res.rootPath);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadVault();
    }
  }, [open]);

  if (!open) return null;

  const filteredAssets = assets.filter((a) => a.kind === tab);

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploading(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      for (const file of files) {
        await api.uploadVaultAsset(tab, file);
      }
      await loadVault();
      onChanged?.();
      setStatusMsg(`Uploaded ${files.length} ${tab} file(s).`);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleUpdate = async (
    id: string,
    patch: Partial<Pick<VaultAsset, 'label' | 'gender' | 'ageGroup' | 'angle' | 'role'>>,
  ) => {
    setBusyId(id);
    setErrorMsg('');
    try {
      const res = await api.updateVaultAsset(id, patch);
      setAssets((prev) => prev.map((a) => (a.id === id ? res.asset : a)));
      onChanged?.();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleCutout = async (id: string) => {
    setBusyId(id);
    setErrorMsg('');
    setStatusMsg('Running local background removal (CPU, zero API usage)...');
    try {
      const res = await api.createCutout(id);
      setAssets((prev) => prev.map((a) => (a.id === id ? res.asset : a)));
      onChanged?.();
      setStatusMsg('Transparent PNG cutout saved locally.');
    } catch (err) {
      setErrorMsg((err as Error).message);
      setStatusMsg('');
    } finally {
      setBusyId(null);
    }
  };

  const handleAutoTag = async (id: string) => {
    setBusyId(id);
    setErrorMsg('');
    setStatusMsg('Auto-tagging image attributes with Gemini...');
    try {
      const res = await api.autoTagAsset(id);
      setAssets((prev) => prev.map((a) => (a.id === id ? res.asset : a)));
      onChanged?.();
      setStatusMsg('Asset tagged.');
    } catch (err) {
      setErrorMsg((err as Error).message);
      setStatusMsg('');
    } finally {
      setBusyId(null);
    }
  };

  const handleAutoTagAll = async () => {
    setAutoTagAllBusy(true);
    setErrorMsg('');
    setStatusMsg('Scanning & auto-tagging unknown vault assets...');
    try {
      const res = await api.autoTagAllAssets();
      setAssets(res.assets);
      onChanged?.();
      setStatusMsg(`Auto-tagged ${res.taggedCount} asset(s).`);
    } catch (err) {
      setErrorMsg((err as Error).message);
      setStatusMsg('');
    } finally {
      setAutoTagAllBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setErrorMsg('');
    try {
      await api.deleteVaultAsset(id);
      setAssets((prev) => prev.filter((a) => a.id !== id));
      onChanged?.();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="ap-modal-backdrop" onClick={onClose}>
      <div
        className="ap-modal"
        style={{
          maxWidth: 940,
          maxHeight: '88vh',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 16 }}>
              <Users size={18} color="#facc15" />
              Characters &amp; Visual Vault
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
              Local folder: <code style={{ color: '#38bdf8' }}>{rootPath}</code> (drop PNG/JPG/WebP
              files directly or upload here)
            </div>
          </div>
          <button type="button" className="ap-btn" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        {/* Controls Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div className="ap-tabs">
            {(['character', 'photo', 'texture'] as VaultTab[]).map((k) => {
              const count = assets.filter((a) => a.kind === k).length;
              return (
                <button
                  key={k}
                  type="button"
                  className={`ap-tab ${tab === k ? 'active' : ''}`}
                  onClick={() => setTab(k)}
                >
                  {k === 'character'
                    ? `Characters (${count})`
                    : k === 'photo'
                      ? `Photos (${count})`
                      : `Textures (${count})`}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ap-btn" disabled={loading} onClick={() => void loadVault()}>
              <RefreshCw size={13} /> Sync Folder
            </button>
            <button
              type="button"
              className="ap-btn"
              disabled={autoTagAllBusy || assets.length === 0}
              onClick={() => void handleAutoTagAll()}
            >
              <Sparkles size={13} color="#facc15" />
              {autoTagAllBusy ? 'Tagging...' : 'Auto-Tag Unknown'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => void handleUploadFiles(e)}
            />
            <button
              type="button"
              className="ap-btn ap-btn-primary"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} />
              {uploading ? 'Uploading...' : `Upload ${tab}`}
            </button>
          </div>
        </div>

        {statusMsg ? (
          <div style={{ fontSize: 12, color: '#34d399', padding: '4px 8px', background: 'rgba(16,185,129,0.1)', borderRadius: 6 }}>
            {statusMsg}
          </div>
        ) : null}

        {errorMsg ? (
          <div style={{ fontSize: 12, color: '#fca5a5', padding: '4px 8px', background: 'rgba(239,68,68,0.12)', borderRadius: 6 }}>
            {errorMsg}
          </div>
        ) : null}

        {/* Grid */}
        <div
          style={{
            flex: 1,
            minHeight: 220,
            overflowY: 'auto',
            paddingRight: 4,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
            gap: 12,
          }}
        >
          {filteredAssets.length === 0 ? (
            <div
              className="ap-card"
              style={{
                gridColumn: '1 / -1',
                borderStyle: 'dashed',
                alignItems: 'center',
                textAlign: 'center',
                padding: 28,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 600 }}>No {tab}s in Vault yet</div>
              <div style={{ fontSize: 12, color: '#94a3b8', maxWidth: 460 }}>
                Upload transparent 3D characters, neutral human angles, historical photos, or custom
                paper textures above — or drop them directly into{' '}
                <code>{rootPath}\{tab}s</code> and click Sync Folder.
              </div>
            </div>
          ) : (
            filteredAssets.map((asset) => {
              const isBusy = busyId === asset.id;
              const previewSrc = asset.cutoutUrl || asset.url;

              return (
                <div key={asset.id} className="ap-card" style={{ gap: 8 }}>
                  <div
                    style={{
                      position: 'relative',
                      height: 156,
                      borderRadius: 8,
                      overflow: 'hidden',
                      border: '1px solid #242b3d',
                      backgroundImage:
                        'linear-gradient(45deg, #121724 25%, transparent 25%), linear-gradient(-45deg, #121724 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #121724 75%), linear-gradient(-45deg, transparent 75%, #121724 75%)',
                      backgroundSize: '18px 18px',
                      backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
                      backgroundColor: '#0b0e17',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <img
                      src={previewSrc}
                      alt={asset.label}
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                    />
                    {asset.cutoutUrl ? (
                      <span
                        className="ap-badge green"
                        style={{ position: 'absolute', top: 6, left: 6, fontSize: 10 }}
                      >
                        Cutout Ready
                      </span>
                    ) : null}
                  </div>

                  <input
                    className="ap-input"
                    defaultValue={asset.label}
                    disabled={isBusy}
                    placeholder="Label"
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val && val !== asset.label) {
                        void handleUpdate(asset.id, { label: val });
                      }
                    }}
                  />

                  {asset.kind === 'character' ? (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 5 }}>
                        <select
                          className="ap-select"
                          style={{ fontSize: 11, padding: '4px 6px' }}
                          value={asset.gender}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleUpdate(asset.id, {
                              gender: e.target.value as CharacterGender,
                            })
                          }
                        >
                          {GENDERS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                        <select
                          className="ap-select"
                          style={{ fontSize: 11, padding: '4px 6px' }}
                          value={asset.ageGroup}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleUpdate(asset.id, {
                              ageGroup: e.target.value as CharacterAge,
                            })
                          }
                        >
                          {AGES.map((ag) => (
                            <option key={ag} value={ag}>
                              {ag}
                            </option>
                          ))}
                        </select>
                        <select
                          className="ap-select"
                          style={{ fontSize: 11, padding: '4px 6px' }}
                          value={asset.angle}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleUpdate(asset.id, {
                              angle: e.target.value as CharacterAngle,
                            })
                          }
                        >
                          {ANGLES.map((an) => (
                            <option key={an} value={an}>
                              {an}
                            </option>
                          ))}
                        </select>
                      </div>

                      <input
                        className="ap-input"
                        style={{ fontSize: 11.5 }}
                        defaultValue={asset.role}
                        disabled={isBusy}
                        placeholder="Role (e.g. narrator, historian, politician)"
                        onBlur={(e) => {
                          const val = e.target.value.trim();
                          if (val !== asset.role) {
                            void handleUpdate(asset.id, { role: val });
                          }
                        }}
                      />
                    </>
                  ) : null}

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                    {asset.kind !== 'texture' ? (
                      <button
                        type="button"
                        className="ap-chip"
                        disabled={isBusy}
                        onClick={() => void handleCutout(asset.id)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <Scissors size={11} />
                        {isBusy ? 'Working...' : 'Remove BG'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="ap-chip"
                      disabled={isBusy}
                      onClick={() => void handleAutoTag(asset.id)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <Sparkles size={11} />
                      Auto-Tag
                    </button>
                    <button
                      type="button"
                      className="ap-chip"
                      disabled={isBusy}
                      onClick={() => void handleDelete(asset.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        color: '#fca5a5',
                        borderColor: 'rgba(239,68,68,0.35)',
                        marginLeft: 'auto',
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
