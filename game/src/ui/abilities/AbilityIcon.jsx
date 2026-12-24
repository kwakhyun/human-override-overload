import { useState } from 'react';
import { Crosshair } from '@phosphor-icons/react';
import { ABILITY_ICON_PATHS } from '../../game/assets/manifest.ts';
import { ABILITY_VISUALS } from './abilityVisuals.js';
import './ability-icons.css';

function AbilityIconImage({ src, Fallback }) {
  const [failed, setFailed] = useState(false);
  return src && !failed
    ? <img src={src} alt="" decoding="async" draggable="false" onError={() => setFailed(true)} />
    : <Fallback weight="duotone" />;
}

export function AbilityIcon({ abilityId, fallback = Crosshair, className = '' }) {
  const visual = ABILITY_VISUALS[abilityId];
  const src = ABILITY_ICON_PATHS[abilityId];
  return (
    <span
      className={`ability-art-icon${className ? ` ${className}` : ''}`}
      style={{ '--ability-icon-accent': visual?.accent || 'currentColor' }}
      data-ability-icon={abilityId}
      aria-hidden="true"
    >
      <AbilityIconImage key={src || abilityId} src={src} Fallback={visual?.fallback || fallback} />
    </span>
  );
}