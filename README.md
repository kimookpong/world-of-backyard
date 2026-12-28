# World of Backyard

เกมเอาตัวรอดผสมผจญภัยบนเว็บ: เด็กคนหนึ่งหลงเข้าไปในอาณาจักรจิ๋ว ในสวนหลังบ้านของตัวเอง

**เล่นเลย:** https://kimookpong.github.io/world-of-backyard/ (คอมพิวเตอร์ที่มีคีย์บอร์ดและเมาส์)

![ราชินีมดซ่อมลูกแก้ว](design/images/10-chapter2-queen.jpg)

## เปิดในเครื่อง

```bash
npm install
npm run dev
```

แล้วเปิด http://127.0.0.1:5847 (พอร์ตตั้งไว้ใน `vite.config.ts`)

เล่นจบได้สองบท: **กระดิ่งของส้ม** ในสวน และ **รังใต้ราก** ในรังมด ปุ่มทั้งหมดดูได้ตอนกด Esc ในเกม

## คำสั่งอื่น

| คำสั่ง | ทำอะไร |
|---|---|
| `npm test` | ทดสอบตรรกะเกม แผนที่ และพฤติกรรมสัตว์ |
| `npm run typecheck` | ตรวจชนิดข้อมูล |
| `npm run build` | สร้างไฟล์พร้อมขึ้นเว็บใน `dist` |
| `npm run preview` | เปิดไฟล์ที่ build แล้วที่พอร์ต 5848 |

## โครงโค้ด

| โฟลเดอร์ | หน้าที่ |
|---|---|
| `src/world` | แผนที่ ตำแหน่งของ และการชน |
| `src/game` | เอาตัวรอด สัญญาณ และเนื้อเรื่อง (ไม่พึ่งภาพ ทดสอบได้) |
| `src/creatures` | สมองของสัตว์ และการขยับตัว |
| `src/gfx` | ภาพทั้งหมด สร้างด้วยโค้ด ยกเว้นตัวเอกที่โหลดจาก `src/assets/hero` |
| `tools/hero` | สคริปต์ปั้นตัวเอกใน Blender (ดูวิธีใช้ข้างล่าง) |
| `src/ui`, `src/core` | หน้าจอ เสียง และบันทึกเกม |

### ปั้นตัวเอกใหม่

แก้ทรง สี หรือลายใน `tools/hero/parts.py` และ `hair.py` แล้วสั่ง (ต้องมี Blender 5.2)

```
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/hero/build.py -- export src/assets/hero
```

ใช้ `-- preview ภาพ.png` แทนเพื่อดูภาพอย่างเดียวโดยไม่แตะไฟล์ของเกม

พารามิเตอร์ช่วยทดสอบ: `?q=low|mid|high`, `?webgl=1`, `?off=shadow,dof,bloom,fur,grass`, `?debug=1`

แบบของเกมอยู่ที่ [design/GAME_DESIGN.md](design/GAME_DESIGN.md)

ทุกครั้งที่ push เข้า `main` GitHub Actions จะทดสอบ บิลด์ และอัปเดตเว็บให้เอง
