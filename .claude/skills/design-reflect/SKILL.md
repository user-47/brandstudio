---
name: design-reflect
description: Record what was learned from a design session in Brand Studio. Run after a design task or when the user gives design feedback ("too cluttered", "bolder", "I like this one"). Logs usage, turns corrections into binary rules, prunes the rule list, and offers a trend refresh when a format has been used 3 times since the last one.
disable-model-invocation: true
---

# Design reflect

Updates `.claude/skills/creative-director/references/learnings.md` (and, on a yes,
`trends-bank.md`). Work only from what happened in this conversation and what the user
said. Never invent approval.

## 1. Gather

From this conversation, list:
- each design task: format (carousel, thumbnail, cards), slide kind or variant, styles checked;
- the outcome of each: **approved** (the user said so or moved on after seeing it), **tweaked** (the user
  asked for changes), or **reverted**;
- every correction the user made, in their words.

If there's nothing design-related, say so and stop.

## 2. Log usage

Append one row per task to the Usage log table. Use today's date.

## 3. Capture corrections as rules

For each correction, write a rule under `## Confirmed Preferences` that is:
- **binary**: a design either breaks it or doesn't ("Body text on text slides is ≥ 32k", not "make
  text readable");
- **scoped**: name the format, kind or style it applies to, or say "all";
- **dated, with a Why** in one clause.

Before adding a rule, check for one it duplicates or contradicts:
- duplicate → merge into the existing rule (keep the newest date);
- contradiction → the newer instruction wins; rewrite the old rule and note the change in its Why.

Show the user the rules you added or changed, as a short diff, before saving.

## 4. Prune (anti-bloat)

- At most **50** rules. Over that, merge related rules first, then remove the ones the code now
  enforces on its own (e.g. a primitive that makes the mistake impossible), then the oldest that
  haven't been relevant.
- The usage log keeps the last 30 rows; summarise older rows into one line per format
  (`format: N uses until <date>, mostly <variants>`).

## 5. Offer a trend refresh

Count the usage rows per format since that format's last entry in `## Trend refreshes`.
When a format reaches **3**, ask:

> Carousels have been used 3 times since the last trend refresh. Want me to search for 3 fresh
> layouts suited to <the most-used styles> and add them to the trends bank?

Only on a yes:
- run 2–3 web searches (standard mode) for that format and the user's most-used styles;
- write 3 recipes in the trends-bank format (name · date · tag · status `idea` · best for / avoid
  for · grid · type · colour roles · primitives · risks), with source links;
- mark any existing `trend` recipe older than ~6 months for re-checking;
- add a row to `## Trend refreshes`.

Never search without the yes. Never paste copyrighted text; summarise in your own words.

## 6. Report

Two or three lines: rows logged, rules added or merged (count), whether a refresh was offered or done.
