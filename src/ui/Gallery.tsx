/**
 * The art gallery: every look side by side, drawn by the browser itself. For judging the art on a
 * real phone: messy vs finished, three hair types on one head, and all five girls.
 *
 * @author Krish Kowli
 */
import { useEffect, useState } from 'react';
import { composeSvg, makeContext, PRESET_LAYERS, type RigOptions } from '../art/rig';
import type { Girl, HairType, RigPreset } from '../art/types';
import { ART_TEST_GIRL, getGirl, GIRLS } from '../data/girls';
import { SKIN_TONES } from '../data/skinTones';

function Portrait({ girl, preset, options, label }: { girl: Girl; preset: RigPreset; options?: RigOptions; label: string }) {
  const [url, setUrl] = useState('');
  const key = JSON.stringify([girl.id, preset, options]);
  useEffect(() => {
    const [, , opts] = JSON.parse(key) as [string, string, RigOptions | null];
    const svg = composeSvg(makeContext(girl, { ...(opts ?? {}), uid: 'g' }), PRESET_LAYERS[preset], { width: 900 });
    const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [girl, preset, key]);
  return (
    <figure className="portrait">
      {url ? <img src={url} alt={label} /> : <div className="portrait-empty" />}
      <figcaption>{label}</figcaption>
    </figure>
  );
}

const HAIR: HairType[] = ['straight', 'curly', 'coily'];
const PRESETS: RigPreset[] = ['messy', 'finished'];

export function Gallery() {
  const girl = getGirl(ART_TEST_GIRL);
  return (
    <div className="gallery">
      <header className="topbar">
        <div>
          <span className="badge">Art gallery</span>
          <h1>Judge the art</h1>
          <p>Every picture is drawn live from the same rig.</p>
        </div>
        <a className="chip" href="#play">
          Back to the test
        </a>
      </header>

      <h2>{girl.name}: before and after</h2>
      <div className="grid two">
        {PRESETS.map((p) => (
          <Portrait key={p} girl={girl} preset={p} label={p === 'messy' ? 'Very bad day' : 'Finished'} />
        ))}
      </div>

      <h2>Three hair types, one head</h2>
      <div className="grid three">
        {PRESETS.flatMap((p) => HAIR.map((h) => <Portrait key={`${p}-${h}`} girl={girl} preset={p} options={{ hairType: h }} label={`${h}, ${p}`} />))}
      </div>

      <h2>All five girls</h2>
      <div className="grid five">
        {PRESETS.flatMap((p) => GIRLS.map((g) => <Portrait key={`${p}-${g.id}`} girl={g} preset={p} label={`${g.name}, ${p}`} />))}
      </div>

      <h2>One face, five skin tones</h2>
      <div className="grid five">
        {SKIN_TONES.map((t) => (
          <Portrait key={t.id} girl={girl} preset="finished" options={{ toneId: t.id }} label={t.label} />
        ))}
      </div>
    </div>
  );
}
