import {
  CABIN_X,
  CABIN_Z,
  FUEL_STATION_X,
  FUEL_STATION_Z,
  HALF_WORLD,
  SPECIES_CONFIG,
  TreeSpecies,
  TreeState,
} from '../config/constants';
import { type ForestData, querySolidTreesInRadius } from './forestData';
import { worldSim } from './worldSim';

export interface BoxCollider {
  id: string;
  /** Center X in world coordinates */
  cx: number;
  /** Center Z in world coordinates */
  cz: number;
  /** Half-width along local X */
  hx: number;
  /** Half-depth along local Z */
  hz: number;
  /** Y rotation in radians (0 for axis-aligned AABB) */
  rotY: number;
}

export interface CylinderCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
}

/**
 * Centralized static solid colliders aligned 1:1 with the 3D geometry in SawmillBase.tsx.
 *
 * - Sawmill shed interior is completely WALKABLE (only walls, pillars, conveyor & bin are solid).
 * - Drop-off pad interior is completely WALKABLE (only corner bollards & SCARICO LEGNA sign are solid).
 * - Rotated structures (Upgrade Kiosk, Timber Log Stack) use exact OBB rotation.
 */
export const STATIC_BOX_COLLIDERS: readonly BoxCollider[] = [
  // --- SEGHERIA CENTRALE (root at x=-4.5, z=-4.0) ---
  // Back plank wall: local (0, -3.25), size 9.6 x 0.3
  { id: 'sawmill-wall-back', cx: -4.5, cz: -7.25, hx: 4.85, hz: 0.22, rotY: 0 },
  // Left plank wall: local (-4.65, 0), size 0.3 x 6.4
  { id: 'sawmill-wall-left', cx: -9.15, cz: -4.0, hx: 0.22, hz: 3.25, rotY: 0 },
  // Partial right plank wall (leaves wide open intake entrance): local (+4.65, -1.75), size 0.3 x 2.9
  { id: 'sawmill-wall-right', cx: 0.15, cz: -5.75, hx: 0.22, hz: 1.5, rotY: 0 },

  // Front structural timber pillars (0.42 x 0.42) — player walks freely between them!
  { id: 'sawmill-pillar-fl', cx: -9.15, cz: -0.75, hx: 0.24, hz: 0.24, rotY: 0 },
  { id: 'sawmill-pillar-fm', cx: -4.5, cz: -0.75, hx: 0.24, hz: 0.24, rotY: 0 },
  { id: 'sawmill-pillar-fr', cx: 0.15, cz: -0.75, hx: 0.24, hz: 0.24, rotY: 0 },

  // Roller conveyor bench + reciprocating saw portal (world x: [-0.85, +3.95], z: [-3.48, -1.82])
  { id: 'sawmill-conveyor', cx: 1.55, cz: -2.65, hx: 2.45, hz: 0.86, rotY: 0 },
  // Collection bin / hopper at end of conveyor (world x: [-2.6, -1.1], z: [-3.42, -1.88])
  { id: 'sawmill-bin', cx: -1.85, cz: -2.65, hx: 0.78, hz: 0.78, rotY: 0 },

  // --- CARTELLO "SCARICO LEGNA" + SUPPORT POSTS (world x=5.2, z=1.55, width 3.4m) ---
  { id: 'dropoff-sign', cx: 5.2, cz: 1.55, hx: 1.65, hz: 0.22, rotY: 0 },

  // --- CATASTA DI TRONCHI (center x=-7.2, z=5.4, rotY=0.32, size 3.6 x 4.5) ---
  { id: 'log-stack', cx: -7.2, cz: 5.4, hx: 1.85, hz: 2.25, rotY: 0.32 },

  // --- CHIOSCO UPGRADE (center x=8.4, z=-5.2, rotY=-0.58, size 4.5 x 3.7) ---
  { id: 'upgrade-kiosk', cx: 8.4, cz: -5.2, hx: 2.28, hz: 1.88, rotY: -0.58 },
];

export const STATIC_CYLINDER_COLLIDERS: readonly CylinderCollider[] = [
  // 4 corner safety bollards of the Piazzola di Scarico Legna (pad center x=5.2, z=4.8)
  { id: 'bollard-nw', x: 1.75, z: 2.25, radius: 0.16 },
  { id: 'bollard-ne', x: 8.65, z: 2.25, radius: 0.16 },
  { id: 'bollard-sw', x: 1.75, z: 7.35, radius: 0.16 },
  { id: 'bollard-se', x: 8.65, z: 7.35, radius: 0.16 },
];

const _treeQueryBuf: number[] = [];

/**
 * Resolves circle (px, pz, playerRadius) against an oriented 2D box (OBB / AABB)
 * with smooth sliding along surfaces and corners.
 */
