"""Localized weekday headers and sheet title for the meal-plan exports."""

DEFAULT_LANG = "en"

# Index 0 = Sunday … 6 = Saturday (the same numbering as the `week_start_day` preference).
_DAY_NAMES: dict[str, tuple[str, ...]] = {
    "en": ("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"),
    "pl": ("Niedziela", "Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota"),
    "de": ("Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"),
    "fr": ("Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"),
    "es": ("Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"),
    "it": ("Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"),
    "pt": ("Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"),
}

_SHEET_TITLES: dict[str, str] = {
    "en": "Week Meal Planner",
    "pl": "Plan posiłków",
    "de": "Wochenplan",
    "fr": "Planning des repas",
    "es": "Plan de comidas",
    "it": "Piano pasti",
    "pt": "Plano de refeições",
}


def normalize_lang(lang: str | None) -> str:
    """`pt-BR` → `pt`; anything unsupported → English."""
    base = (lang or DEFAULT_LANG).split("-")[0].split("_")[0].lower()
    return base if base in _DAY_NAMES else DEFAULT_LANG


def day_headers(lang: str | None, week_start: int) -> list[str]:
    names = _DAY_NAMES[normalize_lang(lang)]
    return [names[(week_start + i) % 7] for i in range(7)]


def sheet_title(lang: str | None) -> str:
    return _SHEET_TITLES[normalize_lang(lang)]
