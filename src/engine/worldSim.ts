import * as THREE from 'three';
import { FUEL_STATION_X, FUEL_STATION_Z, TreeSpecies } from '../config/constants';

export const MAX_FALLING_TREES = 32;
export const MAX_GROUND_LOGS = 256;
export const MAX_LEAF_PARTICLES = 240;
export const MAX_WOOD_CHIPS = 160;
export const MAX_FLYING_LOGS = 32;
export const MAX_HOSE_LENGTH = 9.4;

export const TRUCK_FUEL_PORT_LOCAL = new THREE.Vector3(-1.08, 0.92, 0.45);
export const HARVESTER_FUEL_PORT_LOCAL = new THREE.Vector3(-1.22, 1.38, -0.75);
export const HOSE_ANCHOR_POS = new THREE.Vector3(
  FUEL_STATION_X - 2.4 + 0.42,
  1.66,
  FUEL_STATION_Z + 0.38
);
export const HOSE_HOLSTER_POS = new THREE.Vector3(
  FUEL_STATION_X - 2.4 + 0.46,
  1.22,
  FUEL_STATION_Z + 0.38
);

export interface FallingTreeSlot {
  active: boolean;
  treeIdx: number;
  species: TreeSpecies;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  colorTint: number;
  fallDirX: number;
  fallDirZ: number;
  fallYaw: number;
  fallAngle: number;
  fallVel: number;
  bounces: number;
  groundTimer: number;
  rollAngle: number;
  rollVel: number;
  logsSpawned: boolean;
}

export interface GroundLogSlot {
  active: boolean;
  species: TreeSpecies;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  rollAngle: number;
  age: number;
}

export interface LeafParticleSlot {
  active: boolean;
  species: TreeSpecies;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  life: number;
  maxLife: number;
}

export interface WoodChipSlot {
  active: boolean;
  species: TreeSpecies;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  life: number;
  maxLife: number;
  grounded: boolean;
}

export interface FlyingLogSlot {
  active: boolean;
  phase: 'arc' | 'conveyor';
  species: TreeSpecies;
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  progress: number;
  rotY: number;
}

/**
 * Pure mutable simulation state read/written inside useFrame loops.
 * Never stored in React state to guarantee 60-144 FPS with zero GC spikes.
 */
export const worldSim = {
  // Player live spatial state (shared with SceneLighting, FallingAndLogs, SawmillBase)
  playerPos: new THREE.Vector3(0, 0, 12),
  playerYaw: Math.PI, // facing sawmill at start
  playerSpeed: 0,
  inDropoffZone: false,

  // Drivable Forest Harvester spatial state (shared with collisionSystem & SceneLighting)
  harvesterPos: new THREE.Vector3(-11.5, 0, 11.5),
  harvesterYaw: 0.45,
  harvesterSpawned: false,

  // Drivable Forest Truck spatial state
  truckPos: new THREE.Vector3(12.8, 0, 9.5),
  truckYaw: -0.6,
  truckSpawned: false,
  creativeFuelUnlocked: false,

  // Live drone positions for Minimap rendering (zero React state)
  dronePositions: Array.from({ length: 6 }, () => ({ active: false, x: 0, z: 0 })),

  // Manual fuel nozzle & jerrycan pouring live spatial state (mutated in useFrame)
  nozzleWorldPos: HOSE_HOLSTER_POS.clone(),
  nozzleHandPos: HOSE_HOLSTER_POS.clone(),
  pouringJerrycan: false,
  pourOriginPos: new THREE.Vector3(),
  pourTargetPos: new THREE.Vector3(),

  // Trees whose chunk InstancedMesh needs immediate update (felled -> stump, or stump -> cleared)
  felledQueue: [] as number[],
  clearedQueue: [] as number[],

  // Active hit-shake animations: treeIdx -> remaining seconds
  shakingTrees: new Map<number, number>(),

  // Fixed object pools
  fallingTrees: Array.from({ length: MAX_FALLING_TREES }, (): FallingTreeSlot => ({
    active: false,
    treeIdx: -1,
    species: TreeSpecies.Pine,
    x: 0,
    y: 0,
    z: 0,
    scale: 1,
    rotY: 0,
    colorTint: 0.5,
    fallDirX: 0,
    fallDirZ: 1,
    fallYaw: 0,
    fallAngle: 0,
    fallVel: 0,
    bounces: 0,
    groundTimer: 0,
    rollAngle: 0,
    rollVel: 0,
    logsSpawned: false,
  })),

  groundLogs: Array.from({ length: MAX_GROUND_LOGS }, (): GroundLogSlot => ({
    active: false,
    species: TreeSpecies.Pine,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rotY: 0,
    rollAngle: 0,
    age: 0,
  })),

  leafParticles: Array.from({ length: MAX_LEAF_PARTICLES }, (): LeafParticleSlot => ({
    active: false,
    species: TreeSpecies.Pine,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    scale: 0.25,
    life: 0,
    maxLife: 1,
  })),

  woodChips: Array.from({ length: MAX_WOOD_CHIPS }, (): WoodChipSlot => ({
    active: false,
    species: TreeSpecies.Pine,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    scale: 0.12,
    life: 0,
    maxLife: 4.0,
    grounded: false,
  })),

  flyingLogs: Array.from({ length: MAX_FLYING_LOGS }, (): FlyingLogSlot => ({
    active: false,
    phase: 'arc',
    species: TreeSpecies.Pine,
    startX: 0,
    startY: 0,
    startZ: 0,
    endX: 0,
    endY: 0,
    endZ: 0,
    progress: 0,
    rotY: 0,
  })),
};

