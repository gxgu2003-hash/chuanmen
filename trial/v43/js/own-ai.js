// 用自己的 AI: a text to give to any AI chat (with photos, if there are any), and what comes back, read and checked.
// It costs 串门 nothing. The answer has the same form as that of our own server function (supabase/functions/read-room), except that
// a whole room comes in one piece: every item brings its own shapes. from-photos.js checks both in the same way.
import { T, isEn } from './i18n.js';
import { h, toast } from './dom.js';
import { roomOf, thingOf, landFrom, personOf } from './from-photos.js';
import { WINDOW_STYLES, DOOR_STYLES, SIDE_STYLES } from './walls.js';
import { AROUND } from './surroundings.js';
import { FLOORS } from './floor-areas.js';
import { WAYS, LOW, HIGH } from './loft.js';
import { KINDS } from './furniture.js';
import { WHEN, DO } from './pet-days.js';

// What can be chosen comes from the lists of 编辑房间 itself, so a new look is in the text at once. A new kind of thing (as lofts and inner walls once were)
// needs its own words here and its own lines in from-photos.js (roomOf). bun test/prompt.js
const ids = (list) => list.map(([id]) => `"${id}"`).join(' | ');

const TYPES = 'bed, desk, computer, chair, bookshelf, wardrobe, clothes_rack, drawers, storage_boxes, fridge, sofa, table, tv, record_player, speaker, instrument, printer_3d, notebook, knitting, calendar, map, picture, mirror, lamp, plant, rug, curtain, kitchen, bag, box, planter, tree, other';
const SHAPES = `Shapes ("parts"): each has its own thing's coordinates in metres: x to the right seen from its front, y up from its lower edge at 0, z toward its front; the middle of its footprint is x = 0, z = 0. So the back of a cupboard, the headboard of a bed and the backrest of a chair are at z = -d/2. Stay inside w, h and d.
- shape: "box", "cylinder", "cone" (a cylinder narrower at the top) or "ball". size: [x, y, z] before turning; a cylinder and a cone stand upright, y is their length. at: [x, y, z], the middle of the shape. turn: [x, y, z] in degrees, mostly [0, 0, 0].
- color: "#rrggbb" in daylight. finish: "matte", "shiny", "metal", "glass", or "glow" for lit lamps and screens.
- Shapes touch, nothing floats, and no two surfaces lie in exactly the same plane. No readable text, no people.`;
const MOVES = `- moves: an empty list, unless I say that it moves or should move. Then at most 8 entries, and what moves is built as separate shapes. parts: the numbers of the shapes that move, counted from 0 in the order of the list. at: a point in the thing's own coordinates.
  how: "spin" turns round and round about the axis through at; "swing" goes to and fro about it, by degrees to each side (a door turns at its hinge, a pendulum hangs from its at); "slide" goes by metres along the axis and back; "grow" becomes larger by a share and back (0.1 is a tenth); "blink" shows and hides.
  axis: "x" to the right, "y" up, "z" to the front. speed: how often a minute, minus for the other way; calm: a merry-go-round 4, a windmill 8, a pendulum 40. by: 0 for spin and blink. phase: 0 to 1, where in its round it starts. tap: true if it should only move after a tap.
  A shape may be in several entries; the entry that carries the others comes first. Everything fixed to a moving shape is in the same entry.`;
const EFFECTS = `- effects: small lights that fly, which the website draws itself; no shapes are needed for them. At most 4 entries. Never build sparks, water drops, snow or smoke out of shapes: use an effect.
  kind: "firework" (rockets that rise and burst high above, again and again), "fountain" (drops spray up and fall back), "sparkle" (glitter that twinkles in a cloud), "fall" (snow, petals, confetti), "rise" (bubbles, embers, magic dust going up), "orbit" (a bright ring that circles round) or "float" (fireflies that wander).
  at: the point it starts from, in the thing's own coordinates (the lights may fly far beyond w, h and d); the cloud of "sparkle", "fall", "rise" and "float" begins there and reaches height metres up. height and size in metres, size is the radius: a big firework has height 3.5 and size 1.5, a fountain height 0.8 and size 0.4, glitter around a thing its own height and a little more than half its width. every: seconds between two fireworks, 0.8 to 4, otherwise 1. colors: 1 to 6 bright ones, "#rrggbb".`;
