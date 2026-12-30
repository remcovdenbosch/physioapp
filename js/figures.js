// Looping stick-figure animations, built as self-contained SVG with SMIL animation.
// A pose is a set of joints: h (head centre), n (neck/shoulder), m (mid spine, optional), p (pelvis),
// near arm e1/w1, far arm e2/w2, near leg k1/f1, far leg k2/f2. ViewBox is 200 x 120, floor at y = 104.

const P = (o) => o;

function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
function withMid(pose) { return pose.m ? pose : { ...pose, m: lerp(pose.p, pose.n, 0.5) }; }
function pts(...ps) { return ps.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '); }

// Short helper to define a pose quickly. Unspecified joints are copied from the base pose.
function pose(base, changes) { return { ...base, ...changes }; }

const quad = P({ // hands and knees, facing right
  h: [139, 56], n: [126, 62], p: [72, 62],
  e1: [126, 82], w1: [126, 102], e2: [122, 82], w2: [122, 102],
  k1: [74, 102], f1: [42, 103], k2: [70, 102], f2: [38, 103],
});
const hook = P({ // lying on back, knees bent, head on the left
  h: [36, 94], n: [50, 98], p: [100, 98],
  e1: [72, 101], w1: [92, 101], e2: [70, 101], w2: [90, 101],
  k1: [126, 76], f1: [142, 102], k2: [122, 76], f2: [138, 102],
});
const stand = P({ // standing, facing right
  h: [101, 11], n: [100, 22], p: [100, 58],
  e1: [102, 40], w1: [104, 57], e2: [98, 40], w2: [96, 57],
  k1: [102, 81], f1: [100, 104], k2: [98, 81], f2: [97, 104],
});
const prone = P({ // lying on stomach, head on the left
  h: [40, 94], n: [54, 99], p: [102, 99],
  e1: [66, 92], w1: [56, 102], e2: [64, 92], w2: [54, 102],
  k1: [132, 100], f1: [162, 101], k2: [130, 100], f2: [160, 101],
});
const seated = P({ // sitting on a chair, facing right
  h: [86, 16], n: [82, 27], p: [80, 66],
  e1: [90, 47], w1: [106, 60], e2: [86, 47], w2: [102, 60],
  k1: [112, 66], f1: [112, 102], k2: [108, 66], f2: [108, 102],
});
const lie = P({ // lying on back, legs straight
  h: [36, 94], n: [50, 98], p: [100, 98],
  e1: [72, 101], w1: [92, 101], e2: [70, 101], w2: [90, 101],
  k1: [128, 100], f1: [156, 100], k2: [126, 101], f2: [154, 101],
});
const proneReach = P({ // on stomach, arms reaching forward
  h: [42, 93], n: [56, 99], p: [104, 99],
  e1: [36, 99], w1: [16, 99], e2: [34, 100], w2: [14, 100],
  k1: [134, 100], f1: [164, 101], k2: [132, 100], f2: [162, 101],
});
const ninety = P({ // sitting on the floor in a 90/90 position, front leg towards the right
  h: [92, 40], n: [90, 52], p: [90, 96],
  e1: [104, 72], w1: [118, 92], e2: [82, 72], w2: [74, 94],
  k1: [122, 98], f1: [134, 92], k2: [86, 100], f2: [58, 100],
});
const chair = '<path d="M60 68 H104 M64 68 V104 M100 68 V104 M60 68 V30" class="prop"/>';

export const ANIMATIONS = {
  'cat-cow': {
    label: 'Cat–cow (hands and knees)', dur: 5,
    poses: [pose(quad, { m: [99, 46], h: [134, 72] }), pose(quad, { m: [99, 72], h: [141, 50] })],
  },
  'knee-to-chest': {
    label: 'Knee to chest (on back)', dur: 5,
    poses: [hook, pose(hook, { k1: [90, 68], f1: [112, 72], e1: [70, 86], w1: [90, 70] })],
  },
  'pelvic-tilt': {
    label: 'Pelvic tilt (on back)', dur: 4,
    poses: [pose(hook, { m: [75, 94] }), pose(hook, { m: [75, 99], p: [100, 96] })],
  },
  'glute-bridge': {
    label: 'Glute bridge', dur: 4,
    poses: [hook, pose(hook, {
      p: [100, 76], m: [74, 88], k1: [131, 70], k2: [127, 70], e1: [70, 101], w1: [90, 101],
    })],
  },
  'bird-dog': {
    label: 'Bird dog', dur: 5,
    poses: [quad, pose(quad, { e1: [147, 58], w1: [168, 54], k2: [42, 60], f2: [10, 58] })],
  },
  'dead-bug': {
    label: 'Dead bug', dur: 5,
    poses: [
      pose(hook, { k1: [104, 66], f1: [134, 66], k2: [100, 66], f2: [130, 66], e1: [54, 77], w1: [56, 56], e2: [50, 77], w2: [52, 56] }),
      pose(hook, { k1: [130, 90], f1: [162, 94], k2: [100, 66], f2: [130, 66], e1: [54, 77], w1: [56, 56], e2: [32, 90], w2: [12, 94] }),
    ],
  },
  'childs-pose': {
    label: "Child's pose", dur: 6,
    poses: [quad, pose(quad, {
      p: [54, 86], m: [78, 84], n: [100, 90], h: [114, 96],
      e1: [124, 96], w1: [150, 102], e2: [120, 96], w2: [146, 102],
      k1: [74, 102], k2: [70, 102],
    })],
  },
  'prone-press-up': {
    label: 'Prone press-up', dur: 5,
    poses: [prone, pose(prone, { n: [60, 72], m: [84, 90], h: [50, 62], e1: [60, 86], w1: [56, 102], e2: [58, 86], w2: [54, 102] })],
  },
  'standing-extension': {
    label: 'Standing back extension', dur: 4,
    poses: [
      pose(stand, { e1: [92, 36], w1: [96, 54], e2: [90, 36], w2: [94, 54] }),
      pose(stand, { m: [105, 40], n: [94, 23], h: [89, 13], e1: [86, 38], w1: [96, 55], e2: [84, 38], w2: [94, 55] }),
    ],
  },
  'nerve-glide': {
    label: 'Sciatic nerve glide (seated)', dur: 4, prop: chair,
    poses: [
      pose(seated, { h: [90, 20] }),
      pose(seated, { h: [82, 12], f1: [142, 70], k1: [112, 66] }),
    ],
  },
  'squat': {
    label: 'Squat', dur: 4,
    poses: [
      pose(stand, { e1: [112, 34], w1: [128, 34], e2: [108, 34], w2: [124, 34] }),
      pose(stand, {
        p: [82, 76], m: [90, 60], n: [100, 42], h: [105, 32],
        k1: [113, 78], k2: [109, 78], e1: [118, 46], w1: [138, 46], e2: [114, 46], w2: [134, 46],
      }),
    ],
  },
  'hip-hinge': {
    label: 'Hip hinge / good morning', dur: 4,
    poses: [
      pose(stand, { e1: [96, 36], w1: [100, 52], e2: [94, 36], w2: [98, 52] }),
      pose(stand, { p: [92, 56], m: [108, 44], n: [126, 34], h: [137, 32], k1: [104, 80], k2: [100, 80], e1: [128, 48], w1: [128, 64], e2: [124, 48], w2: [124, 64] }),
    ],
  },
  'calf-raise': {
    label: 'Calf raise', dur: 3,
    poses: [stand, pose(stand, { h: [101, 3], n: [100, 14], p: [100, 50], e1: [102, 32], w1: [104, 49], e2: [98, 32], w2: [96, 49], k1: [102, 73], k2: [98, 73], f1: [104, 98], f2: [101, 98] })],
  },
  'hamstring-stretch': {
    label: 'Hamstring stretch (on back)', dur: 6,
    poses: [hook, pose(hook, { k1: [112, 74], f1: [122, 48], e1: [76, 84], w1: [104, 78] })],
  },
  'plank': {
    label: 'Plank (hold)', dur: 3,
    poses: [
      P({ h: [142, 66], n: [130, 70], p: [84, 76], e1: [130, 90], w1: [146, 102], e2: [126, 90], w2: [142, 102], k1: [56, 88], f1: [28, 102], k2: [54, 88], f2: [26, 102] }),
      P({ h: [142, 65], n: [130, 69], p: [84, 74], e1: [130, 90], w1: [146, 102], e2: [126, 90], w2: [142, 102], k1: [56, 87], f1: [28, 102], k2: [54, 87], f2: [26, 102] }),
    ],
  },
  // ---- Physio programme ----
  'knee-rocks': {
    label: 'Knee rocks, seen from above', dur: 6, view: 'view from above',
    poses: [
      P({ h: [100, 16], n: [100, 28], p: [100, 64], e1: [80, 36], w1: [62, 44], e2: [120, 36], w2: [138, 44], k1: [96, 84], f1: [96, 102], k2: [104, 84], f2: [104, 102] }),
      P({ h: [100, 16], n: [100, 28], p: [100, 64], e1: [80, 36], w1: [62, 44], e2: [120, 36], w2: [138, 44], k1: [76, 78], f1: [94, 102], k2: [82, 84], f2: [102, 102] }),
      P({ h: [100, 16], n: [100, 28], p: [100, 64], e1: [80, 36], w1: [62, 44], e2: [120, 36], w2: [138, 44], k1: [118, 84], f1: [98, 102], k2: [124, 78], f2: [106, 102] }),
    ],
  },
  'seated-knee-drops': {
    label: 'Seated knee drops, front view', dur: 7,
    poses: [
      P({ h: [100, 34], n: [100, 48], p: [100, 98], e1: [76, 60], w1: [56, 101], e2: [124, 60], w2: [144, 101], k1: [84, 66], f1: [88, 103], k2: [116, 66], f2: [112, 103] }),
      P({ h: [98, 34], n: [100, 48], p: [100, 98], e1: [76, 60], w1: [56, 101], e2: [124, 60], w2: [144, 101], k1: [56, 100], f1: [88, 103], k2: [86, 80], f2: [112, 103] }),
      P({ h: [100, 34], n: [100, 48], p: [100, 98], e1: [76, 60], w1: [56, 101], e2: [124, 60], w2: [144, 101], k1: [84, 66], f1: [88, 103], k2: [116, 66], f2: [112, 103] }),
      P({ h: [102, 34], n: [100, 48], p: [100, 98], e1: [76, 60], w1: [56, 101], e2: [124, 60], w2: [144, 101], k1: [114, 80], f1: [88, 103], k2: [144, 100], f2: [112, 103] }),
    ],
  },
  'knee-to-chest-straight': {
    label: 'Knee to chest, other leg straight', dur: 8,
    poses: [
      pose(lie, {}),
      pose(lie, { k1: [90, 68], f1: [112, 72], e1: [68, 86], w1: [90, 70], e2: [66, 86], w2: [88, 70] }),
      pose(lie, {}),
      pose(lie, { k2: [90, 68], f2: [112, 72], e1: [68, 86], w1: [90, 70], e2: [66, 86], w2: [88, 70] }),
    ],
  },
  'ninety-ninety-lean': {
    label: '90/90 sit, lean forward', dur: 5,
    poses: [
      ninety,
      pose(ninety, { n: [124, 70], m: [106, 80], h: [138, 72], e1: [134, 86], w1: [146, 100], e2: [130, 86], w2: [142, 100] }),
    ],
  },
  'ninety-ninety-ankle': {
    label: '90/90 sit, lift back ankle', dur: 4,
    poses: [
      pose(ninety, { e1: [100, 74], w1: [112, 96], e2: [80, 76], w2: [70, 98] }),
      pose(ninety, { e1: [100, 74], w1: [112, 96], e2: [80, 76], w2: [70, 98], f2: [62, 78] }),
    ],
  },
  'hip-flexor-stretch': {
    label: 'Half-kneeling hip flexor stretch', dur: 6,
    poses: [
      P({ h: [91, 22], n: [90, 34], p: [90, 70], e1: [82, 52], w1: [92, 66], e2: [80, 52], w2: [90, 66], k1: [122, 72], f1: [124, 103], k2: [70, 102], f2: [42, 102] }),
      P({ h: [101, 24], n: [100, 36], p: [100, 74], e1: [92, 54], w1: [102, 70], e2: [90, 54], w2: [100, 70], k1: [127, 70], f1: [124, 103], k2: [70, 102], f2: [42, 102] }),
    ],
  },
  'seated-side-bend': {
    label: 'Seated side bend, seen from the front', dur: 7, view: 'view from the front', prop: '<path d="M74 70 H126 V104 H74 Z" class="prop"/>',
    poses: [
      P({ h: [100, 16], n: [100, 28], p: [100, 66], e1: [86, 46], w1: [84, 64], e2: [114, 46], w2: [116, 64], k1: [86, 70], f1: [86, 103], k2: [114, 70], f2: [114, 103] }),
      P({ h: [124, 26], n: [114, 34], m: [106, 50], p: [100, 66], e1: [104, 48], w1: [108, 64], e2: [122, 50], w2: [128, 66], k1: [86, 70], f1: [86, 103], k2: [114, 70], f2: [114, 103] }),
    ],
  },
  'supine-nerve-glide': {
    label: 'Nerve glide on back, leg straightens', dur: 4,
    poses: [
      pose(lie, { k1: [101, 68], f1: [130, 70], e1: [74, 84], w1: [96, 76], e2: [72, 84], w2: [94, 76] }),
      pose(lie, { k1: [101, 68], f1: [103, 38], e1: [74, 84], w1: [96, 76], e2: [72, 84], w2: [94, 76] }),
    ],
  },
  'bridge-march': {
    label: 'Glute bridge with leg extensions', dur: 9,
    poses: [
      hook,
      pose(hook, { p: [100, 76], m: [74, 88], k1: [131, 70], k2: [127, 70] }),
      pose(hook, { p: [100, 76], m: [74, 88], k1: [131, 70], f1: [160, 66], k2: [127, 70] }),
      pose(hook, { p: [100, 76], m: [74, 88], k1: [131, 70], k2: [127, 70] }),
      pose(hook, { p: [100, 76], m: [74, 88], k1: [131, 70], k2: [127, 70], f2: [156, 66] }),
    ],
  },
  'dead-bug-press': {
    label: 'Dead bug, hand pressing opposite knee', dur: 5,
    poses: [
      pose(hook, { k1: [104, 66], f1: [134, 66], k2: [100, 66], f2: [130, 66], e1: [72, 70], w1: [97, 64], e2: [50, 77], w2: [52, 56] }),
      pose(hook, { k1: [130, 90], f1: [162, 94], k2: [100, 66], f2: [130, 66], e1: [72, 70], w1: [97, 64], e2: [50, 77], w2: [52, 56] }),
    ],
  },
  'prone-opposite-lift': {
    label: 'Lying on stomach, opposite arm and leg lift', dur: 7,
    poses: [
      pose(proneReach, {}),
      pose(proneReach, { e1: [36, 92], w1: [16, 86], k2: [132, 96], f2: [162, 88] }),
      pose(proneReach, {}),
      pose(proneReach, { e2: [36, 92], w2: [16, 86], k1: [132, 96], f1: [162, 88] }),
    ],
  },
  'bear-hover-band': {
    label: 'Bear hover, knee out against band', dur: 6,
    prop: '<path d="M70 82 h12" class="band"/>',
    poses: [
      pose(quad, { k1: [76, 94], f1: [44, 103], k2: [72, 94], f2: [40, 103] }),
      pose(quad, { k1: [80, 84], f1: [50, 92], k2: [72, 94], f2: [40, 103] }),
      pose(quad, { k1: [76, 94], f1: [44, 103], k2: [72, 94], f2: [40, 103] }),
      pose(quad, { k1: [76, 94], f1: [44, 103], k2: [76, 84], f2: [46, 92] }),
    ],
  },
  'clamshell-band': {
    label: 'Clamshell on side, top knee opening against band', dur: 4, band: true,
    poses: [
      P({ h: [37, 88], n: [52, 92], p: [100, 92], e1: [68, 82], w1: [76, 102], e2: [36, 101], w2: [18, 102], k1: [121, 66], f1: [145, 98], k2: [123, 101], f2: [146, 102] }),
      P({ h: [37, 88], n: [52, 92], p: [100, 92], e1: [68, 82], w1: [76, 102], e2: [36, 101], w2: [18, 102], k1: [123, 94], f1: [145, 98], k2: [123, 101], f2: [146, 102] }),
    ],
  },
  'side-plank-thread': {
    label: 'Side plank, weight reaching up and under', dur: 5, weight: true,
    poses: [
      P({ h: [52, 54], n: [62, 64], p: [112, 82], e2: [62, 102], w2: [36, 102], e1: [62, 42], w1: [62, 22], k1: [140, 92], f1: [170, 102], k2: [138, 93], f2: [168, 103] }),
      P({ h: [56, 64], n: [64, 68], p: [112, 80], e2: [62, 102], w2: [36, 102], e1: [80, 80], w1: [98, 94], k1: [140, 92], f1: [170, 102], k2: [138, 93], f2: [168, 103] }),
    ],
  },
};

// Build animated SVG markup. Every pose is held briefly, then the figure moves to the next one,
// and the last pose moves back to the first.
export function figureSVG(id, { size = '', still = false } = {}) {
  const a = ANIMATIONS[id];
  if (!a) return placeholderSVG();
  const poses = a.poses.map(withMid);
  const HOLD = 0.55, MOVE = 1;
  const keyFrames = [], times = [];
  const total = poses.length * (HOLD + MOVE);
  let t = 0;
  poses.forEach(p => {
    keyFrames.push(p); times.push(t / total); t += HOLD;
    keyFrames.push(p); times.push(t / total); t += MOVE;
  });
  keyFrames.push(poses[0]); times.push(1);
  const keyTimes = times.map(v => v.toFixed(3)).join(';');
  const spl = Array(keyFrames.length - 1).fill('0.45 0 0.55 1').join(';');
  const anim = (attr, vals) => still ? '' :
    `<animate attributeName="${attr}" dur="${a.dur}s" repeatCount="indefinite" calcMode="spline" keyTimes="${keyTimes}" keySplines="${spl}" values="${vals.join(';')}"/>`;
  const seg = (cls, fn) => {
    const v = keyFrames.map(fn);
    return `<polyline class="${cls}" points="${v[0]}">${anim('points', v)}</polyline>`;
  };
  const circle = (cls, r, fn) => {
    const cx = keyFrames.map(p => fn(p)[0].toFixed(1)), cy = keyFrames.map(p => fn(p)[1].toFixed(1));
    return `<circle class="${cls}" r="${r}" cx="${cx[0]}" cy="${cy[0]}">${anim('cx', cx)}${anim('cy', cy)}</circle>`;
  };
  return `<svg class="fig ${size}" viewBox="0 0 200 112" role="img" aria-label="${a.label}">
    ${a.view ? `<text class="view" x="6" y="12">${a.view}</text>` : '<line class="floor" x1="4" y1="104.5" x2="196" y2="104.5"/>'}
    ${a.prop || ''}
    ${seg('limb far', p => pts(p.n, p.e2, p.w2))}
    ${seg('limb far', p => pts(p.p, p.k2, p.f2))}
    ${seg('spine', p => pts(p.p, p.m, p.n))}
    ${seg('limb', p => pts(p.p, p.k1, p.f1))}
    ${seg('limb', p => pts(p.n, p.e1, p.w1))}
    ${a.band ? seg('band', p => pts(lerp(p.p, p.k1, 0.8), lerp(p.p, p.k2, 0.8))) : ''}
    ${circle('head', 8, p => p.h)}
    ${a.weight ? circle('weight', 5, p => p.w1) : ''}
  </svg>`;
}

export function placeholderSVG() {
  return `<svg class="fig" viewBox="0 0 200 112" aria-hidden="true">
    <line class="floor" x1="4" y1="104.5" x2="196" y2="104.5"/>
    <circle class="head" r="8" cx="100" cy="30"/>
    <polyline class="spine" points="100,40 100,72"/>
    <polyline class="limb" points="100,46 84,62"/><polyline class="limb" points="100,46 116,62"/>
    <polyline class="limb" points="100,72 90,103"/><polyline class="limb" points="100,72 110,103"/>
  </svg>`;
}
