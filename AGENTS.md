# Agent guidelines

## Translations

LLM-generated translations are welcome. When you add or change a user-facing string, translate it into every language in `public/locales/` in the same change instead of leaving it for a human translator.

- `public/locales/en/translation.json` is the source of truth. Its keys are the English text, and code looks them up with `t("...")`.
- Every other locale should have the same keys, including the nested `errors` object.
- Keep i18next placeholders (`{{count}}`, `{{room}}`) and inline tags (`<b>...</b>`) exactly as they are in the English value.
- Reuse the wording a locale already has for game terms such as round, team, buzzer and Final Round.
- Native speakers are welcome to correct machine translations at any time.
