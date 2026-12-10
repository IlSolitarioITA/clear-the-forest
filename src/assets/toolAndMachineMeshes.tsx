import { useMemo } from 'react';
import * as THREE from 'three';

function useToolMachineMaterials() {
  return useMemo(
    () => ({
      woodHickory: new THREE.MeshStandardMaterial({
        color: '#8f6239',
        roughness: 0.89,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      woodDarkAsh: new THREE.MeshStandardMaterial({
        color: '#4e3522',
        roughness: 0.9,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      rubberGrip: new THREE.MeshStandardMaterial({
        color: '#20242c',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.16,
      }),
      brass: new THREE.MeshStandardMaterial({
        color: '#d4a648',
        roughness: 0.42,
        metalness: 0.68,
        envMapIntensity: 0.34,
      }),
      forgedIron: new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.52,
        metalness: 0.66,
        envMapIntensity: 0.3,
      }),
      darkSteel: new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.58,
        metalness: 0.56,
        envMapIntensity: 0.26,
      }),
      steel: new THREE.MeshStandardMaterial({
        color: '#8f9cab',
        roughness: 0.42,
        metalness: 0.76,
        envMapIntensity: 0.36,
      }),
      chrome: new THREE.MeshStandardMaterial({
        color: '#dbe2ea',
        roughness: 0.28,
        metalness: 0.86,
        envMapIntensity: 0.44,
      }),
      brightEdge: new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        roughness: 0.18,
        metalness: 0.92,
        envMapIntensity: 0.52,
      }),
      sawOrange: new THREE.MeshStandardMaterial({
        color: '#ea580c',
        roughness: 0.72,
        metalness: 0.08,
        envMapIntensity: 0.24,
      }),
      sawCrimson: new THREE.MeshStandardMaterial({
        color: '#b91c1c',
        roughness: 0.68,
        metalness: 0.14,
        envMapIntensity: 0.26,
      }),
      sawTurboGreen: new THREE.MeshStandardMaterial({
        color: '#059669',
        roughness: 0.58,
        metalness: 0.26,
        envMapIntensity: 0.3,
      }),
      turboEmissive: new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#10b981',
        emissiveIntensity: 0.95,
        roughness: 0.35,
        metalness: 0.1,
      }),
      harvesterYellow: new THREE.MeshStandardMaterial({
        color: '#eab308',
        roughness: 0.68,
        metalness: 0.16,
        envMapIntensity: 0.26,
      }),
      cabGlass: new THREE.MeshStandardMaterial({
        color: '#2c5c75',
        roughness: 0.16,
        metalness: 0.45,
        envMapIntensity: 0.65,
      }),
      workLight: new THREE.MeshStandardMaterial({
        color: '#fef9c3',
        emissive: '#fde047',
        emissiveIntensity: 1.1,
        roughness: 0.3,
        metalness: 0.0,
      }),
      beaconAmber: new THREE.MeshStandardMaterial({
        color: '#fb923c',
        emissive: '#f97316',
        emissiveIntensity: 0.9,
        roughness: 0.35,
        metalness: 0.0,
      }),
      droneBody: new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.62,
        metalness: 0.38,
        envMapIntensity: 0.28,
      }),
    }),
    []
  );
}

/**
 * Detailed Tier 1 (Woodsman Axe) & Tier 2 (Reinforced Heavy Axe).
 * Oriented upright along +Y, cutting blade facing +X.
 */
export function AxeModel({ tier }: { tier: 1 | 2 }) {
  const m = useToolMachineMaterials();
  const reinforced = tier === 2;

  return (
    <group>
      {/* Contoured Handle */}
      <mesh position={[0, 0, 0]} castShadow material={reinforced ? m.woodDarkAsh : m.woodHickory}>
        <cylinderGeometry args={[0.055, 0.072, 1.85, 10]} />
      </mesh>
      {/* Rubberized Grip Wrap */}
      <mesh position={[0, -0.68, 0]} material={m.rubberGrip}>
        <cylinderGeometry args={[0.078, 0.082, 0.46, 10]} />
      </mesh>
      {/* Pommel Cap */}
      <mesh position={[0, -0.92, 0]} material={m.forgedIron}>
        <cylinderGeometry args={[0.084, 0.072, 0.06, 10]} />
      </mesh>
      {reinforced && (
        <>
          <mesh position={[0, 0.44, 0]} material={m.brass}>
            <cylinderGeometry args={[0.076, 0.076, 0.14, 10]} />
          </mesh>
          <mesh position={[0, 0.24, 0]} material={m.brass}>
            <cylinderGeometry args={[0.073, 0.073, 0.06, 10]} />
          </mesh>
        </>
      )}
      {/* Forged Poll / Eye */}
      <mesh position={[-0.04, 0.72, 0]} castShadow material={m.forgedIron}>
        <boxGeometry args={[0.28, 0.28, 0.15]} />
      </mesh>
      {/* Steel Cheek */}
      <mesh position={[reinforced ? 0.25 : 0.21, 0.72, 0]} castShadow material={m.steel}>
        <boxGeometry args={[reinforced ? 0.42 : 0.34, reinforced ? 0.54 : 0.44, 0.072]} />
      </mesh>
      {/* Bright Beveled Cutting Edge */}
      <mesh position={[reinforced ? 0.48 : 0.4, 0.72, 0]} material={m.brightEdge}>
        <boxGeometry args={[0.07, reinforced ? 0.58 : 0.48, 0.03]} />
      </mesh>
    </group>
  );
}

