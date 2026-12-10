import { WorldScene } from './scene/WorldScene';
import { HomePage } from './ui/HomePage';
import { GameHUD } from './ui/GameHUD';
import { GraphicsSettingsModal } from './ui/GraphicsSettingsModal';
import { UpgradeModal } from './ui/UpgradeModal';
import { LegalModal } from './ui/LegalModal';

export function App() {
  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <WorldScene />
      <HomePage />
      <GameHUD />
      <UpgradeModal />
      <GraphicsSettingsModal />
      <LegalModal />
    </main>
  );
}

export default App;
