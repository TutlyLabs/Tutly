export function notificationPreview(type: string, content: string) {
  if (type === "IMAGE") return "📷 Photo";
  if (type === "FILE") return "📎 File";
  return content.slice(0, 100);
}
