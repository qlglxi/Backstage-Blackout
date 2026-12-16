/* Run the existing headless player and print pacing and combat metrics. */
'use strict';

const H = require('./harness');
const args = process.argv.slice(2);
const [character = 'anon', duration = '120'] = args.filter((arg) => !arg.startsWith('--'));
const seconds = Number(duration);
const relay = args.includes('--relay');
if (!['anon', 'sakiko'].includes(character) || !Number.isFinite(seconds) || seconds <= 0) {
  console.error('用法：node dev/balance.js [anon|sakiko] [秒数] [--relay] [--no-god]');
  process.exit(1);
}

const env = H.buildSandbox();
const G = H.loadGame(env);
const drive = H.makeDriver(env, G);
if (relay) G.game.startRelay(character, []);
else G.game.startRun(character);
const run = G.game.run;
G.Player.god = !args.includes('--no-god');

let attacks = 0;
let directHits = 0;
let totalDamage = 0;
const attack = run.playerAttack.bind(run);
run.playerAttack = function () {
  if (run.weaponCd <= 0) attacks++;
  return attack();
};
const applyDamage = G.Zombies.damage.bind(G.Zombies);
G.Zombies.damage = function (guard, amount, activeRun, direct, source) {
  const before = guard.hp;
  const result = applyDamage(guard, amount, activeRun, direct, source);
  if (guard.hp < before) {
    if (direct !== false) directHits++;
    totalDamage += before - Math.max(0, guard.hp);
  }
  return result;
};

const fps = 144;
const waveMarks = [];
let lastWave = 0;
console.log(`${G.CHARS[character].name} · ${relay ? 'Boss 四连战' : '正式波次'} · 自动玩家 · ${G.Player.god ? '无敌测输出' : '实际扣血'}`);
console.log('模拟时间 | 游戏时间 | 出场强度 | 强化等级 | 普攻次数 | 直接命中 | 击倒 | 有效伤害 | 体力');
function printRow(elapsed) {
  const row = [elapsed.toFixed(1), run.time.toFixed(1), run.wave, run.level, attacks, directHits,
    run.kills, Math.round(totalDamage), `${Math.ceil(run.hp)}/${Math.ceil(run.stats.hpMax)}`];
  console.log(row.map((item) => String(item).padStart(8)).join(' | '));
}
let frames = 0;
drive(Math.ceil(seconds * fps), run, { hook(i) {
  frames = i + 1;
  if (run.phase === 'levelup') {
    const damageCard = run.cards.findIndex((card) => card.id === 'dmg' || card.id === 'atkspd');
    run.pickCard(Math.max(0, damageCard));
  }
  if (run.phase === 'shop') run.closeShop();
  if (run.wave !== lastWave) {
    waveMarks.push([run.wave, run.time]);
    lastWave = run.wave;
  }
  if (frames % (fps * 10) === 0) printRow(frames / fps);
} });
if (frames % (fps * 10) !== 0) printRow(frames / fps);
console.log('出场时间  ' + (waveMarks.map(([wave, time]) => `${wave}@${time.toFixed(1)}s`).join('  ') || '等待开场'));
if (relay) console.log(`完成 ${run.relay.cleared} / ${run.relay.looks.length} 场`);
