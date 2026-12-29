# The library model

Builds everything the login pages load from `web/public/library/exterior`.

1. **Blender 5.0**, portable is fine. Nothing here needs a graphics card.
2. **Source materials**, all CC0 from [Poly Haven](https://polyhaven.com), one folder each in an assets directory:
   `sky_4k.hdr` and `sky_tm.jpg` (belfast_sunset_puresky); `red_brick`, `granular_concrete`, `concrete_wall_008`,
   `concrete_tiles_02`, `floor_pavement`, `leafy_grass` (2k `Diffuse.jpg`, `nor_gl.jpg`);
   `jacaranda_tree`, `tree_small_02`, `searsia_lucida`, `shrub_04` (1k glTF).
3. Bake, cut out the trees, pack, then photograph the result:

```
blender -b --factory-startup -P exterior.py -- <assets> <work> bake 2048 2048 64
CUT_PX=3 blender -b --factory-startup -P exterior.py -- <assets> <work> trees 32
node pack.cjs <assets> <work>
node posters.cjs <playwright module>
```

`... preview 60 16` renders a quick picture from the login camera; `BARE=1` leaves the trees out. Give Blender absolute paths.
After a change to the building alone, `bake 2048 2048 64 building,verts` is enough, in a work folder that still has the last `Lawn.npy`,
`Paving.npy`, `cuts.json` and `cut_*.png`.

Every room behind a window is fitted out like the lobby, simpler: `room()` and `cabinet()` use its laminate, slats, lights and tables, and the
genres of `interior.json`. No two rooms may share a wall in the same place: each would shut out the other's light, and both bake black.

The design follows a reference render of a modern brick university building; the model, layout and sign are our own.
The door leaves are separate nodes, `DoorLeft` and `DoorRight`, with their origins on the hinges.
If the sun or sky turns (`SUN_AZ`, `SUN_EL`, `SKY_ROT`), update `TO_SUN` in `materials/baked.ts` and `TURN` in `pack.cjs` too.

# The lobby

Scene 3 is scene 2's lobby in full detail, not another room: `interior.py` rebuilds the lobby of `exterior.py` in the same
place, with its shelves made into genre cabinets, and the page draws it instead of the coarse one from the first frame.
It is black and white laminate, plain colours, under a grey ceiling with black slats and lines of light. `node floor.cjs <assets>` makes
its stone tiles and rugs once, from `granular_concrete` above.
The ceiling's lines of light are peach, as the evening light on the lawn outside (`line` in `interior.py`; `line:vertex` in `looks.ts` is how they look themselves), the desk's, shelves' and tables' lamps neutral white. `DIM` turns them all down or up for a bake; `balance` in `interior.json` sets the exposure without one.
The files are in `web/public/library/interior`; `/library` is only the address a signed-in reader has while standing in it.

```
blender -b --factory-startup -P interior.py -- <assets> <work> map 64
blender -b --factory-startup -P interior.py -- <assets> <work> model 96
blender -b --factory-startup -P interior.py -- <assets> <work> around 48
node pack-interior.cjs <assets> <work>
```

`web/features/library3d/data/interior.json` describes the room and the genres, and both Blender and the page read it.
To add, move or restyle a cabinet, edit its entry there, run the four commands again, then
`node --test features/library3d/CameraController/hall.test.mjs` from `web/`, which walks every route between cabinets
and fails if one comes within half a metre of a shelf or a wall. A new label or sign needs no bake.

Right of Mystery the page puts the reader's own cabinet, `mine` in `interior.json`, made of Biography's frame
(`scenes/InteriorScene/ownCabinet.ts`). A bake that changes Biography changes it too.

The titles on the spines come from `data/books.json`, forty to a genre. The `model` job leaves that many spines plain and
writes where they are to `spines.json`; the page prints the titles there. Changing a title needs no bake, changing how many does.
The glazed doors are the page's own (`scenes/InteriorScene/doors.ts`); `doors.test.mjs` beside it checks that no door meets a
book, a shelf or another door as it swings.
