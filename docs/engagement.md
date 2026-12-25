# Engagement

What the engagement features share.

## Switching a feature on

The keys are in `ENGAGEMENT_FEATURES` (`@tutly/utils/engagement`). All are off.

1. A super admin calls `features.release({ feature, enabled: true })`. This only
   makes the feature available.
2. Course staff call `features.set({ feature, courseId, on: true })`. An
   organisation's admin calls it without `courseId` for all of its courses.

Switching a course off does not take it out of an organisation that is on.
`features.release({ feature, enabled: false })` stops a feature everywhere.

The UI asks `features.mine`, the server `isFeatureOn`. Do not use
`featureFlags.isEnabled` for these keys: it does not know about courses.

## Acts

`recordAct(db, act)` says that something changed. Call it after the write is
committed. It returns at once and never throws.

An act names a record, never a reward. The handler reads the record again and
works out what follows, so an act may arrive twice, late or out of order. `at`
is when it happened and decides which day it counts for.

## Days and weeks

Days are India days, written as `YYYY-MM-DD`. A week is named after its Monday.
Use `dayKeyOf` and `weekKeyOf` rather than `Date` methods, which follow the time
zone of the server or the browser.
