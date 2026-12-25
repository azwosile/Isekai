export type EggChapter = 1 | 2 | 3

export interface EggCodexEntry {
  readonly id: string
  readonly chapter: EggChapter
  readonly section: string
  readonly title: string
  readonly trigger: string
  readonly text: string
  readonly featured?: boolean
}

export const EGG_CODEX_STORAGE_KEY = 'isekai_egg_codex_v1'

/**
 * 74 conditional / interactive Easter-egg narration lines across all three chapters
 * (23 in Chapter 1, 29 in Chapter 2, 22 in Chapter 3), matching `lines.ts` and
 * `experiments/boss2d-demo/voice-lines.js` verbatim.
 */
export const EGG_CODEX_ENTRIES: readonly EggCodexEntry[] = [
  // ======================== 第一关 · 第一次打印（23 条） ========================
  {
    id: 'ax01',
    chapter: 1,
    section: '序幕 · 公寓漫游',
    title: '向谁挥手',
    trigger: '在 3D 房间内按 F 挥手，轮到旁白播出时保持举手。',
    text: '希尔薇娅挥了挥手。房间里没有别人。……等一下。你是在跟我打招呼吗？',
    featured: true,
  },
  {
    id: 'ax02',
    chapter: 1,
    section: '序幕 · 公寓漫游',
    title: '你好，希尔薇娅',
    trigger: '听完首次挥手回应后放下手，10 秒内再次按 F 挥手。',
    text: '这一段没写你会回答啊。……你好，希尔薇娅。',
    featured: true,
  },
  {
    id: 'axN01',
    chapter: 1,
    section: '序幕 · 公寓漫游',
    title: '她真的听得见？',
    trigger: '听完「你好，希尔薇娅」后放下手，10 秒内第三次按 F 挥手。',
    text: '……好啦好啦，我看见了。我也在挥手呢。……虽然你大概看不见我。',
  },
  {
    id: 'axN01a',
    chapter: 1,
    section: '序幕 · 公寓漫游',
    title: '全剧终（才怪）',
    trigger: '听完第三次挥手回应后，继续连续挥手三次。',
    text: '希尔薇娅和一位素未谋面的朋友，度过了一个愉快的夜晚。全剧终。……你不会真以为这样就能通关吧？',
    featured: true,
  },
  {
    id: 'axN02',
    chapter: 1,
    section: '序幕 · 公寓漫游',
    title: '备用相机',
    trigger: '进客厅看过造物相机后再折返卧室，走到卧室书桌备用相机前停留 4 秒。',
    text: '……有。好吧，我承认，这里确实还有一台相机。可这台是备用的呀，希尔薇娅。能把你打印出来的那台，在客厅！',
  },
  {
    id: 'axN03',
    chapter: 1,
    section: '序幕 · 相纸跨缝',
    title: '往前走一步',
    trigger: '跨缝阶段听完「往前走一步吧」后，按住 A / ← 持续向左走约 1 秒。',
    text: '往前走一步。……好，是我说得不够严谨。请按下键盘上的 D 键，让希尔薇娅向画面的右侧移动。这样总可以了吧？',
  },
  {
    id: 'axN03a',
    chapter: 1,
    section: '序幕 · 相纸跨缝',
    title: '故事开始以前的方向',
    trigger: '听完上一句提醒后，继续坚定地向左走满 5 秒。',
    text: '希尔薇娅坚定地朝着故事开始以前的方向走去。很遗憾，那个方向的故事我们还没做。',
    featured: true,
  },
  {
    id: 'ax03',
    chapter: 1,
    section: '第一关 · 四季回廊',
    title: '原地过一年',
    trigger: '听完四季说明后，5 秒内在原地切遍春夏秋冬又回到起始季节。',
    text: '春去秋来，寒来暑往。整整一年过去了，希尔薇娅终于……往前挪了半只脚。',
    featured: true,
  },
  {
    id: 'ax04',
    chapter: 1,
    section: '第一关 · 霜溪花阶',
    title: '念早了',
    trigger: '按 4 冻住第一间溪水后，站在霜岸上不动等待 4 秒。',
    text: '希尔薇娅毫不犹豫地踏上了冰面。……抱歉，我念早了。你先请。',
    featured: true,
  },
  {
    id: 'ax05',
    chapter: 1,
    section: '第一关 · 霜溪花阶',
    title: '毫、不、犹、豫',
    trigger: '听完「念早了」后，真正踏上冰面并走到对岸的花岸。',
    text: '毫、不、犹、豫。',
  },
  {
    id: 'axN04',
    chapter: 1,
    section: '第一关 · 霜溪花阶',
    title: '春天来得太早了',
    trigger: '走到冬冰溪面上后主动按 1 切换春天，融化冰面掉入水中。',
    text: '春天来了，冰雪消融，万物复苏。小溪又恢复了往日的生机。……可是希尔薇娅还在上面啊！',
    featured: true,
  },
  {
    id: 'axN04a',
    chapter: 1,
    section: '第一关 · 霜溪花阶',
    title: '先上岸再喜欢春天',
    trigger: '再次在冰面上切春融冰落水。',
    text: '我知道你很喜欢春天。咱们能不能先上岸，再喜欢它？',
  },
  {
    id: 'axN05',
    chapter: 1,
    section: '第一关 · 四季回廊',
    title: '第一片金叶',
    trigger: '在四季回廊中拾取第一片可收集金叶并安全落地。',
    text: '希尔薇娅捡起了一片金色的叶子，小心翼翼地将它夹进了书里。……哦，你没有书。那……先夹在我这页吧。',
  },
  {
    id: 'axN05a',
    chapter: 1,
    section: '第一关 · 四季回廊',
    title: '六片全齐',
    trigger: '收齐全部 6 片金叶并在安全平台落地（听完后第二关会触发延续彩蛋）。',
    text: '一、二、三、四、五、六。嗯，都在这儿。放心吧，希尔薇娅。这一页，我会替你留着的。',
  },
  {
    id: 'axN06',
    chapter: 1,
    section: '第一关 · 四季回廊',
    title: '击败了铃铛旁的空气',
    trigger: '听完击铃教学后，在风铃附近连续挥空三次再落地。',
    text: '希尔薇娅熟练地挥舞着手中的武器。一下，两下，三下。成功地击败了铃铛旁边的空气。……稍微靠近一点，再按 J 试试？',
  },
  {
    id: 'ax06',
    chapter: 1,
    section: '第一关 · 金叶回廊',
    title: '夏天后面，冬天前面',
    trigger: '听完秋风提示后，连续两次切到非秋天的季节。',
    text: '希尔薇娅，我知道你有四个季节。刚才我说的那个，夏天后面，冬天前面。要不你再找找？',
  },
  {
    id: 'axN07',
    chapter: 1,
    section: '第一关 · 金叶回廊',
    title: '拒绝秋风的好意',
    trigger: '击中首铃并切秋天顺风时，连续两次在空中按住 A 逆风飞行并摔落。',
    text: '秋风温柔地托起了希尔薇娅，将她送往远方。而希尔薇娅，正在非常努力地拒绝这份好意。松开 A 键，顺着风走，好吗？',
  },
  {
    id: 'axN08',
    chapter: 1,
    section: '第一关 · 钟腰脆叶',
    title: '这片叶子的寿命',
    trigger: '首次踩碎脆叶后，再次因在脆叶上停留过久而掉落。',
    text: '我刚才特意看了一下。从你踩上那片叶子，到它碎掉，一共只有半秒多一点。所以，脚一碰到叶子就往左跳。……对不起，这句话我应该早点说的。',
  },
  {
    id: 'axN08a',
    chapter: 1,
    section: '第一关 · 钟腰脆叶',
    title: '轻而易举',
    trigger: '听完脆叶寿命吐槽后，成功通过 4-1 钟腰脆叶。',
    text: '漂亮！……咳。希尔薇娅轻而易举地越过了这片脆弱的秋叶。',
  },
  {
    id: 'axN09',
    chapter: 1,
    section: '第一关 · 四季回廊',
    title: '第六次站在这里',
    trigger: '在第一关同一房间连续失败五次（不含手动重开）。',
    text: '希尔薇娅第六次站在了这里。根据剧本，她应该已经非常熟悉接下来的路了。……算了。我们慢一点来。',
  },
  {
    id: 'axN09a',
    chapter: 1,
    section: '第一关 · 四季回廊',
    title: '一直替你加油',
    trigger: '触发「第六次站在这里」后，成功通过该房间。',
    text: '看吧。我就知道你能过去。……虽然你可能不会相信，但我刚才一直在替你加油。',
  },
  {
    id: 'axN10',
    chapter: 1,
    section: '第一关 · 终台打印',
    title: '打印对象……希尔薇娅？',
    trigger: '抵达 6-2 小型打印机终端且可按 E 打印后，原地等待 6 秒不操作。',
    text: '好的，让我们再确认一下。打印份数，一份。打印尺寸，手办大小。打印对象…………希尔薇娅？',
  },
  {
    id: 'axN10a',
    chapter: 1,
    section: '第一关 · 终台打印',
    title: '哪里不太对劲',
    trigger: '听完「打印对象」后继续原地等待 8 秒不按 E。',
    text: '你也发现哪里不太对劲了，是吗？奇怪……我记得一开始，你是想给自己打印一个手办来着。',
  },

  // ======================== 第二关 · 风的刻度（29 条） ========================
  {
    id: 'bxN01',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '这一页改键了',
    trigger: '第二关开头未搭纸桥且未拿手表时，连续三次按 K 试图切季。',
    text: '你在按 K 干什么？……哦，对。上一关是我教你这么做的。这一页改了，希尔薇娅。按数字 2 试试，K 键待会儿还有别的用处。',
  },
  {
    id: 'bx08',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '稿子上写的是对岸',
    trigger: '首次踩夏风纸桥走过一半后，主动沿纸桥走回原岸。',
    text: '很好，希尔薇娅安全地回到了岸上。我看了一下，稿子上写的是……对岸。',
  },
  {
    id: 'bx09',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '过河拆桥（但还没过河）',
    trigger: '到达对岸前，在原岸两次切走夏风收掉已经铺好的纸桥。',
    text: '我明白了。你怕有人跟过来。这个办法很好，就是……咱们自己还没过去。',
  },
  {
    id: 'bxN02',
    chapter: 2,
    section: '第二关 · 墙面自拍',
    title: '有理由犹豫',
    trigger: '在墙面空画框下听完「自拍一张吧」后，主动离开自拍区域不按 E。',
    text: '怎么了？不喜欢这个角度吗？……啊。上一次我让你自拍，然后你就……好吧，你确实有理由犹豫。',
  },
  {
    id: 'bxN02a',
    chapter: 2,
    section: '第二关 · 墙面自拍',
    title: '这次我陪你进去',
    trigger: '听完上一句后重新走回自拍位置，停留 3 秒仍未按 E。',
    text: '那这次，我陪你一起进去。……虽然严格来说，我好像一直都在。',
  },
  {
    id: 'bxN03',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '比旁白快一步',
    trigger: '首次进入钟塔前就先把桌面磁铁移到 B 槽，再入画观察下层铁铃。',
    text: '接下来，希尔薇娅会发现远处的铃铛根本够不着。于是，她需要返回桌面，寻找一块…………你什么时候把磁铁挪过去的？',
    featured: true,
  },
  {
    id: 'bxN03a',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '你是不是看过我的稿子？',
    trigger: '首次入画前同时提前完成 B 槽磁铁对齐并取走书堆上的金色手表。',
    text: '……手表你也拿了？等一下。你是不是看过我的稿子？',
    featured: true,
  },
  {
    id: 'bx10',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '刚才那个位置！',
    trigger: '尝试过下层铁铃后把磁铁停在 B 槽使弧线全亮，却又移开满 2 秒。',
    text: '哎！刚才那个位置！……按规矩我应该让你自己发现的。算了，你刚才已经发现过了。',
  },
  {
    id: 'bxN04',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '左边和右边的 E',
    trigger: '在钟塔磁吸点旁连续两次误触左侧蓝光「回相片桌」返回桌面，再次回来。',
    text: '欢迎回来，希尔薇娅。……你先别急着按 E。往右边走一点点。对，左边那个 E 是回去的，右边这个 E 才是我们要按的。',
  },
  {
    id: 'bxN05',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '画里的开关，画外的尺',
    trigger: '首次在 2D 钟塔激活磁吸点，看到 3D 墙外铁尺沿导轨升起。',
    text: '等一下，刚才那个声音……希尔薇娅，你碰的是画里面的开关，对吧？可刚才动起来的，是外面那把铁尺。……有意思。',
  },
  {
    id: 'bxN06',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '真的在等加载吗？',
    trigger: '在第一扇废稿门前听完「这个门还没加载出来，稍等一下」后，乖乖原地干等 5 秒。',
    text: '……你还真在等啊？对不起，希尔薇娅。刚才那句「稍等一下」，是我现编的。去左边的蓝光那里按 E 回到桌面，找块橡皮擦试试吧。',
    featured: true,
  },
  {
    id: 'bxN06a',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '老地方，橡皮擦',
    trigger: '听完「现编的」后，抵达第二扇未擦除的废稿门。',
    text: '这个门还没加…………好好好，我不说了。老地方，橡皮擦。',
  },
  {
    id: 'bxN06b',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '门呢？你连这扇也擦了？',
    trigger: '擦第一扇门时顺手按 Tab 把第二扇废稿也提前擦掉，再抵达二门位置。',
    text: '接下来，又一扇熟悉的大门挡在了希尔薇娅的面前。……门呢？你连这扇也擦了？',
  },
  {
    id: 'bxN07',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '想把我也擦掉？',
    trigger: '完全擦净一扇废稿门后，仍在已清空的同一区域继续反复涂擦 4 秒。',
    text: '干净了，已经很干净了！希尔薇娅，你再这么擦下去…………等一下。你刚才是不是想试试，能不能把我也擦掉？',
    featured: true,
  },
  {
    id: 'bxN07a',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '你怎么还真试啊',
    trigger: '听完「想把我也擦掉」后，在空白处继续涂擦约 1 秒。',
    text: '……我刚才只是随口一说。你怎么还真试啊？',
  },
  {
    id: 'bx11',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '把这句也擦掉',
    trigger: '擦掉第一扇废稿门后，从左向右穿过原门框位置。',
    text: '一扇沉重的大门挡住了希尔薇娅的去……好吧。麻烦把我这句也擦掉。',
  },
  {
    id: 'bxN08',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '剧本里没写这怪物',
    trigger: '首次击败主动攻击自己的折光花灵并脱离战斗。',
    text: '好厉害，希尔薇娅！……不过，刚才那个东西……我怎么不记得这里应该有这种东西？',
  },
  {
    id: 'bx12',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '连旁白一起倒带',
    trigger: '获得金色手表后，在战斗外使用 K / 右键回溯复原碎裂的脆风铃。',
    text: '随着最后一块碎片归位，希尔薇娅——随着最后一块碎片归位，希尔薇娅……你刚才是不是把我也倒回去了？',
    featured: true,
  },
  {
    id: 'bxN09',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '回到几秒钟以前',
    trigger: '持有手表首次击碎脆风铃后，在碎片旁停留 6 秒仍未使用回溯。',
    text: '希尔薇娅，还记得刚才那块手表吗？如果一件东西在几秒钟以前还是完好的……那么，我们让它回到几秒钟以前，不就好了？靠近那些碎片，按一下 K 试试。',
  },
  {
    id: 'bxN09a',
    chapter: 2,
    section: '第二关 · 回声钟塔',
    title: '跳过三百二十七个字',
    trigger: '首次见脆风铃碎裂后，不等提示，3 秒内直接用手表将其复原。',
    text: '……好的。接下来关于这块手表的三百二十七个字，我们就直接跳过了。',
  },
  {
    id: 'bxN10',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '上一道题的正确答案',
    trigger: '到高层铁铃后回桌，却再次把磁铁放到 B 槽或在 B 槽停留 6 秒。',
    text: '嗯，B 槽。这是上一道题的正确答案。可是希尔薇娅，我们现在已经做到下一道题了。试试看旁边的 C 槽吧。',
  },
  {
    id: 'bx13',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '相纸电梯',
    trigger: '站在被秋风吹落的金边相纸上，按 K 乘着倒放升空的相纸起飞。',
    text: '站稳！……呼。原来坐电梯也能把人吓成这样。',
  },
  {
    id: 'bxN11',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '无人乘坐的电梯',
    trigger: '人没站在金边相纸上就按 K，让相纸独自倒放升回高处。',
    text: '在手表的帮助下，金边相纸顺利地回到了原来的位置。……希尔薇娅呢？希尔薇娅还在下面。',
  },
  {
    id: 'bxN11a',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '第二趟依然无乘客',
    trigger: '第二次在未站上去的情况下让金边相纸空载回升。',
    text: '好的，第二趟。依然没有乘客。希尔薇娅，先站到相纸上面，再按 K！',
  },
  {
    id: 'bxN12',
    chapter: 2,
    section: '第二关 · 相片桌',
    title: '把冬天留在最高处',
    trigger: '乘相纸升空后未切冬风定格，连续两次未能跳上左侧铁尺。',
    text: '等一下，我好像想到了。如果我们能让冬天在相纸升到最高处的时候到来……它是不是就能停在那里了？这次升到最高的时候，按 4 试试。',
  },
  {
    id: 'bxN13',
    chapter: 2,
    section: '第二关 · 跨章延续',
    title: '替你留着的六片金叶',
    trigger: '从第一关收齐 6 片金叶并听完 axN05a 后连玩至第二关，取回蓝图走上返回纸桥时触发。',
    text: '对了，希尔薇娅。你之前交给我的那六片叶子，我还好好地替你收着呢。刚才翻到这一页的时候，有一片差点掉出来了。……还好，接住了。',
    featured: true,
  },
  {
    id: 'bx14',
    chapter: 2,
    section: '第二关 · 蓝图投射',
    title: '这次想好了再按',
    trigger: '取回蓝图回到造物相机可投射区域，停留满 3 秒不按 E。',
    text: '等一下，希尔薇娅。上次让你站到镜头前的人是我。……这次，你想好了再按。',
  },
  {
    id: 'bxN14',
    chapter: 2,
    section: '第二关 · 蓝图投射',
    title: '再待一会儿吧',
    trigger: '听完「想好了再按」后主动离开相机区域超过 5 秒。',
    text: '嗯。那就再待一会儿吧。……反正，接下来这一页，我也不是很想念。',
  },
  {
    id: 'bxN14a',
    chapter: 2,
    section: '第二关 · 蓝图投射',
    title: '应该都还能听见吧',
    trigger: '听完「再待一会儿吧」后重新走回相机前，停留 3 秒不按 E。',
    text: '希尔薇娅。……不管接下来发生什么，你应该都还能听见我的声音吧？',
  },

  // ======================== 第三关 · 底片终局台（22 条） ========================
  {
    id: 'c02a',
    chapter: 3,
    section: '第三关 · 镜像战',
    title: '打自己有点奇怪',
    trigger: '开场听完「按 J 打她」后，又过 8 秒仍未击中暗黑希尔薇娅。',
    text: '希尔薇娅，我知道打自己这件事听起来有点奇怪，但是你再不动手，她可不会跟你客气啊！',
  },
  {
    id: 'c02b',
    chapter: 3,
    section: '第三关 · 镜像战',
    title: '怎么还抱上去了？',
    trigger: '因直接身体碰撞暗黑希尔薇娅而累计受到两次伤害。',
    text: '希尔薇娅，我让你靠近她，是为了让你打她。你怎么还抱上去了？',
  },
  {
    id: 'c04',
    chapter: 3,
    section: '第三关 · 镜像战',
    title: '忘了自己还有手表',
    trigger: '生命值降至 2 点或以下，且本场尚未使用过 K 键怀表缓时。',
    text: '希尔薇娅，手表！你是不是忘了自己还有块手表？按 K，让她慢下来！',
  },
  {
    id: 'c04a',
    chapter: 3,
    section: '第三关 · 镜像战',
    title: '为什么我也慢下来了？',
    trigger: '在第三关战斗中首次按 K 发动怀表缓时。',
    text: '这……样……就……好……等一下，为什么我也慢下来了？',
    featured: true,
  },
  {
    id: 'c06',
    chapter: 3,
    section: '第三关 · 狂暴阶段',
    title: '给她过个夏天',
    trigger: '狂暴阶段首次被冰锥击中（且此前未用夏风融化过冰锥）。',
    text: '冰锥？希尔薇娅，你可是能掌控四季的人啊！等她把冰锥放出来，再按 2，给她过个夏天！',
  },
  {
    id: 'c06a',
    chapter: 3,
    section: '第三关 · 狂暴阶段',
    title: '冬天，按 4！',
    trigger: '狂暴阶段首次被火球击中（且此前未用冬风熄灭过火球）。',
    text: '火球的话……你应该知道怎么办了吧？冬天，希尔薇娅，按 4！',
  },
  {
    id: 'c06b',
    chapter: 3,
    section: '第三关 · 狂暴阶段',
    title: '跟空调遥控器比天气',
    trigger: '在同一场战斗中分别用夏风消除冰锥、用冬风消除火球。',
    text: '她是不是还没发现，自己正在跟一个拿着空调遥控器的人比天气？',
    featured: true,
  },
  {
    id: 'c07a',
    chapter: 3,
    section: '第三关 · 狂暴阶段',
    title: '前提是得打到风铃',
    trigger: '全域尖刺期间落地被扎伤但存活至尖刺消退。',
    text: '还记得我在第一关说过什么吗？希尔薇娅能飞！……前提是你得打到风铃。',
  },
  {
    id: 'c07b',
    chapter: 3,
    section: '第三关 · 狂暴阶段',
    title: '我就说嘛，能飞！',
    trigger: '全域尖刺期间至少击铃两次并全程无伤滞空躲过。',
    text: '我就说嘛！希尔薇娅能飞！',
  },
  {
    id: 'c08',
    chapter: 3,
    section: '第三关 · 失败重试',
    title: '底片还在',
    trigger: '纸内镜像战首次生命归零失败。',
    text: '没关系，希尔薇娅。我们还有底片呢。再试一次吧。',
  },
  {
    id: 'c08a',
    chapter: 3,
    section: '第三关 · 失败重试',
    title: '剧本上写的是「轻松地」',
    trigger: '纸内镜像战累计第 3 次失败。',
    text: '奇怪……我明明记得剧本上写的是，希尔薇娅轻松地击败了另一个自己。',
  },
  {
    id: 'c08b',
    chapter: 3,
    section: '第三关 · 失败重试',
    title: '把「轻松地」划掉',
    trigger: '纸内镜像战累计第 5 次失败。',
    text: '好吧，稍等一下。我把「轻松地」这三个字划掉。',
    featured: true,
  },
  {
    id: 'c08c',
    chapter: 3,
    section: '第三关 · 失败重试',
    title: '这次我不催你了',
    trigger: '纸内镜像战累计第 10 次失败。',
    text: '希尔薇娅，这次我不催你了。你慢慢来，我就在这里陪着你。',
  },
  {
    id: 'c10',
    chapter: 3,
    section: '第三关 · 桌边三掌',
    title: '变白了再冲',
    trigger: '桌边三掌阶段首次被手掌拍中。',
    text: '她的手会跟着你移动。等红框变成白框，再按住方向键，按一下 Shift 冲出去！',
  },
  {
    id: 'c10a',
    chapter: 3,
    section: '第三关 · 桌边三掌',
    title: '别急着跑啊',
    trigger: '在红色追踪框阶段提前按 Shift 冲刺，连续两次因此被拍中。',
    text: '希尔薇娅，别急着跑啊！红色的时候她还在瞄准你，变白了再跑！',
  },
  {
    id: 'c10b',
    chapter: 3,
    section: '第三关 · 桌边三掌',
    title: '就差最后一下',
    trigger: '连续躲过前两掌后，在第三掌被拍中。',
    text: '就差最后一下……希尔薇娅，下次我一定等她拍完第三下再夸你。',
  },
  {
    id: 'c12a',
    chapter: 3,
    section: '第三关 · 相机对决',
    title: '又不是拍证件照',
    trigger: '桌面相机对决中连续两次被对手快门拍中。',
    text: '她的镜头会跟着你。先等她对好焦，再离开白框。你又不是来拍证件照的！',
  },
  {
    id: 'c13a',
    chapter: 3,
    section: '第三关 · 相机对决',
    title: '你拍桌子干什么？',
    trigger: '举起造物相机取景后，8 秒内仍未把镜头对准暗黑希尔薇娅的脸。',
    text: '希尔薇娅，相机往上抬一点。对，就是她的脸。你拍桌子干什么？',
  },
  {
    id: 'c14',
    chapter: 3,
    section: '第三关 · 相机对决',
    title: '别紧张，还有机会',
    trigger: '两张底片累计调焦失误 3 次导致首次底片作废。',
    text: '指针转到青色区域的时候，按一下空格。连续对准三次，再按一次快门。别紧张，我们还有机会。',
  },
  {
    id: 'c16a',
    chapter: 3,
    section: '第三关 · 最终快门',
    title: '舍不得吗？',
    trigger: '第二次反拍三格全亮合焦、听完 c16 后，保持合焦超过 15 秒不按最终快门。',
    text: '怎么了？……舍不得吗？也是。毕竟，那张脸和你一模一样。',
    featured: true,
  },
  {
    id: 'c16b',
    chapter: 3,
    section: '第三关 · 最终快门',
    title: '这次，我不替你决定',
    trigger: '听完「舍不得吗？」后再继续等待 20 秒不按快门。',
    text: '没关系，我可以等。这次，我不替你决定。',
    featured: true,
  },
  {
    id: 'c17',
    chapter: 3,
    section: '第三关 · 最终封印',
    title: '一个字都没改',
    trigger: '按下最终快门，暗黑希尔薇娅定影封入 NO.03 相片落在桌面上。',
    text: '就这样，希尔薇娅被关进了照片里。……嗯？你说我念错了？没有啊。这句话，我可是一个字都没改。',
    featured: true,
  },
]

