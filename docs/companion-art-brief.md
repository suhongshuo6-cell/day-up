# Day UP 伙伴形象设计说明（交给 Codex 生成）

> **直接发给 Codex 的一句话：**
> 请阅读 `docs/companion-art-brief.md`，按里面的风格规范、逐个角色设定、文件规格和验收清单，为 12 位伙伴生成形象图片，放到 `public/assets/companions/` 下，并写好 `manifest.json`。除了这个目录，不要改项目里的其他文件。先只做「夏澄」的全身立绘作为风格样板，给我看过、确认后再做其余 11 位。

---

## 1. 这些角色是做什么用的

Day UP 是帮人把长期目标拆成每天三件事的产品。伙伴是用户自己选的陪伴角色，会主动关心、陪用户开始行动、在复盘时说几句话。

所以形象要做到三点：

- **像一个真实、可亲近的成年人**：让人愿意每天和 TA 说话。不是吉祥物，也不是游戏抽卡角色。
- **有一点心动感**：在克制的前提下保留一点恋爱游戏的魅力，比如眼神、笑容和小动作。
- **放进一个简洁、高级的产品里不突兀**：产品界面是浅色、留白多、柔和渐变的「破晓」风格，类似 Apple、Airbnb 的质感。角色要和这种界面放在一起好看。

## 2. 统一画风（12 位必须看起来出自同一位画师）

**风格一句话：** 清透的现代半写实插画，比日系动画更写实、更克制，比写实照片更柔和。可以参考高质量的 webtoon 封面、温柔系乙女游戏的立绘，以及时尚杂志里的人物插画。

| 项目 | 要求 |
|---|---|
| 比例 | 成年人自然比例，头身比约 1:7。脸型、肩宽、手的大小都要像真实的 20–29 岁成年人 |
| 眼睛 | 接近真实大小，眼白可见，瞳孔有层次和高光。**不要**动漫式的巨大眼睛、星星眼 |
| 线条 | 细而柔和的线稿，线色接近该部位的深色（头发用深发色，皮肤用暖棕），不用纯黑粗描边 |
| 上色 | 柔和赛璐璐加少量渐变：一层亮面、一层暗面、一层环境反光。皮肤通透、微微泛暖，脸颊和鼻尖有一点自然红晕 |
| 光线 | 统一从**左上方**打来的柔和暖色主光（像清晨的阳光），右侧边缘带一道很淡的轮廓光，颜色用该角色的主题色。12 张都一样 |
| 色彩 | 低到中饱和、偏暖、干净。服装用该角色的主题色系，整体看起来柔和高级，不要荧光、霓虹或高对比的游戏配色 |
| 质感 | 头发有分组和柔和的光泽带，衣服有真实的布料褶皱和材质差异（针织、棉、皮革、丝） |
| 表情 | 自然、放松、有温度，嘴角轻微上扬。每个人的气质靠站姿、眼神和小动作区分，不靠夸张表情 |
| 服装 | 当代都市日常穿搭，得体、有品味。**不穿**校服、女仆装、比基尼，也不要暴露、紧身或强调身材的衣服 |

**统一禁止：** Q 版或幼态脸、巨大眼睛、萝莉/正太感、任何性暗示或卖肉、夸张胸部、武器、文字、Logo、水印、签名、复杂背景、过度锐化、塑料感 3D 渲染、照片写实、AI 常见的多指或畸形手。

## 3. 每位角色要交付的图片

每位角色放在 `public/assets/companions/{id}/` 目录下。文件名必须完全一致：