const name = () => (isEn ? 'in English, at most 3 words' : 'in Chinese, at most 8 characters');
const END = `Answer with the JSON only, in one code block, complete and valid: no comments, no "...", nothing left out. If you can make files, a .json file is just as good.`;
const said = (text, photos) => `${text.trim() ? `This is what I want:\n${text.trim()}\n\n` : ''}${photos ? `I am sending you photos of it together with this text. Follow the photos${text.trim() ? '; where my words differ from them, my words count' : ''}.\n\n` : ''}`;

// what: 'room', 'item', 'pet', 'land', 'shop' (a small building for the plaza), 'deco' (an ornament), 'edit' (one thing in a scene that is there: scene = adjust.js, describe) 'person' (my little person; now = how they look, if only something is to change) or 'habit' (what a pet likes to do) · text: what the owner wrote · photos: whether photos go along · place: 'indoor', 'outdoor' or ''
const PERSON = `The body is there already and can walk, sit and wave: a cute figure with a large round head, 1.16 m tall, standing with its feet at y = 0 and its arms hanging down, looking to +z. x is to the right seen from the front. Its measures in metres:
- head: a ball of radius 0.19 around [0, 0.95, 0]. The eyes are at [±0.068, 0.94, 0.172], the mouth at [0, 0.88, 0.178]: both are drawn already, keep them free.
- body: 0.28 wide and 0.19 deep, from y 0.40 to 0.75. A dress is wider below: 0.42 at y 0.26.
- arms: 0.09 thick, from the shoulder at [±0.17, 0.72, 0] straight down to the hand, a ball around [±0.17, 0.40, 0].
- legs: 0.12 thick around x = ±0.07, from y 0.42 down; the shoes are 0.11 wide, 0.07 high and 0.16 long, around [±0.07, 0.035, 0.025].

First choose what comes closest from what there is:
- skin, hair_color, top, bottom, shoes: "#rrggbb" in daylight. A creature or a robot may have any skin colour.
- hair: "long", "bob", "short", "bun", "tails", "curly", or "none" for a bald head, or when you build the hair yourself. Ready-made hair covers the head up to a radius of 0.21.
- wear: "overalls" (over a shirt in the colour top, trousers in the colour bottom), "tee" (a shirt and trousers), "hoodie", "dress" (top is its colour, bottom its belt). glasses: true for thin round glasses; build others, such as sunglasses, out of shapes.

Then parts: 0 to 40 shapes for everything that makes this person special and is not there yet: their own hairstyle, a fringe, a beard, a hat, ears, horns, earrings, a scarf, a collar, buttons, stripes, a print, a jacket, a skirt, a cape, a bag, wings, a tail, boots. Measured on the whole figure as above. Few, large and clear shapes look best; what is small is lost.
  of: what the shape moves with: "head", "body" (also bag, cape, skirt, tail), "arms" or "legs" (the side of x says which one; a sleeve or a boot is needed once on each side).
  Hair of your own: stretched balls and boxes around the head that overlap it, covering the top, the back and the sides, leaving the face open: nothing in front of z = 0.1 between y 0.84 and 1.02 except beard, glasses and the tips of a fringe. A hat sits on the head from y 1.06 up and is at least 0.42 wide.
  What lies on the clothes stands out 0.005 to 0.02 from the surface, so that it can be seen.`;
