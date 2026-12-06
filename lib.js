(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TrigDrill = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var PI = Math.PI;

  function rad(d) { return d * PI / 180; }
  function deg(r) { return r * 180 / PI; }
  function round(v, dp) {
    var p = Math.pow(10, dp === undefined ? 4 : dp);
    var r = Math.round(v * p) / p;
    return Object.is(r, -0) ? 0 : r;
  }

  // deterministic pseudo-random so a drill can be reproduced from its seed
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length)]; }

  var SPECIAL = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
  var SNAP = [0.5, Math.SQRT1_2, Math.sqrt(3) / 2, 1];

  function clean(v) {
    if (v === null || v === undefined) return null;
    if (Math.abs(v) < 1e-12) return 0;
    if (Math.abs(v - 1) < 1e-12) return 1;
    if (Math.abs(v + 1) < 1e-12) return -1;
    return v;
  }
  function trigValue(fn, d) {
    var r = rad(d);
    if (fn === 'sin') return clean(Math.sin(r));
    if (fn === 'cos') return clean(Math.cos(r));
    var c = Math.cos(r);
    if (Math.abs(c) < 1e-12) return null; // tan undefined
    return clean(Math.tan(r));
  }
  function quadrantOf(d) {
    var n = ((d % 360) + 360) % 360;
    if (n === 0 || n === 90 || n === 180 || n === 270) return 0;
    return Math.floor(n / 90) + 1;
  }
  function referenceAngle(d) {
    var n = ((d % 360) + 360) % 360;
    if (n <= 90) return n;
    if (n < 180) return 180 - n;
    if (n < 270) return n - 180;
    return 360 - n;
  }
  // smallest solution of fn(x) = k in [0, 360)
  function smallestSolution(fn, k) {
    if (k < -1 - 1e-12 || k > 1 + 1e-12) return null;
    var a;
    if (fn === 'sin') {
      a = deg(Math.asin(Math.max(-1, Math.min(1, k))));
      var b = 180 - a;
      var cands = [a, b].map(function (v) { return ((v % 360) + 360) % 360; });
      return round(Math.min.apply(null, cands), 4);
    }
    a = deg(Math.acos(Math.max(-1, Math.min(1, k))));
    return round(((a % 360) + 360) % 360, 4);
  }

  var KINDS = ['exact', 'reference', 'quadrant', 'solve', 'pythagoras', 'period'];

  function makeQuestion(kind, rnd) {
    var q = { kind: kind, unit: '', tolerance: 0.01 };
    if (kind === 'exact') {
      var fn, d, val;
      do {
        fn = pick(rnd, ['sin', 'cos', 'tan']);
        d = pick(rnd, SPECIAL);
        val = trigValue(fn, d);
      } while (val === null || d === 0); // 0 degrees is too easy to be worth a question
      q.prompt = fn + ' ' + d + '°';
      q.answer = round(val, 6);
      q.tolerance = 0.002;
      q.worked = 'Reference angle ' + referenceAngle(d) + '° in quadrant ' + (quadrantOf(d) || 'on an axis');
      return q;
    }
    if (kind === 'reference') {
      var a = pick(rnd, [120, 135, 150, 200, 210, 240, 300, 315, 330, 405, -30]);
      q.prompt = 'the reference angle of ' + a + '°';
      q.answer = referenceAngle(a);
      q.unit = '°';
      q.tolerance = 0.01;
      q.worked = 'Quadrant ' + (quadrantOf(a) || 'on an axis') + ', measured from the x-axis';
      return q;
    }
    if (kind === 'quadrant') {
      var b = pick(rnd, [20, 100, 175, 200, 260, 350, 460, -45]);
      q.prompt = 'which quadrant does ' + b + '° lie in (1, 2, 3 or 4)';
      q.answer = quadrantOf(b);
      q.tolerance = 0;
      q.worked = 'The angle is ' + (((b % 360) + 360) % 360) + '° measured anticlockwise';
      return q;
    }
    if (kind === 'solve') {
      var f = pick(rnd, ['sin', 'cos']);
      var k = pick(rnd, [0.5, -0.5, Math.SQRT1_2, -Math.SQRT1_2, Math.sqrt(3) / 2, -Math.sqrt(3) / 2, 0, 1, -1]);
      q.prompt = 'the smallest positive angle in [0°, 360°) with ' + f + ' x = ' + round(k, 4);
      q.answer = smallestSolution(f, k);
      q.unit = '°';
      q.tolerance = 0.05;
      q.worked = 'Take the principal value, then use the symmetry of ' + f;
      return q;
    }
    if (kind === 'pythagoras') {
      var t = pick(rnd, [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]]);
      var sinT = t[0] / t[2], cosT = t[1] / t[2];
      var acute = rnd() > 0.5;
      q.prompt = 'sin θ = ' + round(sinT, 4) + ' and θ is ' + (acute ? 'acute' : 'obtuse') + ', find cos θ';
      q.answer = acute ? round(cosT, 6) : round(-cosT, 6);
      q.tolerance = 0.002;
      q.worked = 'cos²θ = 1 − sin²θ, and cos θ is ' + (acute ? 'positive' : 'negative') + ' in that quadrant';
      return q;
    }
    // period
    var B = pick(rnd, [2, 3, 4, 0.5, 1.5]);
    var fn2 = pick(rnd, ['sin', 'cos', 'tan']);
    var per = fn2 === 'tan' ? 180 / Math.abs(B) : 360 / Math.abs(B);
    q.prompt = 'the period in degrees of y = ' + fn2 + '(' + B + 'x)';
    q.answer = round(per, 4);
    q.unit = '°';
    q.tolerance = 0.01;
    q.worked = (fn2 === 'tan' ? '180' : '360') + ' / |' + B + '|';
    return q;
  }

  function makeSet(seed, count, kinds) {
    kinds = kinds && kinds.length ? kinds : KINDS;
    var rnd = rng(seed);
    var out = [];
    for (var i = 0; i < count; i++) {
      var q = makeQuestion(kinds[i % kinds.length], rnd);
      q.id = i + 1;
      out.push(q);
    }
    return out;
  }

  function checkAnswer(q, given) {
    if (given === null || given === undefined || given === '') return false;
    var v = typeof given === 'number' ? given : Number(String(given).replace(/,/g, '.').trim());
    if (!isFinite(v)) return false;
    if (q.tolerance === 0) return Math.abs(v - q.answer) < 1e-9;
    return Math.abs(v - q.answer) <= q.tolerance;
  }

  function grade(questions, answers) {
    var per = [], correct = 0;
    for (var i = 0; i < questions.length; i++) {
      var q = questions[i];
      var given = answers[i];
      var ok = checkAnswer(q, given);
      if (ok) correct++;
      per.push({ id: q.id, kind: q.kind, prompt: q.prompt, expected: q.answer, given: given, ok: ok });
    }
    var total = questions.length;
    return {
      total: total,
      correct: correct,
      wrong: total - correct,
      percent: total ? round(100 * correct / total, 1) : 0,
      perQuestion: per,
      verdict: total === 0 ? 'no questions' : (correct === total ? 'perfect' : (correct / total >= 0.8 ? 'strong' : (correct / total >= 0.5 ? 'getting there' : 'needs another pass')))
    };
  }

  function nextStreak(streak, ok) { return ok ? streak + 1 : 0; }

  return {
    rad: rad, deg: deg, round: round, rng: rng,
    trigValue: trigValue, quadrantOf: quadrantOf, referenceAngle: referenceAngle,
    smallestSolution: smallestSolution, makeQuestion: makeQuestion, makeSet: makeSet,
    checkAnswer: checkAnswer, grade: grade, nextStreak: nextStreak,
    KINDS: KINDS, SPECIAL: SPECIAL
  };
});
