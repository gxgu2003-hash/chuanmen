// 能做什么: what there is to do here, at home and at a friend's, each with a button that leads right there. Opened from the menu
// of the account (account.js). Whoever adds a feature adds its line here.
import { h } from './dom.js';
import { modal } from './login.js';
import { T } from './i18n.js';
import { isOn, lookLabel } from './features.js';

// [name, what it is, key of the action main.js gives, or nothing]
const HOME = [
  ['日历：让朋友约你', '在日历上涂出你有空的时间，朋友来你家就能挑一个约你。', 'calendar'],
  ['我的状态', '点左上角的状态，告诉大家你现在在做什么。', 'status'],
  ['我的日常', '点自己的小人，写下一天几点做什么，它会照着过。', 'days'],
  ['宠物的日常', '点你的宠物，写下它的性格和习惯，它会照着做。', 'pet'],
  ['在东西里写帖子', '点房间里任何一件东西，都能在里面发照片和文字。', 'post'],
  ['编辑房间', '点下面的房间名字，再点「编辑房间」：挪家具、换颜色、拆墙，也可以用照片或几句话让 AI 做一件新的。', 'edit'],
  ['换一片风景', '编辑房间 → 场景，选草地、雪山、海边。点 ＋ 写下你想要的风景，AI 就搭出来。', 'edit'],
  ...(isOn('craft') && isOn('plaza') ? [['当场做一件送人', '在广场点「放东西」→「现做一件」，写下想做什么，小人就动手做。做好了点「送人」，或者点任何一个人送礼物。', 'plaza'], ['手上拿点东西', '在广场点自己，选「手上拿点什么」：灯笼、气球，或者你库里的小东西。去别人家也会拿着。', 'plaza']] : []),
  ...(isOn('chatphoto') ? [['发张照片', '和大家在一起的时候，点说话框左边的「＋」，发一张正在吃什么、喝什么、干什么。']] : []),
  ...(isOn('makefor') ? [['给在场的人做东西', '去别人家玩，点主人或者别的客人，选「给 TA 现做一件」。做好了直接递给 TA，TA 不在线就放到 TA 家门口。', 'visit']] : []),
  ...(isOn('pets') && isOn('plaza') ? [['带宠物出门', '在广场点自己，选「带宠物出来」。它们会去找别的宠物玩，点「跟着我」就跟着你走。', 'plaza']] : []),
  ...(isOn('feast') && isOn('craft') && isOn('plaza') ? [['把东西放到桌上', '大树前面有一张大桌子，你也能自己搬一张来。点桌子，或者把东西拖到桌上，就放好了。点桌上的吃的，吃一口或者拿一份走。', 'plaza']] : []),
  ...(isOn('stall') && isOn('plaza') ? [['摆个摊', '广场有活动的时候，点「摆摊」，选一个摊子，写上你做什么。摊子跟着你走，停在哪就在哪坐下。别人点你的摊就能点单。', 'plaza']] : []),
  ...(isOn('deco') ? [['放一场烟花', '编辑房间 → 摆件 → 加一件，有大烟花、喷泉、水晶球，也能用自己的 AI 做。点它，能改特效的颜色、高度和大小。', 'edit']] : []),
  ['让东西动起来', '编辑房间时点一件东西，选「让 AI 改这件」，写下它该怎么动，比如旋转木马慢慢转。', 'edit'],
  ['一间房铺几种地板', isOn('design') ? '编辑房间 → 硬装 → 地板，用手指拖出一块，换成木地板、瓷砖或地毯。' : '编辑房间，点「房间」，再点「地板」，用手指拖出一块，换成木地板、瓷砖或地毯。', 'edit'],
  ...(isOn('design') ? [['改墙、门和窗', '编辑房间 → 硬装，是一张平面图。点墙、门、窗、楼梯就能改，按住就能拖，点空的地方能加东西。', 'edit']] : []),
  ...(isOn('library') ? [['家具换个房间摆', '编辑房间，点一件东西，选「收进库」，保存。再到别的房间，编辑房间 → 我的库，点它就摆出来，写在里面的帖子跟着走。', 'edit']] : []),
  ...(isOn('stars') ? [['新东西会亮星星', '写了新帖子，或者加了能点开的东西，那里会亮一颗写着 new 的星星，亮 24 小时。朋友点开看过，TA 那边就灭了，你自己一直看得到。']] : []),
  ['搭一个阁楼', isOn('design') ? '编辑房间 → 硬装 → 阁楼，在平面图上拖出你要的形状，楼梯沿着边拖。家具能放上去，小人也走得上去。' : '编辑房间 → 房间 → 阁楼，在平面图上拖出你要的形状，楼梯沿着边拖。家具能放上去，小人也走得上去。', 'edit'],
  ['坐下和躺下', '点椅子、沙发或床，小人就过去坐下或躺下。'],
  ['加一个房间', '卧室、院子、店面都行。拍照、写几句话，或者自己搭。', 'scene'],
  ['把几个房间放在一起', '点房间名字旁边的 ⋯ ，选它在哪个场景，再在小地图上拖它的位置。放在哪儿就一直在哪儿。', 'privacy'],
  ['谁能看', '点房间名字旁边的 ⋯ ，选所有人、仅朋友或只有我。日历和柜子点开以后，也能单独选。', 'privacy'],
  ['拍立得', '点左下角的「拍立得」拍一张，可以挂在墙上、摆在桌上。', 'photo'],
  ['我的相册', '在朋友家拍的也在这里，只有你自己能看。', 'album'],
  ['分享和邀请朋友', '把现在这个场景的链接发给朋友，不用登录也能看。', 'share'],
  ...(isOn('plaza') ? [['在广场碰到大家', '点「串门」，第一个就是广场。走一走，说句话，在大树上挂张卡片，再摆上你自己的东西。', 'plaza'], ['办一个活动', '在广场点「放东西」，选「活动」，写上时间。把它的链接发给朋友，没有账号的也能注册进来。', 'plaza'], ['开一家店', '在广场点「开店」，做一个店面，再选店开在你的哪间房间。别人点店面就能走进来。', 'plaza'], ['以物换物', '广场右边的小摊。拿一件东西或一间房间出来，和别人换一份复制品。', 'plaza']] : []),
  ['消息', '谁来打过招呼、留了话、约了时间，都在这里。', 'inbox'],
  ['换个样子', isOn('person') ? '给自己的小人换发型和衣服。也能传照片或者写几句话，让 AI 照着做。' : '给自己的小人换发型和衣服。', 'dress'],
];
const AWAY = [
  ['约个时间', '打开主人的日历，挑一个 TA 有空的时间。', 'calendar'],
  ['送礼物', '点主人的小人，送一张拍立得，或者一件你做的东西。', 'gift'],
  ...(isOn('nohouse') ? [['送给还没搭家的朋友', '点「串门」，在 TA 的名字旁边点「送礼物」。TA 打开串门就能拆，收进自己的库里。', 'gift']] : []),
  ['拍立得', '点左下角的「拍立得」，和朋友合个影。', 'photo'],
  ['留便签', '写一张，贴在 TA 家的墙上。', 'note'],
  ['说句话', '你们同时在一个场景里，左下角就能聊天。', 'talk'],
  ['走一走', '点地面，你的小人就走过去。左下角可以换成第一视角。', 'eyes'],
  ['打招呼', '点主人的小人，TA 会收到你的招呼。'],
  ['看看房间里的东西', '点一件东西，看主人在里面写了什么，也可以评论。'],
  ...(isOn('likes') ? [['点个赞', '帖子、想法、评论、墙上的照片，点一下爱心就行。主人会收到消息。']] : []),
  ...(isOn('stars') ? [['哪些东西能点', T`点左下角的「${T(lookLabel())}」，能点开的东西会亮起来 10 秒。写着 new 的星星是这一天里新加的，点开看过就灭。`]] : []),
];

