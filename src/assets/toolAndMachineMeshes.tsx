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
  trackWheelRefs?: React.MutableRefObject<Array<THREE.Group | null>>;
  scale?: number;
}

/**
 * Detailed Tracked Forestry Harvester X1 (shared by Showroom 3D Preview & Drivable World Machine).
 * Oriented facing +Z (front boom & cab face +Z, engine & cargo bunk toward -Z).
 */
export function HarvesterModel({
  boomRef,
  headRef,
  sawDiscRef,
  trackWheelRefs,
  scale = 1,
}: HarvesterVisualProps) {
  const m = useToolMachineMaterials();

  return (
    <group scale={scale}>
      {/* Twin Heavy Caterpillar Tracks with Animated Sprockets & Tension Rollers */}
      {[-1.18, 1.18].map((tx, sideIdx) => (
        <group key={sideIdx} position={[tx, 0.42, 0]}>
          {/* Main rubber/steel track belt */}
          <mesh castShadow receiveShadow material={m.darkSteel}>
            <boxGeometry args={[0.56, 0.76, 3.8]} />
          </mesh>
          {/* Upper track guard */}
          <mesh position={[0, 0.42, 0]} castShadow material={m.forgedIron}>
            <boxGeometry args={[0.62, 0.1, 3.5]} />
          </mesh>
          {/* Drive sprocket, tension idler & bogie wheels (animated in useFrame) */}
          {[-1.55, -0.78, 0, 0.78, 1.55].map((wz, wi) => {
            const flatIdx = sideIdx * 5 + wi;
            const isEndSprocket = wi === 0 || wi === 4;
            const radius = isEndSprocket ? 0.37 : 0.28;
            return (
              <group
                key={wi}
                position={[0, -0.02, wz]}
                ref={(el) => {
                  if (trackWheelRefs) trackWheelRefs.current[flatIdx] = el;
                }}
              >
                <mesh
                  rotation={[0, 0, Math.PI / 2]}
                  material={isEndSprocket ? m.harvesterYellow : m.steel}
                >
                  <cylinderGeometry args={[radius, radius, 0.61, 20]} />
                </mesh>
                {/* Visible spoke crossbars so track roller rotation is unmistakable */}
                <mesh position={[sideIdx === 0 ? -0.31 : 0.31, 0, 0]} material={m.darkSteel}>
                  <boxGeometry args={[0.025, radius * 1.45, 0.09]} />
                </mesh>
                <mesh position={[sideIdx === 0 ? -0.31 : 0.31, 0, 0]} material={m.darkSteel}>
                  <boxGeometry args={[0.025, 0.09, radius * 1.45]} />
                </mesh>
              </group>
            );
          })}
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
 * Autonomous Logistics Collector Drone Model (distinct cyan/amber cargo chassis + lower articulated grapple claw).
 */
export function CollectorDroneModel({ scale = 1 }: { scale?: number }) {
  const m = useToolMachineMaterials();

  return (
    <group scale={scale}>
      {/* Wide Logistics Fuselage */}
      <mesh castShadow material={m.cabGlass}>
        <boxGeometry args={[0.84, 0.34, 0.92]} />
      </mesh>
      <mesh position={[0, 0.2, 0]} material={m.chrome}>
        <boxGeometry args={[0.64, 0.09, 0.72]} />
      </mesh>
      {/* Twin amber safety beacons */}
      <mesh position={[-0.24, 0.27, 0.24]} material={m.beaconAmber}>
        <cylinderGeometry args={[0.06, 0.07, 0.09, 10]} />
      </mesh>
      <mesh position={[0.24, 0.27, 0.24]} material={m.beaconAmber}>
        <cylinderGeometry args={[0.06, 0.07, 0.09, 10]} />
      </mesh>

      {/* 4 Heavy-Lift Rotor Arms + Ducted Shrouds */}
      {[
        [-0.64, 0.64],
        [0.64, 0.64],
        [-0.64, -0.64],
        [0.64, -0.64],
      ].map(([ax, az], i) => (
        <group key={i}>
          <mesh
            position={[ax * 0.55, 0.05, az * 0.55]}
            rotation={[0, ax * az > 0 ? Math.PI / 4 : -Math.PI / 4, 0]}
            material={m.darkSteel}
          >
            <boxGeometry args={[0.11, 0.08, 1.0]} />
          </mesh>
          <mesh position={[ax, 0.14, az]} material={m.harvesterYellow}>
            <cylinderGeometry args={[0.35, 0.35, 0.07, 16]} />
          </mesh>
          <mesh position={[ax, 0.18, az]} material={m.chrome}>
            <cylinderGeometry args={[0.28, 0.28, 0.02, 12]} />
          </mesh>
        </group>
      ))}

      {/* Under-mounted Winch Mast & Twin Log Grapple Claws */}
      <mesh position={[0, -0.26, 0]} material={m.forgedIron}>
        <cylinderGeometry args={[0.14, 0.14, 0.24, 10]} />
      </mesh>
      <mesh position={[-0.22, -0.44, 0]} rotation={[0, 0, 0.38]} material={m.harvesterYellow}>
        <boxGeometry args={[0.08, 0.36, 0.32]} />
      </mesh>
      <mesh position={[0.22, -0.44, 0]} rotation={[0, 0, -0.38]} material={m.harvesterYellow}>
        <boxGeometry args={[0.08, 0.36, 0.32]} />
      </mesh>
    </group>
  );
}

/**
 * Miniature Rotatable 3D Preview of Cumulative Sawmill Aesthetic Upgrades (Lv 1..3) for Showroom.
 */
export function SawmillStylePreviewModel({ level }: { level: 1 | 2 | 3 }) {
  const m = useToolMachineMaterials();

  return (
    <group position={[0, -0.62, 0]} scale={0.42}>
      {/* Base Concrete Pad & Shed */}
      <mesh position={[0, 0.08, 0]} receiveShadow material={m.forgedIron}>
        <boxGeometry args={[4.6, 0.16, 3.6]} />
      </mesh>
      <mesh position={[0, 1.05, -1.1]} castShadow material={m.woodHickory}>
        <boxGeometry args={[3.4, 1.8, 0.18]} />
      </mesh>
      <mesh position={[-1.65, 1.05, 0]} castShadow material={m.woodHickory}>
        <boxGeometry args={[0.18, 1.8, 2.3]} />
      </mesh>
      <mesh position={[0, 2.15, -0.55]} rotation={[0.32, 0, 0]} castShadow material={m.darkSteel}>
        <boxGeometry args={[3.9, 0.14, 1.65]} />
      </mesh>
      <mesh position={[0, 2.15, 0.55]} rotation={[-0.32, 0, 0]} castShadow material={m.darkSteel}>
        <boxGeometry args={[3.9, 0.14, 1.65]} />
      </mesh>

      {/* Lv 1+: Industrial Apron, Safety Fencing & Neat Timber Racks */}
      {level >= 1 && (
        <group>
          <mesh position={[0, 0.04, 0]} material={m.steel}>
            <boxGeometry args={[5.4, 0.08, 4.4]} />
          </mesh>
          <mesh position={[-2.5, 0.42, 0]} material={m.harvesterYellow}>
            <boxGeometry args={[0.1, 0.65, 3.8]} />
          </mesh>
          <mesh position={[2.1, 0.42, 1.3]} material={m.woodDarkAsh}>
            <boxGeometry args={[1.2, 0.55, 0.7]} />
          </mesh>
        </group>
      )}

      {/* Lv 2+: Exposed Steel Trusses, Illuminated Sign Header & Work Floodlights */}
      {level >= 2 && (
        <group>
          <mesh position={[0, 1.92, 1.2]} material={m.chrome}>
            <boxGeometry args={[3.8, 0.16, 0.16]} />
          </mesh>
          <mesh position={[0, 2.48, 1.25]} material={m.turboEmissive}>
            <boxGeometry args={[2.4, 0.32, 0.12]} />
          </mesh>
          <mesh position={[-1.85, 2.25, 1.35]} material={m.workLight}>
            <boxGeometry args={[0.32, 0.18, 0.16]} />
          </mesh>
          <mesh position={[1.85, 2.25, 1.35]} material={m.workLight}>
            <boxGeometry args={[0.32, 0.18, 0.16]} />
          </mesh>
        </group>
      )}

      {/* Lv 3+: Tall Sawdust Silo, Glazed Foreman Office Annex & Warm Perimeter Lanterns */}
      {level >= 3 && (
        <group>
          <mesh position={[-2.55, 1.85, -1.2]} castShadow material={m.steel}>
            <cylinderGeometry args={[0.62, 0.68, 3.4, 18]} />
          </mesh>
          <mesh position={[-2.55, 3.85, -1.2]} material={m.sawOrange}>
            <coneGeometry args={[0.66, 0.7, 18]} />
          </mesh>
          <mesh position={[2.45, 0.95, -0.5]} castShadow material={m.forgedIron}>
            <boxGeometry args={[1.35, 1.65, 1.85]} />
          </mesh>
          <mesh position={[2.45, 1.15, 0.45]} material={m.cabGlass}>
            <boxGeometry args={[1.05, 0.75, 0.06]} />
          </mesh>
          <mesh position={[2.6, 0.8, 1.9]} material={m.workLight}>
            <sphereGeometry args={[0.16, 10, 10]} />
          </mesh>
          <mesh position={[-2.6, 0.8, 1.9]} material={m.workLight}>
            <sphereGeometry args={[0.16, 10, 10]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Miniature Rotatable 3D Preview of Cumulative Fuel Station Aesthetic Upgrades (Lv 1..3) for Showroom.
 */
export function FuelStationStylePreviewModel({ level }: { level: 1 | 2 | 3 }) {
  const m = useToolMachineMaterials();

  return (
    <group position={[0, -0.62, 0]} scale={0.46}>
      {/* Base Pad + Primary Dispenser */}
      <mesh position={[0, 0.06, 0]} material={level >= 1 ? m.rubberGrip : m.forgedIron}>
        <boxGeometry args={[4.4, 0.12, 3.6]} />
      </mesh>
      <mesh position={[-1.1, 0.95, 0]} castShadow material={m.sawCrimson}>
        <boxGeometry args={[0.62, 1.55, 0.75]} />
      </mesh>
      <mesh position={[-0.78, 1.28, 0]} material={m.turboEmissive}>
        <boxGeometry args={[0.04, 0.34, 0.48]} />
      </mesh>

      {/* Lv 1+: Crisp Ground Stripes & Bumper Bollards */}
      {level >= 1 && (
        <group>
          <mesh position={[0.4, 0.13, -1.45]} material={m.harvesterYellow}>
            <boxGeometry args={[3.0, 0.03, 0.14]} />
          </mesh>
          <mesh position={[0.4, 0.13, 1.45]} material={m.harvesterYellow}>
            <boxGeometry args={[3.0, 0.03, 0.14]} />
          </mesh>
          <mesh position={[-1.1, 0.42, 0.85]} material={m.sawOrange}>
            <cylinderGeometry args={[0.1, 0.1, 0.7, 12]} />
          </mesh>
          <mesh position={[-1.1, 0.42, -0.85]} material={m.sawOrange}>
            <cylinderGeometry args={[0.1, 0.1, 0.7, 12]} />
          </mesh>
        </group>
      )}

      {/* Lv 2+: Full Illuminated Canopy with Downlights & High Illuminated Fascia */}
      {level >= 2 && (
        <group>
          <mesh position={[-1.4, 1.45, -1.3]} material={m.darkSteel}>
            <boxGeometry args={[0.2, 2.8, 0.2]} />
          </mesh>
          <mesh position={[-1.4, 1.45, 1.3]} material={m.darkSteel}>
            <boxGeometry args={[0.2, 2.8, 0.2]} />
          </mesh>
          <mesh position={[0.1, 2.85, 0]} castShadow material={m.darkSteel}>
            <boxGeometry args={[4.2, 0.24, 3.4]} />
          </mesh>
          <mesh position={[2.22, 2.85, 0]} material={m.sawOrange}>
            <boxGeometry args={[0.08, 0.34, 3.44]} />
          </mesh>
          <mesh position={[0.2, 2.71, -0.7]} material={m.workLight}>
            <boxGeometry args={[0.6, 0.04, 0.4]} />
          </mesh>
          <mesh position={[0.2, 2.71, 0.7]} material={m.workLight}>
            <boxGeometry args={[0.6, 0.04, 0.4]} />
          </mesh>
        </group>
      )}

      {/* Lv 3+: Secondary Decorative Pump Island & Tall Price Totem Sign */}
      {level >= 3 && (
        <group>
          <mesh position={[1.35, 0.95, 0]} castShadow material={m.sawCrimson}>
            <boxGeometry args={[0.58, 1.5, 0.7]} />
          </mesh>
          <mesh position={[1.05, 1.26, 0]} material={m.turboEmissive}>
            <boxGeometry args={[0.04, 0.32, 0.44]} />
          </mesh>
          {/* Tall Roadside Price Totem */}
          <mesh position={[2.35, 1.75, 1.75]} castShadow material={m.darkSteel}>
            <boxGeometry args={[0.52, 3.4, 0.24]} />
          </mesh>
          <mesh position={[2.35, 2.6, 1.88]} material={m.turboEmissive}>
            <boxGeometry args={[0.42, 0.42, 0.03]} />
          </mesh>
          <mesh position={[2.35, 1.95, 1.88]} material={m.workLight}>
            <boxGeometry args={[0.42, 0.32, 0.03]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

export interface TruckVisualProps {
  tier: 1 | 2 | 3;
  scale?: number;
  wheelSteerRefs?: React.MutableRefObject<Array<THREE.Group | null>>;
  wheelSpinRefs?: React.MutableRefObject<Array<THREE.Group | null>>;
}

/**
 * Realistic Forestry Timber Trucks (Tier 1 Light 4x4, Tier 2 Medium 6x6, Tier 3 Heavy Giant 8x8).
 * Oriented facing +Z (cab & hood in front, timber flatbed in rear).
 * Supports live front-wheel steering & full-axle wheel rotation via refs (zero useState).
 */
export function TruckModel({
  tier,
  scale = 1,
  wheelSteerRefs,
  wheelSpinRefs,
}: TruckVisualProps) {
  const m = useToolMachineMaterials();
  const cabMat = tier === 1 ? m.droneBody : tier === 2 ? m.harvesterYellow : m.sawCrimson;
  const bedLen = tier === 1 ? 2.75 : tier === 2 ? 3.45 : 4.25;
  const wheelZPositions =
    tier === 1
      ? [1.55, -1.35]
      : tier === 2
        ? [1.85, -0.85, -1.98]
        : [2.2, -0.55, -1.68, -2.8];
  const cabZ = tier === 1 ? 1.55 : tier === 2 ? 1.9 : 2.3;
  const bedZ = tier === 1 ? -0.75 : tier === 2 ? -0.95 : -1.2;

  return (
    <group scale={scale}>
      {/* Twin Heavy Steel Ladder Chassis Rails */}
      <mesh position={[-0.68, 0.64, 0.1]} castShadow receiveShadow material={m.darkSteel}>
        <boxGeometry args={[0.24, 0.3, bedLen + 2.4]} />
      </mesh>
      <mesh position={[0.68, 0.64, 0.1]} castShadow receiveShadow material={m.darkSteel}>
        <boxGeometry args={[0.24, 0.3, bedLen + 2.4]} />
      </mesh>
      <mesh position={[0, 0.64, 0.1]} receiveShadow material={m.forgedIron}>
        <boxGeometry args={[1.45, 0.18, bedLen + 2.1]} />
      </mesh>

      {/* Reinforced Front Bull-Bar Bumper + Tow Hooks + Fog Lights */}
      <mesh position={[0, 0.72, cabZ + 1.18]} castShadow material={m.forgedIron}>
        <boxGeometry args={[2.22, 0.38, 0.24]} />
      </mesh>
      <mesh position={[0, 1.04, cabZ + 1.24]} castShadow material={m.darkSteel}>
        <boxGeometry args={[1.65, 0.08, 0.08]} />
      </mesh>
      <mesh position={[-0.62, 0.9, cabZ + 1.24]} material={m.darkSteel}>
        <boxGeometry args={[0.08, 0.34, 0.08]} />
      </mesh>
      <mesh position={[0.62, 0.9, cabZ + 1.24]} material={m.darkSteel}>
        <boxGeometry args={[0.08, 0.34, 0.08]} />
      </mesh>
      {/* Front Headlights & Amber Turn Signals */}
      <mesh position={[-0.76, 0.92, cabZ + 1.06]} material={m.workLight}>
        <boxGeometry args={[0.32, 0.16, 0.06]} />
      </mesh>
      <mesh position={[0.76, 0.92, cabZ + 1.06]} material={m.workLight}>
        <boxGeometry args={[0.32, 0.16, 0.06]} />
      </mesh>
      <mesh position={[-0.98, 0.92, cabZ + 1.05]} material={m.beaconAmber}>
        <boxGeometry args={[0.1, 0.14, 0.06]} />
      </mesh>
      <mesh position={[0.98, 0.92, cabZ + 1.05]} material={m.beaconAmber}>
        <boxGeometry args={[0.1, 0.14, 0.06]} />
      </mesh>

      {/* Rear Steel Bumper & Brake/Tail Lights */}
      <mesh position={[0, 0.72, bedZ - bedLen * 0.5 - 0.08]} castShadow material={m.forgedIron}>
        <boxGeometry args={[2.18, 0.26, 0.16]} />
      </mesh>
      <mesh position={[-0.84, 0.74, bedZ - bedLen * 0.5 - 0.17]} material={m.sawCrimson}>
        <boxGeometry args={[0.26, 0.11, 0.04]} />
      </mesh>
      <mesh position={[0.84, 0.74, bedZ - bedLen * 0.5 - 0.17]} material={m.sawCrimson}>
        <boxGeometry args={[0.26, 0.11, 0.04]} />
      </mesh>

      {/* Detailed Truck Cab, Sloped Hood, Grille, Mirrors, Visor & Vertical Exhausts */}
      <group position={[0, 1.48, cabZ]}>
        {/* Main Cab Shell */}
        <mesh position={[0, 0.08, -0.15]} castShadow material={cabMat}>
          <boxGeometry args={[2.06, 1.38, 1.38]} />
        </mesh>
        {/* Cab Roof Cap + Sun Visor */}
        <mesh position={[0, 0.8, -0.14]} castShadow material={cabMat}>
          <boxGeometry args={[1.94, 0.1, 1.32]} />
        </mesh>
        <mesh position={[0, 0.66, 0.62]} rotation={[0.28, 0, 0]} castShadow material={m.darkSteel}>
          <boxGeometry args={[1.96, 0.08, 0.28]} />
        </mesh>
        {/* Tapered Engine Hood + Fender Flares */}
        <mesh position={[0, -0.2, 0.74]} castShadow material={cabMat}>
          <boxGeometry args={[1.68, 0.74, 0.78]} />
        </mesh>
        <mesh position={[-0.94, -0.36, 0.68]} castShadow material={m.darkSteel}>
          <boxGeometry args={[0.3, 0.34, 0.88]} />
        </mesh>
        <mesh position={[0.94, -0.36, 0.68]} castShadow material={m.darkSteel}>
          <boxGeometry args={[0.3, 0.34, 0.88]} />
        </mesh>
        {/* Side Boarding Steps */}
        <mesh position={[-1.08, -0.68, -0.15]} material={m.steel}>
          <boxGeometry args={[0.18, 0.06, 0.72]} />
        </mesh>
        <mesh position={[1.08, -0.68, -0.15]} material={m.steel}>
          <boxGeometry args={[0.18, 0.06, 0.72]} />
        </mesh>
        {/* Chrome Louvered Radiator Grille */}
        <mesh position={[0, -0.22, 1.14]} material={m.darkSteel}>
          <boxGeometry args={[1.38, 0.58, 0.04]} />
        </mesh>
        {[-0.18, -0.06, 0.06, 0.18].map((gy, gi) => (
          <mesh key={gi} position={[0, -0.22 + gy, 1.17]} material={m.chrome}>
            <boxGeometry args={[1.26, 0.045, 0.03]} />
          </mesh>
        ))}
        {/* Framed Windshield + Side Windows */}
        <mesh position={[0, 0.24, 0.56]} material={m.darkSteel}>
          <boxGeometry args={[1.92, 0.7, 0.05]} />
        </mesh>
        <mesh position={[0, 0.24, 0.59]} material={m.cabGlass}>
          <boxGeometry args={[1.78, 0.58, 0.04]} />
        </mesh>
        <mesh position={[0, 0.24, -0.12]} material={m.darkSteel}>
          <boxGeometry args={[2.1, 0.64, 0.94]} />
        </mesh>
        <mesh position={[0, 0.24, -0.12]} material={m.cabGlass}>
          <boxGeometry args={[2.14, 0.52, 0.82]} />
        </mesh>
        {/* Side Wing Mirrors on Steel Brackets */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 1.18, 0.22, 0.34]}>
            <mesh position={[-side * 0.08, 0, 0]} material={m.darkSteel}>
              <boxGeometry args={[0.2, 0.04, 0.04]} />
            </mesh>
            <mesh castShadow material={m.forgedIron}>
              <boxGeometry args={[0.08, 0.36, 0.14]} />
            </mesh>
            <mesh position={[0, 0, -0.075]} material={m.chrome}>
              <boxGeometry args={[0.06, 0.3, 0.02]} />
            </mesh>
          </group>
        ))}
        {/* Vertical Chrome Exhaust Stacks behind Cab (all tiers, heavier on Tier 2 & 3) */}
        <mesh position={[-1.08, 0.42, -0.84]} castShadow material={m.chrome}>
          <cylinderGeometry args={[0.068, 0.078, tier >= 2 ? 1.72 : 1.4, 12]} />
        </mesh>
        {tier >= 2 && (
          <mesh position={[1.08, 0.42, -0.84]} castShadow material={m.chrome}>
            <cylinderGeometry args={[0.068, 0.078, 1.72, 12]} />
          </mesh>
        )}
        {/* Roof Amber Lightbar on Tier 2 & 3 */}
        {tier >= 2 && (
          <mesh position={[0, 0.9, 0.08]} material={m.beaconAmber}>
            <boxGeometry args={[tier === 3 ? 1.15 : 0.65, 0.13, 0.18]} />
          </mesh>
        )}
      </group>

      {/* Rear Timber Flatbed, Cross-Beams, Headache Rack & Reinforced Retaining Stakes */}
      <group position={[0, 0.92, bedZ]}>
        <mesh castShadow receiveShadow material={m.forgedIron}>
          <boxGeometry args={[2.24, 0.2, bedLen]} />
        </mesh>
        {/* Side rub-rails */}
        <mesh position={[-1.12, 0.06, 0]} material={m.darkSteel}>
          <boxGeometry args={[0.08, 0.26, bedLen + 0.04]} />
        </mesh>
        <mesh position={[1.12, 0.06, 0]} material={m.darkSteel}>
          <boxGeometry args={[0.08, 0.26, bedLen + 0.04]} />
        </mesh>
        {/* Front Headache Rack */}
        <mesh position={[0, 0.78, bedLen * 0.48]} castShadow material={m.darkSteel}>
          <boxGeometry args={[2.2, 1.4, 0.14]} />
        </mesh>
        {/* Side Timber Stakes */}
        {[-bedLen * 0.4, 0, bedLen * 0.4].map((sz, i) => (
          <group key={i}>
            <mesh position={[-1.08, 0.76, sz]} castShadow material={m.harvesterYellow}>
              <boxGeometry args={[0.12, 1.44, 0.12]} />
            </mesh>
            <mesh position={[1.08, 0.76, sz]} castShadow material={m.harvesterYellow}>
              <boxGeometry args={[0.12, 1.44, 0.12]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Left-side Chassis Fuel Tank, Straps & Filler Cap (matches TRUCK_FUEL_PORT_LOCAL [-1.08, 0.92, 0.45]) */}
      <group position={[-1.02, 0.68, 0.45]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow material={m.steel}>
          <cylinderGeometry args={[0.24, 0.24, 0.88, 16]} />
        </mesh>
        <mesh position={[0, 0, -0.26]} rotation={[Math.PI / 2, 0, 0]} material={m.darkSteel}>
          <cylinderGeometry args={[0.252, 0.252, 0.06, 16]} />
        </mesh>
        <mesh position={[0, 0, 0.26]} rotation={[Math.PI / 2, 0, 0]} material={m.darkSteel}>
          <cylinderGeometry args={[0.252, 0.252, 0.06, 16]} />
        </mesh>
        <mesh position={[-0.06, 0.24, 0]} castShadow material={m.darkSteel}>
          <cylinderGeometry args={[0.085, 0.1, 0.12, 12]} />
        </mesh>
        <mesh position={[-0.06, 0.31, 0]} material={m.sawOrange}>
          <cylinderGeometry args={[0.09, 0.09, 0.045, 12]} />
        </mesh>
      </group>

      {/* High-Segment Round Off-Road Wheels (Animated Steering on Front Axle + Rolling Spin on All Axles) */}
      {wheelZPositions.map((wz, wi) => (
        <group key={wi}>
          {[-1.12, 1.12].map((wx, si) => {
            const isFront = wi === 0;
            const spinIdx = wi * 2 + si;
            return (
              <group
                key={si}
                position={[wx, 0.48, wz]}
                ref={(el) => {
                  if (isFront && wheelSteerRefs) wheelSteerRefs.current[si] = el;
                }}
              >
                <group
                  ref={(el) => {
                    if (wheelSpinRefs) wheelSpinRefs.current[spinIdx] = el;
                  }}
                >
                  {/* Smooth 24-segment vulcanized rubber tire */}
                  <mesh rotation={[0, 0, Math.PI / 2]} castShadow material={m.rubberGrip}>
                    <cylinderGeometry args={[0.48, 0.48, 0.38, 24]} />
                  </mesh>
                  {/* Deep-dish steel wheel rim */}
                  <mesh rotation={[0, 0, Math.PI / 2]} material={m.steel}>
                    <cylinderGeometry args={[0.27, 0.27, 0.4, 20]} />
                  </mesh>
                  {/* Central axle hub */}
                  <mesh rotation={[0, 0, Math.PI / 2]} material={m.darkSteel}>
                    <cylinderGeometry args={[0.11, 0.11, 0.43, 14]} />
                  </mesh>
                  {/* Visible rim spoke lugs so wheel rotation is super crisp while driving */}
                  <mesh position={[si === 0 ? -0.205 : 0.205, 0, 0]} material={m.darkSteel}>
                    <boxGeometry args={[0.025, 0.38, 0.075]} />
                  </mesh>
                  <mesh position={[si === 0 ? -0.205 : 0.205, 0, 0]} material={m.darkSteel}>
                    <boxGeometry args={[0.025, 0.075, 0.38]} />
                  </mesh>
                </group>
              </group>
            );
          })}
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
