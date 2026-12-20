import { useEffect, useRef, useState } from "react";
import { ApiError, apiRequest } from "../../api/client";
import { FormField } from "../../components/FormField";
import { SOUND_OPTIONS, isSoundKey, type SoundKey } from "../scanning/soundOptions";

interface PreferenceResponse {
  soundKey: string;
}

interface NotFoundSoundSettingProps {
  csrfToken: string;
  onSoundChange?: (soundKey: SoundKey) => void;
}

export function NotFoundSoundSetting({ csrfToken, onSoundChange }: NotFoundSoundSettingProps) {
  const [soundKey, setSoundKey] = useState<SoundKey>("fail1");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const onSoundChangeRef = useRef(onSoundChange);
  onSoundChangeRef.current = onSoundChange;

  useEffect(() => {
    let active = true;
    apiRequest<PreferenceResponse>("/preferences/not-found-sound")
      .then((preference) => {
        if (!active || !isSoundKey(preference.soundKey)) return;
        setSoundKey(preference.soundKey);
        onSoundChangeRef.current?.(preference.soundKey);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "The sound preference could not be loaded.");
      });
    return () => { active = false; };
  }, []);

  async function changeSound(nextKey: string) {
    if (!isSoundKey(nextKey) || nextKey === soundKey || saving) return;
    setSaving(true);
    setError("");
    setStatus("");
    try {
      const saved = await apiRequest<PreferenceResponse>("/preferences/not-found-sound", {
        method: "PUT",
        body: JSON.stringify({ soundKey: nextKey }),
      }, csrfToken);
      if (!isSoundKey(saved.soundKey)) throw new Error("The service returned an unsupported sound choice.");
      setSoundKey(saved.soundKey);
      onSoundChange?.(saved.soundKey);
      setStatus("Sound saved. The next unmatched scan will use it.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The sound preference could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="sound-setting" aria-labelledby="sound-setting-title">
      <div className="sound-setting__copy">
        <h2 id="sound-setting-title">Not-found sound</h2>
        <p>Used only when a barcode is not in the catalog. Changes apply to the next unmatched scan.</p>
      </div>
      <FormField id="not-found-sound" label="Not-found sound">
        <select
          id="not-found-sound"
          name="notFoundSound"
          value={soundKey}
          disabled={saving}
          onChange={(event) => void changeSound(event.target.value)}
        >
          {SOUND_OPTIONS.map((option) => <option value={option.key} key={option.key}>{option.label}</option>)}
        </select>
      </FormField>
      {saving && <p role="status" aria-live="polite">Saving sound…</p>}
      {status && <p className="inline-success" role="status" aria-live="polite">{status}</p>}
      {error && <p className="form-alert" role="alert">{error}</p>}
    </section>
  );
}