// can: { key: function } what is possible on this page · away: at a friend's house
export function showGuide({ can, away }) {
  const body = h('div', { class: 'dy-body gd' });
  let on = away ? 'away' : 'home';
  const tab = (id, text) => h('button', { type: 'button', class: 'su-chip' + (on === id ? ' on' : ''), 'aria-pressed': String(on === id), onclick: () => { on = id; paint(); } }, text);
  const paint = () => {
    const here = (on === 'away') === away; // the buttons only lead to what is on this page
    body.replaceChildren(h('div', { class: 'su-chips' }, tab('home', '在我家'), tab('away', '去朋友家')),
      ...(on === 'away' ? AWAY : HOME.filter(([name]) => isOn({ 搭一个阁楼: 'loft', 把几个房间放在一起: 'map' }[name]) || !['搭一个阁楼', '把几个房间放在一起'].includes(name))).map(([name, what, key]) => h('div', { class: 'gd-row' }, h('div', {}, h('b', {}, name), h('p', {}, what)),
        here && can[key] ? h('button', { type: 'button', class: 'pn-btn', 'aria-label': T`去看看：${T(name)}`, 'data-tap': '去看看', onclick: () => { box.remove(); can[key](); } }, '去看看') : null)));
    body.scrollTop = 0;
  };
  const box = modal(h('h3', {}, isOn('book') ? '指南' : '能做什么'), body);
  box.querySelector('.lg-card').classList.add('dy');
  paint();
}
