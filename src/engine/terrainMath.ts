import { CLEARING_RADIUS } from '../config/constants';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Returns 0 inside the central sawmill clearing, smoothly ramping to 1 outside.
 */
export function getClearingBlend(x: number, z: number): number {
  const r = Math.hypot(x, z);
  return smoothstep(CLEARING_RADIUS + 1.0, CLEARING_RADIUS + 20.0, r);
}

/**
 * Deterministic gentle rolling terrain heightmap for the 500x500m map.
 * Flat at y = 0 in the central clearing (r <= 21m), gently rising into
 * wooded hills toward the outer redwood perimeter.
 */
export function getTerrainHeight(x: number, z: number): number {
  const blend = getClearingBlend(x, z);
  if (blend <= 0.0001) return 0;

  const r = Math.hypot(x, z);

  // Macro rolling hills
  const h1 = Math.sin(x * 0.017 + 0.4) * Math.cos(z * 0.015 - 0.3) * 5.2;
  const h2 = Math.sin((x + z) * 0.011 + 1.1) * 3.1;
  // Mid-scale forest floor undulation
  const h3 = Math.cos(x * 0.043 - z * 0.037) * 1.15;
  const h4 = Math.sin(x * 0.085 + z * 0.072) * 0.35;

  // Subtle amphitheater rise toward the outer edges so distant redwoods tower naturally
  const rimRise = smoothstep(90, 260, r) * 7.5;

  const rawHeight = h1 + h2 + h3 + h4 + rimRise;
  return rawHeight * blend;
}

/**
 * Computes terrain height gradient (dh/dx, dh/dz) via central finite differences.
 * Downhill direction is (-dhdx, -dhdz).
 */
export function getTerrainGradient(
  x: number,
  z: number,
  out: { dhdx: number; dhdz: number; slope: number }
): void {
  const eps = 0.65;
  const dhdx = (getTerrainHeight(x + eps, z) - getTerrainHeight(x - eps, z)) / (2 * eps);
  const dhdz = (getTerrainHeight(x, z + eps) - getTerrainHeight(x, z - eps)) / (2 * eps);
  out.dhdx = dhdx;
  out.dhdz = dhdz;
  out.slope = Math.hypot(dhdx, dhdz);
}

export interface VehicleTerrainPose {
  y: number;
  pitch: number;
  roll: number;
  forwardSlope: number;
}

/**
 * Samples the 4 wheel/track contact corners of a vehicle (zero allocations) to compute
 * ground-hugging chassis height, pitch (X), roll (Z) in 'YXZ' Euler order, and forward slope.
 */
export function sampleVehicleTerrainPose(
  cx: number,
  cz: number,
  yaw: number,
  halfWidth: number,
  frontZ: number,
  rearZ: number,
  out: VehicleTerrainPose
): void {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Local (lx, lz) -> World (cx + lx*cosY + lz*sinY, cz - lx*sinY + lz*cosY)
  const hFL = getTerrainHeight(
    cx - halfWidth * cosY + frontZ * sinY,
    cz + halfWidth * sinY + frontZ * cosY
  );
  const hFR = getTerrainHeight(
    cx + halfWidth * cosY + frontZ * sinY,
    cz - halfWidth * sinY + frontZ * cosY
  );
  const hRL = getTerrainHeight(
    cx - halfWidth * cosY + rearZ * sinY,
    cz + halfWidth * sinY + rearZ * cosY
  );
  const hRR = getTerrainHeight(
    cx + halfWidth * cosY + rearZ * sinY,
    cz - halfWidth * sinY + rearZ * cosY
  );
  const hCenter = getTerrainHeight(cx, cz);

  const hFront = (hFL + hFR) * 0.5;
  const hRear = (hRL + hRR) * 0.5;
  const hLeft = (hFL + hRL) * 0.5;
  const hRight = (hFR + hRR) * 0.5;

  const wheelbase = Math.max(0.5, frontZ - rearZ);
  const trackWidth = Math.max(0.5, halfWidth * 2);

  // Positive forwardSlope = driving uphill; negative = driving downhill
  const forwardSlope = (hFront - hRear) / wheelbase;
  const rawPitch = -Math.atan2(hFront - hRear, wheelbase);
  const rawRoll = Math.atan2(hRight - hLeft, trackWidth);

  const pitch = Math.max(-0.48, Math.min(0.48, rawPitch));
  const roll = Math.max(-0.42, Math.min(0.42, rawRoll));

  const avg4 = (hFL + hFR + hRL + hRR) * 0.25;
  // Lift slightly on convex crests & steep transitions so neither bumper nor rear bed clips terrain
  const clearanceLift = Math.abs(pitch) * 0.16 + Math.abs(roll) * 0.08;
  out.y = Math.max(avg4, hCenter - 0.02) + clearanceLift;
  out.pitch = pitch;
  out.roll = roll;
  out.forwardSlope = forwardSlope;
}

