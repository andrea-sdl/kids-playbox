import { addStrings, LANGUAGES } from '../shared/i18n.js';

// Each row keeps the five versions of a short game instruction together.
export function words(namespace, rows) {
  for (const [index, language] of LANGUAGES.entries()) {
    const dictionary = {};
    for (const [key, values] of Object.entries(rows)) dictionary[namespace + '.' + key] = values[index];
    addStrings({ [language.code]: dictionary });
  }
}
