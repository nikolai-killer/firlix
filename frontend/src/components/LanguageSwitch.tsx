import { useLocale } from "../i18n/LocaleContext";

export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { locale, setLocale, t } = useLocale();
  const classes = ["language-switch", className].filter(Boolean).join(" ");

  return (
    <fieldset className={classes}>
      <legend className="visually-hidden">{t("locale.switch.groupLabel")}</legend>
      <label className={`language-switch__option${locale === "de" ? " is-active" : ""}`}>
        <input
          checked={locale === "de"}
          name="locale"
          type="radio"
          value="de"
          onChange={() => setLocale("de")}
        />
        <span>{t("locale.switch.de")}</span>
      </label>
      <label className={`language-switch__option${locale === "en" ? " is-active" : ""}`}>
        <input
          checked={locale === "en"}
          name="locale"
          type="radio"
          value="en"
          onChange={() => setLocale("en")}
        />
        <span>{t("locale.switch.en")}</span>
      </label>
    </fieldset>
  );
}
