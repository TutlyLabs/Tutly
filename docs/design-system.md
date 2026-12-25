# Design system

Tutly is organised around time: what is due, what is live, and what comes next.
Every screen answers "what do I do now" first, then shows the rest.

## Direction

1. **One next step per screen.** A single saturated blue surface (`FocusCard`, or
   the base of the class stage) holds it. Nothing else on the page competes.
2. **Time is the structure.** `DayTile` leads every dated row, `WeekBoard` shows
   the next seven days, and lists group by late, this week and later.
3. **Navigation recedes, content leads.** The shell sits on a tinted frame. The
   page is a sheet on top of it, and the side panel shares the frame.
4. **Hairlines before boxes.** Main content sits directly on the sheet. A `well`
   supports it. A bordered panel is for things that stand on their own.
5. **Marigold is earned light.** The `lamp` colour marks progress and points. It
   is never decoration on a button or a link.

## Themes

Day is white pages on a pale blue desk. Evening is a navy room with the lamp on.
Both are defined token by token in `apps/web/src/styles/globals.css`; neither is
derived from the other. Never write a raw colour in a component.

| Token                                            | Use                                                  |
| ------------------------------------------------ | ---------------------------------------------------- |
| `frame`                                          | the shell behind the page                            |
| `background`                                     | the page itself                                      |
| `card`                                           | panels, popovers, the side panel                     |
| `well`                                           | quiet supporting areas and hover                     |
| `muted`                                          | tracks, chips, segmented controls                    |
| `primary`, `primary-soft`                        | actions, selection, links                            |
| `lamp`                                           | progress and points                                  |
| `success`, `warning`, `destructive` with `-soft` | state, always with words                             |
| `focus`, `stage`                                 | the next-step card and the dark room around a player |
| `chart-1` to `chart-5`, `chart-rest`             | data only                                            |

`text-primary`, `text-success`, `text-warning` and `text-destructive` resolve to
a separate text step, so they keep AA contrast on every surface above.

## Type

Onest for everything, JetBrains Mono for code. Both are self-hosted at build time.

| Class          | Size / line | Use                    |
| -------------- | ----------- | ---------------------- |
| `text-display` | 32 / 38     | greeting, course title |
| `text-title`   | 24 / 30     | page title             |
| `text-figure`  | 28 / 32     | headline numbers       |
| `text-heading` | 17 / 24     | section title          |
| `text-sm`      | 14 / 20     | body and controls      |
| `text-[13px]`  | 13 / 20     | supporting text        |
| `text-xs`      | 12 / 16     | captions               |

Use `tabular-nums` only where digits line up in a column or tick. In running text
it leaves gaps around the figure 1.

## Scales

- **Space:** 4 px steps. Rows 44 to 68, section gap 36, page gutter 16 on phones
  and 32 on desktop.
- **Radius:** 8 for small controls, 10 for controls, 14 for tiles, 18 for panels,
  22 for the page sheet.
- **Elevation:** flat by default. `shadow-md` for popovers, `shadow-lg` for dialogs.
- **Icons:** lucide, 1.75 stroke, 16, 18 or 20 px.
- **Motion:** 140 ms for state, 200 ms for layout, 320 ms for arrival, always
  ease-out. Only transform and opacity move. `prefers-reduced-motion` turns it off.

## States

Every widget covers all of these before it ships:

| State               | What it shows                                                      |
| ------------------- | ------------------------------------------------------------------ |
| Loading             | a skeleton in the final dimensions, exported next to the component |
| Error               | what happened, and a retry                                         |
| No access           | who to ask                                                         |
| Nothing yet         | what will appear, and the action that gets it there                |
| No results          | the filter that hides things, and a way to clear it                |
| Too little to chart | the value in words, with the ghost of the chart                    |

Check them in that order. An empty state replaces the whole table or chart,
including headers and axes. A figure with no data shows a short rule and a reason,
never a zero. When several widgets are empty at once, use the `compact` size so a
page carries at most one illustration. When everything is empty, show `Welcome`.

## Optimistic changes

Use `optimisticUpdate` (`apps/web/src/lib/optimistic.ts`) for a change the person expects to see at once: apply it to
every cached page, roll back and explain if the server refuses, then refetch. Offer
undo in the toast when the change can be reversed.