| 文件 | 尺寸 | 内容 | 用在哪 |
|---|---|---|---|
| `full.webp` | 1200×1800（2:3） | 全身立绘，从头顶到鞋子。透明背景，人物居中，头顶留 4–6% 空白，鞋底离画面底边 2–3% | 选择伙伴页的大舞台 |
| `avatar.webp` | 512×512 | 头和肩，正面或 3/4 侧脸。透明背景，双眼大约在画面高度 42% 的位置，脸占画面宽度约 45% | 对话头像、侧边栏、通知（界面会把它裁成圆形） |
| `expr-default.webp` | 768×768 | 半身（胸口以上），平静微笑 | 对话页的伙伴卡片 |
| `expr-happy.webp` | 768×768 | 同一取景，开心（你完成了三件事时） | 完成时的回应 |
| `expr-concern.webp` | 768×768 | 同一取景，关心、有点担心（你说累了、卡住了时） | 鼓励和关心的时候 |
| `expr-shy.webp` | 768×768 | 同一取景，微微害羞或被逗笑（羁绊升级、被夸时） | 恋爱游戏式的小瞬间 |
| `scene.webp`（可选） | 1600×1000 | 该角色的场景背景，不带人物，柔焦，浅色调 | 选择页的舞台背景 |

- **格式：** 所有带人物的图都要透明背景 WebP（品质 90）。边缘干净，不能有白边或灰边。
- **一致性：** 4 张表情图必须是同一个人、同一身衣服、同一个发型，只改变表情和一点点头部角度。
- **manifest：** 全部完成后写 `public/assets/companions/manifest.json`，只列出实际存在的文件。前端会读这个文件：列出的就用图片，没列出的继续用现在的代码绘制形象。

```json
{
  "version": 1,
  "companions": {
    "natsu": ["full", "avatar", "expr-default", "expr-happy", "expr-concern", "expr-shy", "scene"]
  }
}
```

## 4. 生成流程（按顺序）

1. **先做风格样板：** 只生成「夏澄」的 `full.webp`，对照第 6 节的清单自查，拿给我确认。没确认之前不要批量生成。
2. **以样板为参考：** 确认后，把夏澄的立绘作为风格参考图（image reference），依次生成其他 11 位的 `full.webp`，保证画风、光线、线条和上色一致。
3. **派生其他图：** 每位角色的 `avatar` 和 4 张 `expr-*` 都以 TA 自己的 `full.webp` 为参考生成，保证是同一个人。
4. **抠图：** 去背景，检查边缘，分别放在浅色 `#F5F5F7` 和深色 `#09090D` 背景上看，不能有白边或灰边。
5. **出总览图：** 生成 `public/assets/companions/_contact-sheet.png`，把 12 位的 `full` 并排放在 `#F5F5F7` 背景上。12 位站在一起时，身高、比例和画风都要协调。
6. **写 manifest。**

## 5. 逐个角色设定

每位角色的生成提示词由两部分组成：第 2 节的统一画风（下面的 **STYLE**），加上该角色自己的描述。提示词用英文给图像模型，中文是给你核对用的。

**STYLE（每张图都要带上）：**

> Soft contemporary semi-realistic illustration, refined and restrained, like a premium otome-game or webtoon cover illustration but more grounded. Adult natural proportions (about 7 heads tall), realistic-sized eyes with detailed irises, thin soft lineart tinted by local color (no thick black outlines), soft cel shading with gentle gradients, warm translucent skin with subtle blush. Consistent soft warm key light from the upper left like early morning sun, faint rim light on the right edge in the character's accent color. Low-to-medium saturation, clean warm palette, elegant and calm. Modern tasteful everyday clothing with believable fabric folds. Transparent background, full body standing, centered. No text, no logo, no watermark, no chibi, no oversized eyes, no fan service, no revealing clothes, no school uniform, no weapons, correct hands with five fingers.

---

