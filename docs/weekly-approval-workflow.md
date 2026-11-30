# Weekly time and expense approval workflow

## Purpose

Weekly submission is an operational control for individual time and expense records. A member can keep entering work throughout a week; submission routes only the records that have not already been submitted.

## Routing

- Project time and expenses go to the Project Lead.
- If the member is the Project Lead, the package goes to the Project Executive so no one approves their own records.
- Non-project, internal, and PTO records go to the member's Department Lead.
- Non-project records for effective `superuser`, `admin`, and `executive` permission groups are auto-approved; their project records still follow normal Project Lead routing.
- If the member is that Department Lead, or no Department Lead is assigned, routing falls back to the Office Lead.
- Project Executives can review project packages as an override.
- Superusers can intervene globally, but they are not routine reviewers.

Every submission is split into independent approval packages. New records for an already-approved project/week create a new approval revision for that project only; earlier approved records remain unchanged and audited.

## Status model

`Open` → `Submitted` → `Partially approved` / `Changes requested` → `Approved`

- Open: the week has no submitted records yet.
- Submitted: at least one approval package is awaiting review.
- Partially approved: at least one package is approved and at least one is pending.
- Changes requested: only the affected submitted records are editable and may be resubmitted.
- Approved: all submitted records are approved. New records can still be entered and submitted separately.

Previously submitted records remain controlled by their package. New records never reopen or modify a prior approval.

## Reviewer experience

The Entries view contains the review queue. Each package shows the member, week, project or non-project scope, record counts, total time, total expenses, and expandable record detail. A reviewer can approve or request changes; a change request requires an explanation and notifies the member.

## Team oversight

Department and Office Leads receive an exception-oriented Team Time Overview for their assigned scope. It summarizes approved and pending submitted records and identifies members requiring attention. It is not a second approval layer.

## Audit and notifications

Submission and review decisions are written to the audit log. Submission notifies each assigned reviewer. Approval and change requests notify the submitting member and include a link back to the relevant app view.

## Corrections

An approved record remains immutable through ordinary entry workflows. A future correction/reopen operation should require elevated authority, a reason, audit history, and notifications to the member and affected reviewer. Billing/export integration can consume approved records without blocking later entries.
