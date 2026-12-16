(function () {
  var G = window.G, World = G.World, Player = G.Player, Fx = G.Fx2;
  var TURN = Math.PI * 2, HALF_TURN = Math.PI;
  var GOLD = '#ffe3a1';

  function progress(left, duration) {
    return G.clamp(1 - left / duration, 0, 1);
  }

  function offset(x, y, angle, distance) {
    return { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance };
  }

  function hitCircle(run, point, move) {
    if (G.dist(point.x, point.y, Player.x, Player.y) <= move.radius &&
        World.lineClear(point.x, point.y, Player.x, Player.y)) {
      Player.hurt(run, move.damage * G.WAVES.dmgMul(run.wave));
    }
  }

  function makePebbles(z, move, encore) {
    var points = [{ x: Player.x, y: Player.y }];
    var count = encore ? 4 : 3;
    var cross = G.angleTo(z.x, z.y, Player.x, Player.y) + HALF_TURN / 2;
    // 两侧优先。靠墙时补查内侧扇区，避免把下一拍藏到掩体背后。
    for (var i = 0; i < 24 && points.length < count; i++) {
      var sweep = Math.floor(i / 8);
      var angle = cross + (i % 2) * HALF_TURN + Math.floor(i / 2) * HALF_TURN / 4 + sweep * HALF_TURN / 8;
      var mark = offset(Player.x, Player.y, angle, move.spacing * (1 + sweep * 0.42));
      if (World.blocked(mark.x, mark.y, 10) || !World.lineClear(Player.x, Player.y, mark.x, mark.y)) continue;
      if (points.some(function (point) {
        return G.dist(point.x, point.y, mark.x, mark.y) < move.radius * 1.18;
      })) continue;
      points.push(mark);
    }
    return { points: points, beat: 0, time: move.windup, total: points.length };
  }

  function playPebbles(z, run, play, move) {
    if (play.time > 0) return true;
    var point = play.points[play.beat];
    hitCircle(run, point, move);
    Fx.arc(point.x, point.y, 0, move.radius, TURN, z.def.color, 0.33, 1);
    Fx.burst(point.x, point.y, z.def.color, 10, 85);
    var note = [392, 440, 523, 659][play.beat];
    G.Sfx.blip({ type: 'sine', f0: note, f1: note * 0.98, dur: 0.25, gain: 0.16 });
    play.beat++;
    play.time += move.interval;
    return play.beat < play.points.length;
  }

  function drawBeatClock(ctx, point, radius, amount, color) {
    ctx.save();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius - 3, -HALF_TURN / 2, TURN * amount - HALF_TURN / 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawPebbles(ctx, z, play, move, circleWarning) {
    for (var i = play.beat; i < play.points.length; i++) {
      var point = play.points[i];
      var active = i === play.beat;
      var amount = progress(play.time, play.beat === 0 ? move.windup : move.interval);
      if (active) {
        circleWarning(ctx, point.x, point.y, move.radius, amount, z.def.color);
        drawBeatClock(ctx, point, move.radius, amount, z.def.color);
      }
      ctx.save();
      ctx.translate(point.x, point.y);
      ctx.globalAlpha = active ? 1 : 0.76;
      // 预警绘制在角色下面。玩家站在石子上时，把编号移到轮廓外。
      if (Math.abs(Player.x - point.x) < 18 && point.y >= Player.y - 42 && point.y < Player.y + 15) {
        var side = Player.x > point.x ? -1 : 1;
        if (World.blocked(point.x + side * 26, point.y, 9)) side *= -1;
        ctx.strokeStyle = z.def.color;
        ctx.fillStyle = z.def.color;
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, TURN);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(side * 26, 0);
        ctx.stroke();
        ctx.translate(side * 26, 0);
      }
      ctx.fillStyle = active ? z.def.color : '#a5bbc9';
      ctx.beginPath();
      ctx.moveTo(-8, 5);
      ctx.lineTo(-7, -4);
      ctx.lineTo(-1, -8);
      ctx.lineTo(6, -5);
      ctx.lineTo(9, 3);
      ctx.lineTo(3, 7);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#25384f';
      ctx.fillText(String(i + 1), 0, 3);
      ctx.restore();
    }
  }

  function lockHop(z, play, move, target, lead) {
    var distance = G.dist(z.x, z.y, target.x, target.y);
    if (distance < 22 || distance > move.range + 30 || World.blocked(target.x, target.y, z.r)) return false;
    if (!World.lineClear(target.x, target.y, Player.x, Player.y)) return false;
    play.target = target;
    play.lead = lead;
    play.phase = 'mark';
    play.time = play.windups[play.beat];
    z.dir = target.x >= z.x ? 1 : -1;
    // 终拍沿历次落点连线扫弦。隔墙的段落不预警，也不造成伤害。
    if (play.beat > 0) {
      var previous = play.marks[play.beat - 1];
      if (World.lineClear(previous.x, previous.y, target.x, target.y)) {
        play.strings.push({ a: previous, b: target });
      }
    }
    play.marks.push(target);
    return true;
  }

  function markHop(z, play, move) {
    // 偶数拍只在亮爪瞬间读取一次速度，遇墙或超出跳距时改用普通侧跳。
    var speed = Math.hypot(Player.vx, Player.vy);
    if (play.beat % 2 && speed > 45) {
      var lead = Math.min(move.leadTime, move.leadLimit / speed);
      var predicted = { x: Player.x + Player.vx * lead, y: Player.y + Player.vy * lead };
      if (lockHop(z, play, move, predicted, true)) return true;
    }
    var facing = G.angleTo(Player.x, Player.y, z.x, z.y);
    var side = play.beat % 2 ? -1 : 1;
    // 每次重新起跳前锁定当时的位置，落点偏向左右侧翼。固定目标必须在猫爪圈内。
    for (var i = 0; i < 16; i++) {
      var angle = facing + side * (1.32 + i * HALF_TURN / 8);
      var target = offset(Player.x, Player.y, angle, move.radius - 8);
      if (lockHop(z, play, move, target, false)) return true;
    }
    return false;
  }

  function makeHops(z, move, encore) {
    var windups = encore ? move.windups.concat(0.48) : move.windups;
    var play = { beat: 0, windups: windups, total: windups.length, marks: [], strings: [] };
    return markHop(z, play, move) ? play : null;
  }

  function onString(segment, radius) {
    var a = segment.a, b = segment.b, dx = b.x - a.x, dy = b.y - a.y;
    var t = G.clamp(((Player.x - a.x) * dx + (Player.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    var x = a.x + t * dx, y = a.y + t * dy;
    return G.dist(x, y, Player.x, Player.y) <= radius && World.lineClear(x, y, Player.x, Player.y);
  }

  function playHops(z, run, play, move) {
    var target = play.target;
    if (play.phase === 'mark') {
      if (play.time > 0) return true;
      play.phase = 'hop';
      play.time += move.flight;
      play.from = { x: z.x, y: z.y };
      Fx.burst(z.x, z.y, z.def.color, 6, 68);
    }
    var t = progress(play.time, move.flight);
    z.x = G.lerp(play.from.x, target.x, t);
    z.y = G.lerp(play.from.y, target.y, t);
    z.bossLift = Math.sin(t * HALF_TURN) * 28;
    if (t < 1) return true;
    z.bossLift = 0;
    var finale = play.beat === play.total - 1;
    if (finale && play.strings.some(function (s) { return onString(s, move.stringRadius); })) {
      // 落地圈、多个弦段重叠也只结算一次，精准滑步同样适用。
      Player.hurt(run, move.damage * G.WAVES.dmgMul(run.wave));
    } else hitCircle(run, target, move);
    if (finale) {
      play.strings.forEach(function (s) {
        for (var i = 0; i < 9; i++) {
          Fx.burst(G.lerp(s.a.x, s.b.x, i / 8), G.lerp(s.a.y, s.b.y, i / 8), GOLD, 2, 55);
        }
      });
      G.Sfx.blip({ type: 'triangle', f0: 310, f1: 465, dur: 0.27, gain: 0.12 });
    }
    Fx.arc(target.x, target.y, 0, move.radius, TURN, z.def.color, 0.28, 1);
    Fx.burst(target.x, target.y, z.def.color, 12, 100);
    var note = [510, 760, 620, 920][play.beat];
    G.Sfx.blip({ type: 'triangle', f0: note, f1: note * 0.7, dur: 0.14, gain: 0.15 });
    play.beat++;
    return play.beat < play.total && markHop(z, play, move);
  }

  function drawHops(ctx, z, play, move, circleWarning) {
    var target = play.target;
    var left = play.time + (play.phase === 'mark' ? move.flight : 0);
    var amount = progress(left, play.windups[play.beat] + move.flight);
    if (play.beat === play.total - 1) {
      ctx.save();
      ctx.lineCap = 'round';
      play.strings.forEach(function (s) {
        ctx.beginPath();
        ctx.moveTo(s.a.x, s.a.y);
        ctx.lineTo(s.b.x, s.b.y);
        ctx.lineWidth = move.stringRadius * 2;
        ctx.strokeStyle = G.rgba(GOLD, 0.15 + 0.24 * amount);
        ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = GOLD;
        ctx.stroke();
        drawBeatClock(ctx, s.a, 10, amount, GOLD);
      });
      ctx.restore();
    }
    circleWarning(ctx, target.x, target.y, move.radius, amount, z.def.color);
    drawBeatClock(ctx, target, move.radius, amount, z.def.color);
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.strokeStyle = G.rgba(z.def.color, 0.52);
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(z.x - target.x, z.y - target.y);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.fillStyle = z.def.color;
    ctx.beginPath();
    ctx.ellipse(0, 4, 8, 5, 0, 0, TURN);
    ctx.fill();
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(i * 6, -6 + Math.abs(i) * 2, 2.45, 3.25, i * 0.3, 0, TURN);
      ctx.fill();
    }
    ctx.restore();
  }

  function makeTempo(z, move, encore) {
    var gaps = encore ? move.gaps.map(function (gap) { return -gap; }).concat(-0.56) : move.gaps;
    return { x: z.x, y: z.y, aim: G.angleTo(z.x, z.y, Player.x, Player.y),
      rings: [], gaps: gaps, beat: 0, time: move.windup, total: gaps.length };
  }

  function playTempo(z, run, play, move, dt) {
    var radial = G.dist(play.x, play.y, Player.x, Player.y);
    var angle = G.angleTo(play.x, play.y, Player.x, Player.y);
    var playing = false;
    for (var i = 0; i < play.rings.length; i++) {
      var ring = play.rings[i];
      var before = ring.radius;
      if (before >= move.ringRange) continue;
      ring.radius = Math.min(move.ringRange, before + move.waveSpeed * dt);
      playing = playing || ring.radius < move.ringRange;
      if (ring.hit || radial + Player.r < before || radial - Player.r > ring.radius) continue;
      var offset = angle - ring.gap;
      var outsideGap = Math.abs(Math.atan2(Math.sin(offset), Math.cos(offset))) > move.gapWidth;
      if ((outsideGap || radial < Player.r) && World.lineClear(play.x, play.y, Player.x, Player.y)) {
        ring.hit = true;
        Player.hurt(run, move.damage * G.WAVES.dmgMul(run.wave));
      }
    }
    if (play.beat >= play.total) return playing;
    if (play.time <= 0) {
      play.rings.push({ radius: 0, gap: play.aim + play.gaps[play.beat], hit: false });
      play.beat++;
      play.time += move.interval;
      Fx.burst(play.x, play.y - 10, z.def.color, 11, 84);
      G.Sfx.blip({ type: 'triangle', f0: 470, f1: 315, dur: 0.19, gain: 0.15 });
    }
    return true;
  }

  function drawTempo(ctx, z, play, move) {
    ctx.save();
    ctx.translate(play.x, play.y);
    if (play.beat < play.total) {
      var gap = play.aim + play.gaps[play.beat];
      var hintR = play.beat ? 74 : move.ringRange;
      var amount = progress(play.time, play.beat === 0 ? move.windup : move.interval);
      ctx.fillStyle = G.rgba(GOLD, 0.07 + amount * 0.11);
      ctx.strokeStyle = G.rgba(GOLD, 0.4 + amount * 0.36);
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, Player.r, gap + move.gapWidth, gap - move.gapWidth, true);
      ctx.arc(0, 0, hintR, gap - move.gapWidth, gap + move.gapWidth);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      drawBeatClock(ctx, { x: 0, y: 0 }, z.r + 11, amount, GOLD);
    }
    for (var i = 0; i < play.rings.length; i++) {
      var ring = play.rings[i];
      if (ring.radius >= move.ringRange) continue;
      ctx.lineWidth = 3;
      ctx.strokeStyle = G.rgba(z.def.color, 0.92 - ring.radius / move.ringRange * 0.39);
      ctx.beginPath();
      if (ring.radius < Player.r) {
        ctx.arc(0, 0, ring.radius, 0, TURN);
        ctx.stroke();
        continue;
      }
      ctx.arc(0, 0, ring.radius, ring.gap + move.gapWidth, ring.gap + TURN - move.gapWidth);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = GOLD;
      ctx.beginPath();
      ctx.arc(0, 0, ring.radius, ring.gap - move.gapWidth, ring.gap + move.gapWidth);
      ctx.setLineDash([2, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  var patterns = {
    pebbles: { start: makePebbles, tick: playPebbles, draw: drawPebbles },
    improv: { start: makeHops, tick: playHops, draw: drawHops },
    tempo: { start: makeTempo, tick: playTempo, draw: drawTempo }
  };

  G.CharacterBosses = {
    update: function (z, run, dt, distance, canSee) {
      var move = z.def.performance;
      var pattern = patterns[move.kind];
      var play = z.performance;
      if (play) {
        // 每拍只按明示范围结算，避免预警时先触发普通接触伤害。
        z.touchCd = Math.max(z.touchCd, 0.32);
        play.time -= dt;
        if (!pattern.tick(z, run, play, move, dt)) {
          z.performance = null;
          z.performanceCd = move.cooldown;
          z.state = 'walk';
        }
        return true;
      }
      z.performanceCd -= dt;
      if (!canSee || distance > move.range || z.performanceCd > 0 || Player.dead) return false;
      // 在起手时固定招式表，半途跨过血线时仍沿用已经显示的拍数。
      var encore = z.hp <= z.hpMax * 0.5;
      z.performance = pattern.start(z, move, encore);
      if (!z.performance) { z.performanceCd = 0.65; return false; }
      z.touchCd = Math.max(z.touchCd, 0.32);
      z.performance.encore = encore;
      z.state = 'performance';
      return true;
    },
    status: function (z) {
      var play = z.performance;
      if (!play || z.dead) return null;
      var move = z.def.performance;
      var beat = play.rings ? Math.max(1, play.beat) : play.beat + 1;
      var name = move.label;
      if (play.strings && beat === play.total && play.strings.length) name = '终拍扫弦';
      else if (play.lead) name = '预判跳奏';
      var label = (play.encore ? '加演 · ' : '') + name + ' · ' + beat + '/' + play.total;
      return { label: label, color: z.def.color };
    },
    drawWarnings: function (ctx, z, circleWarning) {
      var move = z.def.performance;
      patterns[move.kind].draw(ctx, z, z.performance, move, circleWarning);
    }
  };
})();
