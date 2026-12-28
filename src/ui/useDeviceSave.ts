/**
 * React hook for the on-device save: loads once, repairs what the current data files no longer
 * know, writes on every change.
 *
 * @author Krish Kowli
 */
import { useEffect, useState } from 'react';
import { repairProgress } from '../core/progress';
import { defaultSave, deviceStorage, loadSave, writeSave, type SaveData } from '../core/save';
import { CHOICE_KEYS } from '../data/choices';
import { GIRLS, isPlayable } from '../data/girls';
import { STEPS } from '../data/steps';

/** Drop ids the current data files no longer know about. */
export function reconcile(save: SaveData): SaveData {
  const girl = GIRLS.find((g) => g.id === save.girlId);
  if (!girl || !isPlayable(girl.id)) return defaultSave();
  const { done, skipped } = repairProgress(STEPS, save);
  const known: readonly string[] = CHOICE_KEYS;
  return {
    ...save,
    done: [...done],
    skipped: [...skipped],
    choices: Object.fromEntries(Object.entries(save.choices).filter(([key]) => known.includes(key))),
    ending: done.length === STEPS.length ? save.ending : 'drive',
  };
}

export function useDeviceSave(): [SaveData, React.Dispatch<React.SetStateAction<SaveData>>] {
  const [save, setSave] = useState<SaveData>(() => reconcile(loadSave(deviceStorage())));
  useEffect(() => {
    writeSave(deviceStorage(), save);
  }, [save]);
  return [save, setSave];
}
