# Trying equipment in the game

The [Bloodshot study](powder_kit.blood) is silent. The first two seconds show a boot, highback and two straps, the next two a sleeve. These parts are original. The board controls foot placement. The arms follow the game's bones and timing. There is no motion capture. Edited films do not give a continuous view of both bindings from a fixed camera.

Build outside this checkout. Bloodshot at this revision uses Blood 0.0.23. The game uses 0.0.25. On a Mac with Metal, start in the Japow folder.

```sh
study=$(mktemp -d)
git clone https://github.com/anomalyco/bloodshot "$study/bloodshot"
git -C "$study/bloodshot" checkout --detach 1be22ad94facd7ecb2c73957a625ab0b9914cab1
cp tools/model/powder_kit.blood "$study/bloodshot/src/examples/flagship/"
(
    cd "$study/bloodshot" || exit 1
    ./scripts/bloodshot setup --no-oidn
    ./scripts/bloodshot verify powder_kit
    ./target/powder_kit --kit-glb
    ./target/powder_kit --render target/japow-gear.mp4 --size 1280x720
)
git show 6ca4f45:src/engine/japow.wasm > "$study/old.wasm"
bun tools/model/convert.ts "$study/bloodshot/target/gear.glb" tools/shots/kit "$study/old.wasm"
```

The [converter](convert.ts) reads the six meshes in this scene. Coordinates are in metres with Y up, toes toward positive Z and the origin at the footbed. Check the node matrices, interleaved strides, units, normals and winding. Place the boots 52 cm apart. The sleeve shares the clavicle, arm and forearm bones. Reverse winding on the mirrored side. Carry over the material and how much sky reaches it. The game never loads the converted files.

With the dev server running, use `node tools/browser/smoke.mjs gear`. The [test](../browser/gear.mjs) substitutes one part at a time in the player's vertex array. The shadow uses the same model. Match the poses and draw counts. Inspect the sheets beside `kit.json`, with particular attention to cuff contact, the elbow and the top of the highback. The distance sheets have three 800 × 500 views each. The difference count uses a change of at least eight levels in at least one colour channel.

## Results on the linked turn build

With the original player at 33,150 vertices and 65,902 triangles, the boot conversion gave 33,252 and 62,758. The sleeve conversion gave 31,972 and 63,215. The two boots together would add about 148 kB compressed with gzip. The sleeves would add 67 kB. These are separate trial buffers. The sizes exclude loading code.

The boot changed 458 pixels out of 1,200,000 at chase distance, the sleeve 2,040. The heel cup read more clearly on close inspection. The sleeve bent in repeated rings and showed a stiff shoulder seam. Keep the highback profile and the overlapping straps as references. Keep the jacket continuous at the shoulder. Render the parts from Blood and paint them in board and body coordinates. The GLB and the reference film stay out of the game.