export function spawnFallingTree(
  treeIdx: number,
  species: TreeSpecies,
  x: number,
  y: number,
  z: number,
  scale: number,
  rotY: number,
  colorTint: number,
  fallDirX: number,
  fallDirZ: number
): void {
  const len = Math.hypot(fallDirX, fallDirZ) || 1;
  // Fall coherently away from the cut side with a small natural organic yaw variation (±0.14 rad)
  const baseYaw = Math.atan2(fallDirX / len, fallDirZ / len);
  const jitteredYaw = baseYaw + (Math.random() - 0.5) * 0.28;
  const nx = Math.sin(jitteredYaw);
  const nz = Math.cos(jitteredYaw);

  for (let i = 0; i < MAX_FALLING_TREES; i++) {
    const slot = worldSim.fallingTrees[i];
    if (!slot.active) {
      slot.active = true;
      slot.treeIdx = treeIdx;
      slot.species = species;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.scale = scale;
      slot.rotY = rotY;
      slot.colorTint = colorTint;
      slot.fallDirX = nx;
      slot.fallDirZ = nz;
      slot.fallYaw = jitteredYaw;
      slot.fallAngle = 0.04;
      slot.fallVel = 0.35;
      slot.bounces = 0;
      slot.groundTimer = 0;
      slot.rollAngle = 0;
      slot.rollVel = (Math.random() - 0.5) * 1.6;
      slot.logsSpawned = false;
      return;
    }
  }
}

export function spawnGroundLog(
  species: TreeSpecies,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  rotY: number
): void {
  let targetSlot: GroundLogSlot | null = null;
  let oldestAge = -1;

  for (let i = 0; i < MAX_GROUND_LOGS; i++) {
    const slot = worldSim.groundLogs[i];
    if (!slot.active) {
      targetSlot = slot;
      break;
    }
    if (slot.age > oldestAge) {
      oldestAge = slot.age;
      targetSlot = slot;
    }
  }

  if (!targetSlot) return;
  targetSlot.active = true;
  targetSlot.species = species;
  targetSlot.x = x;
  targetSlot.y = y;
  targetSlot.z = z;
  targetSlot.vx = vx;
  targetSlot.vy = vy;
  targetSlot.vz = vz;
  targetSlot.rotY = rotY;
  targetSlot.rollAngle = Math.random() * Math.PI * 2;
  targetSlot.age = 0;
}

