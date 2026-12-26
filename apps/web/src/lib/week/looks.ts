export interface Look {
  name: string;
  ground: string;
  ink: string;
  /** The seven days, and the words on them. */
  bar: string;
  onBar: string;
  /** The day with the most, and the window of the person. */
  best: string;
  onBest: string;
}

/** The only loud colours there are. The card leaves the app, nothing else does. */
export const LOOKS: readonly Look[] = [
  {
    name: "Lime",
    ground: "#c9f04d",
    ink: "#17181c",
    bar: "#17181c",
    onBar: "#c9f04d",
    best: "#ff6a3d",
    onBest: "#17181c",
  },
  {
    name: "Violet",
    ground: "#4a3aff",
    ink: "#ffffff",
    bar: "#ffffff",
    onBar: "#4a3aff",
    best: "#c9f04d",
    onBest: "#17181c",
  },
  {
    name: "Orange",
    ground: "#ff6a3d",
    ink: "#17181c",
    bar: "#17181c",
    onBar: "#ff9a78",
    best: "#ffd9ec",
    onBest: "#17181c",
  },
  {
    name: "Pink",
    ground: "#ffc9e3",
    ink: "#7a0f3c",
    bar: "#7a0f3c",
    onBar: "#ffc9e3",
    best: "#ff6a3d",
    onBest: "#17181c",
  },
  {
    name: "Green",
    ground: "#0b3d2c",
    ink: "#f3f0df",
    bar: "#f3f0df",
    onBar: "#0b3d2c",
    best: "#ffb3d6",
    onBest: "#17181c",
  },
];
