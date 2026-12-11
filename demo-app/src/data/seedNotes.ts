import type { DemoLocale, DemoNote } from '../types';

function daysAgo(days: number, hour = 9): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 12, 0, 0);
  // Seeds must never sit in the future: before the demo machine reaches `hour`,
  // a fixed clock time would make the note list read "in N hours".
  const now = Date.now();
  if (date.getTime() > now) date.setTime(now - (24 - hour) * 7 * 60_000);
  return date.toISOString();
}

function taskList(items: { text: string; done: boolean }[]): string {
  const rows = items
    .map(
      (item) =>
        `<li data-checked="${item.done ? 'true' : 'false'}"><label><input type="checkbox"${
          item.done ? ' checked' : ''
        }><span></span></label><div><p>${item.text}</p></div></li>`,
    )
    .join('');
  return `<ul data-type="taskList">${rows}</ul>`;
}

const zhNotes: DemoNote[] = [
  {
    id: 'work',
    parentId: null,
    title: 'Q4 工作总览',
    content:
      '<p>本季度聚焦桌面端稳定性、多端同步与官网转化体验优化。</p><ul><li>十月：完成编辑器性能与离线搜索优化</li><li>十一月：推进官网改版与在线沙盒上线</li><li>十二月：梳理年度版本复盘与路线图</li></ul>',
    tags: ['工作'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(120),
    updatedAt: daysAgo(3),
  },
  {
    id: 'work-website',
    parentId: 'work',
    title: '官网改版方案',
    content:
      '<p>官网改版围绕「即刻理解泽录」展开，突出本地优先、树形层级与可回滚 AI 助手。</p><p>所有核心界面截图与在线交互沙盒均保持一致的纸感视觉。</p>',
    tags: ['工作/项目/官网'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(40),
    updatedAt: daysAgo(1),
  },
  {
    id: 'meeting',
    parentId: 'work-website',
    title: '周五 · 需求评审',
    content:
      '<p>和设计、前端一起过了首屏方案，结论如下：</p><ul><li>首屏只保留一个主行动按钮</li><li>移动端把便签卡片改成单列</li><li>下周二前给出可点击原型</li></ul><p>待确认：文案里是否保留英文副标题。</p>',
    tags: ['工作/会议', '工作/项目/官网'],
    favorite: true,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(4, 10),
    updatedAt: daysAgo(0, 11),
  },
  {
    id: 'weekly',
    parentId: 'work',
    title: '本周待办',
    content: taskList([
      { text: '整理需求评审结论', done: true },
      { text: '给设计稿提意见', done: true },
      { text: '写周报', done: false },
      { text: '预订下周会议室', done: false },
      { text: '回复合作方邮件', done: false },
    ]),
    tags: ['工作/周报'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(6),
    updatedAt: daysAgo(0, 8),
  },
  {
    id: 'release-check',
    parentId: 'work',
    title: '发布前检查（已完成）',
    content: taskList([
      { text: '更新版本号', done: true },
      { text: '跑一遍回归测试', done: true },
      { text: '检查安装包签名', done: true },
    ]),
    tags: ['工作/发布'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(18),
    updatedAt: daysAgo(4, 17),
  },
  {
    id: 'reading',
    parentId: null,
    title: '近期阅读清单',
    content:
      '<p>下半年想慢读完的三本书，随时在子便签里记摘抄与随想。</p><ul><li>《卡片笔记写作法》</li><li>《设计的细节》</li><li>《悉达多》</li></ul>',
    tags: ['阅读'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(90),
    updatedAt: daysAgo(12),
  },
  {
    id: 'quote',
    parentId: 'reading',
    title: '摘抄 · 序章',
    content:
      '<blockquote><p>凡是过去，皆为序章。</p></blockquote><p>记于一个普通的周三晚上，提醒自己别被旧事拖住。</p>',
    tags: ['阅读/摘抄', '阅读/文学'],
    favorite: true,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(30),
    updatedAt: daysAgo(5),
  },
  {
    id: 'ideas',
    parentId: null,
    title: '产品灵感备忘',
    content:
      '<p>记录日常冒出来的小点子：先把想法写下来，成熟后再拆成子便签推进。</p><p>原则：克制、顺手、不打扰写作心流。</p>',
    tags: ['灵感'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(70),
    updatedAt: daysAgo(9),
  },
  {
    id: 'launch',
    parentId: 'ideas',
    title: '小工具发布清单',
    content: taskList([
      { text: '录制 40 秒演示视频', done: true },
      { text: '写一页更新说明', done: false },
      { text: '准备三张社媒配图', done: false },
    ]),
    tags: ['灵感/产品', '工作/发布'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(20),
    updatedAt: daysAgo(2, 16),
  },
  {
    id: 'life',
    parentId: null,
    title: '生活与日常',
    content:
      '<p>把周末安排、采购、健康和个人记录收纳在同一棵父子便签里，互不干扰。</p><p>私人记录设为私密便签后，未解锁前会自动隐藏正文。</p>',
    tags: ['生活'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(100),
    updatedAt: daysAgo(7),
  },
  {
    id: 'travel',
    parentId: 'life',
    title: '周末短途',
    content:
      '<p>周六早上出发，避开十点后的高速拥堵。</p><ul><li>民宿确认：周六 15:00 后入住</li><li>带折叠伞和薄外套</li><li>回程前加油</li></ul>',
    tags: ['生活/旅行'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(11),
    updatedAt: daysAgo(6),
  },
  {
    id: 'shopping',
    parentId: 'life',
    title: '采购清单',
    content: taskList([
      { text: '咖啡豆', done: false },
      { text: '厨房纸', done: true },
      { text: '给绿植换盆的土', done: false },
    ]),
    tags: ['生活/购物'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(8),
    updatedAt: daysAgo(0, 18),
  },
  {
    id: 'recipe',
    parentId: 'life',
    title: '番茄牛腩',
    content:
      '<p>牛腩冷水下锅焯水，番茄分两次放：一次炒出沙，一次收汁前补。</p><p>小火 90 分钟，最后十分钟再放盐。</p>',
    tags: ['生活/菜谱'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(50),
    updatedAt: daysAgo(20),
  },
  {
    id: 'health',
    parentId: 'life',
    title: '体检预约',
    content:
      '<p>下周三上午空腹体检，前一晚十点后不再进食。</p><p>带上身份证和去年的报告，方便医生对比。</p>',
    tags: ['生活/健康'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(14),
    updatedAt: daysAgo(3, 15),
  },
  {
    id: 'private-diary',
    parentId: 'life',
    title: '周日 · 只给自己看',
    content:
      '<p>今天把房间彻底收拾了一遍，丢掉三袋不再需要的东西。晚上煮了面，看完半本小说。</p><p>一些不想被搜索到的碎念，就留在这里。</p>',
    tags: ['生活/日记'],
    favorite: false,
    isPrivate: true,
    status: 'active',
    createdAt: daysAgo(3),
    updatedAt: daysAgo(1, 21),
  },
  {
    id: 'private-gift',
    parentId: 'life',
    title: '生日礼物备忘',
    content:
      '<p>不要提前说漏嘴：想要一副降噪耳机，颜色偏浅。</p><p>预算控制在 800 元以内，提前一周下单。</p>',
    tags: ['生活/礼物'],
    favorite: false,
    isPrivate: true,
    status: 'active',
    createdAt: daysAgo(10),
    updatedAt: daysAgo(2, 20),
  },
  {
    id: 'old-archive',
    parentId: 'work',
    title: '旧版排期（已归档）',
    content:
      '<p>上一轮迭代的排期草案，已经不再使用。保留作对照。</p>',
    tags: ['工作/归档'],
    favorite: false,
    isPrivate: false,
    status: 'archived',
    createdAt: daysAgo(60),
    updatedAt: daysAgo(25),
  },
];

const enNotes: DemoNote[] = [
  {
    id: 'work',
    parentId: null,
    title: 'Q4 Work Overview',
    content:
      '<p>This quarter focuses on desktop stability, multi-device sync, and the website refresh.</p><ul><li>October: editor performance and offline search polish</li><li>November: website refresh and interactive browser sandbox</li><li>December: annual release retrospective and roadmap</li></ul>',
    tags: ['Work'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(120),
    updatedAt: daysAgo(3),
  },
  {
    id: 'work-website',
    parentId: 'work',
    title: 'Website Refresh Plan',
    content:
      '<p>The refresh centers on showing Zeru at a glance: local-first storage, nested notes, and a reversible AI assistant.</p><p>Keep the live browser demo visually consistent with the desktop workspace.</p>',
    tags: ['Work/Projects/Website'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(40),
    updatedAt: daysAgo(1),
  },
  {
    id: 'meeting',
    parentId: 'work-website',
    title: 'Friday · Design review',
    content:
      '<p>Design and engineering walked through the hero section. Decisions:</p><ul><li>Keep a single primary action above the fold</li><li>Stack note cards in one column on mobile</li><li>Clickable prototype due next Tuesday</li></ul><p>Open question: keep the English subtitle in the final copy?</p>',
    tags: ['Work/Meetings', 'Work/Projects/Website'],
    favorite: true,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(4, 10),
    updatedAt: daysAgo(0, 11),
  },
  {
    id: 'weekly',
    parentId: 'work',
    title: 'This week',
    content: taskList([
      { text: 'Summarize the review', done: true },
      { text: 'Comment on the design', done: true },
      { text: 'Write weekly report', done: false },
      { text: 'Book next week’s room', done: false },
      { text: 'Reply to the partner email', done: false },
    ]),
    tags: ['Work/Weekly'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(6),
    updatedAt: daysAgo(0, 8),
  },
  {
    id: 'release-check',
    parentId: 'work',
    title: 'Pre-release checklist (done)',
    content: taskList([
      { text: 'Bump the version', done: true },
      { text: 'Run the regression pass', done: true },
      { text: 'Verify installer signatures', done: true },
    ]),
    tags: ['Work/Release'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(18),
    updatedAt: daysAgo(4, 17),
  },
  {
    id: 'reading',
    parentId: null,
    title: 'Reading List',
    content:
      '<p>Three books to read slowly over the second half of the year, with quotes and reflections kept as child notes.</p><ul><li>How to Take Smart Notes</li><li>The Design of Everyday Things</li><li>Siddhartha</li></ul>',
    tags: ['Reading'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(90),
    updatedAt: daysAgo(12),
  },
  {
    id: 'quote',
    parentId: 'reading',
    title: 'Quote · Prologue',
    content:
      '<blockquote><p>What’s past is prologue.</p></blockquote><p>Saved on an ordinary Wednesday night, as a reminder not to drag old things along.</p>',
    tags: ['Reading/Quotes', 'Reading/Literature'],
    favorite: true,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(30),
    updatedAt: daysAgo(5),
  },
  {
    id: 'ideas',
    parentId: null,
    title: 'Product Ideas',
    content:
      '<p>Capture rough sparks first, then branch mature ideas into child notes whenever they are ready to ship.</p><p>Principle: calm, tactile, and never interruptive.</p>',
    tags: ['Ideas'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(70),
    updatedAt: daysAgo(9),
  },
  {
    id: 'launch',
    parentId: 'ideas',
    title: 'Tiny tool launch',
    content: taskList([
      { text: 'Record a 40-second demo', done: true },
      { text: 'Write a one-page changelog', done: false },
      { text: 'Prepare three social images', done: false },
    ]),
    tags: ['Ideas/Product', 'Work/Launch'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(20),
    updatedAt: daysAgo(2, 16),
  },
  {
    id: 'life',
    parentId: null,
    title: 'Life & Routines',
    content:
      '<p>Weekend plans, errands, health checks, and private thoughts all live inside one parent-child note tree.</p><p>Mark personal notes as private to keep their contents hidden until unlocked.</p>',
    tags: ['Life'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(100),
    updatedAt: daysAgo(7),
  },
  {
    id: 'travel',
    parentId: 'life',
    title: 'Weekend trip',
    content:
      '<p>Leave Saturday morning to avoid the post-ten highway traffic.</p><ul><li>Check-in after 15:00</li><li>Pack a folding umbrella and a light jacket</li><li>Fill up before driving back</li></ul>',
    tags: ['Life/Travel'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(11),
    updatedAt: daysAgo(6),
  },
  {
    id: 'shopping',
    parentId: 'life',
    title: 'Groceries',
    content: taskList([
      { text: 'Coffee beans', done: false },
      { text: 'Kitchen paper', done: true },
      { text: 'Soil for repotting', done: false },
    ]),
    tags: ['Life/Shopping'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(8),
    updatedAt: daysAgo(0, 18),
  },
  {
    id: 'recipe',
    parentId: 'life',
    title: 'Tomato beef stew',
    content:
      '<p>Blanch the beef in cold water first. Add tomatoes twice: once to cook down, once before reducing.</p><p>Simmer for 90 minutes; salt only in the last ten.</p>',
    tags: ['Life/Recipes'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(50),
    updatedAt: daysAgo(20),
  },
  {
    id: 'health',
    parentId: 'life',
    title: 'Health check',
    content:
      '<p>Wednesday morning, fasting. No food after 10 pm the night before.</p><p>Bring ID and last year’s report for comparison.</p>',
    tags: ['Life/Health'],
    favorite: false,
    isPrivate: false,
    status: 'active',
    createdAt: daysAgo(14),
    updatedAt: daysAgo(3, 15),
  },
  {
    id: 'private-diary',
    parentId: 'life',
    title: 'Sunday · just for me',
    content:
      '<p>Tidied the whole room today and filled three bags with things I no longer need. Cooked noodles and finished half a novel.</p><p>Small thoughts that should never show up in search live here.</p>',
    tags: ['Life/Diary'],
    favorite: false,
    isPrivate: true,
    status: 'active',
    createdAt: daysAgo(3),
    updatedAt: daysAgo(1, 21),
  },
  {
    id: 'private-gift',
    parentId: 'life',
    title: 'Birthday gift memo',
    content:
      '<p>Don’t spoil the surprise: noise-cancelling headphones, light colour.</p><p>Keep it under 120, order a week ahead.</p>',
    tags: ['Life/Gifts'],
    favorite: false,
    isPrivate: true,
    status: 'active',
    createdAt: daysAgo(10),
    updatedAt: daysAgo(2, 20),
  },
  {
    id: 'old-archive',
    parentId: 'work',
    title: 'Old schedule (archived)',
    content: '<p>Draft schedule from the previous iteration. Kept only for reference.</p>',
    tags: ['Work/Archive'],
    favorite: false,
    isPrivate: false,
    status: 'archived',
    createdAt: daysAgo(60),
    updatedAt: daysAgo(25),
  },
];

export function getSeedNotes(locale: DemoLocale): DemoNote[] {
  const source = locale === 'en' ? enNotes : zhNotes;
  return source.map((note) => ({ ...note, tags: [...note.tags] }));
}
