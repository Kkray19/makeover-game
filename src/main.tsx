/**
 * App entry: the art test by default, the art gallery at `#gallery`.
 *
 * @author Krish Kowli
 */
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { ArtTestScreen } from './ui/ArtTestScreen';
import { Gallery } from './ui/Gallery';

function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return hash === '#gallery' ? <Gallery /> : <ArtTestScreen />;
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
