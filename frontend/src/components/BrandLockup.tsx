import { useLocale } from "../i18n/LocaleContext";

export function BrandLockup() {
  const { t } = useLocale();

  return (
    <div className="brand-lockup" role="img" aria-label={t("shell.brand.lockup")}>
      <span className="brand-lockup__mark" aria-hidden="true">
        <img src="/Logo.png" alt="" />
      </span>
      <span className="brand-lockup__name">{t("shell.brand.name")}</span>
    </div>
  );
}
