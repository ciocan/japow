# Japow

An arcade snowboarding game about how hard you dare to carve. This is the language the design uses.

## Language

**Run**:
One ride, from dropping in to the fall that ends it.
_Avoid_: Game, round, level

**Practice**:
An unranked run on the same mountain each time. Real falls end the run. The score stays on the screen and leaves no record.
_Avoid_: Tutorial, sandbox

**Dev mode**:
A counter for Practice. FPS is how often the browser calls the game to draw a frame. The report measures one attempt. Only the player can copy it. A separate preview can steer through powder for 64 seconds. It starts only when asked and keeps going after falls.

**Board setup**:
The board, lead foot and stance for practice. A twin rides either end first. A powder board has a wide nose and the bindings further back. A duck stance points both feet out. A forward stance points both toward the nose.

**Resort**:
A real mountain that the game rides from survey data, such as Mount Isola at Rusutsu. It has no score and no end.
_Avoid_: Level, map (that is the file it is made from)

**Piste**:
A named way down a resort, such as Heavenly Ridge A.
_Avoid_: Run (that is one ride), trail, course

**Other rider**:
Somebody else who rides the same resort at the same time, and whom the page draws. In a sentence that is clear, "the others".
_Avoid_: Ghost (that would be a recording), opponent, enemy, remote player

**Jacket**:
The two colours that a player wears for the others. Everybody has one of 16, and keeps it.
_Avoid_: Skin, outfit, avatar

**Dot**:
A rider on the small map or in the view from above. On the small map it has the colour of their jacket.
_Avoid_: Marker, pin, blip

**Live server**:
The program in `live/` that passes on where the others are. Without it a resort is ridden alone.
_Avoid_: Backend, game server, multiplayer server

**Updates**:
The page that tells players what changed and when. It also opens the last season's scores.
_Avoid_: Changelog, release notes

**Stats**:
What the pages count about how the game is used. The About page says what is in them, and has the switch that turns them off.
_Avoid_: Analytics, tracking, telemetry

**Visit**:
One load of the page, until it is closed or loaded again. It can have many runs.
_Avoid_: Session

**Pass**:
What the server gives a browser that Cloudflare Turnstile took for a real one. A run is only ranked with one. A ticket is something else: it names the mountain of one run.
_Avoid_: Token, captcha, session

**Great gate**:
The large torii 1,200 m down the course, where the mountain reaches its hardest. Reaching it is the goal of a run, not the end of one.
_Avoid_: Finish line, final gate

**Daily mountain**:
The one course that everybody who shares a date can ride, as often as they like. It keeps its own best score for that day.
_Avoid_: Challenge, event, daily run

**Season**:
The time that scores can be compared under the same rules. When the ride or points change enough to make that unfair, both lists and personal bests start fresh. Earlier seasons keep their scores.
_Avoid_: All-time (the list covers one season)

**Edge control**:
The main skill of the game: choosing how far to lean at each moment without falling.
_Avoid_: Balance, steering skill

**Lean**:
How far the rider is tipped over onto an edge. More lean turns tighter.
_Avoid_: Tilt, angle

**Edge limit**:
The most lean the snow will hold at this moment. It changes with the rider's speed, the snow, how hard they are pressed into it and how worn the edge is.
_Avoid_: Grip, max lean

**Wear**:
How far holding a deep lean has brought the edge limit down. Easing off or swapping edges clears it.
_Avoid_: Heat, load, stamina

**Clean carve**:
A deep carve finished without a skid. It builds speed.
_Avoid_: Perfect turn, good carve

**Link**:
Starting a clean carve on the other edge soon enough that it builds on the last one.
_Avoid_: Combo, streak

**Skid**:
The short moment after crossing the edge limit when the board drifts sideways and the rider can still recover.
_Avoid_: Slide (that is riding a rail), slip, wobble

**Save**:
Easing off during a skid in time to keep riding.
_Avoid_: Recovery, catch

**Wash-out**:
A fall from staying past the edge limit until the skid runs out.
_Avoid_: Slip, slide, over-carve

**Edge catch**:
A fall from yanking onto the other edge during a skid.
_Avoid_: Trip, stumble

**Bad landing**:
A fall from coming down with a trick too far from finished.
_Avoid_: Bail, crash landing

**Hit**:
A fall from riding into something solid, such as a fence, a tree or the side of a rail.
_Avoid_: Crash (that is any fall), collision

**Chunk**:
A 60 m piece of course built around one decision, with a safe line and a risky line.
_Avoid_: Segment, section, obstacle

**Hard pair**:
Two chunks that are harder back to back than apart, because the first leaves the rider badly placed for the second.
_Avoid_: Combo, trap

**Wave**:
Four chunks in a row, about 12 seconds, that build to a peak. Most open with a rest.
_Avoid_: Stage, level, phase

**Zone**:
The setting for one wave: its snow, light and scenery. It never decides what the chunks ask.
_Avoid_: Level, biome

**Safe line**:
The route through a chunk that asks the least of the rider. It never needs a jump, needs only a gentle lean early in a run, and has no birds.
_Avoid_: Easy route, natural line

**Risky line**:
The harder route through the same chunk. Birds wait on it.
_Avoid_: Hard route, bonus path

**Flock**:
The birds following the rider. It is the only thing that multiplies the score, and every skid scares off half of it.
_Avoid_: Multiplier, combo

**Score**:
Distance, clean carves and air, multiplied by the flock. It is the one number a run is judged by.
_Avoid_: Points total, gates passed