function resolveCircleBox(
  pos: { x: number; z: number },
  playerRadius: number,
  box: BoxCollider
): void {
  const dx = pos.x - box.cx;
  const dz = pos.z - box.cz;

  let localX: number;
  let localZ: number;
  let cosR = 1;
  let sinR = 0;

  if (box.rotY !== 0) {
    cosR = Math.cos(box.rotY);
    sinR = Math.sin(box.rotY);
    // Rotate world delta into box local frame (-rotY)
    localX = dx * cosR - dz * sinR;
    localZ = dx * sinR + dz * cosR;
  } else {
    localX = dx;
    localZ = dz;
  }

  // Closest point on box to circle center
  const clampedX = Math.max(-box.hx, Math.min(box.hx, localX));
  const clampedZ = Math.max(-box.hz, Math.min(box.hz, localZ));

  const diffX = localX - clampedX;
  const diffZ = localZ - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= playerRadius * playerRadius) return;

  let pushLocalX = 0;
  let pushLocalZ = 0;

  if (distSq > 0.000001) {
    // Circle center is outside box -> push smoothly along shortest normal
    const dist = Math.sqrt(distSq);
    const pen = playerRadius - dist;
    pushLocalX = (diffX / dist) * pen;
    pushLocalZ = (diffZ / dist) * pen;
  } else {
    // Circle center is inside box -> eject along nearest face
    const penX = box.hx - Math.abs(localX) + playerRadius;
    const penZ = box.hz - Math.abs(localZ) + playerRadius;
    if (penX < penZ) {
      pushLocalX = localX >= 0 ? penX : -penX;
    } else {
      pushLocalZ = localZ >= 0 ? penZ : -penZ;
    }
  }

  if (box.rotY !== 0) {
    // Rotate push vector back to world frame (+rotY)
    pos.x += pushLocalX * cosR + pushLocalZ * sinR;
    pos.z += -pushLocalX * sinR + pushLocalZ * cosR;
  } else {
    pos.x += pushLocalX;
    pos.z += pushLocalZ;
  }
}

function resolveCircleCylinder(
  pos: { x: number; z: number },
  playerRadius: number,
  cx: number,
  cz: number,
  cylRadius: number
): void {
  const minDist = playerRadius + cylRadius;
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist || distSq < 0.000001) return;

  const dist = Math.sqrt(distSq);
  const pen = minDist - dist;
  pos.x += (dx / dist) * pen;
  pos.z += (dz / dist) * pen;
}

/**
 * Resolves all solid collisions (structures, bollards, signs, standing trees & stumps)
 * over 2 solver passes for smooth wall-sliding with zero sticking or invisible walls.
 */
export function resolvePlayerCollisions(
  pos: { x: number; z: number },
  playerRadius: number,
  forest: ForestData
): void {
  const bound = HALF_WORLD - 4.0;

  // Query nearby standing trees & stumps once via Spatial Hash Grid
  const treeCount = querySolidTreesInRadius(forest, pos.x, pos.z, 3.8, _treeQueryBuf);

  for (let pass = 0; pass < 2; pass++) {
    // 1. Static structures (Sawmill walls/pillars/conveyor/bin, Drop-off sign, Log Stack, Upgrade Kiosk)
    for (let i = 0; i < STATIC_BOX_COLLIDERS.length; i++) {
      resolveCircleBox(pos, playerRadius, STATIC_BOX_COLLIDERS[i]);
    }

    // 2. Static cylindrical posts (bollards)
    for (let i = 0; i < STATIC_CYLINDER_COLLIDERS.length; i++) {
      const c = STATIC_CYLINDER_COLLIDERS[i];
      resolveCircleCylinder(pos, playerRadius, c.x, c.z, c.radius);
    }

    // 2b. Fuel Station collider: fenced construction site when no vehicle owned, compact pump island when operational
    const fuelStationOperational =
      worldSim.harvesterSpawned || worldSim.truckSpawned || worldSim.creativeFuelUnlocked;
    if (!fuelStationOperational) {
      resolveCircleBox(pos, playerRadius, {
        id: 'fuel-station-construction',
        cx: FUEL_STATION_X,
        cz: FUEL_STATION_Z,
        hx: 3.15,
        hz: 2.75,
        rotY: 0,
      });
    } else {
      resolveCircleBox(pos, playerRadius, {
        id: 'fuel-pump-island',
        cx: FUEL_STATION_X - 2.4,
        cz: FUEL_STATION_Z,
        hx: 0.78,
        hz: 1.45,
        rotY: 0,
      });
    }

    // Parked Forest Harvester solid OBB collider
    if (worldSim.harvesterSpawned) {
      resolveCircleBox(pos, playerRadius, {
        id: 'harvester-parked',
        cx: worldSim.harvesterPos.x,
        cz: worldSim.harvesterPos.z,
        hx: 1.55,
        hz: 2.25,
        rotY: worldSim.harvesterYaw,
      });
    }

    // 2c. Parked Forest Truck solid OBB collider
    if (worldSim.truckSpawned) {
      resolveCircleBox(pos, playerRadius, {
        id: 'truck-parked',
        cx: worldSim.truckPos.x,
        cz: worldSim.truckPos.z,
        hx: 1.4,
        hz: 2.85,
        rotY: worldSim.truckYaw,
      });
    }

    // 3. Standing trees & 3D stumps
    for (let i = 0; i < treeCount; i++) {
      const idx = _treeQueryBuf[i];
      const sp = forest.species[idx] as TreeSpecies;
      const trunkR = SPECIES_CONFIG[sp].trunkRadius * forest.scale[idx];
      resolveCircleCylinder(pos, playerRadius, forest.posX[idx], forest.posZ[idx], trunkR);
    }

    // 4. World perimeter clamp
    pos.x = Math.max(-bound, Math.min(bound, pos.x));
    pos.z = Math.max(-bound, Math.min(bound, pos.z));
  }
}

