# Riding in practice

The ordinary run keeps its own rules. A local ride adds `TRAINING` and uses `RIDING` for fences, wear and falls. The test harness can use `PRACTICE` for a long descent with recovery. Neither training path produces a leaderboard recording.

## Read the trace

Run `bun tools/browser/lines.ts /tmp/original.wasm` with the original build, then `bun tools/browser/forces.ts`. Each CSV in `tools/shots/lines/standard/` has a companion under `practice/` with the same controls. `forces.json` identifies both builds and the frames to inspect. Use the same input time for a replay and the same feature and entry speed to compare a changed line. After the paths diverge, a frame number alone does not match the terrain.

Positions are in metres, time in seconds and angles in radians. A positive turn is to the right as seen from behind. Gravity acts along negative Y. The ground falls toward negative Z. The nose stays the nose in switch.

- `x,y,z` follow the centre of the running surface. The camera, legs and board can move around it. `nose,front,rear,tail` are centreline clearances before the two end bones add flex. The contact tests use the bent mesh.
- `speed` includes the vertical component. The number on screen uses horizontal speed. `slip` is velocity across the path on the local tangent. `yaw` and the signed radius come from successive horizontal velocities. A blank radius is straight.
- `push` is the signal used by the pose. In the original ride it can go negative to hold the board down on a roll. `normal` measures available compressive support. All loads are divided by mass, in m/s². Energy is in J/kg.
- The four `rise` columns give the relief at the contact points relative to a tangent. `load` gives the reaction at the same four points. `boot` gives the two loads at the bindings. The original ride does not solve for these loads. Its trace shows the distribution that would support the existing ride.

## Board and snow

Measure at the ends of the running length, 55.5 cm from the waist, and under the binding centres, 26 cm to either side. Read the actual height field under the edge. For each cross section, a short spring can push up. Solve for heave and pitch so that the four forces sum to the support and give the requested moment about the waist. Drop a spring that would have to pull and solve again. The desired centre stays between the feet so two stations suffice. The boot loads give the same total and moment. The checks allow 0.001 m/s² and 0.001 m²/s² for rounding, under one part in 9,000 of gravity and its moment at one metre.

A [binding measurement study](https://www.jstage.jst.go.jp/article/sposun/26/2/26_2_233/_article/-char/en) distinguishes the reaction at the two feet from bending and twisting the board. A [study of snowboard sidecut](https://link.springer.com/article/10.1007/s12283-022-00380-7) looks at how the edge carries load along its length. Those are reasons to measure the quantities separately. The four springs are a game approximation. The values below are tuning choices. They are not measurements of a rider in a film.

At rest a section near one tip takes 14% of the support on firm snow and 27% in soft snow. The effective spring travel at one gravity goes from 18 to 160 mm. The intent shifts forward on entry and aft in deep snow. A press can bring the centre over a binding. The opposite boot still stays in the binding when it carries no load.

The native checks vary four heights independently, then the balance point, support and firmness. They also add a constant and a slope to the readings and turn the board round. The pressure must mirror. Absolute elevation and uniform pitch cannot move the load from one foot to the other.
