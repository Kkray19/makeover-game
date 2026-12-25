/**
 * Which screen to show. It all follows from the save: nobody picked yet, a makeover under way, or
 * the ending. The art gallery hides at `#gallery`.
 *
 * @author Krish Kowli
 */
import { useEffect, useState } from 'react';
import { nextStep } from '../core/progress';
import { defaultSave } from '../core/save';
import { getGirl } from '../data/girls';
import { STEPS } from '../data/steps';
import { EndingScreen } from './EndingScreen';
import { Gallery } from './Gallery';
import { PickScreen } from './PickScreen';
import { PlayScreen } from './PlayScreen';
import { useDeviceSave } from './useDeviceSave';

function Game() {
  const [save, setSave] = useDeviceSave();
  const restart = (): void => setSave(defaultSave());
  if (!save.girlId) return <PickScreen onPick={(girlId) => setSave({ ...defaultSave(), girlId })} />;
  const girl = getGirl(save.girlId);
  if (nextStep(STEPS, save)) return <PlayScreen girl={girl} save={save} setSave={setSave} onRestart={restart} />;
  return <EndingScreen girl={girl} save={save} onPart={(ending) => setSave((s) => ({ ...s, ending }))} onRestart={restart} />;
}

export function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onHash = (): void => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return hash === '#gallery' ? <Gallery /> : <Game />;
}
