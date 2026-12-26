const KEY = "push_off";
const CHANGED = "phone-push-changed";

/** Whether this phone shows notifications while Tutly is closed. */
export const phonePush = {
  isOn: () => localStorage.getItem(KEY) !== "1",
  turn: (isOn: boolean) => {
    if (isOn) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "1");
    window.dispatchEvent(new Event(CHANGED));
  },
  watch: (onChange: () => void) => {
    window.addEventListener(CHANGED, onChange);
    return () => window.removeEventListener(CHANGED, onChange);
  },
};