const personPrompt = (text, photos, now) => `Dress a small, toy-like 3D figure so that it ${now ? 'changes as I say' : 'looks like the person I mean'}, as JSON for a website. It is my little person in my small 3D house, and my friends should smile and say: that is you. It is a cute toy, not a portrait: hairstyle, colours, clothes and what I wear are what matters.

${now ? `This is how it looks now:\n${JSON.stringify(now)}\n\nKeep everything as it is except for what I ask, and answer with the whole JSON again.\n\n` : ''}${said(text, photos)}The JSON:
{ "found": true, "skin": "#f6d2b3", "hair": "none", "hair_color": "#2a2426", "wear": "tee", "top": "#fbf8f1", "bottom": "#33363d", "shoes": "#3a2a22", "glasses": false,
  "parts": [ { "of": "head", "shape": "cylinder", "size": [0.44, 0.1, 0.44], "at": [0, 1.12, -0.01], "turn": [-8, 0, 0], "color": "#b5502f", "finish": "matte" } ] }

${PERSON}
- shape: "box", "cylinder", "cone" (pointed at the top) or "ball". size: [x, y, z] before turning; a cylinder and a cone stand upright, y is their length. at: [x, y, z], the middle of the shape. turn: [x, y, z] in degrees.
- color: "#rrggbb" in daylight. finish: "matte", "shiny", "metal", "glass" or "glow".
- Nothing floats, no two surfaces lie in exactly the same plane, no readable text.

${END}
`;
export function promptFor(what, { text = '', photos = false, place = '', scene = null, now = null } = {}) {
  if (what === 'person') return personPrompt(text, photos, now);
  if (what === 'edit') return editPrompt(text, photos, scene);
  if (what === 'habit') return habitPrompt(text);
  if (what === 'land') return `Design the landscape around a small, toy-like 3D house, as JSON for a website: what one sees when one looks out from it. It should feel like the place I mean at a glance. The house itself is there already: do not build it.

${said(text, photos)}The JSON:
{ "found": true, "name": "…", "ground": "#8fa564",
  "flats": [ { "kind": "ring", "color": "#6fb7cc", "shiny": true, "side": "all", "near": 13, "far": 16 } ],
  "pieces": [ { "name": "…", "side": "back", "on": "land", "count": 30, "near": 12, "far": 40, "up": 0, "small": 0.8, "big": 1.4, "turned": "any", "w": 2, "h": 4, "d": 2,
    "parts": [ { "shape": "cylinder", "size": [0.3, 1, 0.3], "at": [0, 0.5, 0], "turn": [0, 0, 0], "color": "#6b4a38", "finish": "matte" }, { "shape": "cone", "size": [2, 3.2, 2], "at": [0, 2.4, 0], "turn": [0, 0, 0], "color": "#c8643a", "finish": "matte" } ] } ] }

The house stands in the middle on flat ground. One looks at it from the south-east and from above, and can turn. So the north and the west lie behind the house: what is tall and matters most belongs there. The website puts everything in its place: build ONE model of each kind and say how many there are, how far away and on which side; it spreads them and makes some larger and some smaller.

- ground: the colour of the ground in daylight, "#rrggbb": grass, sand, snow, moss, paving.
- flats: 0 to 3 flat areas on the ground. kind: "sea" is open water behind the house in the north and the west, from near outwards to the horizon; "lake" is one round area on its side, as wide as from near to far (a pond, a square, a field); "ring" goes all around the house from near to far (a river, a road, a belt of flowers). shiny: true for water and ice. near and far: metres from the middle of the house, near at least 8. side counts only for a lake.
- pieces: 4 to 8 kinds of things, the ones that make the place first, then small things close by so that it looks alive.
  side: "all", "back" (north and west), "north", "west", "east" or "south". on: "land"; "flat" if it stands or floats on one of the flat areas (boats, cars on a road); "air" if it hangs in the air (clouds, balloons, birds), then up is how many metres above the ground, 8 to 25, otherwise 0.
  count: 1 for a landmark, up to 60 for trees or grass. count times shapes, added up over all pieces, stays below 2000.
  near and far: metres from the middle of the house. Low things (up to 1.2 m) 7 to 20, trees and huts 11 to 40, towers and hills 25 to 55, mountains 42 to 65.
  small and big: the smallest and largest copy, 1 is the size you gave, for example 0.7 and 1.4. turned: "middle" if its front (+z) should look at the house, "any" if it does not matter.
  w, h, d: size in metres, as in a toy landscape: a tree 3 to 5 high, a hut 3 to 5, a tower 8 to 16, a mountain 14 to 26 high and as wide.
  parts: 1 to 14 shapes, few for what stands there often. A cone is pointed at the top here: good for firs, roofs and mountains; a white cone a little larger on top of a mountain is its snow.
- Use a small set of colours that belong together and fit the time of year.
- name: ${name()}.

${SHAPES.replace('"cone" (a cylinder narrower at the top)', '"cone" (pointed at the top)')}

${END}
`;
  if (what === 'shop') return `Build a small, toy-like 3D model of the outside of a little shop, out of simple shapes, as JSON for a website. It stands on a village square among other small shops; people see it from the front and a little from above, and tap it to go in. They should see at a glance what kind of shop it is.

${said(text, photos)}The JSON:
{ "found": true, "name": "…", "place": "floor", "w": 3.2, "h": 3, "d": 2.6,
  "parts": [ { "shape": "box", "size": [2.8, 1.9, 2], "at": [0, 0.95, -0.1], "turn": [0, 0, 0], "color": "#f3e3c6", "finish": "matte" } ] }

- One closed building, only its outside: walls, a roof, a door in the front that one can see, at least one shop window ("glow" makes it look lit), and what belongs to this shop: an awning, a chimney, steps, flower boxes, a bench, a basket or a big sign in the shape of what it is about. The inside is never seen here, so leave it out.
- w, h, d: width, height and depth of everything together: w 2.4 to 3.6, h 2.2 to 3.4, d 2 to 3.2. The door is about 1.5 high.
- Leave the ridge of the roof free: the website puts a board with the name of the shop there. Nothing on the building is written.
- parts: 15 to 45, big ones first. A pitched roof is two flat boxes turned about x (or z) that meet at the top; the gap between them and the walls is filled with a box. Awning stripes are narrow boxes side by side in two colours. Doors, windows and frames stand 0.02 to 0.06 in front of the wall.
- Use a small set of colours that belong together. The back and the sides are plain, but not empty.
- name: what kind of shop it is, ${name()}.

${SHAPES}

${END}
`;
  if (what !== 'room') {
    const pet = what === 'pet', deco = what === 'deco'; // deco: something only to look at
    return `Build a ${deco ? 'beautiful, toy-like 3D ornament, something that is there only to be looked at: it may be rich, shining and moving,' : `small, toy-like 3D model of ${pet ? 'my pet' : 'one thing'}`} out of simple shapes, as JSON for a website. I should recognise it at a glance: outline, parts, colours${pet ? ' and where the patches are' : ' and pattern'} matter.

${said(text, photos)}The JSON:
{ "found": true, "name": "…", "animal": "${pet ? 'cat" | "dog" | "other' : 'other'}", "place": "${pet ? 'floor' : 'table" | "floor" | "wall'}", "w": 0.12, "h": 0.1, "d": 0.09,
  "parts": [ { "of": "body", "shape": "cylinder", "size": [0.08, 0.1, 0.08], "at": [0, 0.05, 0], "turn": [0, 0, 0], "color": "#3f7fc4", "finish": "matte" } ]${pet ? '' : `,
  "moves": [ { "parts": [3, 4], "how": "spin", "axis": "y", "at": [0, 0.05, 0], "speed": 4, "by": 0, "phase": 0, "tap": false } ],
  "effects": [ { "kind": "sparkle", "at": [0, 0, 0], "colors": ["#ffd46b", "#ffffff"], "height": 0.5, "size": 0.3, "every": 1 } ]`} }

- name: ${pet ? 'its name if I said it, otherwise empty' : name()}. w, h, d: its real size in metres: width seen from the front, height, depth from back to front${pet ? ' (from tail to nose), standing on all its feet' : ''}.
${pet ? `- parts: 10 to 28, in a calm standing pose. Its head is at +z, its tail at -z, its feet touch y = 0. of: "head" for everything that moves with the head (skull, snout, ears, eyes, nose), "tail" for the tail, "body" for the rest. Use balls stretched to size, so it looks soft; two dark eyes that can be seen from the front, and a nose; a patch is a ball a little larger than what lies under it.` : `- place: "table" for small things that stand on a table or shelf, "floor" for what stands on the floor, "wall" for what hangs on a wall (its back is at z = -d/2). ${deco ? 'parts: 12 to 70, with fine details: trims, patterns, small lights with "glow", "metal" and "glass" where it fits' : 'parts: 4 to 24'}; of is always "body".
${deco ? MOVES.replace('an empty list, unless I say that it moves or should move. Then at most 8 entries,', 'what moves. An ornament may turn, float up and down or blink if that suits it. At most 8 entries,') : MOVES}
${deco ? EFFECTS : EFFECTS.replace('At most 4 entries.', 'An empty list, unless I ask for something like that. At most 4 entries.')}`}

${SHAPES}

${END}
`;
  }
  return `Design a small, toy-like 3D model of a room (or of a balcony, terrace or garden) as JSON for a website. I will live in it and friends will visit: it should feel like the place I mean, with the right things in the right places and colours.

${said(text, photos)}${place === 'outdoor' ? 'It is an outdoor place.\n\n' : place === 'indoor' ? 'It is an indoor room.\n\n' : ''}The JSON:
{ "is_room": true, "place": "indoor" | "outdoor", "around": ${ids(AROUND)},
  "sides": { "north": "wall", "west": "wall", "east": "wall", "south": "wall" },
  "w": 3.6, "l": 4.2, "h": 3, "wall_color": "#f1e8d6", "floor": { "kind": "boards" | "tiles" | "plain", "color": "#b98457" },
  "floor_areas": [ { "kind": ${ids(FLOORS)}, "color": "#d8cbb4", "x0": 0, "x1": 1.6, "z0": 2.4, "z1": 4.2 } ],
  "openings": [ { "wall": "north", "kind": "window" | "door", "center": 1.8, "width": 1.2, "sill": 0.9, "height": 1.2, "style": "two", "curtain": true } ],
  "inner_walls": [ { "from": [0, 2.4], "to": [1.6, 2.4], "half": false, "openings": [ { "kind": "door", "center": 0.8, "width": 0.8, "sill": 0, "height": 2, "style": "open" } ] } ],
  "lofts": [ { "height": 1.9, "style": ${ids(KINDS.loft.styles)}, "areas": [ { "x0": 0, "x1": 2, "z0": 0, "z1": 1.5 } ], "stairs": { "way": ${ids(WAYS.map((w) => [w]))}, "x": 1.6, "z": 1.5 } } ],
  "items": [ { "name": "…", "type": "bed", "w": 1.5, "h": 0.9, "d": 2, "x": 0.8, "z": 1.05, "facing": "south", "wall": "none", "on": -1, "up": false, "y": 0, "color": "#c9a27a",
    "parts": [ { "shape": "box", "size": [1.5, 0.3, 2], "at": [0, 0.15, 0], "turn": [0, 0, 0], "color": "#9a6b43", "finish": "matte" } ] } ] }

The room, in metres:
- A rectangle: x runs from 0 at the west wall to w at the east wall, z from 0 at the north wall to l at the south wall. w and l between 2 and 6, h between 2 and 3.4. It is seen from the south-east, from above: put the tall and important things along the north and west walls, keep south and east low or empty.
- place "outdoor" for a balcony, terrace or garden: no roof. sides: indoors all "wall"; outdoors each side is one of ${ids(SIDE_STYLES)} (fence: wood, rail: bars, low: a low wall, none: open). around: what lies around the place.
- openings: only in a side that is a wall. center: distance along the wall, from the west end for north and south, from the north end for east and west. sill: height of the lower edge, 0 for doors. An indoor room has exactly one front door, best in the south or east wall, and at least one window. style of a window: ${ids(WINDOW_STYLES)} (tall: down to the floor). style of a door: ${ids(DOOR_STYLES)} (open: only an opening).
- floor_areas: parts of the floor with a floor of their own, for example tiles in the kitchen corner. Leave the list empty if one floor is enough.
- inner_walls: walls inside the room, for example around a bathroom or a walk-in closet. from and to: [x, z], best along x or z and starting at another wall. half: true for a low one of 1 m. openings as above, center measured from "from"; every part closed off by full walls needs a door. Keep them few and mostly along the north and west, so that one can look in. Empty if not needed.
- lofts: a floor of its own inside the room that one can walk on, with a railing and stairs. Build one whenever I ask for a loft, a mezzanine, a gallery, a sleeping platform, a high bed or a second level: never as an item. height: how high one stands on it, ${LOW} to ${HIGH}, at least 0.7 below h, so h is 3 to 3.4 then. areas: one or more rectangles that touch each other, in the room's x and z; several make an L or a ring. stairs: x and z are a point on an edge of the loft, away from the walls; way: "out" straight ahead, "left" or "right" along the edge, "ladder" for little space. They need about 1.8 m of free floor, a ladder 0.9 m. Empty if I want none.
- items: 8 to 18, big ones first. name: ${name()}. type: one of ${TYPES}.
  w, h, d: width seen from its own front, height, depth. x, z: the middle of its footprint. facing: where its front looks (north, east, south or west); things against a wall look away from it.
  up: true if it stands on a loft; then its whole footprint lies on one. Things under a loft are lower than it.
  wall: which wall it hangs on, otherwise "none". on: if it stands on another item, that item's place in the list counting from 0 (it must come earlier), otherwise -1. y: height of its lower edge above the floor.
- Check the footprints: nothing on the floor overlaps, except a rug under others and a chair a little under its table. Everything stays inside the room, 0.8 m stay free inside the door, nothing tall stands in front of a window, nothing stands in an inner wall or where the stairs of a loft go. Use a small set of colours that belong together.

${SHAPES}
- 3 to 10 parts for every item, more for the ones that matter most. Build what makes it that very piece: legs and top of a table, drawer fronts, books on a shelf, pillow and blanket on a bed.

${END}
`;
}

