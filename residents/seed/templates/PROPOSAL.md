---
type: improvement-proposal
room: <room alias>
surface: <one surface: a role card path, the charter, or one tooling file>
count: <the observed count this change should move, named as in the card's Observed by block>
observed-week: <yyyy-Www>
observed-value: <the count that week>
observed-file: <path of the observe file holding it>
threshold: <the card's threshold that the count crossed>
target: <the value the count should reach>
cycles: 2
drafter: <role/Model; never the role whose card changes>
reader: <role/Model; never the drafter or the subject; another model family than the drafter where one exists>
scenario: <the rig scenario that shows the change>
status: draft
---
# <one line: the change>

Format for a self-improvement PR, one per surface, opened on branch `improve/<surface>-<date>`. A proposal with no count behind it is refused at review. The drafter is never the role whose card changes; the reader is never the drafter or the subject. Draft only while the human queue is empty. A merge, and only the operator's, binds the next launch and never the running session.

## Exhibit

The observation: the counts, the week, and the path of the observe file. Counts only; no message text.

## Change

The diff in words, at most five lines. Card budget (1200 tokens) and charter budget (1500) hold after the change; `instantiate.ts --check` is run and its output pasted.

## Prediction

The count the change moves, from what to what, and the scenario output that shows it.

## Reader's verdict

`verdict: pass|fail|unsettled`, with an exhibit the reader produced (the observation file is the reader's input, not a substitute for running the scenario).

## Merge

The operator merges. The digest line printed at the next launch is recorded here.

## Verify

The next weekly fold's value for the named count. A proposal whose count has not moved after `cycles` folds is reverted through the same gate and set to `status: reverted`.
