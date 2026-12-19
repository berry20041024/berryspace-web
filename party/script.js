'use strict';
/* 星誓冒險團 — 中世紀奇幻 2D 回合制 RPG（單人 MVP v0.1.0）
   多人預留：戰鬥結算為純函數 resolveTurn(state, action, rng)，
   之後 PeerJS 房主權威可直接搬用同一套結算。 */
const VERSION = '0.1.0';

/* ===== 美術資產設定表（之後換使用者圖片只改這裡） =====
   填入圖片路徑即改用圖片，留空用內建原創 SVG。 */
const ASSETS = {
  backgrounds: { title:'', town:'', dungeon:'', battle:'', tavern:'' },
  characters: { roland:'', kaine:'', lia:'', noah:'', meira:'', shera:'', shia:'', noelle:'' },
  monsters: { goblin:'', goblinElite:'', skeleton:'', skeletonElite:'', bat:'', batElite:'', hellhound:'', hellhoundElite:'', boss:'' }
};

/* ===== 角色資料 ===== */
const CLASSES = {
  warrior:{ name:'戰士', hp:150, mp:40, atk:15, def:12, growth:{hp:16,mp:3,atk:2.2,def:1.6} },
  archer:{ name:'弓箭手', hp:105, mp:60, atk:19, def:8, growth:{hp:11,mp:4,atk:2.6,def:1.1} },
  mage:{ name:'法師', hp:90, mp:100, atk:22, def:5, growth:{hp:9,mp:8,atk:3.0,def:0.8} },
  saint:{ name:'聖女', hp:115, mp:85, atk:15, def:8, growth:{hp:12,mp:7,atk:1.8,def:1.2} }
};
/* 技能：type damage/heal/shield/buff/debuff/dot/taunt/counter
   target: enemy/allEnemies/self/ally/allAllies（單人版 ally=self） */
const CHARACTERS = [
 { id:'roland', name:'羅蘭', cls:'warrior', price:0, role:'防禦・守護',
   look:{hair:'#d9b45c',hairStyle:'short',skin:'#f2c9a0',outfit:'#3d5a99',accent:'#c9a45c',weapon:'sword'},
   personality:'沉穩可靠，永遠站在隊伍最前面。',
   story:'邊境騎士團的年輕隊長，為了守護故鄉小鎮而踏入地下城。盾上的星紋是他與亡父的約定。',
   skills:[
     {id:'roland1',name:'聖劍斬',mp:10,cd:2,target:'enemy',type:'damage',mult:1.5,desc:'單體物理傷害 150%'},
     {id:'roland2',name:'騎士守護',mp:12,cd:3,target:'self',type:'shield',mult:1.6,desc:'獲得相當於攻擊力 160% 的護盾'},
     {id:'roland3',name:'王者威壓',mp:15,cd:4,target:'self',type:'taunt',mult:0,defUp:0.4,turns:2,desc:'嘲諷敵人並提升防禦 40%，持續 2 回合'}]},
 { id:'kaine', name:'凱恩', cls:'warrior', price:500, role:'反擊・爆發',
   look:{hair:'#3a3a44',hairStyle:'spiky',skin:'#e0aa7e',outfit:'#6e2f2f',accent:'#d97b4f',weapon:'axe'},
   personality:'好戰直爽，越是受傷越是興奮。',
   story:'曾是競技場的常勝冠軍，厭倦了表演賽後來到邊境尋找真正的戰鬥。',
   skills:[
     {id:'kaine1',name:'裂地重斬',mp:12,cd:2,target:'enemy',type:'damage',mult:1.9,desc:'高倍率單體傷害 190%'},
     {id:'kaine2',name:'鋼鐵意志',mp:12,cd:3,target:'self',type:'buff',defUp:0.5,turns:2,desc:'防禦提升 50%，持續 2 回合'},
     {id:'kaine3',name:'戰意反擊',mp:18,cd:4,target:'self',type:'counter',mult:1.2,turns:2,desc:'2 回合內受擊時以 120% 攻擊力反擊'}]},
 { id:'lia', name:'莉亞', cls:'archer', price:0, role:'暴擊・連射',
   look:{hair:'#7a4a2b',hairStyle:'ponytail',skin:'#f2c9a0',outfit:'#3f6b3a',accent:'#d9c25c',weapon:'bow'},
   personality:'活潑好動，眼睛比鷹還利。',
   story:'森林獵戶的女兒，能在百步外射中落葉。聽說地下城有稀有獸皮便跑來了。',
   skills:[
     {id:'lia1',name:'穿心箭',mp:10,cd:2,target:'enemy',type:'damage',mult:1.4,critBonus:0.35,desc:'單體傷害 140%，暴擊率 +35%'},
     {id:'lia2',name:'三連射',mp:16,cd:3,target:'enemy',type:'damage',mult:0.75,hits:3,desc:'連續射擊 3 次，每次 75%'},
     {id:'lia3',name:'鷹眼',mp:14,cd:4,target:'self',type:'buff',atkUp:0.35,turns:3,desc:'攻擊提升 35%，持續 3 回合'}]},
 { id:'noah', name:'諾亞', cls:'archer', price:800, role:'毒傷・標記',
   look:{hair:'#2e4a5e',hairStyle:'hood',skin:'#e8b98d',outfit:'#2c3e50',accent:'#5cc9a7',weapon:'crossbow'},
   personality:'寡言冷靜，箭上從不浪費毒藥。',
   story:'前斥候部隊的狙擊手，退役後以狩獵魔物維生，箭袋裡全是自製毒箭。',
   skills:[
     {id:'noah1',name:'毒牙箭',mp:12,cd:2,target:'enemy',type:'damage',mult:1.1,dot:{kind:'poison',mult:0.45,turns:3},desc:'傷害 110%，附加中毒 3 回合'},
     {id:'noah2',name:'獵人標記',mp:10,cd:3,target:'enemy',type:'debuff',defDown:0.35,turns:3,desc:'降低目標防禦 35%，持續 3 回合'},
     {id:'noah3',name:'箭雨',mp:20,cd:4,target:'allEnemies',type:'damage',mult:1.0,desc:'對全體敵人造成 100% 傷害'}]},
 { id:'meira', name:'梅拉', cls:'mage', price:0, role:'火焰・群攻',
   look:{hair:'#c0392b',hairStyle:'long',skin:'#f6d3b3',outfit:'#7b2d5e',accent:'#ffb347',weapon:'staff'},
   personality:'熱情奔放，口頭禪是「燒起來吧！」',
   story:'魔法學院的問題學生，畢業研究是「如何讓火球更華麗」，被教授趕來實地考察。',
   skills:[
     {id:'meira1',name:'火球術',mp:14,cd:2,target:'enemy',type:'damage',mult:1.7,dot:{kind:'burn',mult:0.3,turns:2},desc:'火焰傷害 170%，附加燃燒 2 回合'},
     {id:'meira2',name:'烈焰風暴',mp:24,cd:3,target:'allEnemies',type:'damage',mult:1.15,desc:'全體火焰傷害 115%'},
     {id:'meira3',name:'魔力湧泉',mp:0,cd:4,target:'self',type:'buff',mpRestore:0.45,desc:'立即回復 45% 最大 MP'}]},
 { id:'shera', name:'雪拉', cls:'mage', price:1200, role:'冰霜・控制',
   look:{hair:'#bfe3f2',hairStyle:'long',skin:'#fbe8d8',outfit:'#33526e',accent:'#a8d8ff',weapon:'staff'},
   personality:'冷靜優雅，說話像冬天的湖面。',
   story:'北方雪國的宮廷法師，為追查地下城深處的寒氣源頭而南下。',
   skills:[
     {id:'shera1',name:'冰槍術',mp:14,cd:2,target:'enemy',type:'damage',mult:1.5,desc:'冰霜單體傷害 150%'},
     {id:'shera2',name:'凍結新星',mp:22,cd:4,target:'allEnemies',type:'damage',mult:0.9,stunChance:0.45,desc:'全體傷害 90%，45% 機率凍結 1 回合'},
     {id:'shera3',name:'寒冰屏障',mp:16,cd:3,target:'self',type:'shield',mult:1.8,desc:'獲得攻擊力 180% 的冰盾'}]},
 { id:'shia', name:'希雅', cls:'saint', price:0, role:'治療・淨化',
   look:{hair:'#f2e3a1',hairStyle:'long',skin:'#f6d3b3',outfit:'#e8e2d0',accent:'#c9a45c',weapon:'mace'},
   personality:'溫柔堅定，見不得任何人受苦。',
   story:'小鎮教會的見習聖女，聽見地下城傳出的求救聲後，提著權杖就出發了。',
   skills:[
     {id:'shia1',name:'聖光擊',mp:10,cd:2,target:'enemy',type:'damage',mult:1.3,desc:'神聖單體傷害 130%'},
     {id:'shia2',name:'治癒之光',mp:18,cd:2,target:'self',type:'heal',mult:2.2,desc:'回復攻擊力 220% 的 HP'},
     {id:'shia3',name:'神聖庇佑',mp:20,cd:4,target:'self',type:'buff',defUp:0.3,atkUp:0.2,turns:3,desc:'攻擊 +20%、防禦 +30%，持續 3 回合'}]},
 { id:'noelle', name:'諾艾爾', cls:'saint', price:2000, role:'護盾・增益',
   look:{hair:'#e8e8f2',hairStyle:'twin',skin:'#fbe8d8',outfit:'#4a4a7a',accent:'#ffd98a',weapon:'bell'},
   personality:'天真爛漫，歌聲能讓傷口癒合。',
   story:'傳說中「星詠聖女」的後裔，她的歌聲在戰場上比千軍萬馬更振奮人心。',
   skills:[
     {id:'noelle1',name:'星輝頌',mp:12,cd:2,target:'enemy',type:'damage',mult:1.35,desc:'星光單體傷害 135%'},
     {id:'noelle2',name:'守護之歌',mp:20,cd:3,target:'self',type:'shield',mult:2.2,desc:'獲得攻擊力 220% 的護盾'},
     {id:'noelle3',name:'勝利進行曲',mp:24,cd:4,target:'self',type:'buff',atkUp:0.45,turns:3,healMult:1.0,desc:'攻擊 +45% 持續 3 回合，並回復 HP'}]}
];
const CHAR_BY_ID = Object.fromEntries(CHARACTERS.map(c=>[c.id,c]));

