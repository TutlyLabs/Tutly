/**
 * A window takes the focus itself when it opens, so that no field and no button
 * looks chosen. One that needs the keyboard at once, such as a search or the
 * safe answer to a question, carries `data-first-focus`. `autoFocus` can lose
 * against the window.
 */
export function focusFirst(event: Event) {
  const opened = event.currentTarget as HTMLElement;
  event.preventDefault();
  (opened.querySelector<HTMLElement>("[data-first-focus]") ?? opened).focus();
}
