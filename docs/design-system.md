# Design system

Tutly is a place to study. Every screen leads with the subject: the class, the
task and where it sits in the course. Then it answers "what do I do now".

## Direction

1. **The subject leads.** Titles are large, and a course keeps one colour on every
   screen. The teacher is a detail, not the picture.
2. **One main action per screen**, in ink. Everything else is quieter.
3. **Marigold means you.** Your place, your progress, your next step. It is never
   decoration, and never a button for something else.
4. **Paper before boxes.** Content sits on the page. A `well` groups what belongs
   together. A bordered panel is for something that stands alone.
5. **Complete without a photo.** `LetterPortrait` stands in for people and `Plate`
   for courses and classes. A picture replaces them when there is one.
6. **Only what the data supports.** No guesses, no zero for "unknown", no feature
   that is not there.

## Themes

Day is white paper and ink. Evening is ink paper with the same marigold. Both are
set token by token in `apps/web/src/styles/globals.css`. Do not write a raw colour
in a component. The one exception is the portrait palette, which is the same in
both themes.

| Token                                            | Use                                    |
| ------------------------------------------------ | -------------------------------------- |
| `background`, `card`, `popover`                  | the page, panels, floating surfaces    |
| `well`                                           | quiet groups, the current item, hover  |
| `primary`                                        | the main action                        |
| `secondary`, `muted`                             | second actions, chips, tracks          |
| `lamp`, `lamp-soft`, `lamp-foreground`           | the reader: place, progress, next step |
| `live`                                           | a class that is running now            |
| `clay`, `slate`, `sage`, `sand`, `plum`          | course covers and empty-state drawings |
| `paper`, `paper-line`                            | a task shown as a sheet                |
| `stage`                                          | the dark room around a player          |
| `success`, `warning`, `destructive` with `-soft` | state, always with words               |
| `chart-1` to `chart-5`, `chart-rest`             | data only                              |

`text-success`, `text-warning` and `text-destructive` resolve to a separate text
step, so they keep AA contrast on every surface above.

## Type

Onest for everything, JetBrains Mono for code, Anek for the letter in a portrait.
All are self-hosted at build time.

| Class          | Size / line | Use                     |
| -------------- | ----------- | ----------------------- |
| `text-display` | 44 / 46     | the subject of a screen |
| `text-figure`  | 36 / 36     | a headline number       |
| `text-title`   | 26 / 32     | page title              |
| `text-heading` | 18 / 24     | section title           |
| `text-sm`      | 14 / 20     | body and controls       |
| `text-[13px]`  | 13 / 20     | supporting text         |

Use `tabular-nums` only where digits line up in a column or tick. In running text
it leaves gaps around the figure 1.

## Scales

- **Space:** 4 px steps. Rows 44 to 72, section gap 44, page gutter 16 on phones
  and 40 on desktop.
- **Radius:** full for buttons and tabs, 12 for fields, 16 for covers and tiles,
  24 for groups, 28 for the main card.
- **Elevation:** flat. `shadow-md` for popovers, `shadow-lg` for dialogs.
- **Icons:** lucide, 1.75 stroke, 16, 19 or 22 px.
- **Motion:** 140 ms for state, 200 ms for layout, 320 ms for arrival, always
  ease-out. Only transform and opacity move. `prefers-reduced-motion` turns it off.

## People, courses and places

- **`LetterPortrait`:** one letter, a colour and a pattern, always the same for the
  same name. The letter comes from the name as written. Nobody's language is
  guessed.
- **`Plate`:** a cover with a drawing of the subject and the title. The drawing is
  picked from words in the title, then in the course, then falls back to a book.
  It holds long, short and untidy titles.
- **`toneOf(courseId)`:** the colour of a course. Use it everywhere the course
  appears.
- **`FrontRow`:** the top three on steps. Height and number show the place. Metals
  are kept for league tiers. Equal points share a height.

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
page carries at most one drawing. Drawings show the missing thing itself: a sheet,
a shelf, a recording. No abstract shapes.

## Forms

`Field` links the label, hint and error to its control. `FormControl` does the same
inside a form, and must wrap the input itself, not a box around it.

## Optimistic changes

Use `optimisticUpdate` (`apps/web/src/lib/optimistic.ts`) for a change the person
expects to see at once: apply it to every cached page, roll back and explain if the
server refuses, then refetch. Offer undo in the toast when the change can be
reversed.
