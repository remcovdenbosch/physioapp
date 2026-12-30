// Starting data: physio programme (December 2026).
// A list is a "series": the whole list is done as one round. The plan suggests which series,
// and how many rounds, on which days. Any series can still be done on any day, as often as wanted.

export const DEFAULT_LISTS = [
  { id: 'mobility', name: 'Mobility', order: 0, rounds: 1, schedule: { type: 'daily', days: [], every: 2, start: null } },
  { id: 'strength', name: 'Strength', order: 1, rounds: 2, schedule: { type: 'interval', days: [], every: 2, start: null } },
];

export const DEFAULT_PAIN = [
  { id: 'back', name: 'Lower back', order: 0 },
  { id: 'buttock', name: 'Buttock', order: 1 },
  { id: 'leg', name: 'Leg', order: 2 },
  { id: 'tingling', name: 'Tingling / cramping', order: 3 },
];

const ex = (o) => ({ metric: 'reps', perSide: false, deleted: false, notes: '', ...o });

const PROGRAMME = [
  // ---------- Mobility ----------
  ex({
    id: 'm-knee-rocks', name: 'Knee rocks', listId: 'mobility', anim: 'knee-rocks',
    perSide: true, goal: { sets: 1, reps: 15 },
    summary: 'Gentle rotation of the lower back, lying on your back with knees together.',
    steps: [
      'Lie on your back, knees bent and together, feet flat on the floor.',
      'Rest your arms out to the sides to keep your shoulders down.',
      'Let both knees sway slowly to one side, as far as is comfortable.',
      'Come back through the middle and sway to the other side. Left plus right is 2 reps.',
    ],
    easier: 'Make the movement smaller, or put a pillow on each side to rest the knees on.',
    harder: 'Hold 3 seconds at each side and breathe out, or lift your feet slightly off the floor.',
  }),
  ex({
    id: 'm-knee-chest', name: 'Knee to chest', listId: 'mobility', anim: 'knee-to-chest-straight',
    metric: 'time', perSide: true, goal: { sets: 1, secs: 15 },
    summary: 'Stretch for the lower back and buttock, with the other leg straight.',
    steps: [
      'Lie on your back with both legs straight.',
      'Bring one knee towards your chest and hold it with both hands.',
      'Keep the other leg long and relaxed on the floor.',
      'Hold, then switch to the other knee.',
    ],
    easier: 'Hold behind the thigh instead of on the knee, and pull less far. You can bend the other leg.',
    harder: 'Pull the knee slightly towards the opposite shoulder to reach deeper into the buttock.',
  }),
  ex({
    id: 'm-knee-drops', name: 'Seated knee drops', listId: 'mobility', anim: 'seated-knee-drops',
    perSide: true, goal: { sets: 1, reps: 10 },
    summary: 'Rotation for the hips and lower back, sitting on the floor. A bit like knee rocks, but upright.',
    steps: [
      'Sit on the floor with your feet flat on the ground and your knees bent and apart.',
      'Lean back a little and put your hands on the floor behind you.',
      'Let both knees drop slowly to one side, towards the floor, as far as is comfortable.',
      'Bring them back up through the middle and drop them to the other side. Do 10 to each side.',
    ],
    easier: 'Make the movement smaller, or sit against a wall or sofa for support.',
    harder: 'Go slower and hold 3 seconds at each side, or lift your hands and sit upright without support.',
  }),
  ex({
    id: 'm-9090-lean', name: '90/90 lean forward', listId: 'mobility', anim: 'ninety-ninety-lean',
    perSide: true, goal: { sets: 1, reps: 10 },
    summary: 'Hip mobility. Seated with the front leg and the back leg both bent at 90 degrees.',
    steps: [
      'Sit on the floor. Front leg bent at 90 degrees in front of you, back leg bent at 90 degrees behind you.',
      'Sit up tall with a long back.',
      'Lean forward over the front shin from the hips, keeping the back straight.',
      'Come back up. After the reps, switch legs and repeat.',
    ],
    easier: 'Put a cushion under your buttocks, or support yourself with your hands.',
    harder: 'Hold the forward position 3 seconds, or reach your arms forward.',
  }),
  ex({
    id: 'm-9090-ankle', name: '90/90 back ankle lift', listId: 'mobility', anim: 'ninety-ninety-ankle',
    perSide: true, goal: { sets: 1, reps: 10 },
    summary: 'Same 90/90 position: lift the ankle of the back leg while its knee stays down (internal rotation of the hip).',
    steps: [
      'Sit in the 90/90 position, hands on the floor beside you for support.',
      'Keep the knee of the back leg on the floor.',
      'Lift the ankle of the back leg up as far as you can, then lower it.',
      'After the reps, switch legs and repeat.',
    ],
    easier: 'Lean back more on your hands, and make the lift smaller.',
    harder: 'Hold the ankle at the top for 2–3 seconds, or sit upright without hands.',
  }),
  ex({
    id: 'm-cat-cow', name: 'Cat–cow with pelvic tilt', listId: 'mobility', anim: 'cat-cow',
    goal: { sets: 1, reps: 20 },
    summary: 'Moves the spine through flexion and extension, led by tilting the pelvis.',
    steps: [
      'Start on hands and knees: hands under shoulders, knees under hips.',
      'Tilt your pelvis under and round your back up towards the ceiling, head down.',
      'Tilt your pelvis the other way, let your belly sink and lift your chest.',
      'Start each movement from the pelvis and let the rest of the spine follow.',
    ],
    easier: 'Make the movement smaller and only tilt the pelvis.',
    harder: 'Move very slowly, one vertebra at a time, and pause at each end.',
  }),
  ex({
    id: 'm-press-up', name: 'Prone press-up', listId: 'mobility', anim: 'prone-press-up',
    goal: { sets: 1, reps: 15 },
    summary: 'Back extension: push up through the arms while the pelvis stays on the floor.',
    steps: [
      'Lie on your stomach with your hands under your shoulders.',
      'Push your upper body up while your pelvis stays on the floor.',
      'Let your lower back relax and sag. Breathe out at the top.',
      'Lower slowly. Stop if pain spreads further down the leg.',
    ],
    easier: 'Stay on your forearms instead of straight arms.',
    harder: 'Hold the top position for 3–5 seconds and breathe out fully.',
  }),
  ex({
    id: 'm-hip-flexor', name: 'Hip flexor stretch', listId: 'mobility', anim: 'hip-flexor-stretch',
    metric: 'time', perSide: true, goal: { sets: 1, secs: 30 },
    summary: 'Half-kneeling stretch for the front of the hip of the back leg (the hip flexor).',
    steps: [
      'Kneel on one knee, the other foot flat in front of you, hands on your hips.',
      'Tighten your buttocks and tilt your pelvis slightly under.',
      'Shift your hips forward until you feel a stretch at the front of the back hip.',
      'Keep your upper body upright. Hold, then switch sides.',
    ],
    easier: 'Put a cushion under the knee and move forward less far.',
    harder: 'Raise the arm on the kneeling side overhead and lean a little to the other side.',
  }),
  ex({
    id: 'm-side-bend', name: 'Seated side bend', listId: 'mobility', anim: 'seated-side-bend',
    metric: 'time', goal: { sets: 5, secs: 10 },
    summary: 'Seated on a box with a straight back, bend to the right to open space between the vertebrae on the left.',
    steps: [
      'Sit on a box or chair with both feet on the floor and a straight back.',
      'Bend sideways to the right, as if sliding your right hand down the side.',
      'Feel the left side of your lower back open up. Hold 10 seconds.',
      'Come back up slowly. Repeat 5 times.',
    ],
    easier: 'Bend less far, and support yourself with a hand on your thigh.',
    harder: 'Reach the left arm over your head as you bend.',
  }),
  ex({
    id: 'm-nerve-glide', name: 'Nerve glide on back', listId: 'mobility', anim: 'supine-nerve-glide',
    perSide: true, goal: { sets: 1, reps: 15 },
    summary: 'Sciatic nerve glide. A mild pull is fine; sharp or lasting pain is not.',
    steps: [
      'Lie on your back with both legs straight.',
      'Lift one leg to 90 degrees at hip and knee, holding behind the knee with both hands.',
      'Straighten the knee. When it is (nearly) straight, pull your foot towards you.',
      'Relax the foot and bend the knee again. After the reps, switch legs.',
    ],
    easier: 'Leave out the foot movement, or straighten the knee only partly.',
    harder: 'Lift the head towards the chest as you straighten the leg.',
  }),

  // ---------- Strength (one round = the whole list; do 2 rounds) ----------
  ex({
    id: 's-bridge-ext', name: 'Glute bridge with leg extensions', listId: 'strength', anim: 'bridge-march',
    goal: { sets: 1, reps: 10 },
    summary: 'Glute bridge, and at the top straighten one leg, then the other, before lowering.',
    steps: [
      'Lie on your back, knees bent, feet hip-width apart.',
      'Squeeze your buttocks and lift your hips into a bridge.',
      'At the top, straighten one leg, put it back, then straighten the other.',
      'Keep the hips level the whole time. Lower down. That is 1 rep.',
    ],
    easier: 'Do a normal bridge without the leg extensions, or only lift the heel.',
    harder: 'Hold each straight leg for 3 seconds, or put your feet on a step.',
  }),
  ex({
    id: 's-dead-bug', name: 'Dead bug with knee press', listId: 'strength', anim: 'dead-bug-press',
    perSide: true, goal: { sets: 1, reps: 10 },
    summary: 'One leg at a time, while one hand presses into the opposite knee.',
    steps: [
      'Lie on your back, hips and knees bent to 90 degrees, lower back gently on the floor.',
      'Press your right hand into your left knee (the knee pushes back).',
      'Keep pressing while you straighten and lower your right leg, then bring it back up. That is 1 rep.',
      'Do all reps on this side, then switch: left hand on right knee, left leg moves.',
    ],
    easier: 'Lower the leg less far, or keep the moving knee bent and tap the heel down.',
    harder: 'Slow the lowering to 4 seconds and press harder into the knee.',
  }),
  ex({
    id: 's-prone-lift', name: 'Opposite arm and leg lift on stomach', listId: 'strength', anim: 'prone-opposite-lift',
    perSide: true, goal: { sets: 1, reps: 10 },
    summary: 'Lying on your stomach with hands in front: lift the opposite arm and leg.',
    steps: [
      'Lie on your stomach, arms stretched out in front, forehead down.',
      'Lift your left arm and right leg a little off the floor, then lower them.',
      'Do 10, then switch: right arm and left leg, 10 times.',
      'Keep your neck long and look at the floor.',
    ],
    easier: 'Lift only the arm or only the leg, or put a pillow under your belly.',
    harder: 'Hold each lift for 3 seconds, or hold light weights.',
  }),
  ex({
    id: 's-bear-band', name: 'Bear hover with band', listId: 'strength', anim: 'bear-hover-band',
    perSide: true, goal: { sets: 3, reps: 10 },
    summary: 'Stationary bear crawl with a band around the thighs: turn one knee out and up against the band.',
    steps: [
      'Hands and knees, band around the thighs just above the knees.',
      'Lift your knees just off the floor. Keep the back flat.',
      'Turn one leg out and up against the band, then bring it back.',
      'Alternate sides. 10 per side is one set.',
    ],
    easier: 'Keep the knees on the floor, or use a lighter band.',
    harder: 'A stronger band, or a slow 3-second hold at the top.',
    notes: 'Equipment: resistance band around the thighs.',
  }),
  ex({
    id: 's-clamshell', name: 'Banded clamshells', listId: 'strength', anim: 'clamshell-band',
    perSide: true, goal: { sets: 1, reps: 12 },
    summary: 'Lying on your side with a band just above the knees: open the hips by lifting the top knee.',
    steps: [
      'Lie on your side, band just above the knees, hips and knees bent, feet together.',
      'Rest your head on your lower arm and put your top hand on the floor in front of you.',
      'Keep your feet together and lift the top knee against the band. Do not let your pelvis roll back.',
      'Lower the knee slowly. Do 12, then switch sides.',
    ],
    easier: 'Use a lighter band or no band, or open the knee less far.',
    harder: 'A stronger band, or hold the knee open for 3 seconds.',
    notes: 'Equipment: resistance band just above the knees.',
  }),
  ex({
    id: 's-side-plank', name: 'Side plank with weight reach', listId: 'strength', anim: 'side-plank-thread',
    perSide: true, useKg: true, goal: { sets: 2, reps: 10 },
    summary: 'Side plank holding a weight: reach it up to the ceiling, then bring it under your body.',
    steps: [
      'Side plank on your forearm, elbow under your shoulder, body in a line.',
      'Hold a weight in your top hand and reach it up towards the ceiling.',
      'Bring the weight down and under your body, turning your chest towards the floor.',
      'Reach up again. Do 10, then switch sides.',
    ],
    easier: 'Put your bottom knee down, or use no weight.',
    harder: 'Use a heavier weight, or lift the top leg.',
    notes: 'Equipment: a dumbbell or kettlebell. Log the weight in kg.',
  }),
];

export function programme(today) {
  return PROGRAMME.map((e, i) => ({ ...e, order: i, createdAt: today }));
}
