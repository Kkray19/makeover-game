/**
 * The makeover itself: where we are, the canvas, and a card that says what to do. The canvas does
 * the work; this screen turns the save into a frame, and a finished step into the next save.
 *
 * @author Krish Kowli
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Girl } from '../art/types';
import { finishStep, nextStep, skipStep, undoStep } from '../core/progress';
import type { SaveData } from '../core/save';
import { chosen, optionsFor } from '../data/choices';
import { CHAPTERS, STEPS, type StepDef } from '../data/steps';
import { frameFor, type Makeover } from '../game/look';
import { MakeoverStage } from '../game/MakeoverStage';

const CHEERS = ['Yes!', 'So good', 'Gorgeous', 'Chef’s kiss', 'Oh, hello', 'Obsessed', 'Smooth', 'Stunning'];

/** A word of praise now and then, not after every step. */
function cheerFor(id: string): string | null {
  const at = STEPS.findIndex((s) => s.id === id);
  const chapter = CHAPTERS.find((c) => c.id === STEPS[at]?.chapter);
  if (chapter && STEPS[at + 1]?.chapter !== chapter.id) return `${chapter.title}: done!`;
  return at % 4 === 3 ? (CHEERS[((at - 3) / 4) % CHEERS.length] ?? null) : null;
}

interface Props {
  girl: Girl;
  save: SaveData;
  setSave: React.Dispatch<React.SetStateAction<SaveData>>;
  onRestart: () => void;
}

function Chapters({ step, done }: { step: StepDef; done: readonly string[] }) {
  const now = CHAPTERS.find((c) => c.id === step.chapter);
  return (
    <div className="chapters">
      <strong>
        {now?.icon} {now?.title}
      </strong>
      <div className="chapter-track" aria-hidden="true">
        {CHAPTERS.map((c) => {
          const steps = STEPS.filter((s) => s.chapter === c.id);
          if (steps.length === 0) return null;
          const part = steps.filter((s) => done.includes(s.id)).length / steps.length;
          return (
            <i key={c.id} style={{ flexGrow: Math.sqrt(steps.length) }}>
              <b style={{ width: `${part * 100}%` }} />
            </i>
          );
        })}
      </div>
    </div>
  );
}

export function PlayScreen({ girl, save, setSave, onRestart }: Props) {
  const { done, skipped, choices } = save;
  const [stage, setStage] = useState<MakeoverStage | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [coverage, setCoverage] = useState<{ id: string; ratio: number }>({ id: '', ratio: 0 });
  const [cheer, setCheer] = useState<{ id: string; text: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);

  const step = nextStep(STEPS, { done });
  const { frame, upcoming } = useMemo(() => {
    const now: Makeover = { done, skipped, choices };
    const current = nextStep(STEPS, now);
    const after = current ? finishStep(now, current.id) : now;
    const next = nextStep(STEPS, after);
    const soon = next ? frameFor(girl, after, next) : null;
    return { frame: frameFor(girl, now, current), upcoming: soon ? [...soon.from, ...soon.to, ...soon.items.map((i) => i.layer)] : [] };
  }, [girl, done, skipped, choices]);

  const onDone = useCallback(
    (id: string, option?: string) => {
      const text = cheerFor(id);
      setCheer(text ? { id, text } : null);
      setSave((s) => {
        const key = STEPS.find((d) => d.id === id)?.choice;
        return finishStep(key && option ? { ...s, choices: { ...s.choices, [key]: option } } : s, id);
      });
    },
    [setSave],
  );

  // One Pixi app per mount, safe under React StrictMode's double mount.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let live = true;
    let created: MakeoverStage | null = null;
    MakeoverStage.create(host, { onCoverage: (id, ratio) => setCoverage({ id, ratio }), onStepDone: onDone })
      .then((s) => {
        created = s;
        if (!live) return s.destroy();
        if (import.meta.env.DEV) Object.assign(window, { makeoverStage: s });
        setStage(s);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
      setStage(null);
      created?.destroy();
    };
  }, [onDone]);

  useEffect(() => {
    if (!stage) return;
    let live = true;
    stage
      .show(frame, upcoming)
      .then(() => live && setShown(frame.step?.id ?? ''))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [stage, frame, upcoming]);

  useEffect(() => {
    if (!cheer) return;
    const t = window.setTimeout(() => setCheer(null), 1100);
    return () => window.clearTimeout(t);
  }, [cheer]);

  if (!step) return null;
  const options = step.choice ? optionsFor(step.choice, girl) : [];
  const picked = step.choice ? chosen(step.choice, choices, girl) : '';
  const isLook = step.kind === 'look';
  const drags = step.kind === 'place';
  const ratio = coverage.id === step.id ? Math.min(1, coverage.ratio / step.threshold) : 0;

  const choose = (id: string): void => {
    const key = step.choice;
    if (!key) return;
    if (drags) stage?.finishNow(id);
    else setSave((s) => ({ ...s, choices: { ...s.choices, [key]: id } }));
  };

  const back = (): void => {
    setCoverage({ id: '', ratio: 0 });
    setSave((s) => undoStep(s));
  };

  return (
    <div className="app">
      <header className="topbar">
        <button type="button" className="round" aria-label="Back one step" disabled={done.length === 0} onClick={back}>
          ↩︎
        </button>
        <Chapters step={step} done={done} />
        <button type="button" className="round" aria-label="Menu" onClick={() => setMenu(true)}>
          ⋯
        </button>
      </header>

      <main className="stage-wrap">
        <div ref={hostRef} className="stage-host" />
        {!shown && !error && <div className="loading">Getting {girl.name} ready…</div>}
        {error && <div className="loading error">Something broke: {error}</div>}
        {cheer && (
          <div key={cheer.id} className="cheer" aria-hidden="true">
            {cheer.text}
          </div>
        )}
      </main>

      <section className={isLook || options.length > 0 ? 'card' : 'card roomy'} data-step={step.id}>
        <div className="card-head">
          <div>
            <h2>{step.title}</h2>
            <p>{step.hint}</p>
          </div>
          {!isLook && (
            <button type="button" className="quiet" onClick={() => (step.skip === 'leave' ? setSave((s) => skipStep(s, step)) : stage?.finishNow())}>
              {step.skip === 'leave' ? 'Skip' : 'Do it for me'}
            </button>
          )}
        </div>
        {isLook ? (
          <button type="button" className="primary" onClick={() => setSave((s) => finishStep(s, step.id))}>
            {step.button ?? 'Next'}
          </button>
        ) : (
          <>
            <div className="meter" role="progressbar" aria-label="Step progress" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div style={{ width: `${ratio * 100}%` }} />
            </div>
            {options.length > 0 && (
              <div className={options.length > 3 ? 'options dots' : 'options'}>
                {options.map((o) => (
                  <button key={o.id} type="button" aria-pressed={drags ? undefined : o.id === picked} aria-label={o.name} onClick={() => choose(o.id)}>
                    {o.color && <i style={{ background: o.color }} />}
                    {o.icon && <em>{o.icon}</em>}
                    <span>{o.name}</span>
                  </button>
                ))}
                {options.length > 3 && <span className="option-name">{options.find((o) => o.id === picked)?.name}</span>}
              </div>
            )}
          </>
        )}
      </section>

      {menu && (
        <div className="sheet" role="dialog" aria-label="Menu" onClick={() => setMenu(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <h2>{girl.name} is waiting</h2>
            <p>Your progress is saved on this phone.</p>
            <button type="button" className="primary" onClick={() => setMenu(false)}>
              Keep going
            </button>
            <button type="button" className="plain" onClick={onRestart}>
              Start over
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