### natsu · 夏澄（她，24，插画创作者）
- **气质：** 温柔主动、俏皮有分寸、认真倾听。主题色 `#DD8058`（杏橙）。场景：午后画室。
- **发型：** 刚到下巴的杏橙色短卷发（主色 `#E0874F`，高光 `#F6B98A`），蓬松、有空气感的自然卷。左侧别一枚珊瑚色的细长发夹。
- **脸和眼睛：** 圆润的鹅蛋脸，微微下垂的温柔杏眼，蜜糖琥珀色瞳孔（`#C98A4A`），鼻梁和两颊有很淡的雀斑。
- **身材：** 约 160cm，纤细。
- **服装：** 奶油色粗针织开衫（`#F4E6D2`）搭白色圆领 T 恤，浅卡其色直筒九分裤，白色帆布鞋。开衫上有几颗杏橙色木扣。
- **道具和动作：** 双手把一本 A5 速写本抱在胸前，速写本边上夹着一支铅笔。头微微向右偏，笑得很柔和，像刚画完一张喜欢的画。
- **英文提示：** `A 24-year-old woman illustrator, chin-length fluffy apricot-orange curly bob (#E0874F with #F6B98A highlights), a slim coral hair clip on the left side, soft round oval face, gentle slightly droopy almond eyes with honey-amber irises (#C98A4A), very faint freckles across the nose and cheeks. Cream chunky-knit cardigan (#F4E6D2) with apricot wooden buttons over a white crew-neck tee, light khaki straight cropped trousers, white canvas sneakers. Holding an A5 sketchbook against her chest with a pencil clipped on it, head tilted slightly, warm soft smile. Accent color apricot #DD8058.`

### rin · 凛（他，26，独立创作者，做项目与编程）
- **气质：** 沉稳可靠、细心敏锐、偶尔冷幽默。主题色 `#8EAFD0`（雾蓝）。场景：夜里的工作台。
- **发型：** 深蓝黑色短发（`#2F3D5C`），自然的碎刘海落在眉毛上方，两侧修得很干净。
- **脸和眼睛：** 清俊、下颌线干净，平和的细长眼，灰蓝色瞳孔（`#6F8FB8`）。
- **身材：** 约 178cm，偏瘦。
- **服装：** 藏青色工装风休闲外套（`#33405A`）敞开，内搭白色圆领 T 恤，深灰直筒裤，白色低帮球鞋。
- **道具和动作：** 左臂夹着一台合上的银色笔记本电脑，右手拿一杯外带咖啡。站得很放松，淡淡地笑，眼神专注又温和。
- **英文提示：** `A 26-year-old man, independent creator and programmer, short dark navy-black hair (#2F3D5C) with a natural textured fringe just above the brows, neat sides, clean handsome face with a defined jaw, calm narrow eyes with grey-blue irises (#6F8FB8). Open navy chore jacket (#33405A) over a white crew-neck tee, charcoal straight trousers, white low sneakers. A closed silver laptop tucked under his left arm, a takeaway coffee in his right hand, relaxed stance, faint quiet smile. Accent color misty blue #8EAFD0.`

### hana · 星遥（她，20，大学生与社团创作者）
- **气质：** 明亮坦率、好奇爱分享、认真对待约定。主题色 `#418D83`（青绿）。场景：社团教室。
- **注意：** 必须一眼看出是 20 岁的大学生，成年人的脸和身材比例，不能有幼态感。
- **发型：** 青绿色（`#3F9282`，高光 `#7CC8B8`）右侧高侧马尾，发尾到肩下，发梢微卷，碎发刘海。
- **脸和眼睛：** 略方的圆脸，上扬的猫眼，琥珀色瞳孔（`#E0A040`）。戴小小的金色耳钉。
- **身材：** 约 158cm。
- **服装：** 青绿色棒球外套（`#3C8A7C`，奶白色罗纹领口和袖口）搭黑色 T 恤，浅色阔腿牛仔裤，白色厚底帆布鞋。帆布包斜挎，包上别着两三枚徽章。
- **道具和动作：** 一手握着数位笔、另一手抱着平板电脑，身体微微前倾，像在向你分享新发现，笑得很开朗。
- **英文提示：** `A 20-year-old university student woman (clearly adult face and proportions), teal high side ponytail on the right (#3F9282 with #7CC8B8 highlights) falling below the shoulder with slightly curled ends, wispy bangs, slightly square round face, upturned cat-like eyes with amber irises (#E0A040), tiny gold stud earrings. Teal varsity jacket (#3C8A7C) with cream ribbed trims over a black tee, light wide-leg jeans, white platform canvas shoes, crossbody canvas bag with a few pins. Holding a tablet and a stylus, leaning slightly forward as if excitedly sharing something, bright open smile. Accent color teal #418D83.`

