import { isSoundKey, type SoundKey } from "./soundOptions";

const SOUND_FILES: Record<SoundKey, string> = {
  fail1: "/sounds/fail1.mp3",
  fail2: "/sounds/fail2.mp3",
  fail3: "/sounds/fail3.mp3",
};

export function playNotFoundSound(soundKey: string): void {
  if (!isSoundKey(soundKey) || typeof Audio === "undefined") return;
  const audio = new Audio(SOUND_FILES[soundKey]);
  void audio.play().catch(() => {
    // Browsers may defer audio until the operator interacts with the page.
  });
}
