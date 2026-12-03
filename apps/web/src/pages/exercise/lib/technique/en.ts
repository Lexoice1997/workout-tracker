// apps/web/src/pages/exercise/lib/technique/en.ts — exercise technique (EN). Key — exercises.media_slug
import type { TechniqueBook } from './technique.types';

export const TECHNIQUE: TechniqueBook = {
  'pull-up': {
    steps: ['Grip slightly wider than shoulders, hang on straight arms, pull shoulders down.', 'Drive elbows to your ribs until your chin clears the bar.', 'Lower under control to straight arms.'],
    mistakes: ['Swinging and kicking.', 'Partial range: not straightening arms at the bottom.'],
  },
  'lat-pulldown': {
    steps: ['Sit, lock thighs under the pads, grip wider than shoulders.', 'Lean back slightly and pull the bar to your upper chest, squeezing shoulder blades.', 'Return slowly to straight arms, letting the lats stretch.'],
    mistakes: ['Pulling behind the neck.', 'Leaning far back and turning it into a swing.'],
  },
  'close-grip-pulldown': {
    steps: ['Take the close-grip handle, sit with thighs under the pads.', 'Pull to your lower chest, elbows along your sides.', 'Release under control to a full lat stretch.'],
    mistakes: ['Pulling with the biceps only.', 'Jerking the torso back.'],
  },
  'one-arm-dumbbell-row': {
    steps: ['Knee and hand on the bench, flat back parallel to the floor.', 'Row the dumbbell to your hip, elbow travelling back along the body.', 'Lower to a full arm extension.'],
    mistakes: ['Twisting the torso to heave the weight.', 'Rounding the lower back.'],
  },
  'seated-cable-row': {
    steps: ['Sit, feet braced, knees soft, back straight.', 'Pull the handle to your belly, squeeze shoulder blades, chest up.', 'Reach forward again without slouching.'],
    mistakes: ['Rocking back and forth.', 'Shrugging shoulders to the ears.'],
  },
  'machine-row': {
    steps: ['Set the seat so the handle is at chest height, chest on the pad.', 'Row with one arm, elbow back, shoulder blade to the spine.', 'Release slowly into a stretch.'],
    mistakes: ['Lifting the chest off the pad.', 'Short range of motion.'],
  },
  'chest-supported-row': {
    steps: ['Lie chest-down on an incline bench, dumbbells in straight arms.', 'Row to your hips, squeezing shoulder blades.', 'Lower under control to straight arms.'],
    mistakes: ['Lifting the chest off the bench.', 'Flaring elbows to 90° (shifts work to rear delts).'],
  },
  'barbell-row': {
    steps: ['Hinge with a flat back to 30–45° above the floor, knees soft.', 'Row the bar to your lower belly, elbows back.', 'Lower to straight arms, keeping the hinge.'],
    mistakes: ['Rounding the lower back.', 'Standing up a bit more on every rep.'],
  },
  'hammer-curl': {
    steps: ['Stand tall, dumbbells in a neutral grip (palms facing each other).', 'Curl up with elbows pinned to your sides.', 'Lower slowly to nearly straight arms.'],
    mistakes: ['Swinging the torso.', 'Letting elbows drift forward.'],
  },
  'dumbbell-curl': {
    steps: ['Stand tall, dumbbells at your sides, palms forward.', 'Curl to the top, elbows still.', 'Lower under control, don’t drop the weight.'],
    mistakes: ['Cheating with the body.', 'Not extending fully at the bottom.'],
  },
  'barbell-curl': {
    steps: ['Underhand grip at shoulder width, elbows pinned.', 'Curl the bar to your chest by bending the elbows only.', 'Lower slowly to nearly straight arms.'],
    mistakes: ['Using back and knees.', 'Moving elbows back or forward.'],
  },
  'preacher-curl': {
    steps: ['Sit with upper arms flat on the preacher pad, EZ bar underhand.', 'Curl to the top without lifting the arms off the pad.', 'Lower slowly, don’t snap the elbows straight.'],
    mistakes: ['Dropping the weight at the bottom — risky for the elbow.', 'Lifting arms off the pad.'],
  },
  'standing-calf-raise': {
    steps: ['Balls of the feet on the platform, heels hanging, shoulders under the pads.', 'Rise as high as you can, pause for a second.', 'Lower heels below the platform into a stretch.'],
    mistakes: ['Short bouncy reps without a stretch.', 'Bending the knees to help.'],
  },
  'pec-deck': {
    steps: ['Sit with your back flat, handles at chest height.', 'Bring arms together in front, elbows slightly bent.', 'Open slowly to a light chest stretch.'],
    mistakes: ['Opening too far — stress on the shoulder joint.', 'Lifting the back off the pad.'],
  },
  'machine-chest-press': {
    steps: ['Set the seat: handles at mid-chest, shoulder blades squeezed.', 'Press forward to nearly straight arms.', 'Return slowly to a chest stretch.'],
    mistakes: ['Shrugging and losing shoulder-blade position.', 'Dropping the weight on the way back.'],
  },
  'dumbbell-bench-press': {
    steps: ['Lie down, shoulder blades squeezed, feet planted, dumbbells over your chest.', 'Lower in an arc to the sides of your chest, elbows at 45–60°.', 'Press up, bringing the dumbbells together over your chest.'],
    mistakes: ['Flaring elbows to 90°.', 'Clanking dumbbells at the top and losing tension.'],
  },
  'incline-dumbbell-press': {
    steps: ['Bench at 30°, shoulder blades squeezed, dumbbells over your upper chest.', 'Lower to collarbone level, elbows at 45–60°.', 'Press up and slightly in.'],
    mistakes: ['Too steep an incline — mostly shoulders.', 'Lifting hips off the bench.'],
  },
  'barbell-bench-press': {
    steps: ['Lie with eyes under the bar, shoulder blades back and down, feet planted.', 'Grip slightly wider than shoulders, lower to the lower chest, elbows at 45–70°.', 'Press up and slightly back toward the rack, hips stay down.'],
    mistakes: ['Bouncing the bar off the chest.', 'Flaring elbows to 90° — shoulder stress.', 'Lifting hips off the bench.'],
  },
  'cable-crossover': {
    steps: ['Stand between the pulleys, step forward, slight forward lean.', 'Bring the handles together in an arc in front of your chest, elbows soft.', 'Open slowly to a chest stretch.'],
    mistakes: ['Bending the arms and turning it into a press.', 'Jerking the torso.'],
  },
  'push-up': {
    steps: ['Plank position, hands slightly wider than shoulders, body in a straight line.', 'Lower your chest to the floor, elbows at 45°.', 'Push back up without sagging the lower back.'],
    mistakes: ['Hips sagging.', 'Partial range of motion.'],
  },
  'dumbbell-fly': {
    steps: ['Lie on a bench, dumbbells over your chest, palms facing, elbows slightly bent.', 'Open the arms in an arc to a light chest stretch.', 'Bring them back the same way, as if hugging a barrel.'],
    mistakes: ['Too heavy and turning it into a press.', 'Lowering the dumbbells below shoulder level.'],
  },
  'hanging-leg-raise': {
    steps: ['Hang from the bar with active shoulders.', 'Raise your legs (straight or bent) with your abs, tilting the pelvis up.', 'Lower slowly without swinging.'],
    mistakes: ['Swinging like a pendulum.', 'Lifting with the hips only, no pelvic curl.'],
  },
  'ab-wheel': {
    steps: ['Kneel with the wheel under your shoulders, abs braced.', 'Roll forward keeping the lower back neutral.', 'Pull back with your abs. For a plank — hold a straight body line.'],
    mistakes: ['Sagging lower back.', 'Rolling out farther than your abs can handle.'],
  },
  'decline-crunch': {
    steps: ['Lie on a decline bench, feet secured.', 'Curl up, lifting shoulder blades and bringing chest toward hips.', 'Lower slowly, don’t flop onto the bench.'],
    mistakes: ['Pulling the head with the hands.', 'Jerking up with the hip flexors.'],
  },
  'back-extension': {
    steps: ['Set up in the machine, pads under the hips, weight at your chest.', 'Lower the torso with a flat back.', 'Rise to a straight body line, squeezing glutes.'],
    mistakes: ['Hyperextending the lower back at the top.', 'Jerking and using momentum.'],
  },
  'dumbbell-rdl': {
    steps: ['Stand tall, dumbbells in front of thighs, knees soft.', 'Push hips back, dumbbells slide along the legs, back flat.', 'Lower to a hamstring stretch and drive hips forward to stand.'],
    mistakes: ['Rounding the back.', 'Squatting instead of hinging.'],
  },
  'romanian-deadlift': {
    steps: ['Hold the bar at shoulder width, knees soft.', 'Push hips back, bar travels along the legs, back flat.', 'Lower to a hamstring stretch and return by extending the hips.'],
    mistakes: ['Rounding the lower back.', 'Letting the bar drift away from the legs.'],
  },
  'lying-leg-curl': {
    steps: ['Lie on the machine, pad above the heels, knees just past the bench edge.', 'Curl your legs to your glutes, hips pressed down.', 'Extend slowly to nearly straight legs.'],
    mistakes: ['Lifting hips off the bench.', 'Dropping the weight.'],
  },
  'seated-leg-curl': {
    steps: ['Sit with the pad on your lower shins, thighs locked in.', 'Curl your legs under the seat as far as possible.', 'Return slowly without letting the weight drop.'],
    mistakes: ['Lifting thighs off the seat.', 'Short range of motion.'],
  },
  'deadlift': {
    steps: ['Feet hip-width, bar over mid-foot, grip just outside the knees.', 'Flat back, chest up, brace and push the floor away with your legs.', 'Bar slides up the legs; stand tall at the top without leaning back.'],
    mistakes: ['Rounding the lower back.', 'Yanking the bar without taking the slack out.', 'Letting the bar drift away from the legs.'],
  },
  'bulgarian-split-squat': {
    steps: ['Stand facing away from a bench, back foot on it, dumbbells in hand.', 'Lower until the front thigh is parallel to the floor.', 'Drive up through the front leg.'],
    mistakes: ['Front knee caving in.', 'Stance too short — the heel lifts.'],
  },
  'dumbbell-lunge': {
    steps: ['Stand tall, dumbbells in hand.', 'Take a long step forward and lower until the back knee nearly touches the floor.', 'Push off the front foot and return.'],
    mistakes: ['Knee caving in.', 'Leaning the torso forward.'],
  },
  'goblet-squat': {
    steps: ['Hold a dumbbell at your chest, feet slightly wider than shoulders, toes out a bit.', 'Squat with elbows between the knees, back straight.', 'Stand up pushing through the whole foot.'],
    mistakes: ['Heels lifting.', 'Knees caving in.'],
  },
  'leg-press': {
    steps: ['Sit with the lower back pressed in, feet shoulder-width on the platform.', 'Lower the platform until knees bend to about 90°.', 'Press up without locking the knees.'],
    mistakes: ['Hips lifting off the seat at the bottom.', 'Locking out the knees at the top.'],
  },
  'barbell-squat': {
    steps: ['Bar on the upper traps, feet shoulder-width, toes slightly out.', 'Breathe in, brace and sit back and down.', 'Reach parallel or below and stand up keeping a flat back.'],
    mistakes: ['Knees caving in.', 'Heels lifting, weight on the toes.', 'Lower back rounding at the bottom.'],
  },
  'leg-extension': {
    steps: ['Sit with the pad on your shins near the feet, knees aligned with the pivot.', 'Extend to nearly straight legs, pause at the top.', 'Lower slowly.'],
    mistakes: ['Jerking and dropping the weight.', 'Lifting hips off the seat.'],
  },
  'seated-dumbbell-press': {
    steps: ['Sit on a bench with back support, dumbbells at shoulder height.', 'Press up, bringing the dumbbells together overhead.', 'Lower to ear level or slightly below.'],
    mistakes: ['Big arch in the lower back.', 'Lowering too deep with flared elbows.'],
  },
  'overhead-press': {
    steps: ['Bar on your chest, grip slightly wider than shoulders, glutes and abs tight.', 'Press up, moving the head back, then through under the bar.', 'Arms straight at the top, bar over mid-foot.'],
    mistakes: ['Arching the lower back.', 'Using the legs (that’s a push press).'],
  },
  'lateral-raise': {
    steps: ['Stand tall, dumbbells at your thighs, elbows slightly bent.', 'Raise arms out to the sides to shoulder height.', 'Lower slowly, don’t drop them.'],
    mistakes: ['Swinging the torso.', 'Going above shoulder height and shrugging.'],
  },
  'reverse-pec-deck': {
    steps: ['Sit facing the machine, chest on the pad, handles in front.', 'Open arms back in an arc to shoulder line.', 'Return slowly.'],
    mistakes: ['Squeezing shoulder blades instead of working the rear delts.', 'Jerking the torso.'],
  },
  'face-pull': {
    steps: ['Rope at face height, overhand grip.', 'Pull the rope to your face, splitting the ends, elbows high and wide.', 'Pause and return slowly.'],
    mistakes: ['Dropping the elbows — it becomes a row to the chest.', 'Leaning back.'],
  },
  'dips': {
    steps: ['Support on the bars with straight arms, torso upright.', 'Lower until your upper arm is parallel to the floor.', 'Press up to straight arms.'],
    mistakes: ['Going too deep — shoulder joint stress.', 'Swinging the legs.'],
  },
  'rope-pushdown': {
    steps: ['Face the high pulley, rope in hand, elbows pinned to your sides.', 'Extend the arms down, split the rope ends at the bottom.', 'Return to 90° at the elbow, elbows still.'],
    mistakes: ['Elbows drifting back and forth.', 'Leaning the body onto the weight.'],
  },
};
