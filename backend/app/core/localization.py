"""Request-scoped locale resolution and translation helpers."""

from __future__ import annotations

from contextvars import ContextVar
from typing import Any

SUPPORTED_LOCALES = frozenset({"de", "en"})
DEFAULT_LOCALE = "de"

_request_locale: ContextVar[str] = ContextVar("request_locale", default=DEFAULT_LOCALE)

_TRANSLATIONS: dict[str, dict[str, str]] = {
    "de": {
        "api.request_invalid": "Die Anfrage enthält ungültige Werte.",
        "api.unexpected_error": "Ein unerwarteter Serverfehler ist aufgetreten.",
        "api.database_unavailable": "Die Datenbank ist vorübergehend nicht verfügbar.",
        "api.request_failed": "Die Anfrage konnte nicht abgeschlossen werden.",
        "auth.invalid_credentials": "Ungültiger Benutzername oder ungültiges Passwort.",
        "auth.authentication_required": "Authentifizierung ist erforderlich.",
        "auth.origin_forbidden": "Der Anfrageursprung ist nicht erlaubt.",
        "auth.csrf_invalid": "Ein gültiges CSRF-Token ist erforderlich.",
        "auth.rate_limited": "Zu viele Anmeldeversuche. Bitte versuche es später erneut.",
        "catalog.company_name_blank": "Der Firmenname darf nicht leer sein.",
        "catalog.discount_range": "Der Rabatt muss zwischen 0 und 100 liegen.",
        "catalog.priority_finite": "Die Priorität muss ein endlicher numerischer Wert sein.",
        "catalog.priority_invalid": "Die Priorität muss positiv sein und höchstens zwei Nachkommastellen haben.",
        "catalog.priority_duplicate": "Die Priorität wird bereits von einer anderen Firma verwendet.",
        "catalog.field_blank": "{label} darf nicht leer sein.",
        "catalog.net_price_invalid": "Der Nettopreis muss eine nichtnegative endliche Dezimalzahl sein.",
        "catalog.company_fields_null": "Firmenfelder dürfen nicht null sein.",
        "catalog.item_fields_null": "Katalogartikelfelder dürfen nicht null sein.",
        "catalog.not_found.company": "Die Firma wurde nicht gefunden.",
        "catalog.not_found.item": "Der Katalogartikel wurde nicht gefunden.",
        "catalog.conflict.company": "Die Firma kollidiert mit einem vorhandenen Katalogeintrag.",
        "catalog.conflict.article": "Die Artikelnummer wird von dieser Firma bereits verwendet.",
        "catalog.conflict.ean": "Die EAN wird von dieser Firma bereits verwendet.",
        "catalog.conflict.article_or_ean": "Artikelnummer oder EAN wird von dieser Firma bereits verwendet.",
        "catalog.label.article_number": "Artikelnummer",
        "catalog.label.description": "Beschreibung",
        "catalog.label.ean": "EAN",
        "catalog.label.net_price": "Nettopreis",
        "imports.row_prefix": "Zeile {line_number}: {reason}",
        "imports.repeated_line": "Die Zeilennummer wird in der Anfrage wiederholt.",
        "imports.duplicate_ean": "EAN {ean} ist bereits in Importzeile {line_number} vorhanden.",
        "imports.database_unavailable": "Die Datenbank ist vorübergehend nicht verfügbar; keine Importzeilen wurden gespeichert.",
        "imports.preview_database_unavailable": "Die Datenbank ist vorübergehend nicht verfügbar. Die Importvorschau konnte nicht erstellt werden.",
        "imports.headers_blank": "Die Datei enthält keine Kopfzeile.",
        "imports.header_invalid_csv": "Die Kopfzeile ist kein gültiges CSV.",
        "imports.header_missing": "Erforderliche Spalten fehlen: {columns}.",
        "imports.header_repeated": "Spalten dürfen nicht wiederholt werden: {columns}.",
        "imports.header_unexpected": "Unerwartete Spalten: {columns}.",
        "imports.no_data_rows": "Die Datei enthält keine Datenzeilen.",
        "imports.bad_encoding": "Die Datei muss UTF-8 oder UTF-16 mit BOM-kodiert sein.",
        "imports.invalid_unicode": "Die Datei enthält eine ungültige Unicode-Kodierung.",
        "imports.invalid_csv": "Ungültiges CSV in Datenzeile {line_number}.",
        "imports.invalid_column_count": "Ungültige Spaltenzahl: erwartet 4, erhalten {count}.",
        "imports.field_blank": "{header} darf nicht leer sein.",
        "imports.netto_invalid": "Netto muss eine nichtnegative Dezimalzahl mit Dezimalpunkt sein.",
        "imports.netto_parse_error": "Netto enthält keinen gültigen Dezimalwert.",
        "imports.netto_nonfinite": "Netto muss ein endlicher Wert ab 0 sein.",
        "imports.duplicate_row": "Doppelte Zeile; entspricht Datenzeile {line_number}.",
        "imports.duplicate_ean_row": "EAN wird bereits in Datenzeile {line_number} verwendet.",
        "preferences.sound_unavailable": "Der ausgewählte Sound ist nicht verfügbar.",
        "preferences.database_unavailable": "Die Datenbank ist vorübergehend nicht verfügbar.",
        "scanning.session_not_found": "Die Inventur-Session wurde nicht gefunden.",
        "scanning.database_unavailable": "Die Datenbank ist vorübergehend nicht verfügbar. Der Scan wurde nicht gespeichert; bitte scanne erneut, wenn der Dienst wieder verfügbar ist.",
        "scanning.request_id_conflict": "Diese Anfrage-ID wurde bereits für einen anderen Scan verwendet.",
        "scanning.scan_undo_stale": "Der Scan kann nicht rückgängig gemacht werden, weil er nicht der neueste ist.",
        "scanning.undo_unavailable": "Der Scan konnte nicht rückgängig gemacht werden. Versuche es erneut, sobald der Dienst wieder verfügbar ist.",
        "scanning.count_correction_stale": "Für diesen Artikel können nicht mehr genügend Stück entfernt werden. Es wurde keine Menge entfernt.",
        "scanning.count_correction_request_conflict": "Diese Anfrage-ID wurde bereits für eine andere Zählkorrektur verwendet.",
        "scanning.count_correction_unavailable": "Die Zählkorrektur konnte nicht bestätigt werden. Versuche es erneut.",
        "sessions.session_not_found": "Die angeforderte Session wurde nicht gefunden.",
        "sessions.name_invalid": "Der Sessionname muss 1 bis 200 nicht aus Leerzeichen bestehende Zeichen enthalten.",
        "session_summaries.session_not_found": "Die Inventur-Session wurde nicht gefunden.",
        "session_import.header": "Wähle eine exportierte Firlix-Session-Zusammenfassung (CSV).",
        "session_import.encoding": "Speichere die CSV-Datei als UTF-8 oder UTF-16 mit BOM.",
        "session_import.file_too_large": "Die CSV-Datei darf höchstens 5 MB groß sein.",
        "session_import.row": "Die CSV-Zeile ist ungültig oder enthält nicht alle erforderlichen Angaben.",
        "session_import.empty": "Die Datei enthält keine Artikel zum Importieren. Erstelle stattdessen eine neue Session.",
        "session_import.footer": "Die abschließende Zeile mit dem Gesamtpreis fehlt.",
        "session_import.quantity": "Die Anzahl muss eine positive ganze Zahl bis 2147483647 sein.",
        "session_import.price": "Der Preis ist ungültig. Verwende einen nichtnegativen Betrag mit höchstens zwei Nachkommastellen oder bei unterschiedlichen Stückpreisen «Varies».",
        "session_import.total": "Der Gesamtpreis stimmt nicht mit den angegebenen Werten überein.",
        "session_import.catalog_match": "Lieferant, Artikelnummer und EAN müssen genau einem Katalogartikel entsprechen.",
        "session_import.duplicate": "Dieser Katalogartikel ist bereits in einer früheren Zeile enthalten.",
        "boundary.invalid_host": "Dieser API-Host ist nicht konfiguriert.",
        "boundary.origin_forbidden": "Der Anfrageursprung ist nicht erlaubt.",
        "validation.session_name_blank": "Der Sessionname darf nicht leer sein.",
        "validation.string_too_short": "Der Wert muss mindestens {min_length} Zeichen enthalten.",
        "validation.string_too_long": "Der Wert darf höchstens {max_length} Zeichen enthalten.",
        "validation.greater_than": "Der Wert muss größer als {gt} sein.",
        "validation.greater_than_equal": "Der Wert muss größer oder gleich {ge} sein.",
        "validation.less_than": "Der Wert muss kleiner als {lt} sein.",
        "validation.less_than_equal": "Der Wert muss kleiner oder gleich {le} sein.",
        "validation.uuid": "Es muss eine gültige UUID sein.",
        "validation.decimal": "Es muss eine gültige Dezimalzahl sein.",
        "validation.literal": "Der Wert ist ungültig.",
        "validation.missing": "Das Feld ist erforderlich.",
        "validation.string_type": "Der Wert muss Text sein.",
        "validation.integer": "Der Wert muss eine ganze Zahl sein.",
        "validation.number": "Der Wert muss eine Zahl sein.",
        "validation.boolean": "Der Wert muss ein Wahrheitswert sein.",
        "validation.list": "Der Wert muss eine Liste sein.",
        "validation.list_too_short": "Die Liste muss mindestens {min_length} Einträge enthalten.",
        "validation.list_too_long": "Die Liste darf höchstens {max_length} Einträge enthalten.",
        "validation.object": "Der Wert muss ein Objekt sein.",
        "validation.pattern": "Der Wert hat nicht das erforderliche Format.",
        "validation.date": "Der Wert muss ein gültiges Datum sein.",
        "validation.json": "Die Anfrage enthält kein gültiges JSON.",
        "validation.finite": "Der Wert muss eine endliche Zahl sein.",
        "validation.multiple": "Der Wert muss ein Vielfaches von {multiple_of} sein.",
        "validation.generic": "Der Wert ist ungültig.",
    },
    "en": {
        "api.request_invalid": "The request contains invalid values.",
        "api.unexpected_error": "An unexpected server error occurred.",
        "api.database_unavailable": "The database is temporarily unavailable.",
        "api.request_failed": "The request could not be completed.",
        "auth.invalid_credentials": "Invalid username or password.",
        "auth.authentication_required": "Authentication is required.",
        "auth.origin_forbidden": "The request origin is not allowed.",
        "auth.csrf_invalid": "A valid CSRF token is required.",
        "auth.rate_limited": "Too many login attempts. Try again later.",
        "catalog.company_name_blank": "Company name must not be blank.",
        "catalog.discount_range": "Discount must be between 0 and 100.",
        "catalog.priority_finite": "Priority must be a finite numeric value.",
        "catalog.priority_invalid": "Priority must be positive and use at most two decimal places.",
        "catalog.priority_duplicate": "Priority is already used by another company.",
        "catalog.field_blank": "{label} must not be blank.",
        "catalog.net_price_invalid": "Net price must be a nonnegative finite decimal.",
        "catalog.company_fields_null": "Company fields cannot be null.",
        "catalog.item_fields_null": "Catalog item fields cannot be null.",
        "catalog.not_found.company": "Company was not found.",
        "catalog.not_found.item": "Catalog item was not found.",
        "catalog.conflict.company": "The company conflicts with an existing catalog record.",
        "catalog.conflict.article": "Article number is already used by this company.",
        "catalog.conflict.ean": "EAN is already used by this company.",
        "catalog.conflict.article_or_ean": "Article number or EAN is already used by this company.",
        "catalog.label.article_number": "Article number",
        "catalog.label.description": "Description",
        "catalog.label.ean": "EAN",
        "catalog.label.net_price": "Net price",
        "imports.row_prefix": "Line {line_number}: {reason}",
        "imports.repeated_line": "The line number is repeated in the request.",
        "imports.duplicate_ean": "EAN {ean} is already present on import line {line_number}.",
        "imports.database_unavailable": "The database is temporarily unavailable; no import rows were saved.",
        "imports.preview_database_unavailable": "The database is temporarily unavailable. The import preview could not be created.",
        "imports.headers_blank": "The file does not contain a header row.",
        "imports.header_invalid_csv": "The header row is not valid CSV.",
        "imports.header_missing": "Required columns are missing: {columns}.",
        "imports.header_repeated": "Columns must not be repeated: {columns}.",
        "imports.header_unexpected": "Unexpected columns: {columns}.",
        "imports.no_data_rows": "The file contains no data rows.",
        "imports.bad_encoding": "The file must be encoded as UTF-8 or UTF-16 with a BOM.",
        "imports.invalid_unicode": "The file contains invalid Unicode encoding.",
        "imports.invalid_csv": "Invalid CSV in data row {line_number}.",
        "imports.invalid_column_count": "Invalid column count: expected 4, received {count}.",
        "imports.field_blank": "{header} must not be blank.",
        "imports.netto_invalid": "Netto must be a nonnegative decimal with a decimal point.",
        "imports.netto_parse_error": "Netto does not contain a valid decimal value.",
        "imports.netto_nonfinite": "Netto must be a finite value of at least 0.",
        "imports.duplicate_row": "Duplicate row; matches data row {line_number}.",
        "imports.duplicate_ean_row": "EAN is already used in data row {line_number}.",
        "preferences.sound_unavailable": "The selected sound is not available.",
        "preferences.database_unavailable": "The database is temporarily unavailable.",
        "scanning.session_not_found": "The inventory session was not found.",
        "scanning.database_unavailable": "The database is temporarily unavailable. The scan was not saved; please rescan when service returns.",
        "scanning.request_id_conflict": "This request ID was already used for a different scan.",
        "scanning.scan_undo_stale": "The scan cannot be undone because it is no longer the latest one.",
        "scanning.undo_unavailable": "Could not undo the scan. Try again when the service is available.",
        "scanning.count_correction_stale": "There are no longer enough removable units for this item. No units were removed.",
        "scanning.count_correction_request_conflict": "This request ID was already used for a different count correction.",
        "scanning.count_correction_unavailable": "The count correction could not be confirmed. Try again.",
        "sessions.session_not_found": "The requested session was not found.",
        "sessions.name_invalid": "Session name must contain 1 to 200 non-whitespace characters.",
        "session_summaries.session_not_found": "The inventory session was not found.",
        "session_import.header": "Choose an exported Firlix session summary (CSV).",
        "session_import.encoding": "Save the CSV as UTF-8 or UTF-16 with a BOM.",
        "session_import.file_too_large": "The CSV file must be 5 MB or smaller.",
        "session_import.row": "The CSV row is invalid or is missing required values.",
        "session_import.empty": "The file has no items to import. Create a new session instead.",
        "session_import.footer": "The final row with the total price is missing.",
        "session_import.quantity": "The quantity must be a positive whole number up to 2147483647.",
        "session_import.price": "The price is invalid. Use a nonnegative amount with up to two decimal places, or ‘Varies’ for differing unit prices.",
        "session_import.total": "The total price does not match the given values.",
        "session_import.catalog_match": "The supplier, article number, and EAN must match exactly one catalog item.",
        "session_import.duplicate": "This catalog item already appears in an earlier row.",
        "boundary.invalid_host": "This API host is not configured.",
        "boundary.origin_forbidden": "The request origin is not allowed.",
        "validation.session_name_blank": "Session name must not be blank.",
        "validation.string_too_short": "The value must contain at least {min_length} characters.",
        "validation.string_too_long": "The value must contain at most {max_length} characters.",
        "validation.greater_than": "The value must be greater than {gt}.",
        "validation.greater_than_equal": "The value must be greater than or equal to {ge}.",
        "validation.less_than": "The value must be less than {lt}.",
        "validation.less_than_equal": "The value must be less than or equal to {le}.",
        "validation.uuid": "Input should be a valid UUID.",
        "validation.decimal": "Input should be a valid decimal.",
        "validation.literal": "Input should be a valid value.",
        "validation.missing": "Field required.",
        "validation.string_type": "Input should be a valid string.",
        "validation.integer": "Input should be a valid integer.",
        "validation.number": "Input should be a valid number.",
        "validation.boolean": "Input should be a valid boolean.",
        "validation.list": "Input should be a valid list.",
        "validation.list_too_short": "List should have at least {min_length} items.",
        "validation.list_too_long": "List should have at most {max_length} items.",
        "validation.object": "Input should be a valid object.",
        "validation.pattern": "Input does not match the required format.",
        "validation.date": "Input should be a valid date.",
        "validation.json": "Request body is not valid JSON.",
        "validation.finite": "Input should be a finite number.",
        "validation.multiple": "Input should be a multiple of {multiple_of}.",
        "validation.generic": "Input is invalid.",
    },
}


