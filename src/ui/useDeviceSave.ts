/**
 * React hook for the on-device save: loads once, repairs unknown ids, writes on every change.
 *
 * @author Krish Kowli
 */
import { useEffect, useState } from 'react';
import { defaultSave, deviceStorage, loadSave, writeSave, type SaveData } from '../core/save';
import { LIPSTICKS } from '../data/lipsticks';
import { SKIN_TONES } from '../data/skinTones';
import { STEPS } from '../data/steps';

/** Drop ids the current data files no longer know about. */
export function reconcile(save: SaveData): SaveData {
  const d = defaultSave();
  return {
    ...save,
    completed: save.completed.filter((id) => STEPS.some((s) => s.id === id)),
    lipstickId: LIPSTICKS.some((l) => l.id === save.lipstickId) ? save.lipstickId : d.lipstickId,
    toneId: SKIN_TONES.some((t) => t.id === save.toneId) ? save.toneId : d.toneId,
  };
}

export function useDeviceSave(): [SaveData, React.Dispatch<React.SetStateAction<SaveData>>] {
  const [save, setSave] = useState<SaveData>(() => reconcile(loadSave(deviceStorage())));
  useEffect(() => {
    writeSave(deviceStorage(), save);
  }, [save]);
  return [save, setSave];
}