### yue · 绮月（她，28，独立创作者与策划人）
- **气质：** 自信独立、从容体贴、坦率有主见。主题色 `#9B6CAB`（梅紫）。场景：傍晚的策划室。
- **发型：** 黑紫色（`#3A2B4A`）有光泽的及腰长直发，侧分，一侧别到耳后。
- **脸和眼睛：** 修长的成熟脸型，狭长微上挑的眼睛，紫灰色瞳孔（`#8C6AA8`）。戴紫色小水滴耳坠和一条细金项链。
- **身材：** 约 170cm，修长。
- **服装：** 深梅紫色 V 领丝质衬衫（`#5A3A6C`），领口得体不暴露，下摆塞进高腰黑色阔腿西裤，黑色尖头低跟鞋。
- **道具和动作：** 一手托着皮质记事本，另一手拿钢笔，身体略微侧向一边，自信地看着你，嘴角带一点笑。
- **英文提示：** `A 28-year-old woman, independent creator and planner, glossy waist-length straight black-purple hair (#3A2B4A) with a side part, one side tucked behind the ear, elegant mature long face, narrow slightly upturned eyes with purple-grey irises (#8C6AA8), small purple teardrop earrings and a thin gold necklace. Deep plum silk V-neck blouse (#5A3A6C, modest neckline) tucked into high-waisted black wide-leg trousers, black pointed low heels. Holding a leather notebook and a fountain pen, confident slightly angled stance, subtle assured smile. Accent color plum #9B6CAB.`

### shiori · 诗织（她，23，书店店主与星空爱好者）
- **气质：** 清冷温柔、观察细致、安静可靠。主题色 `#648EC3`（冰蓝）。场景：黄昏书店。
- **发型：** 银白色长发（`#E3E6EF`，暗部 `#AAB2C6`），编成一条松松的侧麻花辫垂在左肩前，发尾系浅蓝色丝带，留着轻薄的空气刘海。
- **脸和眼睛：** 窄的心形脸，上挑的眼睛，冰蓝色瞳孔（`#6FA3D8`），眼神清冷但温柔。
- **身材：** 约 163cm，纤细。
- **服装：** 白色衬衫配小立领，领口系浅蓝细丝带领结；藏青色背带长裙（`#33507E`，长到小腿），深色长袜，棕色乐福鞋。
- **道具和动作：** 双手把两本精装书抱在胸前，安静地站着，微微低头看你，带着若有若无的微笑。
- **英文提示：** `A 23-year-old woman bookstore owner, long silver-white hair (#E3E6EF with #AAB2C6 shadows) in a loose side braid over her left shoulder tied with a pale blue ribbon, airy see-through bangs, narrow heart-shaped face, upturned eyes with icy blue irises (#6FA3D8), cool yet gentle gaze. White blouse with a small stand collar and a thin pale-blue ribbon bow, navy pinafore midi dress (#33507E), dark tights, brown loafers. Holding two hardcover books against her chest, standing quietly, looking down at the viewer with a faint smile. Accent color icy blue #648EC3.`

