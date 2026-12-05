# From one Preserve's fix to a fix for every Preserve

Refinement writes a fix for the one Preserve a person pinned (`fix-pins.mjs`). That fix never leaves that Preserve.
This page is how its cause reaches the code every Preserve is made with. Nothing here runs in production and nothing
here goes live by itself: the end of the line is a pull request for Jeremy, who reviews every shared fix.

## The loop

1. **Record.** Every fix attempt ends by naming its cause: where it is (one of our stand-in scripts, our stylesheet,
   the capture, a part we have no stand-in for, the owner's own code), which part, and one sentence on the mechanism
   that would be true on any site. Which of our own scripts the fix edited is read from the copy, not taken on the
   model's word. It is saved with the pin (`copy_pin.meta.fix.cause`, and `meta.fix_round.cause` when the fix wasn't kept).
2. **Look up.** The next time a fix is written for any Preserve, the fix step first finds the cause, then looks up
   earlier fixes with a cause like it (`earlier_fixes`; the runner hands over the fixes kept on other Preserves). On a
   match it adapts that fix to this page instead of starting over, and records which one (`cause.same_as`). It is
   shown the earlier fix's cause, summary and the code we wrote, never what was replaced on the other site's page.
3. **Group.** `node fix-causes.mjs --db` (with `SUPABASE_PROJECT_REF`) prints the cause list: attempts grouped by
   cause, each group marked *draft*, *gap*, *watch*, *seen again* or *solved*. `--fixes` adds the code of each kept
   fix; `--results <dir>` reads trial result files as well.
4. **Draft.** The session that builds shared fixes (the gap run) takes the top *seen again* or *draft* group, one
   group per pull request:
   - Read every sighting in the group. The kept fixes are worked examples of what "right" looks like on those sites,
     not code to paste: a shared fix belongs in the pipeline at the most general level that is still correct, and
     it is our own code, never the site builder's.
   - Two sightings in one group can be two different faults in the same script. Split them into two pull requests.
   - Rebuild the cause as a small test page of our own that fails before the change and passes after
     (`test-*.mjs`, added to `.github/workflows/test.yml`). That page is the lasting test for this cause. A
     customer's site or capture is never used for this and never joins the test sites (Jeremy, 2026-12-03: we keep
     the lesson only). A cause that can't be rebuilt on our own page goes to Jeremy as a single case.
   - Run the harm check over the site pool (`harness/harm/harm.sh <baseRef> <newRef>`, with `HARM_WORK` pointing at
     a run's saved captures): no other copy may visibly change.
   - Add an entry to `fix-causes-solved.json`: `{ key, pr, what, since: null, covers: [sighting ids] }`.
5. **Review.** The pull request carries a risk note for Jeremy: what changes, what could break, how to roll back,
   the harm check result, and the sightings it closes. It merges on green; going live is Jeremy's separate yes.
6. **Close.** When the fix goes live, set `since` on its entry to the go-live time. From then on, the same cause on a
   copy made after `since` puts the group back at the top as *seen again*: the shared fix didn't hold, or the script
   has a second fault.

## What the marks mean

| Mark | Meaning | What happens |
|---|---|---|
| seen again | A shared fix is live for this cause and a later copy still needed a fix | First in line |
| draft | The cause is in our shared code and a fix was kept on one Preserve (a fault in our own code needs no second sighting), or any cause was seen on two sites or matched by the lookup | A shared fix is drafted |
| gap | The cause is in our shared code but no attempt could fix it on the Preserve | Goes on the gap list as it is |
| watch | Looks specific to one site, seen once | Waits for a second site |
| solved | Every sighting is covered by a merged shared fix | Nothing |

Attempts where the difference wasn't found are counted but not grouped. They are worth a look when they pile up on
one kind of block: the note may describe something our test browser can't see.

## Limits

- The customer's saved capture is deleted when they accept, and their Preserve is never changed by a shared fix.
  The cause list keeps the note, the cause and the fix's code, which is what the test page is rebuilt from.
- The model's wording of a part varies ("carousel box height", "slider height"). Groups named after one of our
  scripts are exact; the others may need merging by eye when reading the list.
