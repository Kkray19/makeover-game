/**
 * The ending in three parts: she drives off, she meets him, and there is a photo to keep.
 *
 * @author Krish Kowli
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DRIVE_STRIPS, ROAD_Y } from '../art/scenes/drive';
import { CAR_BOX } from '../art/scenes/garage';
import { HER_SPOT } from '../art/scenes/meet';
import type { Girl } from '../art/types';
import type { EndingPart, SaveData } from '../core/save';
import { LOVE } from '../data/love';
import type { Makeover } from '../game/look';
import { drivingArt, figureArt, layerArt, stripArt, takePhoto, wheelArt } from '../game/portraits';
import { Picture, useRasters } from './Picture';
import { savePhoto } from './savePhoto';

interface PartProps {
  girl: Girl;
  makeover: Makeover;
  onNext: () => void;
}

function Frame({ scene, title, hint, children }: { scene: ReactNode; title: string; hint: string; children?: ReactNode }) {
  return (
    <div className="app">
      <main className="stage-wrap">{scene}</main>
      <section className="card">
        <div className="card-head">
          <div>
            <h2>{title}</h2>
            <p>{hint}</p>
          </div>
        </div>
        {children}
      </section>
    </div>
  );
}

// The drive ---------------------------------------------------------------------------------------

/** Seconds of holding it takes to get there. */
const DRIVE_S = 7;
/** Top speed of the road, in stage px per second. */
const ROAD_SPEED = 900;