### akari · 灯里（她，25，旅行摄影师）
- **气质：** 坦率明亮、独立有主见、行动力强。主题色 `#BD6572`（玫瑰红）。场景：出发前的站台。
- **发型：** 酒红色（`#8E2F45`，高光 `#C96A7C`）高马尾，发尾过肩，两侧各留一缕鬓发。
- **脸和眼睛：** 轮廓清晰，锐利的杏眼，金色瞳孔（`#D9A53A`）。戴小金耳钉。
- **身材：** 约 168cm，健康有活力。
- **服装：** 酒红色短款皮夹克（`#8A2F3E`）搭白色圆领 T 恤，黑色修身牛仔裤，深棕色短靴。一台复古胶片相机用黑色相机带斜挎在身前。
- **道具和动作：** 双手把相机举到胸前，像正准备给你拍一张，笑容爽朗，有出发的感觉。
- **英文提示：** `A 25-year-old woman travel photographer, wine-red high ponytail (#8E2F45 with #C96A7C highlights) falling past the shoulders, two face-framing side locks, defined features, sharp almond eyes with golden irises (#D9A53A), small gold studs. Cropped wine-red leather jacket (#8A2F3E) over a white crew-neck tee, black slim jeans, dark brown ankle boots, a vintage film camera on a black strap worn across her body. Holding the camera up at chest level as if about to take your photo, bright confident smile, sense of setting off on a journey. Accent color rose red #BD6572.`

### aoi · 苍（他，27，音乐制作人）
- **气质：** 克制温柔、专注细节、尊重独处。主题色 `#779FC7`（钢蓝）。场景：深夜录音室。
- **发型：** 蓝黑色（`#253049`）偏分短发，长刘海斜扫过来，稍微遮住右眼。
- **脸和眼睛：** 修长、略冷峻的脸，冰蓝色细长眼（`#7FAAD0`），眼神平静温和。
- **身材：** 约 180cm，偏瘦。
- **服装：** 炭黑色立领夹克（`#2E3240`），内搭深灰高领针织衫，黑色直筒长裤，黑色皮靴。头戴式耳机挂在脖子上，耳罩内侧带一点钢蓝色。
- **道具和动作：** 侧身站着，一手插兜，另一手轻搭在脖子上的耳机上，表情平静，嘴角有一丝很淡的笑。
- **英文提示：** `A 27-year-old man music producer, side-parted blue-black short hair (#253049) with a long swept fringe slightly covering his right eye, slender cool face, narrow icy-blue eyes (#7FAAD0) with a calm gentle gaze. Charcoal stand-collar jacket (#2E3240) over a dark grey turtleneck, black straight trousers, black boots, over-ear headphones resting around his neck with steel-blue inner accents. Standing slightly sideways, one hand in pocket, the other lightly touching the headphones, calm expression with a very faint smile. Accent color steel blue #779FC7.`

### haru · 晴斗（他，24，户外运动教练）
- **气质：** 明朗坦率、擅长鼓励、珍惜约定。主题色 `#D29B5A`（暖橙）。场景：清晨河边。
- **发型：** 暖棕色（`#8F5E36`，高光 `#C99A6A`）蓬松的自然卷短发。
- **脸和眼睛：** 健康的方圆脸，略深的暖小麦色皮肤，明亮的圆眼，琥珀色瞳孔（`#D99A48`）。
- **身材：** 约 181cm，运动体型，结实但不夸张，不要大块肌肉。
- **服装：** 橙色轻薄防风外套（`#E2884A`，拉链拉开一半），白色运动 T 恤，深灰运动长裤，跑鞋，手腕上戴运动手表。
- **道具和动作：** 一条毛巾搭在肩上，一手拎着运动水壶，另一手竖起大拇指，露齿大笑。
- **英文提示：** `A 24-year-old man outdoor fitness coach, fluffy warm-brown natural curly short hair (#8F5E36 with #C99A6A highlights), healthy round-square face, warm light-tan skin, bright round eyes with amber irises (#D99A48). Orange lightweight windbreaker (#E2884A) half-zipped over a white athletic tee, dark grey track pants, running shoes, sports watch. A towel over one shoulder, holding a water bottle, giving a thumbs-up with a big open grin, athletic but not bulky. Accent color warm orange #D29B5A.`

