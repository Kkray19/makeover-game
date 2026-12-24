/**
 * Milestone 1 screen: one girl on her very bad day, two working finger tools (pimple remover, then
 * lipstick), and a toggle to the finished look. Demo controls swap skin tone and hair type to show
 * that both are data on one shared rig.
 *
 * @author Krish Kowli
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { makeContext } from '../art/rig';
import type { HairType } from '../art/types';
import { defaultSave, type SaveData } from '../core/save';
import { ART_TEST_GIRL, getGirl } from '../data/girls';
import { LIPSTICKS } from '../data/lipsticks';
import { SKIN_TONES } from '../data/skinTones';
import { STEPS, type StepId } from '../data/steps';
import { MakeoverStage } from '../game/MakeoverStage';
import { useDeviceSave } from './useDeviceSave';

const HAIR_TYPES: { id: HairType; label: string }[] = [
  { id: 'straight', label: 'Straight' },
  { id: 'curly', label: 'Curly' },
  { id: 'coily', label: 'Coily' },
];

const girl = getGirl(ART_TEST_GIRL);

export function ArtTestScreen() {
  const [save, setSave] = useDeviceSave();
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ id: StepId | null; ratio: number }>({ id: null, ratio: 0 });
  const [demoOpen, setDemoOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<MakeoverStage | null>(null);

  const ctx = useMemo(
    () => makeContext(girl, { toneId: save.toneId, hairType: save.hairType, lipstickId: save.lipstickId, uid: 'p' }),
    [save.toneId, save.hairType, save.lipstickId],
  );
  const ctxRef = useRef(ctx);
  useEffect(() => {
    ctxRef.current = ctx;
  }, [ctx]);

  const completed = useMemo(() => STEPS.map((s) => s.id).filter((id) => save.completed.includes(id)), [save.completed]);
  const active = save.look === 'play' ? (STEPS.find((s) => !completed.includes(s.id)) ?? null) : null;
  const activeId = active?.id ?? null;

  // Stage lifetime: one Pixi app per mount, safe under React StrictMode's double mount.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let created: MakeoverStage | null = null;
    MakeoverStage.create(host, {
      onCoverage: (id, ratio) => setProgress({ id, ratio }),
      onStepDone: (id) => setSave((s) => (s.completed.includes(id) ? s : { ...s, completed: [...s.completed, id] })),
    })
      .then((stage) => {
        created = stage;
        if (cancelled) {
          stage.destroy();
          return;
        }
        stageRef.current = stage;
        setReady(true);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
      stageRef.current = null;
      setReady(false);
      created?.destroy();
    };
  }, [setSave]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!ready || !stage) return;
    let live = true;
    setLoading(true);
    stage
      .setRig(ctxRef.current)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [ready, save.toneId, save.hairType]);

  useEffect(() => {
    if (ready) void stageRef.current?.setLipstick(ctxRef.current);
  }, [ready, save.lipstickId]);

  useEffect(() => {
    if (ready) stageRef.current?.setPlan({ look: save.look, completed, active: activeId });
  }, [ready, save.look, completed, activeId]);

  const ratio = progress.id === activeId ? progress.ratio : 0;
  const update = (patch: Partial<SaveData>) => setSave((s) => ({ ...s, ...patch }));
  const showShades = activeId === 'lipstick' || completed.includes('lipstick') || save.look === 'finished';

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <span className="badge">Art test</span>
          <h1>{girl.name}</h1>
          <p>{girl.blurb}</p>
        </div>
        <div className="segmented" role="group" aria-label="Look">
          <button type="button" aria-pressed={save.look === 'play'} onClick={() => update({ look: 'play' })}>
            Bad day
          </button>
          <button type="button" aria-pressed={save.look === 'finished'} onClick={() => update({ look: 'finished' })}>
            Finished
          </button>
        </div>
      </header>

      <main className="stage-wrap">
        <div ref={hostRef} className="stage-host" />
        {loading && !error && <div className="loading">Getting her ready…</div>}
        {error && <div className="loading error">Something broke: {error}</div>}
      </main>

      <section className="panel">
        {active ? (
          <div className="card">
            <div className="card-head">
              <span className="step-no">
                {STEPS.findIndex((s) => s.id === active.id) + 1}/{STEPS.length}
              </span>
              <div>
                <h2>{active.title}</h2>
                <p>{active.hint}</p>
              </div>
            </div>
            <div className="meter" aria-label="Step progress">
              <div style={{ width: `${Math.min(100, (ratio / active.threshold) * 100)}%` }} />
            </div>
          </div>
        ) : save.look === 'play' ? (
          <div className="card">
            <h2>Glowing! ✨</h2>
            <p>Both tools done. See the whole makeover, or start her bad day over.</p>
            <div className="row">
              <button type="button" className="primary" onClick={() => update({ look: 'finished' })}>
                See the finished look
              </button>
              <button type="button" onClick={() => update({ completed: [] })}>
                Again
              </button>
            </div>
          </div>
        ) : (
          <div className="card">
            <h2>Date ready</h2>
            <p>The full finished look. Tap Bad day to compare.</p>
          </div>
        )}

        {/* Always laid out (just hidden) so the canvas never resizes between steps. */}
        <div className="shades" role="group" aria-label="Lipstick shade" style={{ visibility: showShades ? 'visible' : 'hidden' }}>
            {LIPSTICKS.map((l) => (
              <button
                key={l.id}
                type="button"
                className="shade"
                aria-pressed={l.id === save.lipstickId}
                aria-label={l.name}
                title={l.name}
                style={{ background: l.color }}
                onClick={() => update({ lipstickId: l.id })}
              />
            ))}
            <span className="shade-name">{LIPSTICKS.find((l) => l.id === save.lipstickId)?.name}</span>
          </div>

        <button type="button" className="demo-toggle" aria-expanded={demoOpen} onClick={() => setDemoOpen((o) => !o)}>
          {demoOpen ? 'Hide' : 'Show'} art-test controls
        </button>
        {demoOpen && (
          <div className="demo">
            <div className="row">
              <span className="label">Skin</span>
              {SKIN_TONES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="dot"
                  aria-pressed={t.id === save.toneId}
                  aria-label={t.label}
                  title={t.label}
                  style={{ background: t.palette.base }}
                  onClick={() => update({ toneId: t.id })}
                />
              ))}
            </div>
            <div className="row">
              <span className="label">Hair</span>
              {HAIR_TYPES.map((h) => (
                <button key={h.id} type="button" className="chip" aria-pressed={h.id === save.hairType} onClick={() => update({ hairType: h.id })}>
                  {h.label}
                </button>
              ))}
            </div>
            <div className="row">
              <button type="button" className="chip" onClick={() => setSave((s) => ({ ...defaultSave(), toneId: s.toneId, hairType: s.hairType }))}>
                Start over
              </button>
              <a className="chip" href="#gallery">
                Art gallery
              </a>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
