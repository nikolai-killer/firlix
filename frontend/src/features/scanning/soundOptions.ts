export const SOUND_OPTIONS = [
  { key: "fail1", label: "Bell" },
  { key: "fail2", label: "Soft chime" },
  { key: "fail3", label: "Short tone" },
] as const;

export type SoundKey = (typeof SOUND_OPTIONS)[number]["key"];

export function isSoundKey(value: string): value is SoundKey {
  return SOUND_OPTIONS.some((option) => option.key === value);
}