### ren · 律（他，29，建筑设计师）
- **气质：** 成熟从容、细心可靠、理性温暖。主题色 `#8FA58C`（橄榄绿）。场景：午后工作室。
- **发型：** 银灰色（`#8E949C`）利落的后梳短发，额前垂下少量碎发。要显得是时髦的发色选择，不是年老。
- **脸和眼睛：** 清晰成熟的下颌线，深绿色瞳孔（`#3E7A55`），眼神锐利但温和。戴金属细框眼镜。
- **身材：** 约 183cm。
- **服装：** 白衬衫袖子卷到小臂，橄榄绿针织马甲（`#6F7F62`），卡其色西裤，棕色皮鞋。
- **道具和动作：** 一卷图纸夹在腋下，另一手插兜，从容地微笑着看你。
- **英文提示：** `A 29-year-old man architect, neat swept-back silver-grey short hair (#8E949C, a fashionable dye, clearly young) with a few loose strands on the forehead, defined mature jaw, deep green eyes (#3E7A55) sharp yet kind, thin metal-frame glasses. White shirt with sleeves rolled to the forearms, olive knit vest (#6F7F62), khaki trousers, brown leather shoes. A rolled blueprint tucked under one arm, other hand in pocket, composed warm smile. Accent color olive #8FA58C.`

### mio · 澪（她，26，花艺设计师）
- **气质：** 温和从容、细察心情、耐心陪伴。主题色 `#88B59D`（鼠尾草绿）。场景：晨光花房。
- **发型：** 墨绿色（`#2F5A42`，高光 `#5F8A6F`）及胸的长波浪发，中分，左耳上方别一朵浅粉色小花。
- **脸和眼睛：** 修长的成熟脸型，细长的杏眼，金色瞳孔（`#C8A84A`），神情温和。
- **身材：** 约 165cm。
- **服装：** 鼠尾草绿方领连衣裙（`#9CBF9F`，长到小腿，领口得体），外系米白色亚麻花艺围裙，浅色平底鞋。
- **道具和动作：** 怀里抱着一束白色和浅粉色的花，微微低头看着花，温柔地笑。
- **英文提示：** `A 26-year-old woman florist, chest-length dark green wavy hair (#2F5A42 with #5F8A6F highlights) with a center part, a small pale pink flower above her left ear, elegant mature face, narrow almond eyes with golden irises (#C8A84A), gentle expression. Sage green square-neck midi dress (#9CBF9F, modest) with an off-white linen florist apron, light flat shoes. Cradling a bouquet of white and blush-pink flowers, looking down at them with a tender smile. Accent color sage #88B59D.`

### sora · 空音（她，22，天文研究生）
- **气质：** 明朗好奇、认真探索、直率有趣。主题色 `#8EBADC`（天蓝）。场景：天台的夜空。
- **发型：** 浅金色（`#ECD58E`，高光 `#FFF3C8`）的精灵短发，长度到耳际，带碎发，右侧别一枚小星星发夹。
- **脸和眼睛：** 柔和的圆杏脸，明亮的天蓝色圆眼（`#5FA8E6`）。
- **身材：** 约 160cm。
- **服装：** 宽松的白色衬衫式外套（`#F6F7FB`），内搭浅蓝针织上衣（`#A9CDEE`），深蓝直筒长裤，白色帆布鞋，外套胸口别一枚星星胸针。
- **道具和动作：** 一手抱着一本卷起来的星图，另一只手指向上方，抬头看天，表情好奇又兴奋。
- **英文提示：** `A 22-year-old woman astronomy graduate student, pale blonde pixie cut (#ECD58E with #FFF3C8 highlights) with wispy strands, a small star hair clip on the right, soft round face, bright round sky-blue eyes (#5FA8E6). Oversized white shirt-jacket (#F6F7FB) over a light blue knit top (#A9CDEE), navy straight trousers, white canvas shoes, a star brooch on the jacket. Holding a rolled star chart in one arm and pointing upward with the other hand, looking up with curious excitement. Accent color sky blue #8EBADC.`

