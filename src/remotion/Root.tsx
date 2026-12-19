import React from 'react';
import { Composition } from 'remotion';
import { SAMPLE_BLUEPRINT } from '../shared/sampleBlueprint';
import type { VideoBlueprint } from '../shared/schema';
import { MainComposition, type MainCompositionProps } from './MainComposition';
import './fonts';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="AntiPremiereVideo"
      component={MainComposition as unknown as React.FC<Record<string, unknown>>}
      durationInFrames={Math.round(SAMPLE_BLUEPRINT.meta.durationSec * SAMPLE_BLUEPRINT.meta.fps)}
      fps={SAMPLE_BLUEPRINT.meta.fps}
      width={SAMPLE_BLUEPRINT.meta.aspectRatio === '9:16' ? 1080 : 1920}
      height={SAMPLE_BLUEPRINT.meta.aspectRatio === '9:16' ? 1920 : 1080}
      defaultProps={{ blueprint: SAMPLE_BLUEPRINT, assetBaseUrl: '' } satisfies MainCompositionProps}
      calculateMetadata={({ props }) => {
        const bp = (props as unknown as MainCompositionProps).blueprint ?? SAMPLE_BLUEPRINT;
        const fps = bp.meta.fps || 30;
        const isPortrait = bp.meta.aspectRatio !== '16:9';
        const maxSceneEnd = bp.scenes.reduce((acc, s) => Math.max(acc, s.endSec), bp.meta.durationSec);
        const durationSec = Math.max(3, maxSceneEnd);
        return {
          fps,
          durationInFrames: Math.max(1, Math.round(durationSec * fps)),
          width: isPortrait ? 1080 : 1920,
          height: isPortrait ? 1920 : 1080,
        };
      }}
    />
  );
};
