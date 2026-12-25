/**
 * A question from the bottom of the screen. The safe answer sits lowest, where a thumb (or the
 * second half of a double tap) lands, and tapping outside counts as the safe answer too.
 *
 * @author Krish Kowli
 */
interface Props {
  title: string;
  text: string;
  safe: string;
  risky: string;
  onSafe: () => void;
  onRisky: () => void;
}

export function Sheet({ title, text, safe, risky, onSafe, onRisky }: Props) {
  return (
    <div className="sheet" role="dialog" aria-label={title} onClick={onSafe}>
      <div onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <p>{text}</p>
        <button type="button" className="plain" onClick={onRisky}>
          {risky}
        </button>
        <button type="button" className="primary" onClick={onSafe}>
          {safe}
        </button>
      </div>
    </div>
  );
}
