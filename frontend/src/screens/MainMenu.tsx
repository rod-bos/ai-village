import { useEffect, useState } from 'react';

interface MainMenuProps {
  onStartGame: () => void;
}

function MainMenu({ onStartGame }: MainMenuProps) {
  const [backendStatus, setBackendStatus] = useState<string>('verificando...');

  useEffect(() => {
    fetch('http://localhost:3001/ping')
      .then(res => res.json())
      .then(data => setBackendStatus(data.message))
      .catch(() => setBackendStatus('❌ Backend offline'));
  }, []);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100%',
      color: '#fff',
      fontFamily: 'monospace',
    }}>
      <h1 style={{ fontSize: '3rem', marginBottom: '1rem' }}>
        🏘️ Village Game
      </h1>
      
      <p style={{ color: '#888', marginBottom: '2rem' }}>
        Backend: {backendStatus}
      </p>

      <button
        onClick={onStartGame}
        style={{
          padding: '1rem 2rem',
          fontSize: '1.2rem',
          background: '#4a9',
          color: '#fff',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
          fontFamily: 'monospace',
        }}
      >
        ⚔️ Iniciar Jogo
      </button>
    </div>
  );
}

export default MainMenu;