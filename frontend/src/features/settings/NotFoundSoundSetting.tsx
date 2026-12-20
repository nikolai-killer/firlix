import { useEffect, useRef, useState } from "react";
import { ApiError, apiRequest } from "../../api/client";
import { FormField } from "../../components/FormField";
import { useLocale } from "../../i18n/LocaleContext";
import { catalogMessage, displayMessage, serverMessage, type LocalizedMessage } from "../../i18n/messageState";
import { SOUND_OPTIONS, isSoundKey, type SoundKey } from "../scanning/soundOptions";

interface PreferenceResponse {
  soundKey: string;
}

interface NotFoundSoundSettingProps {
  csrfToken: string;
  onSoundChange?: (soundKey: SoundKey) => void;
}

export function NotFoundSoundSetting({ csrfToken, onSoundChange }: NotFoundSoundSettingProps) {
  const { locale, t } = useLocale();
  const [soundKey, setSoundKey] = useState<SoundKey>("fail1");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<LocalizedMessage | null>(null);
  const [error, setError] = useState<LocalizedMessage | null>(null);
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
        if (!active) return;
        setError(reason instanceof ApiError
          ? serverMessage(reason.message, reason.locale, "sound.setting.error.load")
          : catalogMessage("sound.setting.error.load"));
      });
    return () => { active = false; };
  }, []);

  async function changeSound(nextKey: string) {
    if (!isSoundKey(nextKey) || nextKey === soundKey || saving) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const saved = await apiRequest<PreferenceResponse>("/preferences/not-found-sound", {
        method: "PUT",
        body: JSON.stringify({ soundKey: nextKey }),
      }, csrfToken);
      if (!isSoundKey(saved.soundKey)) {
        setError(catalogMessage("sound.setting.error.unsupported"));
        return;
      }
      setSoundKey(saved.soundKey);
      onSoundChange?.(saved.soundKey);
      setStatus(catalogMessage("sound.setting.status"));
    } catch (reason) {
      setError(reason instanceof ApiError
        ? serverMessage(reason.message, reason.locale, "sound.setting.error.save")
        : catalogMessage("sound.setting.error.save"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="sound-setting" aria-labelledby="sound-setting-title">
      <div className="sound-setting__copy">
        <h2 id="sound-setting-title">{t("sound.setting.title")}</h2>
        <p>{t("sound.setting.intro")}</p>
      </div>
      <FormField id="not-found-sound" label={t("sound.setting.label")}>
        <select
          id="not-found-sound"
          name="notFoundSound"
          value={soundKey}
          disabled={saving}
          onChange={(event) => void changeSound(event.target.value)}
        >
          {SOUND_OPTIONS.map((option) => <option value={option.key} key={option.key}>{t(option.labelKey)}</option>)}
        </select>
      </FormField>
      {saving && <p role="status" aria-live="polite">{t("sound.setting.loading")}</p>}
      {status && <p className="inline-success" role="status" aria-live="polite">{displayMessage(locale, status)}</p>}
      {error && <p className="form-alert" role="alert">{displayMessage(locale, error)}</p>}
    </section>
  );
}
