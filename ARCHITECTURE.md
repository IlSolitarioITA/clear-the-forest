# Clear the Forest — Architecture

Simulatore PC 3D ad alta fedeltà (60–144 FPS, Stylized PBR) di disboscamento massivo (10.000 alberi) e automazione.

## Struttura `src/`
- `src/config/` — Costanti globali (mappa 500×500m, anelli alberi, chunk 5×5, preset PBR/grafici).
- `src/store/` — Stato UI e progressione Zustand (`money`, `shoulderLogs`, `felledCount`, `graphics`).
- `src/engine/` — Simulazione Data-Oriented pura (heightmap deterministica, `TypedArray` + Spatial Hash Grid).
- `src/assets/` — Geometrie procedurali Stylized PBR, shader vento e materiali condivisi.
- `src/scene/` — Componenti R3F: terreno, 5×5 chunk `InstancedMesh`, segheria, luci/ombre, post-processing.
- `src/ui/` — HUD globale virale, FPS live e modale Impostazioni Grafiche PC.

## Regole Ferree
1. **Zero `useState` in `useFrame`:** leggere lo stato con `useGameStore.getState()` e mutare esclusivamente `ref`, matrici e `InstancedMesh` (nessun re-render React nel loop 3D).
2. **Data-Oriented per 10.000 alberi:** i dati della foresta risiedono in `TypedArray` (`Float32Array` / `Uint8Array`) + Spatial Hash Grid in `src/engine/forestData.ts`. Mai creare 10.000 oggetti React o voci Zustand.
3. **Materiali PBR opachi e naturali:** fogliame con `roughness: 0.92`, `metalness: 0.0`, `envMapIntensity: 0.25`. Zero riflessi bianchi plastificati o superfici sfocate.
4. **GPU Chunking & Culling:** foresta suddivisa in 5×5 chunk (`100×100m`) con `InstancedMesh` dedicati e `boundingSphere` calcolata per frustum culling automatico.
5. **Ombre stabili su mappa grande:** `directionalLight` con frustum `±65m` agganciato al target camera e snappato ai texel della shadow map per eliminare shimmering.
