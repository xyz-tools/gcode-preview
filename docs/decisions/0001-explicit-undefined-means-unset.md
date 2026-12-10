# An explicit `undefined` means the option was not passed

**What:** Setting an explicit `undefined` should never have a different
behaviour than not passing the option at all. That holds wherever `undefined`
is accepted: in the constructor options, and on a setter that takes it.
Assigning `undefined` later leaves the preview exactly where never passing the
option would have.

**Why:** It is a contract that rules out a whole class of surprises:
TypeScript can't tell an omitted option from one set to `undefined`, so
consumers can't be expected to either. It is also the smallest change that
lets a state be reset completely to its default. The alternative, rejecting
`undefined`, needs new APIs for resetting and deprecations of the setters that
take it today.

**Impact:** An option's effect can't depend on when it was set. Anything
decided while parsing has to stay recoverable at render time, which is why a
path records where its width and height came from instead of having the
caller's value baked in or left out. We give up the shortcut of skipping the
derivation for callers who supply both dimensions.
