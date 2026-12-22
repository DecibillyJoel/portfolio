import assert from "node:assert/strict";
import test from "node:test";
import * as fc from "fast-check";
import { segmentOf } from "../src/data/breadcrumbs.js";

const wordArb = fc
  .array(fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz"), { minLength: 1, maxLength: 8 })
  .map((letters) => letters.join(""));

test("segmentOf removes spaces and capitalises each word", () => {
  fc.assert(
    fc.property(fc.array(wordArb, { minLength: 1, maxLength: 6 }), (words) => {
      const name = words.join(" ");
      const segment = segmentOf(name);
      assert.equal(segment.includes(" "), false);
      assert.equal(segment.length, name.replaceAll(" ", "").length);
      for (const word of words) {
        const expected = word.charAt(0).toUpperCase() + word.slice(1);
        assert.equal(segment.includes(expected), true);
      }
    }),
  );
});
