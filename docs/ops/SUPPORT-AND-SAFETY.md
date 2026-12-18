# Support and safety operations (pilot)

Board item E3. How the Off Day team handles applications, reports, holds, removals and member requests during the
January pilot. Everything here is done from **Admin** on the website; no SQL is needed (checked by the browser test
in the e2e workflow, `tests/e2e/admin-review.web.mjs`). Every decision asks for a short reason, which goes in the
decision log at the bottom of Admin. This replaces the older `docs/MODERATION.md`.

Off Day is not an emergency service. Anyone in danger should call the local emergency number (911 in the US); the
app's safety line and Share My Date say so.

## Daily rhythm (one person, about 15 minutes)
1. Open Admin. Opening it marks urgent-report alerts as seen.
2. **Reports first.** The queue is sorted by level, then by deadline. Press **Start review** on each new one: that
   records the first look, which is what the deadline measures.
3. **Applications.** People waiting for review are listed first in Members. Approve, Ask for changes or Decline.
4. Glance at the pilot dashboard (numbers only) and the decision log.

## Reports: levels and first-look deadlines
Set automatically from the reason the member picked. Two or more other people reporting the same person within a
week move a report up one level.

| Level | Reasons | First look within |
|---|---|---|
| 1 Serious harm | Assault, violence or threats; Under 18 | 12 hours |
| 2 Harm online | Harassment or abuse; Inappropriate photos; Spam or scam; Made me feel unsafe | 24 hours |
| 3 Integrity | Fake profile or not in the industry; Other | 72 hours |

- A level 1 report sends an alert to every admin's phone, with no names or details on the lock screen.
- A level 1 report puts the reported person on an **automatic safety hold** (hidden from Discover and Crossroads,
  chats paused, no suspension) when it is credible on its face: the reporter is an approved member in good standing
  who matched with them, or a second person made a level 1 report about them in the last 7 days. One stranger alone
  cannot take someone off.
- Reporting always blocks too. The reported person is never told who reported them.

### Deciding a report
| Situation | Action in Admin | Effect |
|---|---|---|
| Not credible after review | Dismiss report | If this report caused the hold, the hold lifts (unless another level 1 report is open) |
| You acted (warned, suspended, removed) | Close as actioned | Report closed; the action itself is logged separately |
| Need time to check, risk is real | Put on safety hold | Hidden and chats paused, no suspension |
| Rules broken, not final | Suspend | Locked out of Discover, Crossroads and chats; told the account is under review. **Reinstate** later if cleared. Suspending never lifts a safety hold |
| Serious harm, or under 18 | Remove permanently | Final. Chats end; told the decision is final. Tick **Also block this email** only for safety, abuse, scam, under 18 or ban evasion |

Under 18: remove at once, with the email blocked (reason "Under 18"). Do not keep their photos or messages beyond
what the system keeps for the report.

## Applications
| Button | When | What the applicant sees |
|---|---|---|
| Approve | Profile complete; you know them or can confirm they work in touring, film/TV, aviation or similar | Notification; full access |
| Ask for changes | Something fixable: photos aren't of them, profile blank, wrong work details | "Finish your profile"; they can send it again. Your note is in the log only, so email them what to fix (draft below) |
| Decline | Not a fit for the pilot | "We can't offer membership right now." No reason shown. They can reapply after 90 days |

A declined person can be blocked from reapplying (with a reason), and unblocked later after an appeal.

**Work checked badge:** record a check only after seeing evidence (laminate or credential, crew list, a reference
you trust), and say what you saw. Removing a check removes the badge at once. Identity checks come only from the ID
provider, never by hand.

## Member requests
| Request | How |
|---|---|
| Delete my account | Members do it themselves: Me → Account (website and app). It removes the account, profile, photos and files, dates, messages, plans and check-ins at once. Reports about them stay, unlinked |
| "Why was I declined?" | We don't give reasons. Reply with the decline draft below |
| Copy of my data / correction | Reply within 30 days. Ask Aubrey before sending anything |
| Police or legal request | Do not answer. Forward to Aubrey the same day |
| Someone is in danger now | Tell them to call the local emergency number. Then review any related report as level 1 |

## Drafts (send from the Off Day inbox only after Aubrey approves the wording)
**Ask for changes.** "Hi {first name}, thanks for applying to Off Day. Before we can approve your profile, please
{what to fix, e.g. add a photo that shows you clearly}. Open the app and send it again when you're ready. Thanks,
the Off Day team."

**Decline.** "Hi {first name}, thanks for your interest in Off Day. We can't offer membership right now. You're
welcome to apply again after {date}. The Off Day team."

**Report received (to the reporter, only if they write to us).** "Thank you for telling us. We've blocked this person
for you and the team is reviewing what happened. We don't share the outcome of reviews, but we act on every report.
If you are in danger, call your local emergency number."

## Escalation
- Anything involving violence, a minor, or a police request: tell Aubrey the same day.
- If no admin can make a first look within the deadline, put the reported person on hold first, then review.
- Someone says they are in danger right now: reply at once telling them to call the local emergency number (911 in
  the US), then follow up. The team does not contact emergency services on a member's behalf unless Aubrey decides to.
- A police or legal request for member data: acknowledge receipt only, share nothing, and pass it to Aubrey the same
  day. Nothing is handed over without legal advice (see W4).

## Not yet in place (tracked on the execution board)
- Email to members is manual (no automatic decline or changes email).
- Phone alerts to admins need the phone-push table on the live database (approval W2).
