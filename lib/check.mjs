// Self-check for the rule and suggestion logic. Run: npm run check
import assert from "node:assert/strict";
import { checkRecipients, rulePasses, runChecks, suggestConnectors } from "./api.ts";

const TA = ["ta-team@aws-lab.test"];

// Recipient rule: every to/cc/bcc must be approved; fails closed.
assert.equal(checkRecipients({ to: ["ta-team@aws-lab.test"] }, TA).allowed, true);
assert.equal(checkRecipients({ to: [" TA-Team@AWS-lab.test "] }, TA).allowed, true, "case and whitespace");
assert.equal(checkRecipients({ to: ["cs-class-2026@aws-lab.test"] }, TA).allowed, false);
assert.equal(checkRecipients({ to: TA, bcc: ["cs-class-2026@aws-lab.test"] }, TA).allowed, false, "bcc smuggling");
assert.equal(checkRecipients({ to: TA, cc: ["x@evil.test"] }, TA).allowed, false, "cc smuggling");
assert.equal(checkRecipients({}, TA).allowed, false, "no recipients");
assert.equal(checkRecipients({}, null).allowed, false, "no recipients, even with no rule");
assert.equal(checkRecipients({ to: ["anyone@x.test"] }, null).allowed, true, "baseline allows all");

// Before/after: the demo's pass condition from the brief.
const { rows, decisions } = await runChecks(TA);
const [ta, cls] = rows;
assert.deepEqual([ta.before, ta.after], [{ allowed: true, delivered: true }, { allowed: true, delivered: true }]);
assert.deepEqual([cls.before, cls.after], [{ allowed: true, delivered: true }, { allowed: false, delivered: false }]);
assert.equal(decisions.length, 4);
assert.equal(rulePasses(rows), true);
assert.equal(rulePasses((await runChecks(null)).rows), false, "no rule: class still receives");
assert.equal(rulePasses(null), false, "untested never passes");
assert.equal(rulePasses([{ ...ta, after: null }, cls]), false, "unattempted TA send never passes");

// Workflow -> connectors.
const brief = "Compare the latest GitHub changes and CI results with the Drive handout and the TA email thread.";
assert.deepEqual(Object.keys(suggestConnectors(brief)).sort(), ["drive", "github", "gmail"]);
assert.deepEqual(Object.keys(suggestConnectors("Read the TA notes in Drive")), ["drive"]);
assert.deepEqual(suggestConnectors("procurement"), {}, "no false hit on substrings");

console.log("ok");
