(function () {
  'use strict';
  var G = window.G, P = G.Player, W = G.World, tau = Math.PI * 2;
  var casts = [
    ['walker', 'walker', 'runner', 'walker', 'brute'],
    ['runner', 'walker', 'spitter', 'armored', 'walker', 'brute'],
    ['runner', 'leaper', 'walker', 'brute', 'runner', 'spotter']
  ];

  function makeSpot() {
    var offset = Math.random() * tau;
    for (var i = 0; i < 48; i++) {
      var a = offset + i * 2.4, r = 106 - 24 * Math.floor(i / 16);
      var x = P.x + r * Math.cos(a), y = P.y + r * Math.sin(a);
      if (!W.blocked(x, y, P.r) && W.lineClear(P.x, P.y, x, y)) {
        return { x: x, y: y, charge: 0 };
      }
    }
    return { x: P.x, y: P.y, charge: 0 };
  }

  function spawn(run, id, elite) {
    var def = G.ENEMIES[id], pos = W.findSpawn(P.x, P.y, 220, 300, def.r);
    return G.Zombies.spawn(def, pos.x, pos.y, run.wave, { elite: elite });
  }

  G.Encore = {
    start: function (run) {
      run.encore = { charId: run.charId, track: 0, score: 0, combo: 0, bestCombo: 0,
        lastKill: -10, spots: 0, spot: makeSpot(), nextSpot: 12, nextSpawn: 0.3,
        sent: 0, bossSent: false, result: null };
      run.phase = 'wave';
      run.wave = 1;
      run.stats.dmgMul = 1.4;
      run.toastMsg('三分钟返场 · 在光圈内停留 1.2 秒', G.C.gold);
      G.Sfx.wave();
    },
    scoreKill: function (run, z) {
      var e = run.encore;
      if (run.ended) return;
      e.combo = run.time - e.lastKill < 4 ? e.combo + 1 : 1;
      e.lastKill = run.time;
      e.bestCombo = Math.max(e.combo, e.bestCombo);
      var points = z.isBoss ? 2000 : z.elite ? 250 : 100;
      e.score += Math.round(points * (1 + Math.min(15, e.combo - 1) / 10));
    },
    advance: function (run, dt) {
      var e = run.encore, t = run.time;
      if (t >= 180) {
        run.time = 180;
        G.Encore.finish(run, false);
        return;
      }
      if (t - e.lastKill >= 4) e.combo = 0;
      if (Math.floor(t / 60) > e.track) {
        e.track = Math.floor(t / 60);
        run.wave = 1 + e.track * 3;
        run.hp = Math.min(run.stats.hpMax, run.hp + 25);
        run.stats.dmgMul += 0.2;
        run.toastMsg((e.track === 1 ? '第二曲' : '终曲') + ' · 回复 25 生命，攻击提升', G.C.gold);
        G.Sfx.wave();
      }
      if (t >= e.nextSpot) {
        e.spot = makeSpot();
        e.nextSpot = 12 * (1 + Math.floor(t / 12));
      }
      var s = e.spot;
      if (!s.taken) {
        s.charge = G.dist(P.x, P.y, s.x, s.y) <= 36 ? s.charge + dt : 0;
        if (s.charge >= 1.2) {
          s.taken = true;
          e.spots++;
          e.score += 350;
          if (run.shield < 100) run.shield = Math.min(100, run.shield + 12);
          G.Fx2.arc(s.x, s.y, 0, 52, tau, G.C.gold, 0.35, 1);
          G.Fx2.float(s.x, s.y - 24, '追光 +350', G.C.gold, 1, true);
          G.Sfx.pick();
        }
      }
      if (t >= e.nextSpawn && G.Zombies.list.length < 28) {
        var pool = casts[e.track];
        spawn(run, pool[e.sent % pool.length], e.sent % 13 === 12);
        e.sent++;
        e.nextSpawn = t + 1.55 - e.track * 0.3;
      }
      if (t >= 140 && !e.bossSent) {
        e.bossSent = true;
        run.bossAlive = spawn(run, 'lighting', false);
        run.bossIntroT = 2.2;
        G.Sfx.boss();
      }
    },
    drawSpot: function (ctx, run) {
      var s = run.encore.spot, v = run.view;
      if (s.taken) return;
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.x, s.y, 36, 0, tau);
      ctx.fillStyle = 'rgba(85,240,221,0.19)';
      ctx.fill();
      ctx.strokeStyle = '#70fadc';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = G.C.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 34, -tau / 4, -tau / 4 + tau * s.charge / 1.2);
      ctx.stroke();
      var x = G.clamp(s.x, v.left + 12, v.right - 12);
      var y = G.clamp(s.y, v.top + 34, v.bottom - 22);
      ctx.translate(x, y);
      if (x !== s.x || y !== s.y) ctx.rotate(Math.atan2(s.y - y, s.x - x));
      else ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#fff2a0';
      ctx.beginPath();
      ctx.moveTo(6, 0); ctx.lineTo(-4, -5); ctx.lineTo(-2, 0); ctx.lineTo(-4, 5);
      ctx.closePath(); ctx.fill(); ctx.restore();
    },
    finish: function (run, voluntary) {
      if (run.ended) return;
      run.phase = 'dead';
      run.ended = true;
      run.stageCast = null;
      G.Sfx.stopMusic();
      var e = run.encore, clear = !voluntary && run.time >= 180;
      var record = clear && e.score > (G.Save.data.encoreBest || 0);
      e.result = { cleared: clear, voluntary: !!voluntary, newRecord: record,
        grade: !clear ? 'D' : e.score >= 22000 ? 'S' : e.score >= 15000 ? 'A' : e.score >= 8000 ? 'B' : 'C' };
      if (record) { G.Save.data.encoreBest = e.score; G.Save.save(); }
      if (clear) G.Sfx.levelup();
      else if (!voluntary) G.Sfx.gameover();
    }
  };
})();