// The same rules as EDIT in supabase/functions/read-room/index.ts: change both.
const editPrompt = (text, photos, scene) => `Change a small, toy-like 3D scene that already exists, exactly as I ask, and answer with the changes as JSON for a website. I like it as it is, except for what I mention: change that and nothing else.

What I want changed:
${text.trim()}

${photos ? 'I am sending you photos together with this text. They show how something should look.\n\n' : ''}The scene:
${JSON.stringify(scene)}

How to read it, in metres. x grows to the east, z to the south, y is up from the floor. area is [x from, x to, z from, z to]; walls start at from and run for length. It is seen from the south-east, from above; so for me "left" is west or south-west, "back" is north and west, "front" is south and east, unless I say otherwise.
- items: what stands there. x, z: the middle of the footprint; y: the lower edge; size: [width, height, depth] seen from its own front; turn: degrees, 0 faces south, 90 east, 180 north, 270 west. A thing on a wall has wall, and x is the distance along that wall from its start. on: the id of what it stands on; it moves along with that. colors: the colours it is made of. moves: what of it moves already. styles: ready-made looks it can have. shapes: [shape, size, at, turn, colour] of the pieces I mean, in the piece's own coordinates.
- stored: [id, name] of things that are not in the room but can be brought back.
- openings: windows and doors; center is the distance along the wall. Walls with inside: true stand in the middle of the room and are only for hanging things and doors.
- about: the id of the piece I am looking at; "it" means that one, and usually only that one changes.
- fixed: true means the place itself (size, walls, openings, colours of walls and floor) cannot change. look is null when the colours of walls and floor cannot change.

The JSON. Leave out every list that is not needed; use the ids exactly as given:
{ "understood": true, "say": "…",
  "room": { "w": 0, "l": 0, "h": 0, "wall_color": "", "floor_kind": "same" | "boards" | "tiles" | "plain", "floor_color": "", "around": "same" | ${ids(AROUND)}, "sides": { "north": "same", "west": "same", "east": "same", "south": "same" } },
  "openings": [ { "id": "", "kind": "window" | "door", "wall": "…", "center": 1.8, "width": 1.2, "sill": 0.9, "height": 1.2, "style": "two", "curtain": true, "remove": false } ],
  "remove": ["id"], "bring_back": ["id"], "styles": [ { "id": "…", "style": "…" } ],
  "recolor": [ { "id": "…", "colors": [ { "from": "#aabbcc", "to": "#ddeeff" } ] } ], "resize": [ { "id": "…", "w": 1, "h": 1, "d": 1 } ],
  "place": [ { "id": "…", "x": 1, "z": 1, "y": 0, "turn": 0, "wall": "", "on": "" } ],
  "build": [ { "replaces": "", "name": "…", "place": "table" | "floor" | "wall", "w": 0.4, "h": 0.5, "d": 0.4, "x": 1, "z": 1, "y": 0, "turn": 0, "wall": "", "on": "",
    "parts": [ { "shape": "box", "size": [0.4, 0.5, 0.4], "at": [0, 0.25, 0], "turn": [0, 0, 0], "color": "#9a6b43", "finish": "matte" } ] } ],
  "moves": [ { "id": "…", "parts": [3, 4], "how": "spin", "axis": "y", "at": [0, 0.05, 0], "speed": 4, "by": 0, "phase": 0, "tap": false } ] }

- understood: false if you cannot tell what should change, or nothing in it can be done here. Then say is one short, friendly question or explanation to me, and everything else stays out.
- say: one to three short sentences to me in ${isEn ? 'English' : 'Chinese'}: what you changed; and, if something I asked for is not possible, that too. No ids.
- room: w, l, h: the new size, within min and max, or 0 to keep it. wall_color, floor_color: #rrggbb, or "" to keep it. floor_kind counts together with floor_color (give the present colour if only the kind changes). around: what lies around the place. sides: what stands along each side (${ids(SIDE_STYLES)}), or "same". A room is indoors when all four are wall.
- openings: id of the one to change, or "" for a new one; always give wall, center, width, sill, height, style and curtain as they should be afterwards (sill 0 for a door). remove: true takes it away. Window styles: ${ids(WINDOW_STYLES)}. Door styles: ${ids(DOOR_STYLES)}.
- remove: ids of things to take away. bring_back: ids from stored.
- styles: a ready-made look for a thing that has styles, if one of them fits.
- recolor: for things with colors: from is one of its colours exactly as given, to the new one. Change every shade that belongs to the part, and keep lighter parts lighter and darker parts darker.
- resize: the new width, height and depth of a thing; keep its proportions unless I want otherwise.
- place: where a thing goes: all of x, z, y and turn as they should be afterwards; for a thing on a wall the wall and x along it; on: what it stands on, otherwise "". Do not list what stays where it is. A thing that grows or arrives must not overlap others: move it so that it fits, keep 0.6 m free to walk, and nothing in front of a door.
- build: a new thing, or a thing in a new shape. replaces: the id of the thing that gets the new shape and stays where it is, or "" for a new thing. When shapes are given, start from them and change only what I asked for. Use build for a thing without colors or fitting style that needs another colour. At most 6. name: ${name()}. x, z, y, turn, wall and on as in place. Parts: 4 to 20 shapes in the thing's own coordinates.
${MOVES}
  id: the id of the thing, or for a new thing in build "new0", "new1" … by its place in that list; for a thing that build replaces its id, and parts then count the new shapes. The entries of a thing replace all its earlier ones. To stop it, give one entry with how "still". For a thing without shapes parts stays empty: then all of it moves, and at is measured from the middle of its footprint at its lower edge. If only a part of such a thing should move, build it anew with replaces, in separate shapes. Things only move on their spot; say so if I asked for more.

${SHAPES}

${END}
`;
const habitPrompt = (text) => `This describes my real pet. In my small 3D house a little copy of it walks around. Turn the description into habits it can act out, as JSON for a website.

My pet:
${text.trim()}

The JSON:
{ "habits": [ { "when": "desk", "do": "table" } ], "cannot": ["…"] }

- habits: at most 8 pairs, only what I say or plainly mean. when, what I am doing or the time: ${WHEN.map(([id, n]) => `"${id}" (${T(n)})`).join(', ')}.
- do: ${DO.map(([id, n]) => `"${id}" (${T(n)})`).join(', ')}.
- cannot: what I say it does that none of these come near, each in at most 8 words in the language I wrote in. Leave out looks and character.

${END}
`;

