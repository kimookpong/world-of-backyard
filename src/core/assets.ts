/* ไฟล์ก้อนใหญ่: หน้าโหลดเริ่มดึงพร้อมกันตั้งแต่แรก ตัวเกมมารับไปใช้ทีหลังโดยไม่ดาวน์โหลดซ้ำ */
const kept = new Map<string, Promise<Blob>>();

async function pull(url: string, seen?: (bytes: number) => void): Promise<Blob> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`โหลด ${url} ไม่ได้ (${r.status})`);
  if (!seen || !r.body) return r.blob();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let n = 0;
  for (const it = r.body.getReader(); ;) {
    const { done, value } = await it.read();
    if (done) break;
    parts.push(value);
    seen((n += value.length));
  }
  return new Blob(parts, { type: r.headers.get('content-type') ?? '' });
}

/** เริ่มดึงไว้ก่อน files = [ที่อยู่, ขนาดโดยประมาณ (KB)] seen ได้สัดส่วนรวม 0..1 */
export function prefetch(files: [string, number][], seen: (share: number) => void) {
  const all = files.reduce((a, [, kb]) => a + kb, 0),
    got = files.map(() => 0),
    tell = () => seen(got.reduce((a, b) => a + b, 0) / all);
  files.forEach(([url, kb], i) => {
    const job = pull(url, (n) => {
      got[i] = Math.min(kb * 0.99, n / 1024);
      tell();
    });
    kept.set(url, job);
    job.then(
      () => {
        got[i] = kb;
        tell();
      },
      // พลาดตอนดึงล่วงหน้า ให้ตัวเกมลองใหม่เอง
      () => kept.delete(url),
    );
  });
}

/** รับไฟล์ไปใช้ ถ้ายังไม่ได้ดึงไว้ก็ดึงตอนนี้ */
export async function grab(url: string): Promise<Blob> {
  const job = kept.get(url);
  kept.delete(url);
  return job ? job.catch(() => pull(url)) : pull(url);
}
/** ที่อยู่ชั่วคราวของไฟล์ ให้ตัวโหลดภาพของ three อ่าน */
export async function withUrl<T>(url: string, use: (local: string) => Promise<T>): Promise<T> {
  const local = URL.createObjectURL(await grab(url));
  try {
    return await use(local);
  } finally {
    URL.revokeObjectURL(local);
  }
}