def resolve_request_locale(accept_language: str | None) -> str:
    """Return the supported locale requested by the client, defaulting to German."""

    if not accept_language:
        return DEFAULT_LOCALE

    best_locale = DEFAULT_LOCALE
    best_q = -1.0
    for raw_part in accept_language.split(","):
        part = raw_part.strip()
        if not part:
            continue
        language_range, *parameters = part.split(";")
        primary = language_range.strip().lower().split("-", 1)[0]
        quality = 1.0
        for parameter in parameters:
            parameter = parameter.strip()
            if parameter.startswith("q="):
                try:
                    quality = float(parameter[2:])
                except ValueError:
                    quality = 0.0
                break
        if primary in SUPPORTED_LOCALES and quality > best_q:
            best_q = quality
            best_locale = primary
    return best_locale if best_q >= 0 else DEFAULT_LOCALE


class RequestLocaleMiddleware:
    """Set the request locale in a context variable for the duration of one request."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = {key.lower(): value for key, value in scope.get("headers", [])}
        header = headers.get(b"accept-language")
        token = _request_locale.set(resolve_request_locale(header.decode("latin-1") if header else None))
        try:
            await self.app(scope, receive, send)
        finally:
            _request_locale.reset(token)


def current_locale() -> str:
    return _request_locale.get()


def translate(key: str, **kwargs: object) -> str:
    """Return the localized message for the active request locale."""

    locale = current_locale()
    template = _TRANSLATIONS.get(locale, _TRANSLATIONS[DEFAULT_LOCALE]).get(key)
    if template is None:
        template = _TRANSLATIONS[DEFAULT_LOCALE].get(key, key)
    return template.format(**kwargs)


def localize_validation_error(error: dict[str, Any]) -> str:
    """Translate one validation error entry while preserving interpolation data."""

    error_type = str(error.get("type", ""))
    message = str(error.get("msg", ""))
    ctx = error.get("ctx") or {}
    if "Session name must contain 1 to 200 non-whitespace characters." in message:
        return translate("sessions.name_invalid")
    if "Session name must not be blank." in message:
        return translate("validation.session_name_blank")
    if error_type in {"missing", "missing_argument", "missing_keyword_only_argument"}:
        return translate("validation.missing")
    if error_type == "string_too_short":
        return translate("validation.string_too_short", min_length=ctx.get("min_length", 1))
    if error_type == "string_too_long":
        return translate("validation.string_too_long", max_length=ctx.get("max_length", 0))
    if error_type in {"too_short", "list_too_short"}:
        return translate("validation.list_too_short", min_length=ctx.get("min_length", 0))
    if error_type in {"too_long", "list_too_long"}:
        return translate("validation.list_too_long", max_length=ctx.get("max_length", 0))
    if error_type in {"greater_than", "greater_than_equal", "less_than", "less_than_equal"}:
        return translate(
            {
                "greater_than": "validation.greater_than",
                "greater_than_equal": "validation.greater_than_equal",
                "less_than": "validation.less_than",
                "less_than_equal": "validation.less_than_equal",
            }[error_type],
            gt=ctx.get("gt", 0),
            ge=ctx.get("ge", 0),
            lt=ctx.get("lt", 0),
            le=ctx.get("le", 0),
        )
    if error_type in {"uuid_parsing", "uuid_type"}:
        return translate("validation.uuid")
    if error_type in {"decimal_parsing", "decimal_type", "decimal_whole_digits", "decimal_max_digits", "decimal_max_places"}:
        return translate("validation.decimal")
    if error_type in {"literal_error", "enum", "union_tag_invalid", "union_tag_not_found"}:
        return translate("validation.literal")
    if error_type in {"string_type"}:
        return translate("validation.string_type")
    if error_type in {"int_parsing", "int_type"}:
        return translate("validation.integer")
    if error_type in {"float_parsing", "float_type"}:
        return translate("validation.number")
    if error_type in {"bool_parsing", "bool_type"}:
        return translate("validation.boolean")
    if error_type in {"list_type"}:
        return translate("validation.list")
    if error_type in {"dict_type", "model_type"}:
        return translate("validation.object")
    if error_type == "string_pattern_mismatch":
        return translate("validation.pattern")
    if error_type in {"date_parsing", "datetime_parsing", "date_from_datetime_parsing"}:
        return translate("validation.date")
    if error_type == "json_invalid":
        return translate("validation.json")
    if error_type == "finite_number":
        return translate("validation.finite")
    if error_type == "multiple_of":
        return translate("validation.multiple", multiple_of=ctx.get("multiple_of", 1))
    return translate("validation.generic")


def localize_validation_message(message: str, *, ctx: dict[str, object] | None = None) -> str:
    """Translate a plain validation message using the active locale."""

    return localize_validation_error({"msg": message, "ctx": ctx or {}})
