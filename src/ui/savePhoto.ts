/**
 * Keep the photo: the phone's share sheet where there is one (that is where "Save Image" lives on an
 * iPhone), otherwise a normal download. Returns what to tell the player.
 *
 * @author Krish Kowli
 */
export async function savePhoto(blob: Blob, name: string): Promise<string> {
  const file = new File([blob], name, { type: blob.type });
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'A keeper.';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'Changed your mind? It is still here.';
      // The share sheet is still opening from the first tap.
      if (e instanceof DOMException && e.name === 'InvalidStateError') return 'One moment, it is on its way.';
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'Saved to your downloads. You can also press and hold the photo.';
}
