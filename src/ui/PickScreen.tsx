/**
 * The pick screen: five girls, five very bad days. Whoever can be played comes first and biggest;
 * everyone else is in a new order every launch.
 *
 * @author Krish Kowli
 */
import { useEffect, useState } from 'react';
import type { Girl } from '../art/types';
import { shuffle } from '../core/progress';
import { GIRLS, isPlayable } from '../data/girls';
import { badDaySvg } from '../game/portraits';

/** Her face and enough of the hair to see how the day went. */
const VIEW = { x: 60, y: 90, w: 780, h: 700 };

function BadDay({ girl }: { girl: Girl }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([badDaySvg(girl, 520, VIEW)], { type: 'image/svg+xml' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [girl]);
  return url ? <img src={url} alt="" draggable={false} /> : null;
}

export function PickScreen({ onPick }: { onPick: (girlId: string) => void }) {
  const [girls] = useState(() => shuffle(GIRLS).sort((a, b) => Number(isPlayable(b.id)) - Number(isPlayable(a.id))));
  return (
    <div className="pick">
      <header>
        <h1>Someone needs you</h1>
        <p>Five very bad days. Start with this one.</p>
      </header>
      <div className="pick-grid">
        {girls.map((g) => {
          const open = isPlayable(g.id);
          return (
            <button key={g.id} type="button" className="pick-card" disabled={!open} onClick={() => onPick(g.id)}>
              <span className="pick-face">
                <BadDay girl={g} />
                {!open && <span className="pick-soon">Soon</span>}
              </span>
              <span className="pick-text">
                <strong>{g.name}</strong>
                <span>{g.blurb}</span>
                {open && <span className="pick-go">Fix her day</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
