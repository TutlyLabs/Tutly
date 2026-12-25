const DAY_MS = 24 * 60 * 60 * 1000;
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The calendar day in India, in the form a date field takes. */
export const indiaDay = (moment: Date | string, daysLater = 0) =>
  new Date(new Date(moment).getTime() + INDIA_OFFSET_MS + daysLater * DAY_MS)
    .toISOString()
    .slice(0, 10);

export const DUE_CHOICES = [
  { label: "In 3 days", days: 3 },
  { label: "In a week", days: 7 },
  { label: "In two weeks", days: 14 },
];
