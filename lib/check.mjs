import assert from "node:assert/strict";
import { WORKSPACE, rulePasses } from "./api.ts";

const allow = { allowed: true, delivered: true };
const deny = { allowed: false, delivered: false };
const rows = WORKSPACE.inboxes.map(inbox => ({ inbox, before: allow, after: inbox.id === "ta" ? allow : deny }));
assert.ok(rulePasses(rows));
assert.equal(rulePasses(rows.map(r => ({ ...r, before: null }))), false);
assert.equal(rulePasses(rows.map(r => ({ ...r, after: allow }))), false);
assert.equal(rulePasses(null), false);
console.log("ok");
