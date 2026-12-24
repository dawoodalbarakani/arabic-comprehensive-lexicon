import test from "node:test";
import assert from "node:assert/strict";
import { normalizeExpanded, normalizeStrict } from "../src/normalize.mjs";

const vectors = [
  ["كَتَبَ", "كتب"],
  ["مُدَرِّسٌ", "مدرس"],
  ["مـكـتـبـة", "مكتبة"],
  ["أإآٱا", "أإآٱا"],
  ["على علي", "على علي"],
  ["مدرسة مدرَسه", "مدرسة مدرسه"],
  ["  بيت\t\nالمال  ", "بيت المال"],
  ["كلمة، كلمة.", "كلمة، كلمة."],
  ["OpenAI", "openai"],
  ["إيش", "إيش"],
];

for (const [input, expected] of vectors) {
  test(`STRICT: ${input}`, () => {
    assert.equal(normalizeStrict(input), expected);
  });
}

test("STRICT preserves composed maddah and hamza marks", () => {
  assert.equal(normalizeStrict("آ أُ إِ"), "آ أ إ");
});

test("EXPANDED is opt-in and reports transformations", () => {
  assert.deepEqual(normalizeExpanded("إلى"), []);
  assert.deepEqual(
    normalizeExpanded("إلى", { "alif-fold": true }),
    [{
      value: "الى",
      transformation: "alif-fold",
      description: "تسوية أشكال الألف إلى الألف المجردة",
    }],
  );
});

test("EXPANDED transformations are independent", () => {
  const keys = normalizeExpanded("مدرسة", { "ta-marbuta-fold": true });
  assert.equal(keys.length, 1);
  assert.equal(keys[0].value, "مدرسه");
  assert.equal(keys[0].transformation, "ta-marbuta-fold");
});