// The first complete { … } in whatever was pasted: with or without a code block, with or without words around it.
export function findJson(text) {
  const s = String(text).replace(/^\uFEFF/, '');
  for (let i = s.indexOf('{'), tries = 0; i >= 0 && tries < 20; i = s.indexOf('{', i + 1), tries++) {
    let depth = 0, str = false;
    for (let k = i; k < s.length; k++) {
      const c = s[k];
      if (str) { if (c === '\\') k++; else if (c === '"') str = false; } else if (c === '"') str = true;
      else if (c === '{') depth++;
      else if (c === '}' && !--depth) { try { return JSON.parse(s.slice(i, k + 1).replace(/,(\s*[}\]])/g, '$1')); } catch { if (k - i > 200) throw new Error(T('格式坏了，读不出来。让 AI 重新给一份完整的 JSON')); break; } } // a comma too many is common
    }
    if (depth) throw new Error(T('内容不完整，后面断了。让 AI 接着写完，或者重新生成一次')); // it ran out before the end
  }
  throw new Error(T('没找到能用的内容。把 AI 的整段回答复制过来，或者上传它给的 .json 文件'));
}
const MAX = 2_000_000;
export function readAnswer(text, what) {
  if (text.length > MAX) throw new Error(T('内容太大了'));
  let d = findJson(text);
  if (what === 'room') { d = d.items ? d : d.plan || d.room || d; return roomOf({ is_room: true, ...d }); }
  if (what === 'land') { d = d.pieces ? d : d.land || d.landscape || d; return landFrom({ ...d, found: true }, true); }
  if (what === 'edit') {
    d = d.edit || d.changes || d;
    if (d.understood !== false && !['room', 'openings', 'remove', 'bring_back', 'styles', 'recolor', 'resize', 'place', 'build', 'moves'].some((k) => d[k] && typeof d[k] === 'object')) throw new Error(T('没找到能用的内容。把 AI 的整段回答复制过来，或者上传它给的 .json 文件'));
    return { ...d, understood: d.understood !== false };
  }
  if (what === 'person') { d = d.parts || d.skin ? d : d.person || d.look || d; return personOf({ ...d, found: d.found !== false }, true); }
  if (what === 'habit') { if (!Array.isArray(d.habits)) throw new Error(T('没找到能用的内容。把 AI 的整段回答复制过来，或者上传它给的 .json 文件')); return d; }
  d = d.parts ? d : d.thing || d.model || d;
  return thingOf({ found: true, ...d }, what, true);
}

