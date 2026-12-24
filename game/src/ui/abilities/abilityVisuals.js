import {
  AirplaneTilt, ArrowLineDown, Broadcast, Crosshair, Diamond, Gavel,
  GridFour, Heart, Infinity, Lightning, LineSegments, Prohibit, Scan,
  Scales, ShieldChevron, ShootingStar, Sparkle, Spiral, Sword, Target,
} from '@phosphor-icons/react';

const visual = (fallback, accent) => Object.freeze({ fallback, accent });

// Presentation follows the actual skill identity; input slots remain engine-owned.
export const ABILITY_VISUALS = Object.freeze({
  empPulse: visual(Broadcast, '#69e8ff'),
  aegisWard: visual(ShieldChevron, '#69e8ff'),
  stratosRun: visual(AirplaneTilt, '#69e8ff'),
  helixTempest: visual(Spiral, '#69e8ff'),
  spectralSwordArray: visual(Sword, '#a5c4ff'),
  phantomRend: visual(Lightning, '#a5c4ff'),
  imperialSwordDomain: visual(Sparkle, '#a5c4ff'),
  heavenfallExecution: visual(ArrowLineDown, '#a5c4ff'),
  prismRicochet: visual(Diamond, '#ff87d8'),
  ribbonVortex: visual(Infinity, '#ff87d8'),
  cometDuet: visual(ShootingStar, '#ff87d8'),
  heartbeatCarnival: visual(Heart, '#ff87d8'),
  vectorStep: visual(Crosshair, '#ffd27d'),
  zeroMark: visual(Target, '#ffd27d'),
  railBurst: visual(LineSegments, '#ffd27d'),
  deadline: visual(Scan, '#ffd27d'),
  censorGrid: visual(GridFour, '#ff7189'),
  nullAppeal: visual(Prohibit, '#ff7189'),
  redWarrant: visual(Scales, '#ff7189'),
  finalDecree: visual(Gavel, '#ff7189'),
  sonarBeacon: visual(Broadcast, '#55f5da'),
  rescueBuoy: visual(ShieldChevron, '#55f5da'),
  tidalTow: visual(Spiral, '#55f5da'),
  whaleSong: visual(Sparkle, '#55f5da'),
});
