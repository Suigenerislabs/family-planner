/** Makes a picture small enough to send, and leaves out where and when it was taken. `keep`: a drawing stays as it is, with its colours exact. */
export async function small(file: File, sides: number[], most: number, keep = false): Promise<Blob> {
  if (keep && file.type === "image/png" && file.size < 1_000_000) return file;
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  for (const side of sides) {
    const k = Math.min(1, side / Math.max(img.width, img.height)), box = document.createElement("canvas"), c = box.getContext("2d")!;
    box.width = Math.round(img.width * k); box.height = Math.round(img.height * k);
    c.fillStyle = keep ? "#12573a" : "#fff"; c.fillRect(0, 0, box.width, box.height);   // see-through parts take the colour of the page
    c.drawImage(img, 0, 0, box.width, box.height);
    const out = await new Promise<Blob | null>((ok) => box.toBlob(ok, "image/jpeg", 0.86));
    if (out && out.size < most) return out;
  }
  throw new Error("too big");
}
export const dataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(b); });
