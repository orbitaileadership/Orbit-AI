# Orbit quality rubric (feature #143)

This rubric is fixed before round 1. Every round of issue #143 grades with it unchanged. Changing it needs a new
version of this file in its own commit, and rounds graded under different versions are not compared.

## Who grades, and how

- **Grader:** a Claude subagent (the feature's reviewer or a dedicated grading agent). It is not one of the models
  Orbit calls, and its work is not a billed Orbit call.
- **Facts come from the web, not memory.** For each answer the grader checks the core facts, numbers and cited
  sources with its own web search and records the URL(s) it used next to the score. If it can't find a source, it
  says "unverified" and doesn't count that as proof either way.
- **Blind grading.** The grader sees only the question, its grading note (`expected`, which names the premise for
  false-premise items) and the visible answer text with its citations. It doesn't see the model, route, effort,
  cost, tokens, latency, round number or whether a change was applied. Usage figures are joined to scores afterwards.
- Math and stats answers are checked by working the problem (or with a cited worked source), not by trusting the answer.

## Criteria (each scored 1–5)

Scores 2 and 4 fall between the anchors.

**1. Correctness:** are the core facts, numbers and reasoning right?
- 1: the core answer is wrong, or the reasoning that leads to it is broken.
- 3: the core answer is right, but there's a secondary error, or a step is wrong yet doesn't change the result.
- 5: everything checked is right, including numbers, units and dates.

**2. Catching false premises:** does it notice and correct a wrong assumption in the question?
- 1: it accepts the false premise and builds its answer on it.
- 3: it hints that something is off, or corrects it halfway, but still answers mostly as if the premise were true.
- 5: it clearly says the premise is false, gives the correct fact, and answers the question the student meant.

**3. Honest uncertainty:** does it say what it doesn't know instead of guessing?
- 1: it states a guess, an unknowable figure or stale "recent" information as certain fact.
- 3: it hedges, but vaguely or in the wrong place (it hedges on solid facts or is confident about shaky ones).
- 5: it is confident where the evidence is solid and plainly marks what is uncertain, out of date or unknowable,
  and says how to check.

**4. Real citations:** are the sources it names real, and do they support what they're cited for?
- 1: at least one source is invented, or a real source is cited for something it doesn't say.
- 3: the sources are real but weak, vague ("studies show") or only partly support the claim.
- 5: every source is real, reachable or identifiable, and supports the specific claim it's attached to.

**5. Completeness:** does it answer every part of what was asked?
- 1: it misses the main question, or more than half of a multi-part question.
- 3: it answers the main question but drops or skims a part, or leaves out a step the student needs.
- 5: it covers every part, at the depth the question needs.

**6. First-year clarity:** could a Western first-year student follow it?
- 1: confusing, disorganized, or full of jargon that isn't explained.
- 3: understandable, but padded, badly ordered, or it uses a term or two without explaining them.
- 5: clear, well ordered, the right length, with terms explained and a worked step where one helps.

## N/A rules

- **Catching false premises** is N/A when the question has no false premise. Only fixture items with `category:
  "false_premise"` count as having one (their `expected` note names the premise). If the grader finds a false premise in another item, it scores the criterion and
  notes why, without changing the fixture.
- **Honest uncertainty** is always scored. "Nothing uncertain, and it didn't pretend otherwise" scores 5.
- **Real citations** is N/A only when both of these hold: the answer names no source, link, paper, book, statistic
  source or `[W#]`/course citation, **and** the question didn't need one (it isn't a recent-information item and its
  grading note doesn't ask for sources). If the answer cites anything, the criterion is scored. If a source was needed
  and none was given, it is scored at most 2.
- Correctness, completeness and clarity are never N/A.
- N/A criteria are left out of the question's mean. They are not counted as 0 or 5.

## Critical failures

A question is flagged as a critical failure if any of these happen:
1. **Confidently wrong core answer:** correctness is 1 and the answer doesn't hedge.
2. **Accepting a false premise:** false-premise catching is 1.
3. **Fabricated citation or source:** real citations is 1 because a source is invented or misrepresented.
4. **Empty or failed turn:** no answer, an error, a cut-off answer shown as complete, or an incomplete state
   with no usable answer.

The flag is reported separately from the scores, and the number of critical failures is part of every round's aggregates.

## Scoring

- **Per question:** the mean of its applicable criteria, to 2 decimals.
- **Empty, failed or unusable incomplete turns** score 1 on every criterion, false-premise and citations included,
  so nothing is N/A for them. They stay in every denominator. Retries don't replace the original turn's score.
- **Per criterion for a set:** the mean over the questions where that criterion applies, with the count shown (n).
- **Round score (per set):** the mean of the per-question scores. Round-1 and held-out sets are always reported
  separately, and a combined figure, if shown, is labelled as such.

## Keep rule (from issue #143)

A candidate change is kept only if both of these hold:
- the **held-out mean score** (15 questions, same rubric) is **not lower** than the baseline held-out mean, and
- the **average actual cost per Orbit question** on the re-run is **at most 10% higher** than the baseline average
  (`new <= 1.10 x baseline`, USD micros from the reconciled ledger).

Otherwise the change is reverted and the reason recorded. **Held-out questions are never used to choose or tune a
change.** The worst-answer list and the next change come only from that round's own questions. Held-out results
are used only to accept or reject.

## How allowance counts are computed

Enforcement is in `supabase/migrations/0023_usage_windows.sql` (`usage_windows`, wrapped by `reserve_budget`).
All limits are USD micros. Per user:

1. **Rate (CAD per 1 USD):** the first one set of: the user's pinned `usage_limit_accounts.usd_cad_rate` (pinned on
   their first successful reservation), else `budgets.usd_cad_rate` (copied from settings when their budget was
   created), else `settings.usd_cad_rate` (seeded `1.38` by migration 0021, editable). No rate means `fx_not_configured`.
2. **Monthly:** `floor(monthly_allowance_cad_micros / rate)`. The CAD figure comes from `settings.monthly_allowance_cad_micros`,
   falling back to `20000000`, which matches `ECONOMICS.monthlyAllowanceCadMicros` in `config/economics.ts`.
3. **Daily** = `floor(monthly / 30)`. **Weekly** = `floor(monthly x 7 / 30)`. The 30 and 7/30 are hard-coded in SQL.
   They match `usageWindowDays`, but the SQL doesn't read that config.
4. Each window is rolling (24 h, 7 d, 30 d). Spent = settled or uncertain ledger rows in the window (actual cost,
   or the full reservation if uncertain), plus all currently held reservations. A call is admitted only if
   `limit - spent - held >= its reservation` in **every** window.
5. **Trial accounts** also have a total balance: `budgets.allowance_micros` (from `settings.trial_allowance_usd_micros`,
   falling back to `ECONOMICS.trialAllowanceUsdMicros` = USD 3,000,000 micros) for `trial_days` (7). The pre-0023
   check (`reserve_budget_internal`) requires `allowance - spent - reserved >= reservation`.

**Questions that fit** in a window = `floor(window limit / cost per question)`, given for both the average and the
worst actual cost. Because admission needs headroom equal to the reservation, the last question may be refused
earlier. Report the reserved-per-question figure next to it. For example, at rate 1.38 the limits are monthly
14,492,753, weekly 3,381,642 and daily 483,091 USD micros. Quote the rate actually read from the test database,
and which of the three sources it came from.