/* ===== 怪物與地下城 ===== */
const MONSTERS = {
 goblin:{name:'哥布林',hp:55,mp:0,atk:11,def:3,exp:22,gold:[28,45],kind:'goblin',moves:['normal','normal','heavy']},
 goblinElite:{name:'哥布林酋長',hp:120,mp:0,atk:15,def:5,exp:55,gold:[70,110],kind:'goblinElite',elite:true,moves:['normal','heavy','poison']},
 skeleton:{name:'骷髏兵',hp:100,mp:0,atk:19,def:7,exp:44,gold:[40,65],kind:'skeleton',moves:['normal','normal','heavy']},
 skeletonElite:{name:'骷髏騎士',hp:230,mp:0,atk:26,def:11,exp:100,gold:[100,150],kind:'skeletonElite',elite:true,moves:['normal','heavy','defend']},
 bat:{name:'黑暗蝙蝠',hp:88,mp:0,atk:23,def:5,exp:58,gold:[52,82],kind:'bat',moves:['normal','drain','normal']},
 batElite:{name:'吸血蝠王',hp:260,mp:0,atk:31,def:9,exp:135,gold:[135,200],kind:'batElite',elite:true,moves:['normal','drain','heavy']},
 hellhound:{name:'地獄犬',hp:165,mp:0,atk:31,def:10,exp:82,gold:[72,112],kind:'hellhound',moves:['normal','burn','heavy']},
 hellhoundElite:{name:'三頭地獄犬',hp:370,mp:0,atk:39,def:14,exp:190,gold:[180,260],kind:'hellhoundElite',elite:true,moves:['normal','burn','aoe']},
 boss:{name:'深淵魔將・巴洛克',hp:600,mp:0,atk:37,def:14,exp:380,gold:[420,600],kind:'boss',boss:true,moves:['normal','heavy','aoe','poison','defend']}
};
const FLOORS = [
 {id:1,name:'B1 哥布林巢穴',recLv:1,pool:['goblin'],elite:'goblinElite',count:[1,2],dropRate:0.35,desc:'潮濕的洞窟，哥布林的笑聲此起彼落。'},
 {id:2,name:'B2 亡者迴廊',recLv:3,pool:['skeleton','goblin'],elite:'skeletonElite',count:[1,2],dropRate:0.38,desc:'白骨鋪成的長廊，腳步聲會自己回響。'},
 {id:3,name:'B3 蝙蝠洞窟',recLv:5,pool:['bat','skeleton'],elite:'batElite',count:[2,2],dropRate:0.42,desc:'頭頂全是倒吊的黑影，別抬頭。'},
 {id:4,name:'B4 熔火深淵',recLv:9,pool:['hellhound','bat'],elite:'hellhoundElite',count:[2,2],dropRate:0.46,desc:'空氣燙得像爐子，地獄犬在火光中徘徊。'},
 {id:5,name:'B5 魔將王座',recLv:11,pool:['boss'],elite:null,count:[1,1],dropRate:1.0,desc:'深淵魔將巴洛克的王座廳，決戰之地。'}
];
const SLOTS = ['武器','頭盔','胸甲','手套','鞋子','飾品'];
const RARITIES = [
 {name:'普通',weight:55,mult:1.0},{name:'精良',weight:27,mult:1.45},
 {name:'稀有',weight:12,mult:2.0},{name:'史詩',weight:4.5,mult:2.8},{name:'傳說',weight:1.5,mult:3.9}];
const EQUIP_NAMES = {
 '武器':['鐵劍','騎士長劍','獵弓','橡木法杖','聖銀權杖','戰斧'],
 '頭盔':['皮帽','鐵盔','羽飾頭環','法師尖帽','聖女頭紗'],
 '胸甲':['皮甲','鎖子甲','板甲','法袍','祭司長袍'],
 '手套':['皮手套','鐵護手','絲質手套','符文手套'],
 '鞋子':['旅行靴','鐵靴','疾風之靴','軟底鞋'],
 '飾品':['銅戒指','銀項鍊','星紋徽章','魔力水晶','幸運四葉草']};
const MATERIALS = ['哥布林耳朵','碎骨片','蝠翼膜','地獄犬獠牙','魔將之角','鐵礦石','魔力碎片'];

/* ===== 任務（給金幣/經驗/裝備，不綁角色） ===== */
const QUESTS = [
 {id:'q_main1',type:'主線',name:'初入地下城',desc:'通關 B1 哥布林巢穴',cond:{stat:'floorCleared',floor:1},reward:{gold:120,exp:40}},
 {id:'q_main2',type:'主線',name:'亡者迴廊的鐘聲',desc:'通關 B2 亡者迴廊',cond:{stat:'floorCleared',floor:2},reward:{gold:200,exp:80}},
 {id:'q_main3',type:'主線',name:'洞窟深處的翅膀',desc:'通關 B3 蝙蝠洞窟',cond:{stat:'floorCleared',floor:3},reward:{gold:320,exp:130}},
 {id:'q_main4',type:'主線',name:'穿越熔火',desc:'通關 B4 熔火深淵',cond:{stat:'floorCleared',floor:4},reward:{gold:500,exp:200}},
 {id:'q_main5',type:'主線',name:'討伐深淵魔將',desc:'擊敗 B5 首領巴洛克',cond:{stat:'bossKills',n:1},reward:{gold:1000,exp:400,equipRarity:'史詩'}},
 {id:'q_sub1',type:'支線',name:'哥布林清道夫',desc:'累計擊敗 10 隻怪物',cond:{stat:'kills',n:10},reward:{gold:150,exp:50}},
 {id:'q_sub2',type:'支線',name:'百戰冒險者',desc:'累計擊敗 50 隻怪物',cond:{stat:'kills',n:50},reward:{gold:600,exp:180,equipRarity:'稀有'}},
 {id:'q_sub3',type:'支線',name:'小有積蓄',desc:'累計獲得 1000 金幣',cond:{stat:'goldEarned',n:1000},reward:{gold:200,exp:60}},
 {id:'q_dun1',type:'地下城',name:'精英獵手',desc:'擊敗 3 隻精英怪物',cond:{stat:'eliteKills',n:3},reward:{gold:350,exp:120,equipRarity:'稀有'}},
 {id:'q_dun2',type:'地下城',name:'常勝將軍',desc:'累計獲勝 15 場戰鬥',cond:{stat:'wins',n:15},reward:{gold:450,exp:150}}
];

