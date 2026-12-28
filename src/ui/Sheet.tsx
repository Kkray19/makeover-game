/**
 * A question from the bottom of the screen. The safe answer sits lowest, where a thumb lands, and
 * tapping outside counts as the safe answer too. The risky one waits a moment, so the second half of
 * a double tap never answers a question nobody has read.
 *
 * @author Krish Kowli
 */
import { useEffect, useRef } from 'react';

const READ_MS = 350;

interface Props {
  title: string;
  text: string;
  safe: string;
  risky: string;
  onSafe: () => void;
  onRisky: () => void;
}

export function Sheet({ title, text, safe, risky, onSafe, onRisky }: Props) {
  const openedAt = useRef(Infinity);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  return (
    <div className="sheet" role="dialog" aria-label={title} onClick={onSafe}>
      <div onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <p>{text}</p>
        <button type="button" className="plain" onClick={() => performance.now() - openedAt.current > READ_MS && onRisky()}>
          {risky}
        </button>
        <button type="button" className="primary" onClick={onSafe}>
          {safe}
        </button>
      </div>
    </div>
  );
}