function Drive({ girl, makeover, onNext }: PartProps) {
  const [part, setPart] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const held = useRef(false);
  const sceneRef = useRef<HTMLDivElement>(null);
  const wheel = useMemo(() => wheelArt(girl, makeover), [girl, makeover]);
  const pictures = useRasters<string>(useMemo(() => ({ ...Object.fromEntries(DRIVE_STRIPS.map((s) => [s.id, stripArt(girl, makeover, s)])), car: drivingArt(girl, makeover), wheel: wheel.art }), [girl, makeover, wheel]));

  useEffect(() => {
    let raf = 0;
    let last = 0;
    let speed = 0;
    let road = 0;
    let gone = 0;
    let there = false;
    const tick = (now: number): void => {
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      speed += ((held.current || there ? 1 : 0) - speed) * (1 - Math.exp(-dt / 0.35));
      road += speed * ROAD_SPEED * dt;
      gone = Math.min(1, gone + (speed * dt) / DRIVE_S);
      const scene = sceneRef.current;
      if (scene) {
        const k = scene.clientWidth / 900;
        scene.querySelectorAll<HTMLElement>('[data-strip]').forEach((el) => {
          const w = Number(el.dataset.w);
          el.style.transform = `translate3d(${-((road * Number(el.dataset.speed)) % w) * k}px, 0, 0)`;
        });
        scene.style.setProperty('--speed', speed.toFixed(3));
        scene.style.setProperty('--turn', `${((road / wheel.r) % (Math.PI * 2)).toFixed(3)}rad`);
      }
      setPart(Math.round(gone * 100) / 100);
      if (gone >= 1 && !there) {
        there = true;
        setLeaving(true);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const release = (): void => {
      held.current = false;
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, [wheel]);

  const hold = (): void => {
    held.current = true;
  };
  return (
    <Frame
      title={leaving ? 'There it is!' : 'Off to the date'}
      hint={leaving ? 'Deep breath.' : part > 0 ? 'Keep holding, she is flying' : 'Hold your finger down to drive'}
      scene={
        <div ref={sceneRef} className="scene drive" onPointerDown={hold} onContextMenu={(e) => e.preventDefault()}>
          {!pictures && <div className="loading">Warming up the engine…</div>}
          {pictures && (
            <>
              {DRIVE_STRIPS.map((s) => (
                <div key={s.id} data-strip data-w={s.w} data-speed={s.speed} className="strip">
                  {Array.from({ length: Math.ceil(900 / s.w) + 1 }, (_, i) => (
                    <div key={i} className="fill" style={{ left: `${(i * s.w) / 9}%` }}>
                      {pictures[s.id] && <Picture raster={pictures[s.id]!} bleed />}
                    </div>
                  ))}
                </div>
              ))}
              <div className={leaving ? 'car leaving' : 'car'} onAnimationEnd={(e) => e.animationName === 'drive-off' && onNext()}>
                <div className="car-bob" style={{ top: `${(ROAD_Y - CAR_BOX.y - CAR_BOX.h) / 12}%` }}>
                  {pictures.car && <Picture raster={pictures.car} />}
                  {pictures.wheel && wheel.at.map((p) => <Picture key={p.x} raster={{ ...pictures.wheel!, box: { ...wheel.art.box, x: wheel.art.box.x + p.x, y: wheel.art.box.y + p.y } }} className="hub" />)}
                </div>
              </div>
            </>
          )}
        </div>
      }
    >
      <div className="road-meter" role="progressbar" aria-label="Distance to the date" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="meter">
          <div style={{ width: `${part * 100}%` }} />
        </div>
        <span className="goal">💕</span>
      </div>
      <button type="button" className="primary" onPointerDown={hold} onKeyDown={hold} onKeyUp={() => (held.current = false)} onContextMenu={(e) => e.preventDefault()}>
        Hold to drive
      </button>
    </Frame>
  );
}

// The meeting --------------------------------------------------------------------------------------

/** How far away she starts, in stage px. */
const WALK = 300;

function Meet({ girl, makeover, onNext }: PartProps) {
  const [away, setAway] = useState(WALK);
  const [met, setMet] = useState(false);
  const drag = useRef<number | null>(null);
  const pictures = useRasters(
    useMemo(
      () => ({
        bg: layerArt(girl, makeover, 'meetBg'),
        waiting: layerArt(girl, makeover, 'loveWaiting'),
        smitten: layerArt(girl, makeover, 'loveSmitten'),
        front: layerArt(girl, makeover, 'meetFront'),
        her: figureArt(girl, makeover),
      }),
      [girl, makeover],
    ),
  );
  const arrive = (): void => {
    drag.current = null;
    setAway(0);
    setMet(true);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (drag.current === null || met) return;
    const step = ((e.clientX - drag.current) * 900) / e.currentTarget.clientWidth;
    drag.current = e.clientX;
    const left = Math.max(0, away - Math.max(0, step));
    if (left < 36) arrive();
    else setAway(left);
  };
  const stop = (): void => {
    drag.current = null;
  };
  return (
    <Frame
      title={met ? `Oh. It’s ${LOVE.name}.` : 'Someone is waiting…'}
      hint={met ? LOVE.line : 'Drag her over to him'}
      scene={
        <div
          className={met ? 'scene meet met' : 'scene meet'}
          onPointerDown={(e) => {
            drag.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={move}
          onPointerUp={stop}
          onPointerCancel={stop}
        >
          {!pictures && <div className="loading">Fixing her hair in the mirror…</div>}
          {pictures && (
            <>
              <Picture raster={pictures.bg} />
              <Picture raster={pictures.waiting} className="waiting" />
              <Picture raster={pictures.smitten} className="smitten" />
              <div className="her" style={{ transform: `translate(${(HER_SPOT.x - away) / 9}%, ${HER_SPOT.y / 12}%) scale(${HER_SPOT.scale})` }}>
                <div className="walk" style={{ transform: `translateY(${-Math.abs(Math.sin(away / 17)) * 0.9}%) rotate(${Math.sin(away / 17) * 0.8}deg)` }}>
                  <Picture raster={pictures.her} />
                </div>
              </div>
              <Picture raster={pictures.front} />
            </>
          )}
          {met && (
            <div className="hearts" aria-hidden="true">
              {Array.from({ length: 16 }, (_, i) => (
                <i key={i} style={{ left: `${38 + ((i * 37) % 32)}%`, animationDelay: `${(i * 0.23) % 2.6}s`, fontSize: `${16 + ((i * 7) % 20)}px` }}>
                  ♥
                </i>
              ))}
            </div>
          )}
        </div>
      }
    >
      <button type="button" className="primary" onClick={met ? onNext : arrive}>
        {met ? 'Say cheese!' : 'Go on, say hi'}
      </button>
    </Frame>
  );
}

// The photo ---------------------------------------------------------------------------------------

function Photo({ girl, makeover, onNext }: PartProps) {
  const [photo, setPhoto] = useState<{ url: string; blob: Blob } | null>(null);
  const [note, setNote] = useState('Press and hold the photo to keep it, or use the button.');
  useEffect(() => {
    let live = true;
    let url = '';
    takePhoto(girl, makeover)
      .then((canvas) =>
        canvas.toBlob((blob) => {
          if (!blob || !live) return;
          url = URL.createObjectURL(blob);
          setPhoto({ url, blob });
        }, 'image/png'),
      )
      .catch(() => live && setNote('The photo did not come out. Reload the page to try again.'));
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
  }, [girl, makeover]);
  const save = async (): Promise<void> => {
    if (photo) setNote(await savePhoto(photo.blob, `${girl.id}-before-and-after.png`));
  };
  return (
    <div className="app the-end">
      <h1>The End</h1>
      <div className="photo-wrap">{photo ? <img className="photo" src={photo.url} alt={`${girl.name}, before and after`} /> : <div className="loading">Developing the photo…</div>}</div>
      <p>{note}</p>
      <div className="end-buttons">
        <button type="button" className="primary" disabled={!photo} onClick={() => void save()}>
          Save the photo
        </button>
        <button type="button" className="plain" onClick={onNext}>
          Play again
        </button>
      </div>
      <div className="flash" aria-hidden="true" />
    </div>
  );
}

export function EndingScreen({ girl, save, onPart, onRestart }: { girl: Girl; save: SaveData; onPart: (part: EndingPart) => void; onRestart: () => void }) {
  const { done, skipped, choices } = save;
  const makeover = useMemo<Makeover>(() => ({ done, skipped, choices }), [done, skipped, choices]);
  if (save.ending === 'drive') return <Drive girl={girl} makeover={makeover} onNext={() => onPart('meet')} />;
  if (save.ending === 'meet') return <Meet girl={girl} makeover={makeover} onNext={() => onPart('photo')} />;
  return <Photo girl={girl} makeover={makeover} onNext={onRestart} />;
}
