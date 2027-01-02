// What is being tried out, one by one. In the trial version (trial.js) all of it is on; on the real site only what the admin published, with one tap in the trial
// (trial-bar.js), and it can be taken back the same way. The code is the same in both places; schema.sql (features, set_feature) remembers which are on.
// Something new: a line here, `isOn('<id>')` where it differs, and a line taken out again once nobody wants the old way any more.
import { TRIAL } from './trial.js';

export const FEATURES = [ // [id, name, what it is]
  ['together', '同一个场景，不用重新开门', '场景里换房间只移动镜头。在同一个场景里的人都能看见彼此、一起聊天。'],
  ['design', '硬装和软装', '编辑房间只分两边：硬装是一张平面图，尺寸、墙、门窗、地板、阁楼、楼梯都在上面改；软装是家具。'],
  ['plaza', '广场', '所有成员的公共广场。在「串门」里第一个。大树上能挂卡片和照片，能办活动、以物换物、开麦聊天，能开一家店，每人一共能摆 10 样东西。满 18 岁才能进。'],
  ['craft', '现场制作和送礼物', '在广场点「放东西」→「现做一件」，小人当场动手做，旁边的人都看得到。做好拿在手上，可以送人、摆下、收进库。点别人就能送礼物，TA 在场就能当场拆。'],
  ['stall', '活动里摆摊', '有活动的时候，点「＋ 摆摊」支一个摊子：塔罗、鸡尾酒、章鱼小丸子，或者用 AI 做一个自己的。摊子跟着人走，停在哪就在哪坐下。别人点你的摊就能点单，你当场做了递过去。要和「现场制作和送礼物」一起发布。'],
  ['pets', '带宠物出门', '在广场点自己，选「带宠物出来」，最多带 3 只。它们会自己去找别的宠物闻一闻、追着跑、一起躺着，也能一键跟着主人走。点谁的宠物都能摸一摸。'],
  ['feast', '桌上放东西、一起吃', '大树前面多一张大桌子。广场上的任何一张桌子，包括自己搬来的，都能像家里一样往上放东西。桌上的吃的谁都能吃一口、拿一份，吃不完。手上的东西也能吃掉。要和「现场制作和送礼物」一起发布。'],
  ['nohouse', '没搭房子也能收礼物', '朋友注册了还没搭小屋，也能收礼物。在「串门」里点 TA 旁边的「送礼物」就能送。TA 打开串门就能拆，收进自己的库和相册，搭好小屋再拿出来摆。要和「我的库」一起发布。'],
  ['chatphoto', '聊天发照片', '说话的框左边有个「＋」，能发一张照片：正在吃什么、喝什么、干什么。头顶和聊天里都看得到，点开看大图。和说的话一样，不保存。广场和每个人家里都能用。'],
  ['makefor', '在谁家都能给人做东西', '去别人家玩，点主人或者一起来玩的人（点 TA 头上的名字也行），选「给 TA 现做一件」。小人当场动手做，在场的人都看得到，做好直接递给 TA。TA 不在线，就包成礼物放在 TA 家门口。在自己家也能给客人做。'],
  ['demo', '搭小屋的演示', '还没搭小屋的人，打开搭建页先看到一段无声的小动画：一张照片、一句话，AI 怎么搭成一间小屋。下面多几个现成的例子，点一下就能用。在朋友家逛一会儿，也会有一张卡片问 TA 要不要也搭一间。'],
  ['use', '东西能「使用」', '编辑房间，点橱柜、玩具这些，打开「能使用」，选做饭、坐地上玩、站着忙、站着看或弹吉他。保存以后点它，和「坐下」「躺下」一样多一个「使用」，小人就走过去用。朋友来串门也能用，在场的人都看得到。'],
  ['tidy', '手机上收起按钮', '手机上平时只留最常用的几个按钮，其他的点「更多」才出来，用完自己收回去。点「更多」里的「只看画面」，所有按钮都收起来，再点「显示按钮」就回来。电脑上不变。'],
  ['person', '用 AI 做自己的小人', '「我的小人」里多一个「让 AI 做」：传照片，或者用文字描述，AI 照着做发型、衣服、帽子、胡子这些。做好了还能再让它改。也可以用自己的 AI，不花这里的额度。'],
  ['likes', '点赞和评论', '别人发的帖子、想法、便签、评论、挂出来的照片，都能点赞。照片和广场上的卡片也能评论了。谁赞了你，消息里看得到。'],
  ['deco', '装饰摆件', '编辑房间里多一类「摆件」：大烟花、喷泉、水晶球、旋转木马这些，也能用自己的 AI 做。会动、会发光，还能自己调特效的颜色、高度和大小。'],
  ['library', '我的家具库', '每件家具都是你的：收进库里，换到别的房间摆，写在里面的帖子跟着走。删掉房间，东西自动回到库里。'],
  ['stars', '新东西会亮星星', '24 小时内写了新帖子、加了能点开的东西，那里就亮一颗写着 new 的星星，点开看过就灭。左下角多一个按钮，点一下，能点开的东西都亮起来。'],
  ['fresh', '谁家有更新', '打开「串门」，最近两天有更新、你还没去看过的家排在最前面，名字旁边写「有更新」，点一下就去 TA 家。'],
  ['find', '找找看', '左下角的「能点什么」改叫「找找看」。它和「新东西会亮星星」是一起的，那个发布了才看得到。'],
  ['book', '指南小书', '头像下面多一本小书，点开就是指南。头像菜单里的「能做什么」就不再出现。'],
  ['words', '点开就能改名字和介绍', '点开家里的任何东西，直接点上面的名字或介绍就能改。冰箱、书柜这些原来就有的也可以。'],
  ['swap', '房间能换场景', '点底下的房间名字，在「放在哪里」选另一个场景，整间搬过去，里面的东西都跟着走。最早的「家」也能搬。'],
  ['map', '用小地图摆房间', '点房间名字旁边的 ⋯ ，选它在哪个场景，在小地图上拖它的位置。'],
  ['loft', '自己画阁楼', '在平面图上拖出阁楼的形状，楼梯沿着边拖。'],
];
// Put away, whatever was published: the plaza at New Year (plaza-newyear.js, stalls.js). Next year: take it out of here and give it its line in FEATURES again.
const AWAY = new Set(['newyear']);
const KEEP = 'cm-features';
let live = new Set((() => { try { return JSON.parse(localStorage.getItem(KEEP)) || []; } catch { return []; } })()); // as it was the last time, in case the answer does not come
export const setLive = (list) => { if (!Array.isArray(list)) return; live = new Set(list); try { localStorage.setItem(KEEP, JSON.stringify(list)); } catch { /* full */ } };
export const isLive = (id) => live.has(id);
export const isOn = (id) => !AWAY.has(id) && (TRIAL || live.has(id));
export const lookLabel = () => (isOn('find') ? '找找看' : '能点什么'); // the button that lights up what opens