### ruri · 琉璃（她，25，古籍修复师）
- **气质：** 安静专注、细致敏锐、清醒温柔。主题色 `#86A4BC`（青灰）。场景：修复室的窗边。
- **发型：** 乌黑（`#1B1C24`）姬发式：齐眉刘海，两侧鬓发剪到下颌，后面是及腰的长直发。发间插一支细银簪，簪头有一颗小蓝珠。
- **脸和眼睛：** 颧骨清晰，眉毛平直，蓝紫色的细长眼（`#7A6CC8`）。
- **身材：** 约 166cm。
- **服装：** 靛蓝色新中式立领盘扣上衣（`#2C3A52`，现代剪裁），深灰色长裙，黑色平底鞋。手腕上搭着一副白色棉质修复手套。
- **道具和动作：** 双手捧着一本打开的线装古籍，站姿端正，抬眼看你，安静地微笑。
- **英文提示：** `A 25-year-old woman antique book conservator, jet-black hime cut (#1B1C24): blunt eyebrow-length bangs, chin-length side locks, waist-length straight hair behind, a thin silver hairpin with a small blue bead, defined cheekbones, straight brows, narrow blue-violet eyes (#7A6CC8). Modern indigo mandarin-collar top with knot buttons (#2C3A52), dark grey long skirt, black flats, white cotton conservation gloves draped at her wrist. Holding an open thread-bound antique book with both hands, upright graceful posture, looking up at the viewer with a quiet smile. Accent color blue-grey #86A4BC.`

## 6. 验收清单（每张图都要过）

- [ ] 一眼看得出是成年人，比例自然，没有幼态或 Q 版感
- [ ] 眼睛大小接近真实，瞳色和本节设定一致
- [ ] 发型、发色、服装和标志道具和设定一致，12 个人不撞型
- [ ] 光线从左上方打来，右侧有主题色的淡轮廓光，和样板一致
- [ ] 画风和夏澄的样板一致：线条粗细、上色层次、饱和度都对得上
- [ ] 手指数量和结构正确，道具拿得合理
- [ ] 透明背景，边缘干净；放在浅色和深色背景上都没有白边或灰边
- [ ] 没有文字、Logo、水印、签名
- [ ] 服装得体，没有暴露、紧身或任何性暗示
- [ ] 4 张表情图和立绘是同一个人、同一身衣服
- [ ] 文件名、尺寸、格式和第 3 节一致，manifest 只列出实际存在的文件

## 7. 什么不要做

- 不要改 `public/` 下的 JS、CSS 和 HTML，也不要改 `src/` 和数据库。前端会自动读取 manifest。
- 不要给角色改名，不要改年龄、职业和性格设定。这些设定同时也被 AI 伙伴的对话使用。
- 遇到某个设定画不出来，或者冲突时，先问我，不要自行替换成别的设计。

---

## V3.2 补充：新增 6 位的表情图（交给 Codex）

2026-11-01 从东亚手绘版里加了 6 位：乔安 `qiaoan`、沈棠 `shentang`、江梨 `jiangli`、陆川 `luchuan`、贺舟 `hezhou`、明叙 `mingxu`。目前每位只有 `full.webp`，以及从全身图裁出的 `avatar.webp`、`expr-default.webp`，还缺下面 18 张：

- 每位再做 `expr-happy.webp`、`expr-concern.webp`、`expr-shy.webp`，768×768，透明背景 WebP。
- 以各自的 `public/assets/companions/{id}/expr-default.webp` 为基准：同一个人、同一身衣服、同样的取景和手绘线条，只改表情和一点点头部角度。设定和脸型见 `_design/spectrum-east-asian-20-handdrawn-20261101/` 下对应文件夹。
- 表情按性格来，不要都画成同一种笑：乔安的开心是嘴角一撇，贺舟的害羞几乎看不出来，陆川的开心眯成一条缝。
- 做完把文件名加进 `manifest.json` 对应角色的数组。前端读到就会用，没有就退回 `expr-default`，不用改代码。