/**
 * Resolves solid collisions between a driven vehicle (Truck) and STANDING ALIVE trees ONLY.
 * Stumps (TreeState.Stump) and Cleared slots are deliberately ignored so vehicles drive smoothly
 * across deforested ground while being forced to cut paths through intact forest.
 */
export function resolveVehicleTreeCollisions(
  pos: { x: number; z: number },
  vehicleRadius: number,
  forest: ForestData
): void {
  const treeCount = querySolidTreesInRadius(forest, pos.x, pos.z, vehicleRadius + 2.8, _treeQueryBuf);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < treeCount; i++) {
      const idx = _treeQueryBuf[i];
      if (forest.state[idx] !== TreeState.Alive) continue;
      const sp = forest.species[idx] as TreeSpecies;
      const trunkR = SPECIES_CONFIG[sp].trunkRadius * forest.scale[idx] * 0.92;
      resolveCircleCylinder(pos, vehicleRadius, forest.posX[idx], forest.posZ[idx], trunkR);
    }
  }
}

const CABIN_BOX_COLLIDERS: readonly BoxCollider[] = [
  // Dividing interior wall between Living Room & Trophy Room (open archway z = -1.6..1.4)
  { id: 'cabin-div-n', cx: CABIN_X + 4.5, cz: CABIN_Z - 3.55, hx: 0.22, hz: 1.95, rotY: 0 },
  { id: 'cabin-div-s', cx: CABIN_X + 4.5, cz: CABIN_Z + 2.7, hx: 0.22, hz: 1.3, rotY: 0 },
  // South panoramic window walls beside the wide open terrace doorway (x = -1.6..1.6)
  { id: 'cabin-win-w', cx: CABIN_X - 4.55, cz: CABIN_Z + 4.0, hx: 2.95, hz: 0.24, rotY: 0 },
  { id: 'cabin-win-e', cx: CABIN_X + 6.05, cz: CABIN_Z + 4.0, hx: 4.45, hz: 0.24, rotY: 0 },
  // Living room solid furniture (Fireplace hearth, Sofa, Coffee Table, Bookshelf)
  { id: 'cabin-fireplace', cx: CABIN_X - 6.45, cz: CABIN_Z - 0.8, hx: 0.82, hz: 1.32, rotY: 0 },
  { id: 'cabin-sofa', cx: CABIN_X - 0.6, cz: CABIN_Z - 2.2, hx: 1.32, hz: 0.52, rotY: -0.35 },
  { id: 'cabin-table', cx: CABIN_X - 2.3, cz: CABIN_Z - 0.6, hx: 0.9, hz: 0.54, rotY: 0 },
  { id: 'cabin-shelf', cx: CABIN_X - 4.6, cz: CABIN_Z - 4.95, hx: 0.98, hz: 0.28, rotY: 0 },
  // Terrace wooden lounge bench & panoramic telescope pedestal
  { id: 'cabin-bench', cx: CABIN_X - 4.8, cz: CABIN_Z + 7.2, hx: 1.12, hz: 0.36, rotY: 0 },
  { id: 'cabin-telescope', cx: CABIN_X, cz: CABIN_Z + 8.35, hx: 0.35, hz: 0.35, rotY: 0 },
];

/**
 * Keeps the player safely inside the Mountain Cabin interior & Panoramic Viewing Terrace
 * (preventing falling off the summit cliff while leaving the archway & terrace doorway open).
 */
export function resolveCabinCollisions(
  pos: { x: number; z: number },
  playerRadius: number
): void {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < CABIN_BOX_COLLIDERS.length; i++) {
      resolveCircleBox(pos, playerRadius, CABIN_BOX_COLLIDERS[i]);
    }
    // Outer cabin walls (N/W/E) + Terrace safety railings (S/W/E)
    const minX = pos.z > CABIN_Z + 4.0 ? CABIN_X - 7.55 : CABIN_X - 6.95;
    const maxX = CABIN_X + 9.9;
    const minZ = CABIN_Z - 5.0;
    const maxZ = CABIN_Z + 8.55;
    pos.x = Math.max(minX, Math.min(maxX, pos.x));
    pos.z = Math.max(minZ, Math.min(maxZ, pos.z));
  }
}
