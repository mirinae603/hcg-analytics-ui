// "Copy answer" pastes clean text into an email or a chat (aiFormat.plainText): no markdown
// marks, and the unchecked-figures caveat the backend writes into the text is kept, which is the
// reason it is in the text at all. Run: npm run test:chat
import test from "node:test";
import assert from "node:assert/strict";
import { plainText } from "../../src/lib/aiFormat.ts";

const answer = "⚠️ _Some figures in this answer could not be checked against the data._\n\n**Unit A** holds the most idle stock at **₹1.26 Cr**.\n\n## Why\n\n- Slow movers in `oncology`\n- Two late uploads\n\n> Restated in August.";

test("the plain text has no markdown marks", () => {
  const t = plainText(answer);
  assert.doesNotMatch(t, /\*\*|__|`|^#+\s|^>\s/m);
  assert.match(t, /Unit A holds the most idle stock at ₹1\.26 Cr\./);
  assert.match(t, /^• Slow movers in oncology$/m);
  assert.match(t, /^Why$/m);
});

test("the caveat sentence is kept", () => {
  assert.match(plainText(answer), /Some figures in this answer could not be checked against the data\./);
});

test("numbered lists keep their numbers", () => {
  assert.equal(plainText("1. **Oncology** added ₹0.52 Cr\n2. New brands"), "1. Oncology added ₹0.52 Cr\n2. New brands");
});