const EGG_ID_SET: ReadonlySet<string> = new Set(EGG_CODEX_ENTRIES.map((e) => e.id))

export function isEggLineId(id: string): boolean {
  return EGG_ID_SET.has(id)
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function loadUnlockedEggIds(storage: Pick<Storage, 'getItem'> | null = defaultStorage()): Set<string> {
  if (!storage) return new Set()
  try {
    const raw = storage.getItem(EGG_CODEX_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    const out = new Set<string>()
    for (const item of parsed) {
      if (typeof item === 'string' && EGG_ID_SET.has(item)) out.add(item)
    }
    return out
  } catch {
    return new Set()
  }
}

/**
 * Silently persists a heard Easter-egg narration line ID into `localStorage`.
 * Non-egg mainline lines are ignored. Never throws in restricted/private contexts.
 */
export function recordEggHeard(
  id: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = defaultStorage(),
): boolean {
  if (!EGG_ID_SET.has(id) || !storage) return false
  try {
    const unlocked = loadUnlockedEggIds(storage)
    if (unlocked.has(id)) return false
    unlocked.add(id)
    storage.setItem(EGG_CODEX_STORAGE_KEY, JSON.stringify([...unlocked]))
    return true
  } catch {
    return false
  }
}

export interface EggCodexStats {
  readonly total: number
  readonly unlocked: number
  readonly featuredTotal: number
  readonly byChapter: Readonly<Record<EggChapter, { readonly total: number; readonly unlocked: number }>>
}

export function getEggCodexStats(unlocked: ReadonlySet<string>): EggCodexStats {
  const counts: Record<EggChapter, { total: number; unlocked: number }> = {
    1: { total: 0, unlocked: 0 },
    2: { total: 0, unlocked: 0 },
    3: { total: 0, unlocked: 0 },
  }
  let unlockedTotal = 0
  let featuredTotal = 0
  for (const entry of EGG_CODEX_ENTRIES) {
    counts[entry.chapter].total++
    if (entry.featured) featuredTotal++
    if (unlocked.has(entry.id)) {
      counts[entry.chapter].unlocked++
      unlockedTotal++
    }
  }
  return {
    total: EGG_CODEX_ENTRIES.length,
    unlocked: unlockedTotal,
    featuredTotal,
    byChapter: counts,
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Extracts an embedded `data:audio/...;base64,...` URI for a voice clip from either
 * a Vite/Rolldown bundle (`"./voice/<id>.mp3":`data:...``) or `window.bossClips`
 * (`"<id>":"data:..."`), reusing existing single-file HTML audio bytes with zero duplication.
 */
export function extractEmbeddedVoiceClip(source: string, id: string): string | null {
  if (!source || !/^[a-zA-Z0-9_-]+$/.test(id)) return null
  const safeId = escapeRegExp(id)
  const patterns = [
    new RegExp(`["'\`]\\./voice/${safeId}\\.mp3["'\`]\\s*:\\s*["'\`](data:audio/[^"'\`\\s]+)["'\`]`),
    new RegExp(`["'\`]${safeId}["'\`]\\s*:\\s*["'\`](data:audio/[^"'\`\\s]+)["'\`]`),
  ]
  for (const pattern of patterns) {
    const match = source.match(pattern)
    if (match?.[1]) return match[1]
  }
  return null
}