/**
 * Distinct Tier 3 (Compact), Tier 4 (Forestry Pro), and Tier 5 (Turbo Industrial) Chainsaws.
 * Oriented with guide bar pointing toward +X.
 */
export function ChainsawModel({ tier }: { tier: 3 | 4 | 5 }) {
  const m = useToolMachineMaterials();

  if (tier === 3) {
    // TIER 3: Compact Chamfered Chainsaw (orange body, muffler, fuel cap, short bar, toothed chain)
    return (
      <group>
        {/* Compact chamfered main body */}
        <mesh position={[-0.3, 0, 0]} castShadow material={m.sawOrange}>
          <boxGeometry args={[0.68, 0.4, 0.38]} />
        </mesh>
        <mesh position={[-0.24, 0.22, 0]} material={m.sawOrange}>
          <boxGeometry args={[0.48, 0.1, 0.32]} />
        </mesh>
        {/* Starter cover & fuel cap */}
        <mesh position={[-0.32, 0, 0.2]} material={m.darkSteel}>
          <boxGeometry args={[0.38, 0.28, 0.04]} />
        </mesh>
        <mesh position={[-0.48, -0.1, 0.2]} rotation={[Math.PI / 2, 0, 0]} material={m.rubberGrip}>
          <cylinderGeometry args={[0.055, 0.055, 0.05, 10]} />
        </mesh>
        {/* Side Muffler */}
        <mesh position={[-0.08, -0.02, -0.22]} material={m.forgedIron}>
          <boxGeometry args={[0.24, 0.22, 0.08]} />
        </mesh>
        {/* Tubular wrap handlebar */}
        <mesh position={[-0.14, 0.32, 0]} material={m.rubberGrip}>
          <boxGeometry args={[0.06, 0.06, 0.48]} />
        </mesh>
        <mesh position={[-0.14, 0.18, 0.22]} material={m.rubberGrip}>
          <boxGeometry args={[0.06, 0.28, 0.06]} />
        </mesh>
        <mesh position={[-0.14, 0.18, -0.22]} material={m.rubberGrip}>
          <boxGeometry args={[0.06, 0.28, 0.06]} />
        </mesh>
        {/* Rear trigger grip */}
        <mesh position={[-0.78, -0.08, 0]} material={m.rubberGrip}>
          <boxGeometry args={[0.32, 0.09, 0.12]} />
        </mesh>
        <mesh position={[-0.92, 0.04, 0]} material={m.rubberGrip}>
          <boxGeometry args={[0.08, 0.28, 0.12]} />
        </mesh>
        {/* Short silver guide bar */}
        <mesh position={[0.48, -0.03, 0]} castShadow material={m.steel}>
          <boxGeometry args={[0.92, 0.18, 0.045]} />
        </mesh>
        {/* Serrated chain rim & visible teeth */}
        <mesh position={[0.48, -0.03, 0]} material={m.darkSteel}>
          <boxGeometry args={[0.96, 0.22, 0.03]} />
        </mesh>
        {[0.14, 0.3, 0.46, 0.62, 0.78].map((tx, i) => (
          <group key={i}>
            <mesh position={[tx, 0.095, 0]} material={m.brightEdge}>
              <boxGeometry args={[0.05, 0.04, 0.032]} />
            </mesh>
            <mesh position={[tx, -0.155, 0]} material={m.brightEdge}>
              <boxGeometry args={[0.05, 0.04, 0.032]} />
            </mesh>
          </group>
        ))}
        {/* Sprocket nose */}
        <mesh position={[0.94, -0.03, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.chrome}>
          <cylinderGeometry args={[0.095, 0.095, 0.055, 14]} />
        </mesh>
      </group>
    );
  }

  if (tier === 4) {
    // TIER 4: Forestry Pro Chainsaw (heavier crimson/charcoal body, air grille, bumper spikes, dual wrap handle, longer bar)
    return (
      <group>
        {/* Massive Pro Engine Housing */}
        <mesh position={[-0.36, 0.02, 0]} castShadow material={m.sawCrimson}>
          <boxGeometry args={[0.84, 0.48, 0.46]} />
        </mesh>
        <mesh position={[-0.3, 0.28, 0]} material={m.darkSteel}>
          <boxGeometry args={[0.58, 0.12, 0.38]} />
        </mesh>
        {/* Slotted engine air intake grille */}
        {[-0.56, -0.46, -0.36, -0.26].map((gx, i) => (
          <mesh key={i} position={[gx, 0.04, 0.24]} material={m.rubberGrip}>
            <boxGeometry args={[0.045, 0.28, 0.025]} />
          </mesh>
        ))}
        {/* Heavy side muffler */}
        <mesh position={[-0.08, 0, -0.26]} material={m.forgedIron}>
          <boxGeometry args={[0.32, 0.28, 0.1]} />
        </mesh>
        {/* Dual reinforced wrap handlebars */}
        <mesh position={[-0.14, 0.38, 0]} material={m.chrome}>
          <boxGeometry args={[0.07, 0.07, 0.56]} />
        </mesh>
        <mesh position={[-0.14, 0.2, 0.26]} material={m.chrome}>
          <boxGeometry args={[0.07, 0.34, 0.07]} />
        </mesh>
        <mesh position={[-0.14, 0.2, -0.26]} material={m.chrome}>
          <boxGeometry args={[0.07, 0.34, 0.07]} />
        </mesh>
        {/* Rear ergonomic pro handle + guard */}
        <mesh position={[-0.94, -0.1, 0]} material={m.rubberGrip}>
          <boxGeometry args={[0.38, 0.1, 0.14]} />
        </mesh>
        <mesh position={[-1.1, 0.06, 0]} material={m.rubberGrip}>
          <boxGeometry args={[0.09, 0.36, 0.14]} />
        </mesh>
        {/* Metallic Bumper Spikes (ramponi/denti arpione) at base of bar */}
        {[0.08, -0.02, -0.12].map((sy, i) => (
          <mesh key={i} position={[0.12, sy, 0.06]} rotation={[0, 0, -0.45]} material={m.brightEdge}>
            <boxGeometry args={[0.14, 0.04, 0.025]} />
          </mesh>
        ))}
        {/* Long Pro Guide Bar */}
        <mesh position={[0.68, -0.02, 0]} castShadow material={m.steel}>
          <boxGeometry args={[1.28, 0.22, 0.05]} />
        </mesh>
        <mesh position={[0.68, -0.02, 0]} material={m.darkSteel}>
          <boxGeometry args={[1.32, 0.27, 0.032]} />
        </mesh>
        {[0.2, 0.38, 0.56, 0.74, 0.92, 1.1].map((tx, i) => (
          <group key={i}>
            <mesh position={[tx, 0.125, 0]} material={m.brightEdge}>
              <boxGeometry args={[0.06, 0.045, 0.035]} />
            </mesh>
            <mesh position={[tx, -0.165, 0]} material={m.brightEdge}>
              <boxGeometry args={[0.06, 0.045, 0.035]} />
            </mesh>
          </group>
        ))}
        <mesh position={[1.32, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.chrome}>
          <cylinderGeometry args={[0.12, 0.12, 0.06, 16]} />
        </mesh>
      </group>
    );
  }

  // TIER 5: Turbo Industrial Chainsaw (twin-cylinder fins, chrome exhausts, calibrated emissive accents, twin-rail long blade)
  return (
    <group>
      {/* Twin-Cylinder Turbo Housing */}
      <mesh position={[-0.4, 0.02, 0]} castShadow material={m.sawTurboGreen}>
        <boxGeometry args={[0.94, 0.52, 0.52]} />
      </mesh>
      {/* Cooling Fins on top */}
      {[-0.62, -0.5, -0.38, -0.26, -0.14].map((fx, i) => (
        <mesh key={i} position={[fx, 0.32, 0]} material={m.forgedIron}>
          <boxGeometry args={[0.05, 0.12, 0.42]} />
        </mesh>
      ))}
      {/* Twin Chrome Exhaust Stacks */}
      <mesh position={[-0.18, 0.24, -0.31]} rotation={[0.45, 0, 0]} material={m.chrome}>
        <cylinderGeometry args={[0.045, 0.05, 0.32, 10]} />
      </mesh>
      <mesh position={[-0.36, 0.24, -0.31]} rotation={[0.45, 0, 0]} material={m.chrome}>
        <cylinderGeometry args={[0.045, 0.05, 0.32, 10]} />
      </mesh>
      {/* Calibrated Turbo Status Emissive Strip */}
      <mesh position={[-0.4, 0.14, 0.27]} material={m.turboEmissive}>
        <boxGeometry args={[0.56, 0.065, 0.025]} />
      </mesh>
      {/* Brass Turbo Valve Accent */}
      <mesh position={[-0.12, 0.16, 0.27]} material={m.brass}>
        <boxGeometry args={[0.14, 0.14, 0.04]} />
      </mesh>
      {/* Heavy Cage Handlebar */}
      <mesh position={[-0.12, 0.42, 0]} material={m.chrome}>
        <boxGeometry args={[0.08, 0.08, 0.62]} />
      </mesh>
      <mesh position={[-0.12, 0.22, 0.29]} material={m.chrome}>
        <boxGeometry args={[0.08, 0.38, 0.08]} />
      </mesh>
      <mesh position={[-0.12, 0.22, -0.29]} material={m.chrome}>
        <boxGeometry args={[0.08, 0.38, 0.08]} />
      </mesh>
      {/* Rear Heavy Grip */}
      <mesh position={[-1.04, -0.12, 0]} material={m.rubberGrip}>
        <boxGeometry args={[0.42, 0.11, 0.16]} />
      </mesh>
      <mesh position={[-1.22, 0.06, 0]} material={m.rubberGrip}>
        <boxGeometry args={[0.1, 0.4, 0.16]} />
      </mesh>
      {/* Twin-Rail Reinforced Extra-Long Guide Bar */}
      <mesh position={[0.84, 0.06, 0]} castShadow material={m.steel}>
        <boxGeometry args={[1.56, 0.11, 0.06]} />
      </mesh>
      <mesh position={[0.84, -0.1, 0]} castShadow material={m.steel}>
        <boxGeometry args={[1.56, 0.11, 0.06]} />
      </mesh>
      <mesh position={[0.84, -0.02, 0]} material={m.darkSteel}>
        <boxGeometry args={[1.62, 0.31, 0.036]} />
      </mesh>
      {/* Glowing power core slot between twin rails */}
      <mesh position={[0.72, -0.02, 0]} material={m.turboEmissive}>
        <boxGeometry args={[1.15, 0.035, 0.065]} />
      </mesh>
      {[0.2, 0.38, 0.56, 0.74, 0.92, 1.1, 1.28, 1.46].map((tx, i) => (
        <group key={i}>
          <mesh position={[tx, 0.15, 0]} material={m.brightEdge}>
            <boxGeometry args={[0.065, 0.05, 0.04]} />
          </mesh>
          <mesh position={[tx, -0.19, 0]} material={m.brightEdge}>
            <boxGeometry args={[0.065, 0.05, 0.04]} />
          </mesh>
        </group>
      ))}
      <mesh position={[1.64, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.chrome}>
        <cylinderGeometry args={[0.145, 0.145, 0.07, 16]} />
      </mesh>
    </group>
  );
}

interface HarvesterVisualProps {
  boomRef?: React.RefObject<THREE.Group | null>;
  headRef?: React.RefObject<THREE.Group | null>;
  sawDiscRef?: React.RefObject<THREE.Mesh | null>;
  scale?: number;
}

/**
 * Detailed Tracked Forestry Harvester X1 (shared by Showroom 3D Preview & Drivable World Machine).
 * Oriented facing +Z (front boom & cab face +Z, engine & cargo bunk toward -Z).
 */
export function HarvesterModel({ boomRef, headRef, sawDiscRef, scale = 1 }: HarvesterVisualProps) {
  const m = useToolMachineMaterials();

  return (
    <group scale={scale}>
      {/* Twin Heavy Caterpillar Tracks with Sprockets & Tension Rollers */}
      {[-1.18, 1.18].map((tx, i) => (
        <group key={i} position={[tx, 0.42, 0]}>
          {/* Main rubber/steel track belt */}
          <mesh castShadow receiveShadow material={m.darkSteel}>
            <boxGeometry args={[0.56, 0.76, 3.8]} />
          </mesh>
          {/* Upper track guard */}
          <mesh position={[0, 0.42, 0]} castShadow material={m.forgedIron}>
            <boxGeometry args={[0.62, 0.1, 3.5]} />
          </mesh>
          {/* Drive sprocket, tension idler & bogie wheels */}
          {[-1.55, -0.78, 0, 0.78, 1.55].map((wz, wi) => (
            <mesh
              key={wi}
              position={[0, -0.02, wz]}
              rotation={[0, 0, Math.PI / 2]}
              material={wi === 0 || wi === 4 ? m.harvesterYellow : m.steel}
            >
              <cylinderGeometry args={[wi === 0 || wi === 4 ? 0.37 : 0.28, wi === 0 || wi === 4 ? 0.37 : 0.28, 0.6, 12]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Lower Swivel Undercarriage & Turret Ring */}
      <mesh position={[0, 0.68, 0]} castShadow material={m.forgedIron}>
        <boxGeometry args={[1.9, 0.42, 3.1]} />
      </mesh>
      <mesh position={[0, 0.96, 0.1]} material={m.darkSteel}>
        <cylinderGeometry args={[0.92, 0.98, 0.22, 16]} />
      </mesh>

      {/* Upper Armored Yellow Chassis */}
      <mesh position={[0, 1.32, -0.15]} castShadow receiveShadow material={m.harvesterYellow}>
        <boxGeometry args={[2.35, 0.62, 3.85]} />
      </mesh>

      {/* Rear Engine Bay with Louvered Cooling Grilles & Exhaust Stack */}
      <group position={[0, 1.92, -1.35]}>
        <mesh castShadow material={m.forgedIron}>
          <boxGeometry args={[2.1, 0.72, 1.35]} />
        </mesh>
        {/* Louvered ventilation slats */}
        {[-0.22, 0, 0.22].map((ly, i) => (
          <mesh key={i} position={[0, ly, -0.69]} material={m.rubberGrip}>
            <boxGeometry args={[1.65, 0.08, 0.04]} />
          </mesh>
        ))}
        {/* Exhaust chimney */}
        <mesh position={[-0.78, 0.68, -0.2]} castShadow material={m.chrome}>
          <cylinderGeometry args={[0.09, 0.11, 0.95, 10]} />
        </mesh>
      </group>

      {/* Left-side Fuel Tank Filler Neck & Cap (matches HARVESTER_FUEL_PORT_LOCAL [-1.22, 1.38, -0.75]) */}
      <group position={[-1.22, 1.38, -0.75]}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow material={m.darkSteel}>
          <cylinderGeometry args={[0.13, 0.14, 0.16, 12]} />
        </mesh>
        <mesh position={[-0.08, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.sawOrange}>
          <cylinderGeometry args={[0.095, 0.095, 0.06, 12]} />
        </mesh>
      </group>

      {/* Rear Log Cargo Bunk Stakes (holds harvested logs) */}
      <group position={[0, 1.65, -0.35]}>
        {[-1.08, 1.08].map((sx, i) => (
          <group key={i}>
            <mesh position={[sx, 0.55, -0.25]} castShadow material={m.darkSteel}>
              <boxGeometry args={[0.12, 1.15, 0.12]} />
            </mesh>
            <mesh position={[sx, 0.55, 0.35]} castShadow material={m.darkSteel}>
              <boxGeometry args={[0.12, 1.15, 0.12]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Glazed Operator Cabin with Roll-Bar Cage, Roof Beacon & Twin Work Lights */}
      <group position={[0, 2.28, 0.72]}>
        {/* Cabin frame */}
        <mesh castShadow material={m.forgedIron}>
          <boxGeometry args={[1.68, 1.32, 1.62]} />
        </mesh>
        {/* Wrap-around tinted glass */}
        <mesh position={[0, 0.08, 0.12]} material={m.cabGlass}>
          <boxGeometry args={[1.56, 0.88, 1.48]} />
        </mesh>
        {/* Heavy yellow armored roof + roll-bar overhang */}
        <mesh position={[0, 0.72, 0.06]} castShadow material={m.harvesterYellow}>
          <boxGeometry args={[1.82, 0.16, 1.82]} />
        </mesh>
        {/* Flashing amber beacon */}
        <mesh position={[0, 0.9, -0.35]} material={m.beaconAmber}>
          <cylinderGeometry args={[0.12, 0.14, 0.22, 10]} />
        </mesh>
        {/* Twin LED forward work lights */}
        <mesh position={[-0.58, 0.62, 0.96]} material={m.workLight}>
          <boxGeometry args={[0.26, 0.14, 0.08]} />
        </mesh>
        <mesh position={[0.58, 0.62, 0.96]} material={m.workLight}>
          <boxGeometry args={[0.26, 0.14, 0.08]} />
        </mesh>
      </group>

      {/* Articulated Hydraulic Boom Arm + Felling Harvester Head */}
      <group ref={boomRef} position={[0, 1.72, 1.65]}>
        {/* Main lower boom */}
        <group rotation={[-0.42, 0, 0]}>
          <mesh position={[0, 0, 0.92]} castShadow material={m.harvesterYellow}>
            <boxGeometry args={[0.38, 0.34, 1.95]} />
          </mesh>
          {/* Hydraulic cylinder piston */}
          <mesh position={[0, 0.26, 0.72]} rotation={[0.12, 0, 0]} material={m.chrome}>
            <cylinderGeometry args={[0.075, 0.075, 1.25, 10]} />
          </mesh>

          {/* Upper stick arm */}
          <group position={[0, 0, 1.82]} rotation={[0.92, 0, 0]}>
            <mesh position={[0, 0, 0.72]} castShadow material={m.forgedIron}>
              <boxGeometry args={[0.28, 0.26, 1.55]} />
            </mesh>
            <mesh position={[0, 0.2, 0.55]} material={m.chrome}>
              <cylinderGeometry args={[0.06, 0.06, 0.95, 10]} />
            </mesh>

            {/* Harvester Felling Head (Clamping Grapples, Feed Rollers & Saw Blade) */}
            <group ref={headRef} position={[0, -0.18, 1.48]} rotation={[-0.5, 0, 0]}>
              <mesh castShadow material={m.sawOrange}>
                <boxGeometry args={[0.72, 0.96, 0.62]} />
              </mesh>
              {/* Twin clamping grapple arms */}
              <mesh position={[-0.44, 0.08, 0.32]} rotation={[0, 0.45, 0]} material={m.darkSteel}>
                <boxGeometry args={[0.16, 0.52, 0.58]} />
              </mesh>
              <mesh position={[0.44, 0.08, 0.32]} rotation={[0, -0.45, 0]} material={m.darkSteel}>
                <boxGeometry args={[0.16, 0.52, 0.58]} />
              </mesh>
              {/* Feed rollers */}
              <mesh position={[-0.24, -0.05, 0.34]} material={m.steel}>
                <cylinderGeometry args={[0.15, 0.15, 0.42, 10]} />
              </mesh>
              <mesh position={[0.24, -0.05, 0.34]} material={m.steel}>
                <cylinderGeometry args={[0.15, 0.15, 0.42, 10]} />
              </mesh>
              {/* Lower cutting saw disc */}
              <mesh ref={sawDiscRef} position={[0, -0.44, 0.36]} material={m.brightEdge}>
                <cylinderGeometry args={[0.48, 0.48, 0.06, 18]} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

/**
 * Autonomous Forestry Cutting Drone Model (used in Showroom & AutoLoggers).
 */
export function AutoDroneModel({ scale = 1 }: { scale?: number }) {
  const m = useToolMachineMaterials();

  return (
    <group scale={scale}>
      {/* Central Fuselage */}
      <mesh castShadow material={m.droneBody}>
        <boxGeometry args={[0.72, 0.32, 0.82]} />
      </mesh>
      <mesh position={[0, 0.18, 0]} material={m.harvesterYellow}>
        <boxGeometry args={[0.56, 0.1, 0.62]} />
      </mesh>
      {/* Front sensor eye */}
      <mesh position={[0, 0, 0.43]} material={m.turboEmissive}>
        <boxGeometry args={[0.32, 0.12, 0.04]} />
      </mesh>

      {/* 4 Diagonal Rotor Arms + Rotor Guards */}
      {[
        [-0.58, 0.58],
        [0.58, 0.58],
        [-0.58, -0.58],
        [0.58, -0.58],
      ].map(([ax, az], i) => (
        <group key={i}>
          <mesh
            position={[ax * 0.55, 0.04, az * 0.55]}
            rotation={[0, ax * az > 0 ? Math.PI / 4 : -Math.PI / 4, 0]}
            material={m.forgedIron}
          >
            <boxGeometry args={[0.1, 0.08, 0.92]} />
          </mesh>
          <mesh position={[ax, 0.12, az]} material={m.darkSteel}>
            <cylinderGeometry args={[0.32, 0.32, 0.06, 14]} />
          </mesh>
          <mesh position={[ax, 0.16, az]} material={m.chrome}>
            <cylinderGeometry args={[0.26, 0.26, 0.02, 12]} />
          </mesh>
        </group>
      ))}

      {/* Under-mounted Rotary Cutter & Log Grapple Claw */}
      <mesh position={[0, -0.26, 0]} material={m.forgedIron}>
        <cylinderGeometry args={[0.16, 0.12, 0.24, 10]} />
      </mesh>
      <mesh position={[0, -0.4, 0.18]} material={m.brightEdge}>
        <cylinderGeometry args={[0.24, 0.24, 0.04, 14]} />
      </mesh>
    </group>
  );
}

/**
 * Purchasable Forestry Timber Trucks (Tier 1 Light 4x4, Tier 2 Medium 6x6, Tier 3 Heavy Giant 8x8).
 * Oriented facing +Z (cab in front, timber flatbed in rear).
 */
export function TruckModel({ tier, scale = 1 }: { tier: 1 | 2 | 3; scale?: number }) {
  const m = useToolMachineMaterials();
  const cabMat = tier === 1 ? m.droneBody : tier === 2 ? m.harvesterYellow : m.sawCrimson;
  const bedLen = tier === 1 ? 2.7 : tier === 2 ? 3.4 : 4.2;
  const wheelZPositions =
    tier === 1
      ? [1.45, -1.35]
      : tier === 2
        ? [1.75, -0.85, -1.95]
        : [2.1, -0.55, -1.65, -2.75];
  const cabZ = tier === 1 ? 1.55 : tier === 2 ? 1.9 : 2.3;
  const bedZ = tier === 1 ? -0.75 : tier === 2 ? -0.95 : -1.2;

  return (
    <group scale={scale}>
      {/* Steel Chassis Frame */}
      <mesh position={[0, 0.62, 0.1]} castShadow receiveShadow material={m.darkSteel}>
        <boxGeometry args={[1.95, 0.34, bedLen + 2.3]} />
      </mesh>

      {/* Heavy Front Bull-Bar Bumper */}
      <mesh position={[0, 0.72, cabZ + 1.05]} castShadow material={m.forgedIron}>
        <boxGeometry args={[2.15, 0.36, 0.24]} />
      </mesh>
      {/* Headlights */}
      <mesh position={[-0.72, 0.88, cabZ + 0.96]} material={m.workLight}>
        <boxGeometry args={[0.32, 0.16, 0.08]} />
      </mesh>
      <mesh position={[0.72, 0.88, cabZ + 0.96]} material={m.workLight}>
        <boxGeometry args={[0.32, 0.16, 0.08]} />
      </mesh>

      {/* Truck Cab + Windshield + Hood */}
      <group position={[0, 1.48, cabZ]}>
        {/* Main Cab */}
        <mesh position={[0, 0.08, -0.15]} castShadow material={cabMat}>
          <boxGeometry args={[2.08, 1.38, 1.38]} />
        </mesh>
        {/* Engine Hood */}
        <mesh position={[0, -0.22, 0.72]} castShadow material={cabMat}>
          <boxGeometry args={[1.76, 0.76, 0.72]} />
        </mesh>
        {/* Radiator Grille */}
        <mesh position={[0, -0.22, 1.09]} material={m.chrome}>
          <boxGeometry args={[1.38, 0.54, 0.04]} />
        </mesh>
        {/* Windshield */}
        <mesh position={[0, 0.22, 0.56]} material={m.cabGlass}>
          <boxGeometry args={[1.82, 0.62, 0.06]} />
        </mesh>
        {/* Side Windows */}
        <mesh position={[0, 0.22, -0.1]} material={m.cabGlass}>
          <boxGeometry args={[2.12, 0.56, 0.85]} />
        </mesh>
        {/* Twin Chrome Exhaust Stacks on Tier 2 & 3 */}
        {tier >= 2 && (
          <>
            <mesh position={[-1.08, 0.45, -0.85]} castShadow material={m.chrome}>
              <cylinderGeometry args={[0.075, 0.085, 1.65, 10]} />
            </mesh>
            <mesh position={[1.08, 0.45, -0.85]} castShadow material={m.chrome}>
              <cylinderGeometry args={[0.075, 0.085, 1.65, 10]} />
            </mesh>
          </>
        )}
        {/* Roof Beacon & Work Lights on Tier 3 */}
        {tier === 3 && (
          <mesh position={[0, 0.86, 0.1]} material={m.beaconAmber}>
            <boxGeometry args={[1.1, 0.14, 0.2]} />
          </mesh>
        )}
      </group>

      {/* Rear Timber Flatbed & Steel Retaining Stakes */}
      <group position={[0, 0.92, bedZ]}>
        <mesh castShadow receiveShadow material={m.forgedIron}>
          <boxGeometry args={[2.22, 0.2, bedLen]} />
        </mesh>
        {/* Front Headache Rack */}
        <mesh position={[0, 0.75, bedLen * 0.48]} castShadow material={m.darkSteel}>
          <boxGeometry args={[2.16, 1.35, 0.14]} />
        </mesh>
        {/* Side Timber Stakes */}
        {[-bedLen * 0.38, 0, bedLen * 0.38].map((sz, i) => (
          <group key={i}>
            <mesh position={[-1.06, 0.72, sz]} castShadow material={m.harvesterYellow}>
              <boxGeometry args={[0.12, 1.38, 0.12]} />
            </mesh>
            <mesh position={[1.06, 0.72, sz]} castShadow material={m.harvesterYellow}>
              <boxGeometry args={[0.12, 1.38, 0.12]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Left-side Chassis Fuel Tank & Filler Cap (matches TRUCK_FUEL_PORT_LOCAL [-1.08, 0.92, 0.45]) */}
      <group position={[-1.02, 0.68, 0.45]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow material={m.forgedIron}>
          <cylinderGeometry args={[0.24, 0.24, 0.85, 12]} />
        </mesh>
        <mesh position={[-0.06, 0.24, 0]} castShadow material={m.darkSteel}>
          <cylinderGeometry args={[0.085, 0.1, 0.12, 10]} />
        </mesh>
        <mesh position={[-0.06, 0.31, 0]} material={m.sawOrange}>
          <cylinderGeometry args={[0.09, 0.09, 0.045, 10]} />
        </mesh>
      </group>

      {/* Heavy Off-Road Wheels */}
      {wheelZPositions.map((wz, wi) => (
        <group key={wi}>
          {[-1.12, 1.12].map((wx, si) => (
            <group key={si} position={[wx, 0.48, wz]}>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow material={m.rubberGrip}>
                <cylinderGeometry args={[0.48, 0.48, 0.38, 14]} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]} material={m.steel}>
                <cylinderGeometry args={[0.24, 0.24, 0.4, 10]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/**
 * Detailed Matte PBR Portable Fuel Jerrycan (Slot [2] in Hotbar, visible in 1st & 3rd person).
 * Centered at handle grip; angled pouring spout faces +Z.
 */
export function JerrycanModel({ scale = 1 }: { scale?: number }) {
  const m = useToolMachineMaterials();

  return (
    <group scale={scale}>
      {/* Main ribbed red-orange jerrycan body */}
      <mesh position={[0, -0.18, 0]} castShadow material={m.sawCrimson}>
        <boxGeometry args={[0.24, 0.44, 0.36]} />
      </mesh>
      {/* Side embossed X-reinforcement plates */}
      <mesh position={[0.125, -0.18, 0]} rotation={[Math.PI / 4, 0, 0]} material={m.sawOrange}>
        <boxGeometry args={[0.015, 0.28, 0.045]} />
      </mesh>
      <mesh position={[0.125, -0.18, 0]} rotation={[-Math.PI / 4, 0, 0]} material={m.sawOrange}>
        <boxGeometry args={[0.015, 0.28, 0.045]} />
      </mesh>
      <mesh position={[-0.125, -0.18, 0]} rotation={[Math.PI / 4, 0, 0]} material={m.sawOrange}>
        <boxGeometry args={[0.015, 0.28, 0.045]} />
      </mesh>
      <mesh position={[-0.125, -0.18, 0]} rotation={[-Math.PI / 4, 0, 0]} material={m.sawOrange}>
        <boxGeometry args={[0.015, 0.28, 0.045]} />
      </mesh>
      {/* Top carry handle (3-part bridge) */}
      <mesh position={[0, 0.08, -0.12]} castShadow material={m.sawCrimson}>
        <boxGeometry args={[0.09, 0.1, 0.05]} />
      </mesh>
      <mesh position={[0, 0.08, 0.04]} castShadow material={m.sawCrimson}>
        <boxGeometry args={[0.09, 0.1, 0.05]} />
      </mesh>
      <mesh position={[0, 0.12, -0.04]} castShadow material={m.rubberGrip}>
        <boxGeometry args={[0.095, 0.045, 0.22]} />
      </mesh>
      {/* Filler collar + yellow flexible pouring spout angled forward (+Z) */}
      <mesh position={[0, 0.06, 0.13]} rotation={[0.42, 0, 0]} material={m.rubberGrip}>
        <cylinderGeometry args={[0.042, 0.048, 0.08, 10]} />
      </mesh>
      <mesh position={[0, 0.14, 0.21]} rotation={[0.72, 0, 0]} castShadow material={m.harvesterYellow}>
        <cylinderGeometry args={[0.022, 0.036, 0.22, 10]} />
      </mesh>
      {/* Spout tip */}
      <mesh position={[0, 0.22, 0.29]} rotation={[0.92, 0, 0]} material={m.darkSteel}>
        <cylinderGeometry args={[0.018, 0.022, 0.06, 8]} />
      </mesh>
    </group>
  );
}

/**
 * Detailed Metallic Fuel Dispenser Nozzle (holstered on pump, held in 1st/3rd person, or inserted in tank).
 * Handle grip at origin; curved spout points along +Z; hose swivel connects at [0, -0.16, -0.12].
 */
export function FuelNozzleModel({ scale = 1 }: { scale?: number }) {
  const m = useToolMachineMaterials();

  return (
    <group scale={scale}>
      {/* Main nozzle valve body */}
      <mesh position={[0, 0.05, 0.02]} castShadow material={m.steel}>
        <boxGeometry args={[0.08, 0.12, 0.24]} />
      </mesh>
      {/* Red protective rubber scuff boot */}
      <mesh position={[0, 0.055, -0.01]} material={m.sawCrimson}>
        <boxGeometry args={[0.09, 0.13, 0.16]} />
      </mesh>
      {/* Ergonomic grip handle */}
      <mesh position={[0, -0.06, -0.07]} rotation={[0.32, 0, 0]} castShadow material={m.rubberGrip}>
        <boxGeometry args={[0.06, 0.17, 0.065]} />
      </mesh>
      {/* Trigger guard loop */}
      <mesh position={[0, -0.04, 0.06]} material={m.darkSteel}>
        <boxGeometry args={[0.035, 0.025, 0.16]} />
      </mesh>
      <mesh position={[0, 0.01, 0.12]} material={m.darkSteel}>
        <boxGeometry args={[0.035, 0.11, 0.025]} />
      </mesh>
      {/* Metallic trigger lever */}
      <mesh position={[0, -0.01, 0.02]} rotation={[-0.35, 0, 0]} material={m.chrome}>
        <boxGeometry args={[0.028, 0.09, 0.022]} />
      </mesh>
      {/* Curved aluminum dispensing spout (+Z) */}
      <mesh position={[0, 0.055, 0.22]} rotation={[Math.PI / 2, 0, 0]} castShadow material={m.chrome}>
        <cylinderGeometry args={[0.018, 0.024, 0.24, 10]} />
      </mesh>
      <mesh position={[0, 0.025, 0.36]} rotation={[Math.PI / 2 + 0.38, 0, 0]} castShadow material={m.chrome}>
        <cylinderGeometry args={[0.016, 0.018, 0.14, 10]} />
      </mesh>
      {/* Brass swivel fitting at base of handle where flexible hose attaches */}
      <mesh position={[0, -0.15, -0.11]} rotation={[0.32, 0, 0]} material={m.brass}>
        <cylinderGeometry args={[0.03, 0.032, 0.07, 10]} />
      </mesh>
    </group>
  );
}
