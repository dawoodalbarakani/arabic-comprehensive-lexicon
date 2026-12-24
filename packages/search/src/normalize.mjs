export const NORMALIZATION_VERSION = "ACL-SEARCH-1.0.0-draft";

const STRICT_MARKS = /[\u064B-\u0652\u0656-\u065F\u0670]/gu;
const TATWEEL = /\u0640/gu;
const WHITESPACE = /\s+/gu;

export function normalizeStrict(input) {
  if (typeof input !== "string") {
    throw new TypeError("Search text must be a string");
  }

  return input
    .normalize("NFC")
    .replace(STRICT_MARKS, "")
    .replace(TATWEEL, "")
    .replace(WHITESPACE, " ")
    .trim()
    .toLowerCase();
}

const EXPANSIONS = [
  {
    id: "alif-fold",
    description: "تسوية أشكال الألف إلى الألف المجردة",
    apply: (value) => value.replace(/[أإآٱ]/gu, "ا"),
  },
  {
    id: "maqsura-fold",
    description: "تسوية الألف المقصورة إلى الياء",
    apply: (value) => value.replace(/ى/gu, "ي"),
  },
  {
    id: "ta-marbuta-fold",
    description: "تسوية التاء المربوطة إلى الهاء (تحويل منخفض الثقة)",
    apply: (value) => value.replace(/ة/gu, "ه"),
  },
];

export function normalizeExpanded(input, options = {}) {
  const strict = normalizeStrict(input);
  const keys = [];

  for (const expansion of EXPANSIONS) {
    if (options[expansion.id] !== true) continue;
    const value = expansion.apply(strict);
    if (value !== strict) {
      keys.push({
        value,
        transformation: expansion.id,
        description: expansion.description,
      });
    }
  }

  return keys;
}
