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

เล่นจบเรื่องได้ในสามบท: **กระดิ่งของส้ม** ในสวน **รังใต้ราก** ในรังมด และ **แสงแรกบนยอดมะม่วง** บนต้นไม้ ปุ่มทั้งหมดดูได้ตอนกด Esc ในเกม

## คำสั่งอื่น

| คำสั่ง                | ทำอะไร                           |
| ------------------- | -------------------------------- |
| `npm test`          | ทดสอบตรรกะเกม แผนที่ และพฤติกรรมสัตว์ |
| `npm run typecheck` | ตรวจชนิดข้อมูล                      |
| `npm run build`     | สร้างไฟล์พร้อมขึ้นเว็บใน `dist`        |
| `npm run preview`   | เปิดไฟล์ที่ build แล้วที่พอร์ต 5848      |

## โครงโค้ด

| โฟลเดอร์                                                     | หน้าที่                                                     |
| ----------------------------------------------------------- | -------------------------------------------------------- |
| `src/world`                                                 | แผนที่ ตำแหน่งของ และการชน                                  |
| `src/game`                                                  | เอาตัวรอด สัญญาณ ชุด การต่อสู้ และเนื้อเรื่อง (ไม่พึ่งภาพ ทดสอบได้)    |
| `src/creatures`                                             | สมองของสัตว์ และการขยับตัว                                   |
| `src/gfx`                                                   | ภาพทั้งหมด สร้างด้วยโค้ด ยกเว้นตัวเอกที่โหลดจาก `src/assets/hero` |
| `tools/hero`                                                | สคริปต์ปั้นตัวเอกใน Blender (ดูวิธีใช้ข้างล่าง)                     |
| `tools/cat`                                                 | สคริปต์ปั้นเจ้าส้มใน Blender                                   |
| `tools/ui`                                                  | สคริปต์วาดกระดาษสา ป้ายไม้ และแผ่นรูปถ่ายสัตว์ของกล่องข้อความ       |
| `src/main.js`, `src/fight.js`, `src/nest.js`, `src/tree.js` | ประกอบทุกส่วนเข้าด้วยกัน การต่อสู้ รังมด และต้นมะม่วง               |
| `src/ui`, `src/core`                                        | หน้าจอ เสียง และบันทึกเกม                                    |

### ปั้นตัวเอกและชุดใหม่

ตัวหลักอยู่ใน `tools/hero/parts.py` ชุดเพิ่มเติมอยู่ใน `wardrobe.py` ผมอยู่ใน `hair.py` แก้แล้วสั่งส่งออกเฉพาะส่วนที่แก้ (ต้องมี Blender 5.2)

```
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/hero/build.py -- export src/assets/hero hero
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/hero/build.py -- export src/assets/hero wardrobe
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/hero/build.py -- thumbs src/assets/hero
```

บรรทัดสุดท้ายทำรูปย่อในหน้าต่างแต่งตัว ความสามารถและวิธีได้ของแต่ละชิ้นอยู่ใน `src/game/outfit.ts`

ใช้ `-- preview ภาพ.png leaf,silk` แทนเพื่อดูภาพอย่างเดียวโดยไม่แตะไฟล์ของเกม

พารามิเตอร์ช่วยทดสอบ: `?q=low|mid|high`, `?webgl=1`, `?off=shadow,dof,bloom,fur,grass`, `?debug=1`

ภาพเริ่มที่ระดับลื่นที่สุดทุกเครื่อง ผู้เล่นเปลี่ยนได้ในหน้าตั้งค่า ค่าเริ่มต้นอยู่ใน `src/core/settings.ts`

เพิ่มสัตว์ในสมุดบันทึก: ใส่ชื่อต่อท้าย `ORDER` ใน `tools/ui/paper.py` แล้วสั่งพร้อมโฟลเดอร์ที่มีรูป `ชื่อ.png` ชนิดที่ไม่มีไฟล์ใช้รูปเดิม

```bash
python3 tools/ui/paper.py /tmp/wob-photos
```

แบบของเกมอยู่ที่ [design/GAME_DESIGN.md](design/GAME_DESIGN.md)

ทุกครั้งที่ push เข้า `main` GitHub Actions จะทดสอบ บิลด์ และอัปเดตเว็บให้เอง

## ปั้นเจ้าส้ม

ทรงอยู่ใน `tools/cat/shape.py` ลายกับขนอ่อนอยู่ใน `paint.py` ปอยขนปั้น (อก แก้ม หาง ลำตัว) อยู่ใน `tufts.py` ส่วนโครงกระดูกและท่าอยู่ใน `src/gfx/catpose.js` ซึ่งเกมใช้ร่วมด้วย แก้ท่าแล้วต้องส่งออกใหม่ เพราะทรงท่านั่ง หมอบ และย่องปั้นเฉพาะท่า

```bash
node tools/cat/poses.mjs /tmp/cat-poses.json
```

```bash
POSES=/tmp/cat-poses.json /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/cat/sculpt.py -- export src/assets/cat
```

ใส่ `CACHE=โฟลเดอร์` ไว้หน้าคำสั่งส่งออก ถ้าแก้แค่ลายหรือปอยขนจะใช้ทรงที่ปั้นไว้แล้ว ไม่ต้องปั้นใหม่

## ภาพหน้าโหลด

หน้าโหลดอยู่ใน `src/ui/loading.ts` ใช้ภาพโปร่งที่ถ่ายจากโมเดลจริงในเกม ถ้าแก้หน้าตาตัวเอก มด ผีเสื้อ หรือเจ้าส้ม ให้ถ่ายใหม่โดยเปิด `npm run dev` ไว้แล้วสั่งสองขั้นนี้ (ต้องมี puppeteer-core, numpy และ Pillow)

```bash
PUPPETEER=ที่อยู่ของ-puppeteer-core.js node tools/ui/loading.mjs /tmp/wob-loading
```

```bash
python3 tools/ui/loading.py /tmp/wob-loading
```

ขั้นที่สองพิมพ์ตำแหน่งตาเจ้าส้ม ถ้าต่างจากเดิมให้แก้ `.lids` ใน `src/ui/loading.css` ตาม
