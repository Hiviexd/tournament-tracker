// ? Ported from lodash, hence the ugliness

/** Latin letters that don't decompose into a base letter plus accents */
const LATIN_LETTERS = new Map([
    ["Æ", "Ae"],
    ["æ", "ae"],
    ["Ð", "D"],
    ["ð", "d"],
    ["Ø", "O"],
    ["ø", "o"],
    ["Þ", "Th"],
    ["þ", "th"],
    ["ß", "ss"],
    ["Đ", "D"],
    ["đ", "d"],
    ["Ħ", "H"],
    ["ħ", "h"],
    ["ı", "i"],
    ["Ĳ", "IJ"],
    ["ĳ", "ij"],
    ["ĸ", "k"],
    ["Ŀ", "L"],
    ["ŀ", "l"],
    ["Ł", "L"],
    ["ł", "l"],
    ["ŉ", "n"],
    ["Ŋ", "N"],
    ["ŋ", "n"],
    ["Œ", "Oe"],
    ["œ", "oe"],
    ["Ŧ", "T"],
    ["ŧ", "t"],
    ["ſ", "s"],
]);

const COMBINING_MARKS = /[\u0300-\u036f\ufe20-\ufe2f\u20d0-\u20ff]/g;

const BREAK = "\\x00-\\x2f:-@\\[-`{-\\xbf\\xd7\\xf7\\u1680\\u180e\\u2000-\\u206f\\u3000\\ufeff";
const DINGBAT = "\\u2700-\\u27bf";
const ASTRAL = "\\u{10000}-\\u{10ffff}";
/** Letters from other scripts, treated as caseless when splitting words, e.g. Cyrillic or Japanese */
const OTHER = `[^${BREAK}${DINGBAT}${ASTRAL}\\ud800-\\udfffA-Za-z\\d]`;
const FLAG = "[\\u{1f1e6}-\\u{1f1ff}]{2}";
const EMOJI_MODIFIERS = "[\\ufe0e\\ufe0f]?[\\u{1f3fb}-\\u{1f3ff}]?";

const WORDS = new RegExp(
    [
        `[A-Z]?[a-z]+(?=[${BREAK}A-Z]|$)`,
        `(?:[A-Z]|${OTHER})+(?=[${BREAK}]|[A-Z](?:[a-z]|${OTHER})|$)`,
        `[A-Z]?(?:[a-z]|${OTHER})+`,
        "[A-Z]+",
        "\\d*(?:1ST|2ND|3RD|(?![123])\\dTH)(?=\\b|[a-z_])",
        "\\d*(?:1st|2nd|3rd|(?![123])\\dth)(?=\\b|[A-Z_])",
        "\\d+",
        `(?:[${DINGBAT}]|${FLAG}|[${ASTRAL}])${EMOJI_MODIFIERS}` +
            `(?:\\u200d(?:[^${ASTRAL}\\ud800-\\udfff]|${FLAG}|[${ASTRAL}])${EMOJI_MODIFIERS})*`,
    ].join("|"),
    "gu",
);

/** Uppercases the first letter and lowercases the rest */
export function capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

/**
 * Turns an identifier or free text into space-separated, capitalized words, dropping accents and punctuation
 * @example 
 * startCase("reviewOngoing") // "Review Ongoing"
 * startCase("hosting_ban") // "Hosting Ban"
 */
export function startCase(value: string | null | undefined): string {
    const plain = (value ?? "")
        .replace(/[\u00c0-\u017f]/g, (letter) => LATIN_LETTERS.get(letter) ?? letter.normalize("NFD"))
        .replace(COMBINING_MARKS, "")
        .replace(/['\u2019]/g, "");

    // Emoji joined by a zero-width joiner count as one leading character
    return (plain.match(WORDS) ?? [])
        .map((word) => word.replace(/^(?:.*\u200d.*|.)/su, (first) => first.toUpperCase()))
        .join(" ");
}
