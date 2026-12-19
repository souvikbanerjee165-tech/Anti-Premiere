import React, { useState } from 'react';
import { Check, ClipboardCopy, FolderOpen, Users } from 'lucide-react';
import type { CastingSuggestion } from '../../shared/schema';

interface CastingCardProps {
  suggestions?: CastingSuggestion[];
  onOpenVault: () => void;
}

export const CastingCard: React.FC<CastingCardProps> = ({ suggestions, onOpenVault }) => {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  if (!suggestions || suggestions.length === 0) return null;

  const copyPrompt = async (idx: number, promptText: string) => {
    await navigator.clipboard.writeText(promptText);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  return (
    <div className="ap-card" style={{ borderColor: '#2d3a54' }}>
      <div className="ap-card-title">
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Users size={14} color="#38bdf8" />
          Character &amp; Visual Casting ({suggestions.length})
        </span>
        <button
          type="button"
          className="ap-chip"
          onClick={onOpenVault}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
        >
          <FolderOpen size={11} />
          Open Characters Vault
        </button>
      </div>

      <div style={{ fontSize: 11.5, color: '#94a3b8', lineHeight: 1.4 }}>
        Anti-premiere never spends API quota generating images. Generate these neutral-angle
        characters yourself and upload to the Vault — expressions &amp; camera zooms are animated
        locally.
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {suggestions.map((item, idx) => {
          const matchedCount = item.matchedVaultIds?.length ?? 0;
          const isMatched = matchedCount > 0;

          return (
            <div
              key={`${item.roleTitle}-${idx}`}
              style={{
                background: '#0d111b',
                border: '1px solid #242b3d',
                borderRadius: 8,
                padding: '9px 11px',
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
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#f1f5f9' }}>
                  {item.roleTitle}
                  <span style={{ color: '#94a3b8', fontWeight: 500, fontSize: 11, marginLeft: 8 }}>
                    {item.gender} · {item.ageGroup}
                    {item.recommendedAngles?.length
                      ? ` · ${item.recommendedAngles.join(', ')}`
                      : ''}
                  </span>
                </div>
                <span className={isMatched ? 'ap-badge green' : 'ap-badge amber'}>
                  {isMatched ? `✓ In Vault (${matchedCount})` : '+ Generate & Upload'}
                </span>
              </div>

              <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>{item.whyNeeded}</div>

              {item.suggestedPrompt ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 8,
                    background: '#080b12',
                    border: '1px solid #1e2638',
                    borderRadius: 6,
                    padding: '6px 8px',
                  }}
                >
                  <span
                    style={{
                      fontSize: 11,
                      color: '#94a3b8',
                      fontFamily: 'var(--font-mono)',
                      lineHeight: 1.35,
                    }}
                  >
                    {item.suggestedPrompt}
                  </span>
                  <button
                    type="button"
                    className="ap-chip"
                    onClick={() => void copyPrompt(idx, item.suggestedPrompt)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      flexShrink: 0,
                    }}
                  >
                    {copiedIdx === idx ? <Check size={11} /> : <ClipboardCopy size={11} />}
                    {copiedIdx === idx ? 'Copied' : 'Prompt'}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
};