export function spawnLeafBurst(
  species: TreeSpecies,
  x: number,
  y: number,
  z: number,
  count: number,
  spread: number
): void {
  let spawned = 0;
  for (let i = 0; i < MAX_LEAF_PARTICLES && spawned < count; i++) {
    const p = worldSim.leafParticles[i];
    if (!p.active) {
      p.active = true;
      p.species = species;
      p.x = x + (Math.random() - 0.5) * spread;
      p.y = y + Math.random() * spread * 0.6;
      p.z = z + (Math.random() - 0.5) * spread;
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 3.8;
      p.vx = Math.cos(angle) * spd;
      p.vy = 1.5 + Math.random() * 3.5;
      p.vz = Math.sin(angle) * spd;
      p.rotX = Math.random() * Math.PI * 2;
      p.rotY = Math.random() * Math.PI * 2;
      p.rotZ = Math.random() * Math.PI * 2;
      p.scale = 0.22 + Math.random() * 0.26;
      p.life = 0;
      p.maxLife = 0.85 + Math.random() * 0.75;
      spawned++;
    }
  }
}

export function spawnWoodChips(
  species: TreeSpecies,
  x: number,
  y: number,
  z: number,
  sprayDirX: number,
  sprayDirZ: number,
  count: number
): void {
  const len = Math.hypot(sprayDirX, sprayDirZ) || 1;
  const nx = sprayDirX / len;
  const nz = sprayDirZ / len;
  let spawned = 0;

  for (let i = 0; i < MAX_WOOD_CHIPS && spawned < count; i++) {
    const p = worldSim.woodChips[i];
    if (!p.active) {
      p.active = true;
      p.species = species;
      p.x = x + (Math.random() - 0.5) * 0.35;
      p.y = y + (Math.random() - 0.5) * 0.25;
      p.z = z + (Math.random() - 0.5) * 0.35;
      const spreadAngle = Math.atan2(nx, nz) + (Math.random() - 0.5) * 1.9;
      const spd = 1.6 + Math.random() * 3.4;
      p.vx = Math.sin(spreadAngle) * spd;
      p.vy = 1.6 + Math.random() * 2.8;
      p.vz = Math.cos(spreadAngle) * spd;
      p.rotX = Math.random() * Math.PI * 2;
      p.rotY = Math.random() * Math.PI * 2;
      p.rotZ = Math.random() * Math.PI * 2;
      p.scale = 0.75 + Math.random() * 0.75;
      p.life = 0;
      p.maxLife = 3.2 + Math.random() * 1.8;
      p.grounded = false;
      spawned++;
    }
  }
}

export function spawnFlyingLog(
  species: TreeSpecies,
  startX: number,
  startY: number,
  startZ: number,
  endX: number,
  endY: number,
  endZ: number,
  rotY: number
): void {
  for (let i = 0; i < MAX_FLYING_LOGS; i++) {
    const slot = worldSim.flyingLogs[i];
    if (!slot.active) {
      slot.active = true;
      slot.phase = 'arc';
      slot.species = species;
      slot.startX = startX;
      slot.startY = startY;
      slot.startZ = startZ;
      slot.endX = endX;
      slot.endY = endY;
      slot.endZ = endZ;
      slot.progress = 0;
      slot.rotY = rotY;
      return;
    }
  }
}

export function getTruckFuelPortWorld(out: THREE.Vector3): THREE.Vector3 {
  const sinY = Math.sin(worldSim.truckYaw);
  const cosY = Math.cos(worldSim.truckYaw);
  const lx = TRUCK_FUEL_PORT_LOCAL.x;
  const ly = TRUCK_FUEL_PORT_LOCAL.y;
  const lz = TRUCK_FUEL_PORT_LOCAL.z;
  out.set(
    worldSim.truckPos.x + lx * cosY + lz * sinY,
    worldSim.truckPos.y + ly,
    worldSim.truckPos.z - lx * sinY + lz * cosY
  );
  return out;
}

export function getHarvesterFuelPortWorld(out: THREE.Vector3): THREE.Vector3 {
  const sinY = Math.sin(worldSim.harvesterYaw);
  const cosY = Math.cos(worldSim.harvesterYaw);
  const lx = HARVESTER_FUEL_PORT_LOCAL.x;
  const ly = HARVESTER_FUEL_PORT_LOCAL.y;
  const lz = HARVESTER_FUEL_PORT_LOCAL.z;
  out.set(
    worldSim.harvesterPos.x + lx * cosY + lz * sinY,
    worldSim.harvesterPos.y + ly,
    worldSim.harvesterPos.z - lx * sinY + lz * cosY
  );
  return out;
}
