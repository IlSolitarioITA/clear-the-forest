import { useEffect, useRef } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import {
  FUEL_STATION_X,
  FUEL_STATION_Z,
  HALF_WORLD,
  TreeSpecies,
  TreeState,
  WORLD_SIZE,
} from '../config/constants';
import { getForestData } from '../engine/forestData';
import { worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

const MAP_GRID = 50; // 50x50 cells (10m x 10m each) for instant forest-clearing visualization

export function Minimap() {
  const expanded = useGameStore((s) => s.minimapExpanded);
  const toggleExpanded = useGameStore((s) => s.toggleMinimapExpanded);
  const fuelStationUnlocked = useGameStore((s) => s.harvesterLevel > 0 || s.truckLevel > 0);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const pxSize = expanded ? 264 : 144;

  useEffect(() => {
    const forest = getForestData();
    const cellAlive = new Uint16Array(MAP_GRID * MAP_GRID);
    const cellTotal = new Uint16Array(MAP_GRID * MAP_GRID);
    const cellSpecies = new Uint8Array(MAP_GRID * MAP_GRID);

    // Precompute static cell totals & dominant species once
    for (let i = 0; i < forest.count; i++) {
      const gx = Math.max(0, Math.min(MAP_GRID - 1, Math.floor(((forest.posX[i] + HALF_WORLD) / WORLD_SIZE) * MAP_GRID)));
      const gz = Math.max(0, Math.min(MAP_GRID - 1, Math.floor(((forest.posZ[i] + HALF_WORLD) / WORLD_SIZE) * MAP_GRID)));
      const c = gz * MAP_GRID + gx;
      cellTotal[c]++;
      cellSpecies[c] = forest.species[i];
    }

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const cellW = w / MAP_GRID;
      const cellH = h / MAP_GRID;

      // 1. Background (cleared earth tone)
      ctx.fillStyle = '#5c4f3d';
      ctx.fillRect(0, 0, w, h);

      // 2. Count living trees per 10x10m cell directly from TypedArray
      cellAlive.fill(0);
      for (let i = 0; i < forest.count; i++) {
        if (forest.state[i] === TreeState.Alive) {
          const gx = Math.max(
            0,
            Math.min(MAP_GRID - 1, Math.floor(((forest.posX[i] + HALF_WORLD) / WORLD_SIZE) * MAP_GRID))
          );
          const gz = Math.max(
            0,
            Math.min(MAP_GRID - 1, Math.floor(((forest.posZ[i] + HALF_WORLD) / WORLD_SIZE) * MAP_GRID))
          );
          cellAlive[gz * MAP_GRID + gx]++;
        }
      }

      for (let gz = 0; gz < MAP_GRID; gz++) {
        for (let gx = 0; gx < MAP_GRID; gx++) {
          const c = gz * MAP_GRID + gx;
          const total = cellTotal[c];
          if (total === 0) continue;
          const alive = cellAlive[c];
          if (alive === 0) continue;

          const density = alive / total;
          const sp = cellSpecies[c] as TreeSpecies;
          if (sp === TreeSpecies.Pine) {
            ctx.fillStyle = `rgba(46, 110, 56, ${0.35 + density * 0.65})`;
          } else if (sp === TreeSpecies.Oak) {
            ctx.fillStyle = `rgba(82, 138, 48, ${0.35 + density * 0.65})`;
          } else {
            ctx.fillStyle = `rgba(28, 76, 42, ${0.4 + density * 0.6})`;
          }
          ctx.fillRect(gx * cellW, gz * cellH, cellW + 0.5, cellH + 0.5);
        }
      }

      const toMapX = (wx: number) => ((wx + HALF_WORLD) / WORLD_SIZE) * w;
      const toMapY = (wz: number) => ((wz + HALF_WORLD) / WORLD_SIZE) * h;

      // 3. Central Sawmill Base
      const sx = toMapX(-4.5);
      const sy = toMapY(-4.0);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7);

      // 4. Fuel Station
      const fx = toMapX(FUEL_STATION_X);
      const fy = toMapY(FUEL_STATION_Z);
      ctx.fillStyle = fuelStationUnlocked ? '#ef4444' : '#94a3b8';
      ctx.beginPath();
      ctx.arc(fx, fy, 3, 0, Math.PI * 2);
      ctx.fill();

      // 5. Harvester (if spawned)
      if (worldSim.harvesterSpawned) {
        const hx = toMapX(worldSim.harvesterPos.x);
        const hy = toMapY(worldSim.harvesterPos.z);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(hx - 3, hy - 3, 6, 6);
      }

      // 6. Forest Truck (if spawned)
      if (worldSim.truckSpawned) {
        const tx = toMapX(worldSim.truckPos.x);
        const ty = toMapY(worldSim.truckPos.z);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(tx - 3, ty - 3, 6, 6);
      }

      // 7. Autonomous Drones
      ctx.fillStyle = '#67e8f9';
      for (let i = 0; i < worldSim.dronePositions.length; i++) {
        const d = worldSim.dronePositions[i];
        if (!d.active) continue;
        ctx.beginPath();
        ctx.arc(toMapX(d.x), toMapY(d.z), 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Player / Active Vehicle Position & Facing Arrow
      const px = toMapX(worldSim.playerPos.x);
      const py = toMapY(worldSim.playerPos.z);
      const yaw = worldSim.playerYaw;
      const dirX = Math.sin(yaw);
      const dirY = Math.cos(yaw);

      // Look cone
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      const coneLen = expanded ? 18 : 12;
      const a1 = Math.atan2(dirY, dirX) - 0.45;
      const a2 = Math.atan2(dirY, dirX) + 0.45;
      ctx.lineTo(px + Math.cos(a1) * coneLen, py + Math.sin(a1) * coneLen);
      ctx.lineTo(px + Math.cos(a2) * coneLen, py + Math.sin(a2) * coneLen);
      ctx.closePath();
      ctx.fill();

      // Player dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, expanded ? 4 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Cardinal N label
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('N', w / 2, 10);
    };

    draw();
    const id = window.setInterval(draw, 120);
    return () => window.clearInterval(id);
  }, [expanded, fuelStationUnlocked]);

  return (
    <div className="pointer-events-auto relative overflow-hidden rounded-xl border border-white/20 bg-slate-950/85 shadow-2xl backdrop-blur-md">
      <canvas
        ref={canvasRef}
        width={pxSize}
        height={pxSize}
        onClick={toggleExpanded}
        className="block cursor-pointer"
        title="Clicca o premi M per espandere/ridurre la minimappa"
      />
      <button
        type="button"
        onClick={toggleExpanded}
        className="absolute top-1.5 right-1.5 cursor-pointer rounded bg-slate-950/75 p-1 text-slate-300 transition hover:bg-slate-800 hover:text-white"
        title="Espandi / Riduci Minimappa (M)"
      >
        {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
      </button>
      <div className="pointer-events-none absolute bottom-1 left-1.5 rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-300">
        MAPPA [M]
      </div>
    </div>
  );
}
