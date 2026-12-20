export const SOUND_OPTIONS = [
  { key: "fail1", labelKey: "sound.options.fail1" },
  { key: "fail2", labelKey: "sound.options.fail2" },
  { key: "fail3", labelKey: "sound.options.fail3" },
] as const;

export type SoundKey = (typeof SOUND_OPTIONS)[number]["key"];

export function isSoundKey(value: string): value is SoundKey {
  return SOUND_OPTIONS.some((option) => option.key === value);
}