/* ===== 純邏輯（可模擬 / 之後 PeerJS 房主結算共用） ===== */
function mulberry(seed){let a=seed>>>0;return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function expNeed(level){return Math.round(30*Math.pow(level,1.2))}
function charStats(charId, level, equipBonus){
const c=CHAR_BY_ID[charId], base=CLASSES[c.cls], g=base.growth, b=equipBonus||{};
return {
maxHp:Math.round(base.hp+g.hp*(level-1))+(b.hp||0),
maxMp:Math.round(base.mp+g.mp*(level-1))+(b.mp||0),
atk:Math.round(base.atk+g.atk*(level-1))+(b.atk||0),
def:Math.round(base.def+g.def*(level-1))+(b.def||0)
};
}
function equipBonusOf(save, charId){
const eq=(save.equipped&&save.equipped[charId])||{}; const sum={hp:0,mp:0,atk:0,def:0};
for(const slot of SLOTS){const item=save.inventory.find(i=>i.uid===eq[slot]); if(item) for(const k in sum) sum[k]+=item.stats[k]||0;}
return sum;
}
function rollRarity(rng, floorId, isBoss){
let weights=RARITIES.map(r=>r.weight);
if(floorId>=3){weights[0]-=12;weights[2]+=6;weights[3]+=4;weights[4]+=2;}
if(isBoss){weights=[0,10,35,35,20];}
let total=weights.reduce((a,b)=>a+b,0), roll=rng()*total;
for(let i=0;i<RARITIES.length;i++){roll-=weights[i]; if(roll<=0) return RARITIES[i];}
return RARITIES[0];
}
let uidCounter=1;
function makeEquipment(rng, floorId, forceRarity){
const slot=SLOTS[Math.floor(rng()*SLOTS.length)];
const rarity=forceRarity?RARITIES.find(r=>r.name===forceRarity):rollRarity(rng,floorId,false);
const names=EQUIP_NAMES[slot];
const base=2+floorId*1.6, m=rarity.mult;
const stats={hp:0,mp:0,atk:0,def:0};
if(slot==='武器') stats.atk=Math.round(base*1.6*m);
else if(slot==='胸甲'){stats.def=Math.round(base*1.1*m);stats.hp=Math.round(base*4*m);}
else if(slot==='頭盔'){stats.def=Math.round(base*0.7*m);stats.hp=Math.round(base*2.5*m);}
else if(slot==='手套'){stats.atk=Math.round(base*0.6*m);stats.def=Math.round(base*0.4*m);}
else if(slot==='鞋子'){stats.def=Math.round(base*0.5*m);stats.hp=Math.round(base*2*m);}
else {stats.atk=Math.round(base*0.5*m);stats.mp=Math.round(base*2.2*m);}
const prefix={'普通':'','精良':'精良的','稀有':'稀有的','史詩':'史詩的','傳說':'傳說的'}[rarity.name];
return {uid:'eq'+(uidCounter++)+'_'+Math.floor(rng()*1e9),slot,rarity:rarity.name,
name:prefix+names[Math.floor(rng()*names.length)],stats,
sellPrice:Math.round(15*m*(1+floorId*0.5))};
}
function makeEnemy(monsterId, rng){
const m=MONSTERS[monsterId];
const unit={uid:'en'+Math.floor(rng()*1e9),monsterId,name:m.name,kind:m.kind,
maxHp:m.hp,hp:m.hp,atk:m.atk,def:m.def,elite:!!m.elite,boss:!!m.boss,
exp:m.exp,goldMin:m.gold[0],goldMax:m.gold[1],moves:m.moves,
shield:0,buffs:[],dots:[],stunned:false,intent:null};
unit.intent=chooseIntent(unit,rng);
return unit;
}
const MOVE_INFO={
normal:{label:'普通攻擊',mult:1.0},heavy:{label:'強力攻擊！',mult:1.6},
aoe:{label:'範圍攻擊！',mult:1.25},poison:{label:'毒液噴吐',mult:0.8,dot:{kind:'poison',mult:0.35,turns:3}},
burn:{label:'火焰吐息',mult:1.1,dot:{kind:'burn',mult:0.3,turns:2}},
drain:{label:'吸血',mult:1.0,drain:0.6},defend:{label:'防禦姿態',mult:0,defUp:0.6,turns:1}};
function chooseIntent(enemy,rng){
const move=enemy.moves[Math.floor(rng()*enemy.moves.length)];
return {move,label:MOVE_INFO[move].label};
}
function effAtk(u){let a=u.atk;for(const b of u.buffs)if(b.atkUp)a*=1+b.atkUp;return a;}
function effDef(u){let d=u.def;for(const b of u.buffs){if(b.defUp)d*=1+b.defUp;if(b.defDown)d*=1-b.defDown;}return Math.max(0,d);}
function calcDamage(atk,def,mult,rng,critBonus){
const crit=rng()<0.1+(critBonus||0);
let dmg=atk*mult*(100/(100+def*4));
dmg*=0.9+rng()*0.2;
if(crit)dmg*=1.6;
return {dmg:Math.max(1,Math.round(dmg)),crit};
}
function dealDamage(state,target,amount,events,sourceName){
let left=amount;
if(target.shield>0){const absorbed=Math.min(target.shield,left);target.shield-=absorbed;left-=absorbed;
if(absorbed>0)events.push({type:'shieldAbsorb',target:target.uid,amount:absorbed});}
target.hp=Math.max(0,target.hp-left);
events.push({type:'damage',target:target.uid,amount:left,source:sourceName});
if(target.hp<=0)events.push({type:'death',target:target.uid,name:target.name});
return left;
}
/* 建立戰鬥狀態：player 為出戰角色單位 */
function createBattle(save,charId,floorId,rng){
const owned=save.owned[charId];
const stats=charStats(charId,owned.level,equipBonusOf(save,charId));
const c=CHAR_BY_ID[charId];
const player={uid:'player',charId,name:c.name,cls:c.cls,level:owned.level,
maxHp:stats.maxHp,hp:stats.maxHp,maxMp:stats.maxMp,mp:stats.maxMp,
atk:stats.atk,def:stats.def,shield:0,buffs:[],dots:[],stunned:false,
cooldowns:{},counter:null,taunt:false};
const floor=FLOORS[floorId-1];
let enemies=[];
if(floorId===5){enemies=[makeEnemy('boss',rng)];}
else{
const count=floor.count[0]+Math.floor(rng()*(floor.count[1]-floor.count[0]+1));
const eliteChance=0.18;
for(let i=0;i<count;i++){
if(i===0&&rng()<eliteChance&&floor.elite)enemies.push(makeEnemy(floor.elite,rng));
else enemies.push(makeEnemy(floor.pool[Math.floor(rng()*floor.pool.length)],rng));
}
}
return {floorId,turn:1,player,enemies,log:[`進入 ${floor.name}！`],over:false,won:false};
}
/* 結算一回合：action={kind:'attack'|'skill',skillId?,targetUid?} 回傳事件陣列 */
function resolveTurn(state,action,rng){
const events=[];const p=state.player;
if(state.over)return events;
/* 回合開始：持續傷害 */
for(const u of [p,...state.enemies]){
if(u.hp<=0)continue;
for(const d of u.dots){
const dmg=Math.max(1,Math.round(d.power));
dealDamage(state,u,dmg,events,d.kind==='poison'?'中毒':'燃燒');
state.log.push(`${u.name} 受到${d.kind==='poison'?'中毒':'燃燒'}傷害 ${dmg}。`);
d.turns--;
}
u.dots=u.dots.filter(d=>d.turns>0);
}
if(p.hp<=0){state.over=true;state.won=false;return events;}
/* 玩家行動 */
if(p.stunned){state.log.push(`${p.name} 被凍結，無法行動！`);p.stunned=false;}
else{
const c=CHAR_BY_ID[p.charId];
let skill=null;
if(action.kind==='skill'){
skill=c.skills.find(s=>s.id===action.skillId);
if(!skill||p.mp<skill.mp||(p.cooldowns[skill.id]||0)>0)skill=null;
}
if(action.kind==='skill'&&skill){
p.mp-=skill.mp;
p.cooldowns[skill.id]=skill.cd+1; /* CD2：隔兩回合，第三回合恢復 */
state.log.push(`${p.name} 使用！`);
applySkill(state,p,skill,action.targetUid,rng,events);
}else{
const target=state.enemies.find(e=>e.uid===action.targetUid&&e.hp>0)||state.enemies.find(e=>e.hp>0);
if(target){
const r=calcDamage(effAtk(p),effDef(target),1.0,rng,0);
dealDamage(state,target,r.dmg,events,p.name);
state.log.push(`${p.name} 普通攻擊 ${target.name}，造成 ${r.dmg} 傷害${r.crit?'（暴擊！）':''}。`);
}
}
}
if(state.enemies.every(e=>e.hp<=0)){state.over=true;state.won=true;state.log.push('勝利！');return events;}
/* 怪物行動（依預告意圖） */
for(const e of state.enemies){
if(e.hp<=0)continue;
if(e.stunned){state.log.push(`${e.name} 被凍結，無法行動！`);e.stunned=false;e.intent=chooseIntent(e,rng);continue;}
const info=MOVE_INFO[e.intent.move];
if(e.intent.move==='defend'){
e.buffs.push({defUp:info.defUp,turns:info.turns+1});
state.log.push(`${e.name} 擺出防禦姿態。`);
}else{
const r=calcDamage(effAtk(e),effDef(p),info.mult,rng,0);
const dealt=dealDamage(state,p,r.dmg,events,e.name);
state.log.push(`${e.name}造成 ${dealt} 傷害${r.crit?'（暴擊！）':''}。`);
if(info.dot&&p.hp>0){p.dots.push({kind:info.dot.kind,power:effAtk(e)*info.dot.mult,turns:info.dot.turns});
state.log.push(`${p.name} 陷入${info.dot.kind==='poison'?'中毒':'燃燒'}狀態！`);}
if(info.drain&&dealt>0){const heal=Math.round(dealt*info.drain);e.hp=Math.min(e.maxHp,e.hp+heal);
state.log.push(`${e.name} 吸取生命回復 ${heal}。`);}
if(p.counter&&p.counter.turns>0&&e.hp>0&&p.hp>0){
const cr=calcDamage(effAtk(p),effDef(e),p.counter.mult,rng,0);
dealDamage(state,e,cr.dmg,events,p.name);
state.log.push(`${p.name} 反擊 ${e.name}，造成 ${cr.dmg} 傷害！`);
}
}
e.intent=chooseIntent(e,rng);
if(p.hp<=0)break;
}
if(p.hp<=0){state.over=true;state.won=false;state.log.push('戰敗……');return events;}
if(state.enemies.every(e=>e.hp<=0)){state.over=true;state.won=true;state.log.push('勝利！');return events;}
/* 回合結束：冷卻/狀態遞減、MP 回復 */
state.turn++;
for(const id in p.cooldowns)if(p.cooldowns[id]>0)p.cooldowns[id]--;
for(const u of [p,...state.enemies]){
for(const b of u.buffs)b.turns--;
u.buffs=u.buffs.filter(b=>b.turns>0);
}
if(p.counter){p.counter.turns--;if(p.counter.turns<=0)p.counter=null;}
p.mp=Math.min(p.maxMp,p.mp+Math.max(2,Math.round(p.maxMp*0.06)));
return events;
}
function applySkill(state,actor,skill,targetUid,rng,events){
const p=state.player;
const aliveEnemies=state.enemies.filter(e=>e.hp>0);
let targets=[];
if(skill.target==='enemy')targets=[aliveEnemies.find(e=>e.uid===targetUid)||aliveEnemies[0]].filter(Boolean);
else if(skill.target==='allEnemies')targets=aliveEnemies;
else targets=[actor];
for(const t of targets){
if(skill.type==='damage'){
const hits=skill.hits||1;
for(let h=0;h<hits&&t.hp>0;h++){
const r=calcDamage(effAtk(actor),effDef(t),skill.mult,rng,skill.critBonus);
dealDamage(state,t,r.dmg,events,actor.name);
state.log.push(`對 ${t.name} 造成 ${r.dmg} 傷害${r.crit?'（暴擊！）':''}。`);
}
if(skill.dot&&t.hp>0){t.dots.push({kind:skill.dot.kind,power:effAtk(actor)*skill.dot.mult,turns:skill.dot.turns});
state.log.push(`${t.name} 陷入${skill.dot.kind==='poison'?'中毒':'燃燒'}狀態！`);}
if(skill.stunChance&&t.hp>0&&rng()<skill.stunChance){t.stunned=true;state.log.push(`${t.name} 被凍結了！`);}
}else if(skill.type==='heal'){
const amount=Math.round(effAtk(actor)*skill.mult);
t.hp=Math.min(t.maxHp,t.hp+amount);
events.push({type:'heal',target:t.uid,amount});
state.log.push(`${t.name} 回復 ${amount} HP。`);
}else if(skill.type==='shield'){
const amount=Math.round(effAtk(actor)*skill.mult);
t.shield+=amount;
events.push({type:'shield',target:t.uid,amount});
state.log.push(`${t.name} 獲得 ${amount} 護盾。`);
}else if(skill.type==='buff'||skill.type==='taunt'){
if(skill.atkUp||skill.defUp)t.buffs.push({atkUp:skill.atkUp||0,defUp:skill.defUp||0,turns:(skill.turns||2)+1});
if(skill.mpRestore){const amount=Math.round(t.maxMp*skill.mpRestore);t.mp=Math.min(t.maxMp,t.mp+amount);
state.log.push(`${t.name} 回復 ${amount} MP。`);}
if(skill.healMult){const amount=Math.round(effAtk(actor)*skill.healMult);t.hp=Math.min(t.maxHp,t.hp+amount);
events.push({type:'heal',target:t.uid,amount});state.log.push(`${t.name} 回復 ${amount} HP。`);}
if(skill.type==='taunt'){t.taunt=true;state.log.push(`${t.name} 嘲諷了所有敵人！`);}
}else if(skill.type==='debuff'){
t.buffs.push({defDown:skill.defDown||0,turns:(skill.turns||2)+1});
state.log.push(`${t.name} 的防禦下降了！`);
}else if(skill.type==='counter'){
t.counter={mult:skill.mult,turns:(skill.turns||2)+1};
state.log.push(`${t.name} 擺出反擊架勢！`);
}
}
}
/* 戰鬥獎勵結算（純函數） */
function battleRewards(state,rng){
const floor=FLOORS[state.floorId-1];
let exp=0,gold=0;const drops=[];const materials=[];
for(const e of state.enemies){
exp+=e.exp;
gold+=e.goldMin+Math.floor(rng()*(e.goldMax-e.goldMin+1));
if(rng()<0.4)materials.push(MATERIALS[Math.floor(rng()*MATERIALS.length)]);
const rate=e.boss?1:(e.elite?0.85:floor.dropRate);
if(rng()<rate){
const item=makeEquipment(rng,state.floorId);
if(e.boss&&!['史詩','傳說'].includes(item.rarity)){
const forced=makeEquipment(rng,state.floorId,rng()<0.3?'傳說':'史詩');
drops.push(forced);
}else drops.push(item);
}
}
return {exp,gold,drops,materials};
}
function gainExp(owned,amount){
let leveled=0;
if(owned.level>=20)return 0;
owned.exp+=amount;
while(owned.level<20&&owned.exp>=expNeed(owned.level)){
owned.exp-=expNeed(owned.level);owned.level++;leveled++;
}
if(owned.level>=20)owned.exp=0;
return leveled;
}
function questMet(save,quest){
const c=quest.cond,s=save.stats;
if(c.stat==='floorCleared')return save.dungeon.cleared.includes(c.floor);
return (s[c.stat]||0)>=c.n;
}
function questProgressText(save,quest){
const c=quest.cond;
if(c.stat==='floorCleared')return save.dungeon.cleared.includes(c.floor)?'已通關':'尚未通關';
return `${Math.min(save.stats[c.stat]||0,c.n)} / ${c.n}`;
}

/* ===== 存檔 ===== */
const SAVE_KEY='star-oath-rpg-save-v1';
function defaultSave(){
return {version:1,gold:100,activeChar:'roland',
owned:{roland:{level:1,exp:0},lia:{level:1,exp:0},meira:{level:1,exp:0},shia:{level:1,exp:0}},
inventory:[],equipped:{},materials:{},
dungeon:{unlocked:1,cleared:[]},
questsClaimed:[],
stats:{kills:0,eliteKills:0,bossKills:0,wins:0,battles:0,goldEarned:0},
settings:{sound:true}};
}
function loadSave(storage){
try{
const raw=storage.getItem(SAVE_KEY);
if(!raw)return null;
const data=JSON.parse(raw);
if(data.version!==1)return null;
const base=defaultSave();
return Object.assign(base,data,{stats:Object.assign(base.stats,data.stats),
dungeon:Object.assign(base.dungeon,data.dungeon),settings:Object.assign(base.settings,data.settings)});
}catch(e){return null;}
}
function persistSave(storage,save){storage.setItem(SAVE_KEY,JSON.stringify(save));}

/* ===== 原創 SVG 美術（免費程式繪製，之後可換圖片） ===== */
function esc(s){return String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
function portraitSVG(c){
  const L=c.look;
  const hairBack=(L.hairStyle==='long'||L.hairStyle==='twin')
    ?`<path d="M70 60 Q50 180 62 300 L96 300 Q84 170 92 92 Z" fill="${L.hair}"/><path d="M230 60 Q250 180 238 300 L204 300 Q216 170 208 92 Z" fill="${L.hair}"/>`:'';
  const twin=L.hairStyle==='twin'
    ?`<circle cx="66" cy="86" r="26" fill="${L.hair}"/><circle cx="234" cy="86" r="26" fill="${L.hair}"/><path d="M52 100 Q40 210 58 268 L84 258 Q72 180 80 108Z" fill="${L.hair}"/><path d="M248 100 Q260 210 242 268 L216 258 Q228 180 220 108Z" fill="${L.hair}"/>`:'';
  const pony=L.hairStyle==='ponytail'?`<path d="M196 52 Q258 90 244 220 Q226 150 196 118Z" fill="${L.hair}"/>`:'';
  const hood=L.hairStyle==='hood'?`<path d="M84 150 Q78 40 150 34 Q222 40 216 150 L196 150 Q200 66 150 60 Q100 66 104 150Z" fill="${L.outfit}"/>`:'';
  const weapons={
    sword:`<g transform="rotate(24 238 250)"><rect x="232" y="150" width="11" height="96" rx="4" fill="#cfd8e3"/><path d="M232 150 L237 128 L243 150Z" fill="#e8eef5"/><rect x="220" y="244" width="35" height="9" rx="4" fill="${L.accent}"/><rect x="233" y="253" width="9" height="30" rx="4" fill="#5a3d22"/></g>`,
    axe:`<g transform="rotate(18 240 250)"><rect x="235" y="150" width="10" height="140" rx="4" fill="#6b4a2a"/><path d="M245 150 Q292 168 286 214 Q262 196 245 200Z" fill="#b9c4d1"/></g>`,
    bow:`<path d="M248 120 Q292 215 248 312" fill="none" stroke="#7a5230" stroke-width="9" stroke-linecap="round"/><line x1="248" y1="120" x2="248" y2="312" stroke="#eee" stroke-width="2"/><line x1="196" y1="216" x2="252" y2="216" stroke="#d9c25c" stroke-width="4"/><path d="M252 216 L238 208 L238 224Z" fill="#cfd8e3"/>`,
    crossbow:`<g transform="rotate(-14 240 250)"><rect x="196" y="240" width="96" height="13" rx="5" fill="#5a3d22"/><path d="M282 196 Q306 246 282 298" fill="none" stroke="#7a5230" stroke-width="8"/><line x1="282" y1="196" x2="282" y2="298" stroke="#eee" stroke-width="2"/></g>`,
    staff:`<rect x="242" y="118" width="9" height="210" rx="4" fill="#6b4a2a"/><circle cx="246" cy="104" r="21" fill="${L.accent}" opacity=".92"/><circle cx="246" cy="104" r="31" fill="${L.accent}" opacity=".22"/>`,
    mace:`<rect x="240" y="196" width="9" height="112" rx="4" fill="#8a6d3b"/><circle cx="244" cy="172" r="26" fill="#e8e2d0"/><path d="M244 138 L252 160 L244 152 L236 160Z" fill="${L.accent}"/>`,
    bell:`<rect x="242" y="150" width="8" height="150" rx="4" fill="#8a6d3b"/><path d="M222 150 Q246 112 270 150 L276 176 L216 176Z" fill="#ffd98a"/><circle cx="246" cy="186" r="9" fill="#c9a45c"/>`
  };
  return `<svg viewBox="0 0 300 375" role="img" aria-label="${esc(c.name)}">
  <defs><linearGradient id="bg${c.id}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#4a3378"/><stop offset="1" stop-color="#1c1530"/></linearGradient></defs>
  <rect width="300" height="375" fill="url(#bg${c.id})"/>
  <circle cx="150" cy="150" r="112" fill="rgba(255,217,138,.14)"/>
  ${hairBack}${pony}${twin}
  <path d="M62 375 Q70 268 118 244 L182 244 Q230 268 238 375Z" fill="${L.outfit}"/>
  <path d="M118 244 L150 292 L182 244 L168 238 L150 262 L132 238Z" fill="${L.accent}"/>
  <rect x="132" y="206" width="36" height="42" rx="12" fill="${L.skin}"/>
  <ellipse cx="150" cy="142" rx="58" ry="68" fill="${L.skin}"/>
  <path d="M92 138 Q88 58 150 54 Q212 58 208 138 Q196 92 168 84 Q186 108 184 122 Q150 82 116 104 Q104 116 104 140 Q96 128 92 138Z" fill="${L.hair}"/>
  ${hood}
  <ellipse cx="126" cy="148" rx="7" ry="11" fill="#2b2135"/><ellipse cx="174" cy="148" rx="7" ry="11" fill="#2b2135"/>
  <circle cx="128" cy="144" r="2.4" fill="#fff"/><circle cx="176" cy="144" r="2.4" fill="#fff"/>
  <path d="M116 132 Q126 127 136 132" stroke="#5a4230" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M164 132 Q174 127 184 132" stroke="#5a4230" stroke-width="3" fill="none" stroke-linecap="round"/>
  <ellipse cx="108" cy="172" rx="11" ry="6" fill="rgba(240,130,130,.45)"/><ellipse cx="192" cy="172" rx="11" ry="6" fill="rgba(240,130,130,.45)"/>
  <path d="M138 182 Q150 190 162 182" stroke="#a85a4a" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  ${weapons[L.weapon]||''}
  </svg>`;
}
function monsterSVG(kind){
  const palettes={goblin:['#5e8c3f','#3d6128'],goblinElite:['#6fa34a','#2e4d1e'],
    skeleton:['#e8e2d0','#9a927e'],skeletonElite:['#f0ead8','#6e675a'],
    bat:['#4a3a6e','#2c2145'],batElite:['#5e2d6e','#33173d'],
    hellhound:['#7a2e22','#451a12'],hellhoundElite:['#93392a','#521f14'],boss:['#3d2b5e','#1c1230']};
  const [main,dark]=palettes[kind]||palettes.goblin;
  const horns=(kind.includes('hellhound')||kind==='boss')
    ?`<path d="M96 92 Q66 40 92 22 Q104 58 116 76Z" fill="#e8dcc0"/><path d="M204 92 Q234 40 208 22 Q196 58 184 76Z" fill="#e8dcc0"/>`:'';
  const ears=kind.includes('goblin')||kind.includes('bat')
    ?`<path d="M88 118 L28 84 L66 152Z" fill="${main}"/><path d="M212 118 L272 84 L234 152Z" fill="${main}"/>`:'';
  const wings=kind.includes('bat')
    ?`<path d="M84 210 Q10 170 22 268 Q52 238 62 286 Q84 250 96 268Z" fill="${dark}"/><path d="M216 210 Q290 170 278 268 Q248 238 238 286 Q216 250 204 268Z" fill="${dark}"/>`:'';
  const crown=kind==='boss'||kind.endsWith('Elite')
    ?`<path d="M112 58 L128 30 L150 54 L172 30 L188 58 L182 74 L118 74Z" fill="#c9a45c"/>`:'';
  const eyes=kind.includes('skeleton')
    ?`<circle cx="122" cy="142" r="15" fill="#181226"/><circle cx="178" cy="142" r="15" fill="#181226"/><circle cx="122" cy="142" r="5" fill="#ff5c4a"/><circle cx="178" cy="142" r="5" fill="#ff5c4a"/>`
    :`<ellipse cx="122" cy="144" rx="10" ry="13" fill="#ffdf5c"/><ellipse cx="178" cy="144" rx="10" ry="13" fill="#ffdf5c"/><ellipse cx="122" cy="144" rx="4" ry="9" fill="#181226"/><ellipse cx="178" cy="144" rx="4" ry="9" fill="#181226"/>`;
  return `<svg viewBox="0 0 300 375" role="img" aria-label="怪物">
  <rect width="300" height="375" fill="#171126"/>
  <circle cx="150" cy="170" r="118" fill="rgba(160,60,60,.16)"/>
  ${wings}${ears}${horns}
  <path d="M58 375 Q66 262 116 240 L184 240 Q234 262 242 375Z" fill="${dark}"/>
  <ellipse cx="150" cy="150" rx="66" ry="74" fill="${main}"/>
  ${crown}${eyes}
  <path d="M104 122 L138 134" stroke="#181226" stroke-width="6" stroke-linecap="round"/>
  <path d="M196 122 L162 134" stroke="#181226" stroke-width="6" stroke-linecap="round"/>
  <path d="M112 196 Q150 222 188 196 L180 214 L164 202 L150 218 L136 202 L120 214Z" fill="#f2ead8"/>
  <path d="M112 196 Q150 222 188 196" fill="none" stroke="#181226" stroke-width="4"/>
  </svg>`;
}
function bgSVG(scene){
  const scenes={
    title:['#2b3a6e','#7a4a7a','#ffd98a','城堡與夕陽'],
    town:['#3a5e7a','#c98a4a','#ffe9b0','城鎮街道'],
    tavern:['#5e3a22','#8a5a2e','#ffcf8a','酒館'],
    dungeon:['#1c1c2e','#33334d','#8a9ac9','地下城'],
    battle:['#241a3d','#4a2d3d','#ffb347','戰場']};
  const [sky,ground,glow]=scenes[scene]||scenes.town;
  const buildings=scene==='town'||scene==='title'
    ?`<path d="M0 300 L90 300 L90 210 L140 170 L190 210 L190 300Z" fill="rgba(20,14,34,.75)"/>
      <path d="M640 300 L640 190 L700 150 L760 190 L760 300Z" fill="rgba(20,14,34,.75)"/>
      <rect x="356" y="120" width="88" height="180" fill="rgba(20,14,34,.8)"/>
      <path d="M344 122 L400 62 L456 122Z" fill="rgba(120,40,50,.9)"/>
      <rect x="392" y="84" width="16" height="34" fill="${glow}"/>`
    :`<path d="M0 300 L120 210 L240 300Z" fill="rgba(0,0,0,.45)"/><path d="M560 300 L680 200 L800 300Z" fill="rgba(0,0,0,.45)"/>
      <rect x="372" y="150" width="56" height="150" rx="26" fill="rgba(0,0,0,.6)"/>`;
  return `<svg class="bg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" role="img" aria-label="場景">
  <defs><linearGradient id="sky${scene}" x1="0" y1="0" x2="0" y2="1">
   <stop offset="0" stop-color="${sky}"/><stop offset="1" stop-color="${ground}"/></linearGradient></defs>
  <rect width="800" height="450" fill="url(#sky${scene})"/>
  <circle cx="640" cy="92" r="46" fill="${glow}" opacity=".9"/>
  <circle cx="640" cy="92" r="72" fill="${glow}" opacity=".18"/>
  ${buildings}
  <rect y="300" width="800" height="150" fill="rgba(12,9,22,.72)"/>
  <path d="M0 300 L800 300" stroke="${glow}" stroke-width="2" opacity=".5"/>
  </svg>`;
}
function bgHTML(scene){
  const path=ASSETS.backgrounds[scene];
  return path?`<img class="bg" src="${esc(path)}" alt="">`:bgSVG(scene);
}
function charPortraitHTML(c){
  const path=ASSETS.characters[c.id];
  return `<div class="portrait">${path?`<img src="${esc(path)}" alt="${esc(c.name)}">`:portraitSVG(c)}</div>`;
}
function monsterPortraitHTML(kind,name){
  const path=ASSETS.monsters[kind];
  return `<div class="portrait">${path?`<img src="${esc(path)}" alt="${esc(name||'')}">`:monsterSVG(kind)}</div>`;
}

/* ===== UI ===== */
let save=null, screen='title', battle=null, pendingSkill=null, detailChar=null;
let dialogueState=null, lastResult=null;
const app=typeof document!=='undefined'?document.getElementById('app'):null;
let audioCtx=null;
function beep(freq,dur,type){
  if(!save||!save.settings.sound)return;
  try{
    audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();
    const o=audioCtx.createOscillator(),g=audioCtx.createGain();
    o.type=type||'triangle';o.frequency.value=freq;
    g.gain.setValueAtTime(0.12,audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001,audioCtx.currentTime+(dur||0.15));
    o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+(dur||0.15));
  }catch(e){}
}
function toast(msg){
  const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'),2600);
}
function persist(){persistSave(localStorage,save);}
function barHTML(label,cur,max,cls){
  const pct=Math.max(0,Math.min(100,cur/max*100));
  return `<div class="bar-label"><span>${label}</span><span>${Math.ceil(cur)} / ${max}</span></div>
  <div class="bar ${cls||''}"><i style="width:${pct}%"></i></div>`;
}
function topbarHTML(){
  if(!save)return '';
  const active=CHAR_BY_ID[save.activeChar];
  return `<div class="topbar"><span class="title">星誓冒險團</span>
    <span class="pill">出戰：${esc(active.name)}（${CLASSES[active.cls].name} Lv.${save.owned[save.activeChar].level}）</span>
    <span class="pill">🪙 ${save.gold} 金幣</span><span class="spacer"></span>
    <button class="btn small ghost" data-action="go" data-screen="town">城鎮</button>
    <button class="btn small ghost" data-action="go" data-screen="collection">角色</button>
    <button class="btn small ghost" data-action="go" data-screen="tavern">酒館招募</button>
    <button class="btn small ghost" data-action="go" data-screen="quests">任務</button>
    <button class="btn small ghost" data-action="go" data-screen="dungeon">地下城</button>
    <button class="btn small ghost" data-action="go" data-screen="settings">設定</button></div>
  <div class="version">v${VERSION}</div>`;
}
function render(){
  if(!app)return;
  const views={title:viewTitle,town:viewTown,collection:viewCollection,detail:viewDetail,
    tavern:viewTavern,quests:viewQuests,dungeon:viewDungeon,battle:viewBattle,
    result:viewResult,settings:viewSettings,dialogue:viewDialogue};
  app.innerHTML=(screen==='title'?'':topbarHTML())+(views[screen]||viewTitle)();
  const log=document.querySelector('.log');if(log)log.scrollTop=log.scrollHeight;
}
function viewTitle(){
  const hasSave=!!loadSave(localStorage);
  return `<div class="hero">${bgHTML('title')}<div class="overlay">
    <div class="game-title">星誓冒險團</div>
    <div class="subtitle">中世紀奇幻 2D 回合制 RPG<br>招募夥伴、探索地下城、討伐深淵魔將。</div>
    <div class="menu-col">
      ${hasSave?`<button class="btn gold" data-action="continue">繼續冒險</button>`:''}
      <button class="btn ${hasSave?'':'gold'}" data-action="newGame">${hasSave?'重新開始（清除存檔）':'開始冒險'}</button>
    </div>
    <div class="muted">單人版 MVP · 存檔保存在此瀏覽器 · v${VERSION}</div>
  </div></div>`;
}
function viewTown(){
  const ownedCount=Object.keys(save.owned).length;
  return `<div class="hero">${bgHTML('town')}<div class="overlay">
    <div class="game-title" style="font-size:clamp(24px,4vw,38px)">星誓鎮</div>
    <div class="subtitle">夥伴 ${ownedCount} / ${CHARACTERS.length} 名 · 地下城已解鎖 B${save.dungeon.unlocked}</div>
    <div class="menu-col">
      <button class="btn gold" data-action="go" data-screen="dungeon">⚔ 前往地下城</button>
      <button class="btn" data-action="go" data-screen="tavern">🍺 酒館招募夥伴</button>
      <button class="btn" data-action="go" data-screen="collection">👥 角色收藏</button>
      <button class="btn" data-action="go" data-screen="quests">📜 任務公告欄</button>
    </div></div></div>
  <h2 class="section">冒險者公會告示</h2>
  <p class="muted">開局四位夥伴（戰士羅蘭、弓箭手莉亞、法師梅拉、聖女希雅）已加入隊伍。
  在酒館可用金幣招募另外四名夥伴；地下城每場戰鬥都有金幣收入，刷幾場 B1 就能招募第一位新夥伴。
  出戰角色可在「角色收藏」切換，每名角色獨立升級與穿裝。</p>`;
}
function charCardHTML(c){
  const owned=save.owned[c.id];
  const isActive=save.activeChar===c.id;
  return `<div class="card ${owned?'':'locked'}">${charPortraitHTML(c)}
    <h3>${esc(c.name)} ${isActive?'<span class="tag">出戰中</span>':''}</h3>
    <div class="sub"><span class="tag">${CLASSES[c.cls].name}</span>${esc(c.role)}</div>
    <div class="sub">${owned?`Lv.${owned.level}`:`未擁有 · 招募價 🪙 ${c.price}`}</div>
    <div class="row" style="margin-top:8px">
      <button class="btn small" data-action="detail" data-id="${c.id}">詳細</button>
      ${owned&&!isActive?`<button class="btn small gold" data-action="setActive" data-id="${c.id}">設為出戰</button>`:''}
      ${!owned?`<button class="btn small gold" data-action="buy" data-id="${c.id}" ${save.gold<c.price?'disabled':''}>招募 🪙${c.price}</button>`:''}
    </div></div>`;
}
function viewCollection(){
  return `<h2 class="section">角色收藏（${Object.keys(save.owned).length} / ${CHARACTERS.length}）</h2>
  <p class="muted">點「設為出戰」選擇單人戰鬥使用的角色；未擁有的夥伴可在酒館用金幣招募，購買後永久擁有、不可重複購買。</p>
  <div class="grid">${CHARACTERS.map(charCardHTML).join('')}</div>`;
}
function viewTavern(){
  const recruitable=CHARACTERS.filter(c=>!save.owned[c.id]);
  return `<div class="hero">${bgHTML('tavern')}<div class="overlay">
    <div class="game-title" style="font-size:clamp(24px,4vw,38px)">🍺 冒險者酒館</div>
    <div class="subtitle">持有金幣 🪙 ${save.gold}。招募後永久加入隊伍。</div>
  </div></div>
  ${recruitable.length?`<div class="grid">${recruitable.map(charCardHTML).join('')}</div>`
    :'<p class="muted" style="margin-top:16px">所有夥伴都已加入隊伍，酒館老闆向你舉杯致意！</p>'}`;
}
function itemStatsText(item){
  const parts=[];
  if(item.stats.atk)parts.push(`攻擊+${item.stats.atk}`);
  if(item.stats.def)parts.push(`防禦+${item.stats.def}`);
  if(item.stats.hp)parts.push(`HP+${item.stats.hp}`);
  if(item.stats.mp)parts.push(`MP+${item.stats.mp}`);
  return parts.join(' ');
}
function viewDetail(){
  const c=CHAR_BY_ID[detailChar||save.activeChar];
  const owned=save.owned[c.id];
  const level=owned?owned.level:1;
  const bonus=owned?equipBonusOf(save,c.id):{hp:0,mp:0,atk:0,def:0};
  const stats=charStats(c.id,level,bonus);
  const eq=save.equipped[c.id]||{};
  const slotsHTML=SLOTS.map(slot=>{
    const item=save.inventory.find(i=>i.uid===eq[slot]);
    return `<div class="slot"><b>${slot}</b><br>${item
      ?`<span class="rarity-${item.rarity}">${esc(item.name)}</span><br>${itemStatsText(item)}
        <br><button class="btn small ghost" data-action="unequip" data-slot="${slot}">卸下</button>`
      :'<span class="muted">（空）</span>'}</div>`;
  }).join('');
  const bagHTML=save.inventory.length?save.inventory.map(item=>{
    const equippedBy=Object.keys(save.equipped).find(cid=>Object.values(save.equipped[cid]||{}).includes(item.uid));
    return `<div class="slot"><span class="rarity-${item.rarity}">${esc(item.name)}</span>
      <span class="tag">${item.slot}</span><span class="tag">${item.rarity}</span><br>${itemStatsText(item)}
      ${equippedBy?`<br><span class="muted">${esc(CHAR_BY_ID[equippedBy].name)} 穿戴中</span>`:''}
      <div class="row" style="margin-top:6px">
      ${owned?`<button class="btn small" data-action="equip" data-uid="${item.uid}">給${esc(c.name)}穿</button>`:''}
      <button class="btn small ghost" data-action="sell" data-uid="${item.uid}">賣出 🪙${item.sellPrice}</button></div></div>`;
  }).join(''):'<p class="muted">背包是空的，去地下城打怪掉裝備吧。</p>';
  return `<div class="detail">
    <div>${charPortraitHTML(c)}
      <div class="row" style="margin-top:10px">
      ${owned&&save.activeChar!==c.id?`<button class="btn gold" data-action="setActive" data-id="${c.id}">設為出戰</button>`:''}
      ${!owned?`<button class="btn gold" data-action="buy" data-id="${c.id}" ${save.gold<c.price?'disabled':''}>招募 🪙${c.price}</button>`:''}
      <button class="btn ghost" data-action="go" data-screen="collection">返回收藏</button></div></div>
    <div class="card"><h3 style="font-size:24px">${esc(c.name)}
      <span class="tag">${CLASSES[c.cls].name}</span><span class="tag">${esc(c.role)}</span>
      ${owned?`<span class="tag">Lv.${level}</span>`:`<span class="tag">未擁有 🪙${c.price}</span>`}</h3>
      <p class="muted">${esc(c.personality)}<br>${esc(c.story)}</p>
      ${owned&&level<20?barHTML('經驗值',owned.exp,expNeed(level),'exp'):''}
      <table class="stats">
        <tr><td>HP</td><td>${stats.maxHp}</td><td>MP</td><td>${stats.maxMp}</td></tr>
        <tr><td>攻擊</td><td>${stats.atk}</td><td>防禦</td><td>${stats.def}</td></tr>
      </table>
      <h2 class="section">專屬技能</h2>
      ${c.skills.map(s=>`<div class="skill"><b>${esc(s.name)}</b>
        <span class="tag">MP ${s.mp}</span><span class="tag">CD ${s.cd}</span>
        <span class="tag">${{enemy:'單體敵人',allEnemies:'全體敵人',self:'自己'}[s.target]}</span>
        <div class="muted">${esc(s.desc)}</div></div>`).join('')}
      <h2 class="section">裝備欄位</h2><div class="equip-grid">${slotsHTML}</div>
    </div></div>
  <h2 class="section">背包（${save.inventory.length} 件）</h2>
  <div class="equip-grid">${bagHTML}</div>
  ${Object.keys(save.materials).length?`<h2 class="section">材料</h2><p class="muted">${
    Object.entries(save.materials).map(([k,v])=>`${esc(k)} ×${v}`).join('、')}</p>`:''}`;
}
function viewQuests(){
  return `<h2 class="section">任務公告欄</h2>
  <p class="muted">完成任務可領金幣、經驗與裝備（經驗給目前出戰角色）。</p>
  ${QUESTS.map(q=>{
    const claimed=save.questsClaimed.includes(q.id);
    const met=questMet(save,q);
    const reward=[q.reward.gold?`🪙${q.reward.gold}`:'',q.reward.exp?`經驗${q.reward.exp}`:'',
      q.reward.equipRarity?`${q.reward.equipRarity}裝備`:'' ].filter(Boolean).join('、');
    return `<div class="card quest"><b>[${q.type}] ${esc(q.name)}</b>
      <span class="tag">${questProgressText(save,q)}</span>
      <div class="muted">${esc(q.desc)}<br>獎勵：${reward}</div>
      ${claimed?'<span class="done">✔ 已領取</span>'
        :`<button class="btn small gold" data-action="claimQuest" data-id="${q.id}" ${met?'':'disabled'}>領取獎勵</button>`}
      </div>`;
  }).join('')}`;
}
function viewDungeon(){
  return `<div class="hero">${bgHTML('dungeon')}<div class="overlay">
    <div class="game-title" style="font-size:clamp(24px,4vw,38px)">星誓地下城</div>
    <div class="subtitle">逐層通關解鎖，已解鎖樓層可自由重刷練等與賺金幣。</div>
  </div></div>
  <div class="grid wide">${FLOORS.map(f=>{
    const locked=f.id>save.dungeon.unlocked;
    const cleared=save.dungeon.cleared.includes(f.id);
    const poolNames=f.pool.map(id=>MONSTERS[id].name).join('、')+(f.elite?`、精英：${MONSTERS[f.elite].name}`:'');
    return `<div class="card ${locked?'locked':''}"><h3>${esc(f.name)} ${cleared?'<span class="tag">已通關</span>':''}</h3>
      <div class="sub">建議等級 Lv.${f.recLv} · 敵人：${poolNames}</div>
      <p class="muted">${esc(f.desc)}</p>
      <button class="btn gold" data-action="enterFloor" data-floor="${f.id}" ${locked?'disabled':''}>
        ${locked?'🔒 尚未解鎖':'進入挑戰'}</button></div>`;
  }).join('')}</div>`;
}

function unitHTML(u,isPlayer){
  const c=isPlayer?CHAR_BY_ID[u.charId]:null;
  const targetable=!isPlayer&&pendingSkill&&u.hp>0;
  return `<div class="unit ${isPlayer?'':'enemy'} ${u.hp<=0?'dead':''} ${targetable?'targetable':''}"
    ${!isPlayer?`data-action="targetEnemy" data-uid="${u.uid}"`:''} id="unit-${u.uid}">
    ${isPlayer?charPortraitHTML(c):monsterPortraitHTML(u.kind,u.name)}
    <div class="name">${esc(u.name)}${u.elite?' ⭐':''}${u.boss?' 👑':''}</div>
    ${!isPlayer&&u.hp>0?`<div class="intent ${u.intent.move==='defend'?'buff':''}">預告：${esc(u.intent.label)}</div>`:''}
    ${u.shield>0?`<div class="shield-tag">🛡 護盾 ${Math.round(u.shield)}</div>`:''}
    ${u.dots.length?`<div class="shield-tag">${u.dots.map(d=>d.kind==='poison'?'☠中毒':'🔥燃燒').join(' ')}</div>`:''}
    ${barHTML('HP',u.hp,u.maxHp)}
    ${isPlayer?barHTML('MP',u.mp,u.maxMp,'mp'):''}
  </div>`;
}
function viewBattle(){
  if(!battle)return viewDungeon();
  const p=battle.player,c=CHAR_BY_ID[p.charId];
  const skillBtns=c.skills.map(s=>{
    const cd=p.cooldowns[s.id]||0;
    const disabled=battle.over||cd>0||p.mp<s.mp;
    return `<button class="btn" data-action="useSkill" data-id="${s.id}" ${disabled?'disabled':''}>
      ${esc(s.name)}<br><small>MP ${s.mp}${cd>0?` · 冷卻 ${cd} 回合`:` · CD ${s.cd}`}</small></button>`;
  }).join('');
  return `<h2 class="section">${esc(FLOORS[battle.floorId-1].name)} — 第 ${battle.turn} 回合</h2>
  <div class="battle-scene">${bgHTML('battle')}
    <div class="combatants">
      <div class="side">${unitHTML(p,true)}</div>
      <div class="side">${battle.enemies.map(e=>unitHTML(e,false)).join('')}</div>
    </div></div>
  ${pendingSkill?'<p class="muted">👆 點選要攻擊的敵人（再點技能可取消）</p>':''}
  <div class="action-bar">
    <button class="btn gold" data-action="attack" ${battle.over?'disabled':''}>⚔ 普通攻擊</button>
    ${skillBtns}
    <button class="btn ghost" data-action="flee">🏃 撤退</button>
  </div>
  <div class="log">${battle.log.map(l=>`<div>${esc(l)}</div>`).join('')}</div>`;
}
function viewResult(){
  const r=lastResult;
  if(!r)return viewTown();
  return `<div class="hero">${bgHTML(r.won?'town':'dungeon')}<div class="overlay">
    <div class="game-title" style="font-size:clamp(28px,5vw,44px)">${r.won?'🎉 勝利！':'💀 戰敗……'}</div>
    <div class="subtitle result-loot">
      ${r.won?`經驗值 +${r.exp}　金幣 +🪙${r.gold}<br>
        ${r.leveled?`⬆ ${esc(CHAR_BY_ID[r.charId].name)} 升到 Lv.${save.owned[r.charId].level}！<br>`:''}
        ${r.drops.length?r.drops.map(d=>`🎁 <span class="rarity-${d.rarity}">${esc(d.name)}</span>（${d.slot}・${d.rarity}）`).join('<br>')+'<br>':''}
        ${r.materials.length?`材料：${r.materials.map(esc).join('、')}<br>`:''}
        ${r.unlockedFloor?`🔓 解鎖新樓層 B${r.unlockedFloor}！`:''}`
      :'回到城鎮休整，練等或換裝備再來挑戰吧。'}
    </div>
    <div class="menu-col">
      <button class="btn gold" data-action="go" data-screen="dungeon">再戰地下城</button>
      <button class="btn" data-action="go" data-screen="town">返回城鎮</button>
    </div></div></div>`;
}
function viewSettings(){
  return `<h2 class="section">設定</h2><div class="card">
    <p>音效：<button class="btn small" data-action="toggleSound">${save.settings.sound?'開啟中':'已關閉'}</button></p>
    <p class="muted">存檔保存在此瀏覽器（localStorage），重新整理不會消失。多人模式之後以 PeerJS 房間代碼加入。</p>
    <p><button class="btn danger" data-action="resetSave">重置存檔（刪除全部進度）</button></p>
    <p class="muted">版本 v${VERSION}</p></div>`;
}
const DIALOGUES={
  recruit_kaine:[['凱恩','競技場的獎盃堆滿了倉庫，卻沒有一場讓我心跳加速的戰鬥。'],['凱恩','地下城聽起來不錯。金幣談好，我的斧頭就是你的了！']],
  recruit_noah:[['諾亞','……你也是來獵魔物的？'],['諾亞','我的毒箭不便宜，但從不失手。']],
  recruit_shera:[['雪拉','地下城深處的寒氣，與雪國的異變有關。'],['雪拉','帶我同行，我會用冰霜為你開路。']],
  recruit_noelle:[['諾艾爾','啦啦啦～聽見我的歌聲了嗎？'],['諾艾爾','只要大家在一起，再深的地下城也不害怕！']],
  boss_clear:[['羅蘭','魔將倒下了……星誓鎮的夜晚，終於能安睡了。'],['希雅','大家的傷我來治療。今晚，酒館我請客！']]
};
function viewDialogue(){
  const lines=DIALOGUES[dialogueState.key]||[];
  const [who,text]=lines[dialogueState.index]||['',''];
  const speaker=CHARACTERS.find(c=>c.name===who);
  return `<div class="dialogue">${bgHTML('tavern')}
    ${speaker?`<div class="speaker">${charPortraitHTML(speaker)}</div>`:''}
    <div class="box"><div class="who">${esc(who)}</div>
    <div class="text">${esc(text)}</div>
    <button class="btn gold small" data-action="dialogueNext">${dialogueState.index<lines.length-1?'下一句 ▶':'結束'}</button>
    </div></div>`;
}
function startDialogue(key,nextScreen){
  dialogueState={key,index:0,nextScreen:nextScreen||'town'};
  screen='dialogue';render();
}
function doBattleAction(action){
  if(!battle||battle.over)return;
  const rng=Math.random;
  const events=resolveTurn(battle,action,rng);
  pendingSkill=null;
  beep(action.kind==='skill'?660:440,0.12);
  render();
  for(const ev of events){
    const el=document.getElementById('unit-'+ev.target);
    if(!el)continue;
    if(ev.type==='damage'||ev.type==='heal'){
      const f=document.createElement('div');
      f.className='float-dmg '+(ev.type==='heal'?'heal':(ev.target==='player'?'hurt':''));
      f.textContent=(ev.type==='heal'?'+':'-')+ev.amount;
      el.appendChild(f);el.classList.add('shake');
      setTimeout(()=>{f.remove();el.classList.remove('shake');},1000);
    }
  }
  if(battle.over)setTimeout(finishBattle,900);
}
function finishBattle(){
  const won=battle.won,charId=battle.player.charId,floorId=battle.floorId;
  save.stats.battles++;
  let result={won,charId,exp:0,gold:0,drops:[],materials:[],leveled:0,unlockedFloor:0};
  if(won){
    save.stats.wins++;
    for(const e of battle.enemies){
      save.stats.kills++;if(e.elite)save.stats.eliteKills++;if(e.boss)save.stats.bossKills++;
    }
    const rewards=battleRewards(battle,Math.random);
    result={...result,...rewards};
    save.gold+=rewards.gold;save.stats.goldEarned+=rewards.gold;
    result.leveled=gainExp(save.owned[charId],rewards.exp);
    for(const d of rewards.drops)save.inventory.push(d);
    for(const m of rewards.materials)save.materials[m]=(save.materials[m]||0)+1;
    if(!save.dungeon.cleared.includes(floorId))save.dungeon.cleared.push(floorId);
    if(floorId===save.dungeon.unlocked&&floorId<5){
      save.dungeon.unlocked=floorId+1;result.unlockedFloor=floorId+1;
    }
    beep(784,0.2);setTimeout(()=>beep(988,0.25),160);
  }else beep(196,0.4,'sawtooth');
  lastResult=result;battle=null;pendingSkill=null;persist();
  if(won&&floorId===5){startDialogue('boss_clear','result');}
  else{screen='result';render();}
}
function handleAction(action,el){
  const id=el.dataset.id;
  if(action==='continue'){save=loadSave(localStorage)||defaultSave();screen='town';beep(660,0.12);}
  else if(action==='newGame'){
    if(loadSave(localStorage)&&!confirm('確定清除存檔重新開始？'))return;
    save=defaultSave();persist();screen='town';toast('冒險開始！四位夥伴已加入隊伍');
  }
  else if(action==='go'){screen=el.dataset.screen;pendingSkill=null;}
  else if(action==='detail'){detailChar=id;screen='detail';}
  else if(action==='setActive'){save.activeChar=id;persist();toast(`出戰角色改為 ${CHAR_BY_ID[id].name}`);beep(660,0.1);}
  else if(action==='buy'){
    const c=CHAR_BY_ID[id];
    if(save.owned[id]){toast('已擁有這名夥伴，不可重複招募');return;}
    if(save.gold<c.price){toast('金幣不足，去地下城賺錢吧');return;}
    save.gold-=c.price;save.owned[id]={level:1,exp:0};persist();
    beep(880,0.18);toast(`${c.name} 加入隊伍！`);
    if(DIALOGUES['recruit_'+id]){startDialogue('recruit_'+id,screen);return;}
  }
  else if(action==='equip'){
    const item=save.inventory.find(i=>i.uid===el.dataset.uid);if(!item)return;
    const cid=detailChar||save.activeChar;
    if(!save.owned[cid])return;
    for(const other of Object.keys(save.equipped)){
      for(const slot of SLOTS)if(save.equipped[other][slot]===item.uid)delete save.equipped[other][slot];
    }
    save.equipped[cid]=save.equipped[cid]||{};
    save.equipped[cid][item.slot]=item.uid;persist();toast(`${CHAR_BY_ID[cid].name} 穿上 ${item.name}`);
  }
  else if(action==='unequip'){
    const cid=detailChar||save.activeChar;
    if(save.equipped[cid])delete save.equipped[cid][el.dataset.slot];
    persist();
  }
  else if(action==='sell'){
    const idx=save.inventory.findIndex(i=>i.uid===el.dataset.uid);if(idx<0)return;
    const item=save.inventory[idx];
    for(const other of Object.keys(save.equipped))
      for(const slot of SLOTS)if(save.equipped[other][slot]===item.uid)delete save.equipped[other][slot];
    save.inventory.splice(idx,1);save.gold+=item.sellPrice;persist();
    toast(`賣出 ${item.name}，獲得 🪙${item.sellPrice}`);
  }
  else if(action==='claimQuest'){
    const q=QUESTS.find(x=>x.id===id);
    if(!q||save.questsClaimed.includes(id)||!questMet(save,q))return;
    save.questsClaimed.push(id);
    if(q.reward.gold){save.gold+=q.reward.gold;save.stats.goldEarned+=q.reward.gold;}
    let leveled=0;
    if(q.reward.exp)leveled=gainExp(save.owned[save.activeChar],q.reward.exp);
    if(q.reward.equipRarity)save.inventory.push(makeEquipment(Math.random,3,q.reward.equipRarity));
    persist();beep(880,0.15);
    toast(`任務完成！${leveled?'出戰角色升級了！':''}`);
  }
  else if(action==='enterFloor'){
    const floorId=Number(el.dataset.floor);
    battle=createBattle(save,save.activeChar,floorId,Math.random);
    pendingSkill=null;screen='battle';beep(330,0.15);
  }
  else if(action==='attack'){
    const target=battle.enemies.find(e=>e.hp>0);
    doBattleAction({kind:'attack',targetUid:target&&target.uid});return;
  }
  else if(action==='useSkill'){
    const c=CHAR_BY_ID[battle.player.charId];
    const skill=c.skills.find(s=>s.id===id);
    if(pendingSkill===id){pendingSkill=null;render();return;}
    if(skill.target==='enemy'&&battle.enemies.filter(e=>e.hp>0).length>1){
      pendingSkill=id;render();return;
    }
    const target=battle.enemies.find(e=>e.hp>0);
    doBattleAction({kind:'skill',skillId:id,targetUid:target&&target.uid});return;
  }
  else if(action==='targetEnemy'){
    if(pendingSkill){doBattleAction({kind:'skill',skillId:pendingSkill,targetUid:el.dataset.uid});}
    else doBattleAction({kind:'attack',targetUid:el.dataset.uid});
    return;
  }
  else if(action==='flee'){
    battle=null;pendingSkill=null;screen='dungeon';toast('撤退成功');
  }
  else if(action==='toggleSound'){save.settings.sound=!save.settings.sound;persist();}
  else if(action==='resetSave'){
    if(!confirm('確定刪除全部進度？'))return;
    localStorage.removeItem(SAVE_KEY);save=defaultSave();screen='title';toast('存檔已重置');
  }
  else if(action==='dialogueNext'){
    dialogueState.index++;
    if(dialogueState.index>=(DIALOGUES[dialogueState.key]||[]).length){
      screen=dialogueState.nextScreen;dialogueState=null;
    }
  }
  render();
}
if(typeof document!=='undefined'){
  document.addEventListener('click',ev=>{
    const el=ev.target.closest('[data-action]');
    if(el)handleAction(el.dataset.action,el);
  });
  save=loadSave(localStorage);
  screen='title';
  render();
}
if(typeof module!=='undefined'&&module.exports){
  module.exports={VERSION,ASSETS,CLASSES,CHARACTERS,CHAR_BY_ID,MONSTERS,FLOORS,QUESTS,
    mulberry,expNeed,charStats,equipBonusOf,makeEquipment,makeEnemy,createBattle,
    resolveTurn,battleRewards,gainExp,questMet,defaultSave,loadSave,persistSave,SAVE_KEY};
}
