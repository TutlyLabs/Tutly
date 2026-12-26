/** The size of a picture of work, as the profile shows it. */
const WIDTH = 1200;
const HEIGHT = 750;

/**
 * A picture for a piece of work: filled from the top left, as a screen is read,
 * and small enough to load at once. Returned as base64 without its prefix.
 */
export async function shotFromFile(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot read pictures");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const scale = Math.max(WIDTH / picture.width, HEIGHT / picture.height);
  context.drawImage(
    picture,
    0,
    0,
    picture.width * scale,
    picture.height * scale,
  );
  picture.close();
  return canvas.toDataURL("image/jpeg", 0.86).split(",")[1] ?? "";
}