// The second choice wherever AI helps, below our own AI. go(): opens the two steps
export const ownLast = (title, go) => [h('button', { type: 'button', class: 'oa-own', onclick: go }, h('b', {}, title), h('span', {}, '不花这里的额度。复制一段提示词给你的 AI，再把它的回答带回来'))];
// The two steps on a screen: copy the text for the AI; bring back its answer. ask() → what promptFor needs · done(result)
export function ownAi(what, ask, done) {
  const photos = ask().photos, err = h('p', { class: 'lg-err', role: 'alert', hidden: true });
  const box = h('textarea', { class: 'pn-input su-text', rows: 4, 'aria-label': 'AI 的回答', placeholder: '把 AI 的回答整段粘贴到这里', spellcheck: 'false' });
  const use = (text) => { err.hidden = true; if (!text.trim()) return box.focus(); try { done(readAnswer(text, what)); } catch (e) { console.warn(e); err.textContent = T(e.message); err.hidden = false; } };
  const file = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (!f) return; if (f.size > MAX) { err.textContent = T('内容太大了'); err.hidden = false; return; } use(await f.text()); } });
  const copy = async (b) => {
    if (['edit', 'habit'].includes(what) && !ask().text.trim()) return toast(what === 'edit' ? '先写一句哪里要改' : '先写几句它是什么样的', 4000);
    const text = promptFor(what, ask());
    try { await navigator.clipboard.writeText(text); toast('提示词复制好了，去发给你的 AI', 4000); b.textContent = T('再复制一次'); }
    catch { shown.value = text; shown.hidden = false; shown.select(); toast('自动复制没成功，长按下面的文字复制', 4000); }
  };
  const shown = h('textarea', { class: 'pn-input su-text', rows: 5, readonly: true, hidden: true, 'aria-label': '提示词' });
  return h('div', { class: 'oa' },
    h('div', { class: 'oa-step' }, h('b', {}, '1'), h('div', {}, h('h3', {}, '把提示词发给你的 AI'), h('p', { class: 'su-hint' }, photos ? 'ChatGPT、Claude、Gemini、豆包都行。照片也一起发给它，一张都别漏。' : 'ChatGPT、Claude、Gemini、豆包都行。你写的描述已经在提示词里了。'),
      h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: (e) => copy(e.currentTarget) }, '复制提示词'), shown)),
    h('div', { class: 'oa-step' }, h('b', {}, '2'), h('div', {}, h('h3', {}, '把它的回答带回来'), box, err,
      h('div', { class: 'oa-row' }, h('button', { type: 'button', class: 'pn-btn pn-btn--main', onclick: () => use(box.value) }, { edit: '看看改完的样子', habit: '写成习惯', person: '看看做出来的样子' }[what] || '看看搭出来的样子'), h('button', { type: 'button', class: 'pn-btn', onclick: () => file.click() }, '上传文件'), file))),
    h('p', { class: 'gate-small' }, ['edit', 'habit'].includes(what) ? '这样不花串门的 AI 额度。' : '这样不花串门的 AI 额度。搭得不满意，让你的 AI 改了再贴一次。'));
}
