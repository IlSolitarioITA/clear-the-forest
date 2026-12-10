import { WorldScene } from './scene/WorldScene';
import { GameHUD } from './ui/GameHUD';
import { GraphicsSettingsModal } from './ui/GraphicsSettingsModal';

export function App() {
  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <WorldScene />
      <GameHUD />
      <GraphicsSettingsModal />
    </main>
  );
}

export default App;
