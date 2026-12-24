// 强化：前六张对应六个招式槽位，每台机体有自己的表现，选一次三台同时生效；其余是通用强化。
// text 依次是玄扇、流霞、白鸢看到的说明。
export const UPS = [
  { id: 'bolt', slot: 'bolt', key: '左键', name: ['叠羽', '五针', '全翼齐射'], text: ['飞羽每次射出三枚', '霞针每次射出五枚', '光弹每次两个炮口同时开火'] },
  { id: 'missile', slot: 'missile', key: '右键', name: ['满天羽', '十二棱镜', '万羽'], text: ['千羽至少放出 28 枚，爆炸更大', '浮游棱镜从 8 枚变成 12 枚', '每次至少齐射 26 发，爆炸更大'] },
  { id: 'wave', slot: 'wave', key: 'Q', name: ['五重焚风', '长虹', '五连断空'], text: ['蓄满放出五道火龙卷', '折光更粗，照射时间多一半', '蓄满连发五道光波'] },
  { id: 'cannon', slot: 'cannon', key: 'E', name: ['双生朱雀', '霞雨倾城', '贯星重膛'], text: ['蓄满时放出两只火鸟', '光雨范围更大，数量多一半', '光束粗六成，照射更久'] },
  { id: 'meteor', slot: 'meteor', key: 'G', name: ['回扇', '无底归墟', '三连陨星'], text: ['巨扇拍下后，再向前拍一次', '引力井更大更久，爆炸更强', '一次打出三发重爆弹'] },
  { id: 'ult', slot: 'ult', key: 'F', name: ['不熄', '不熄', '不熄'], text: Array(3).fill('大招能量立刻充满，之后积攒快六成') },
  { id: 'armor', name: Array(3).fill('厚甲'), text: Array(3).fill('装甲上限加 40，三台机体全部修满') },
  { id: 'over', name: Array(3).fill('过载'), text: Array(3).fill('所有武器伤害提高 25%') },
  { id: 'cool', name: Array(3).fill('急冷'), text: Array(3).fill('所有招式冷却缩短四成') },
  { id: 'echo', name: Array(3).fill('回响'), text: Array(3).fill('极限闪避成功时，所有招式冷却立刻减少 5 秒') },
  { id: 'reset', name: Array(3).fill('破势'), text: Array(3).fill('每次打出破甲，所有招式冷却清零') },
  { id: 'crit', name: Array(3).fill('鹰眼'), text: Array(3).fill('暴击率提高 20%，暴击伤害更高') },
  { id: 'hunt', name: Array(3).fill('处决'), text: Array(3).fill('敌人血量低于四成时，伤害提高 40%') },
  { id: 'feed', name: Array(3).fill('嗜战'), text: Array(3).fill('击破骨鳐修复的装甲翻倍，命中弱点也会修复') },
  { id: 'ghost', name: Array(3).fill('残影'), text: Array(3).fill('极限闪避更容易触发，增伤持续更久') },
];
