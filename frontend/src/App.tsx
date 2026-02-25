import { useState } from 'react';
import MainMenu from './screens/MainMenu';
import PhaserGame from './game/PhaserGame';

// As telas que o React gerencia
type Screen = 'menu' | 'game';

function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('menu');

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#111' }}>
      {currentScreen === 'menu' && (
        <MainMenu onStartGame={() => setCurrentScreen('game')} />
      )}

      {currentScreen === 'game' && (
        <PhaserGame onBackToMenu={() => setCurrentScreen('menu')} />
      )}
    </div>
  );
}

export default App;