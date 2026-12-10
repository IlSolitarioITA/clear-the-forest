import { WorldScene } from './scene/WorldScene';
import { HomePage } from './ui/HomePage';
import { GameHUD } from './ui/GameHUD';
import { GraphicsSettingsModal } from './ui/GraphicsSettingsModal';
import { UpgradeModal } from './ui/UpgradeModal';
import { LegalModal } from './ui/LegalModal';
import { PeppinoEndingDialog } from './ui/PeppinoEndingDialog';
import { useGameStore } from './store/gameStore';

export function App() {
  const teleportFading = useGameStore((s) => s.teleportFading);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <WorldScene />
      <HomePage />
      <GameHUD />
      <UpgradeModal />
      <GraphicsSettingsModal />
      <LegalModal />
      <PeppinoEndingDialog />

      {/* Smooth Cinematic Fade Overlay for Valley <-> Mountain Cabin Teleport */}
      <div
        className={`pointer-events-none fixed inset-0 z-50 bg-slate-950 transition-opacity duration-300 ${
          teleportFading ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </main>
  );
}

export default App;
