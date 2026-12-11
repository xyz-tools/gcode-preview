# An explicit `undefined` means the option was not passed

**What:** Setting an explicit `undefined` should never have a different
behaviour than not passing the option at all. That holds wherever `undefined`
is accepted: in the constructor options, and on a setter that takes it.
Assigning `undefined` later leaves the preview exactly where never passing the
option would have.

**Why:** It is a contract that rules out a whole class of surprises:
TypeScript can't tell an omitted option from one set to `undefined`, so
consumers can't be expected to either.

**Impact:** A setter that can't honour the rule doesn't take `undefined`.
`lineWidth`, `lineHeight` and `extrusionWidth` are the ones today: they accept
a number only, so the two dimensions can't be handed back to the file's own
values at runtime. We give up that reset instead of adding an API for it.

See #551.
