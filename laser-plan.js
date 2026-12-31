import { thin } from './contours.js';
import { moor } from './amarre.js';
import { turn, scanOptions, strokeCost } from './xyrgb.js';

// A point budget includes both illuminated travel and the longest black jump.
export function planLaser(lines, points, options = {}) {
  const previous = new Set((options.previous || []).map(s=>s.id));
  const settings = scanOptions(options);
  const cost = stroke => settings.blankBefore + settings.blankAfter + (settings.real ? 2 : 4) + strokeCost(stroke, settings.coarse, settings); // with real mirrors a jump may cost more, a joint nothing: the round itself has the last word below
  const boxes = new Map();
  for (const s of lines) if (s.category === 'véhicule') {
    const b = boxes.get(s.group) || [Infinity,Infinity,-Infinity,-Infinity];
    for (const [x,y] of s.p) {
      b[0]=Math.min(b[0],x); b[1]=Math.min(b[1],y);
      b[2]=Math.max(b[2],x); b[3]=Math.max(b[3],y);
    }
    boxes.set(s.group,b);
  }
  const weights = new Map();
  for (const [id,[x,y,X,Y]] of boxes) {
    const size = Math.max(X-x,Y-y)/2;
    weights.set(id, Math.min(1,size/.42));
  }
  // A cockpit that shows none of its engines, torn off or out of the picture, is all there is of its craft: it has the whole share, a finer outline and its own details.
  const seen = new Map(); for (const s of lines) if (s.category === 'véhicule' && s.p?.length > 1) { const k = seen.get(s.group) || seen.set(s.group, { hull: false, engine: false }).get(s.group); if (s.component === 'body/0') k.hull = true; else if (/^body\//.test(s.component || '')) k.engine = true; }
  const alone = new Set([...seen].filter(([,k]) => k.hull && !k.engine).map(([id]) => id)); for (const id of alone) if (boxes.has(id)) { const [x,y,X,Y] = boxes.get(id), size = Math.max(X-x,Y-y)/2; if (size > .045) weights.set(id, Math.min(1, .55 + size/.42)); else alone.delete(id); }
  const drawn = moor(lines.filter(s => s.p?.length > 1).map(s => {
    const weight = weights.get(s.group) ?? 1;
    const wide = s.src === undefined && s.thing === undefined ? 0 : Math.max(...[0,1].map(k => Math.max(...s.p.map(q=>q[k])) - Math.min(...s.p.map(q=>q[k]))));
    const tolerance = s.src !== undefined ? Math.max(.0008, Math.min(.006, .055*wide)) /* a ball of fire stays round, whatever its size: cut too short, it was a spike */ : s.thing !== undefined ? Math.max(.0015, Math.min(.02, (s.hot ? .025 : .06)*wide)) /* what stands beside the way is told by its mass, what stands on it by its shape */ : s.cable ? .004 : s.envelope ? alone.has(s.group) ? .0018 : .003 + .004*(1-weight) : .0015;
    const stroke = { ...s, weight, p: thin(s.p, tolerance) };
    if (stroke.p.length < 3 && s.p.length > 3 && s.category === 'véhicule') stroke.p = s.p; // a tiny closed outline must not fold into a single point
    return stroke;
  }));
  const measured = drawn.map(stroke => {
    let length = 0;
    for (let i = 1; i < stroke.p.length; i++) length += Math.hypot(stroke.p[i][0] - stroke.p[i - 1][0], stroke.p[i][1] - stroke.p[i - 1][1]);
    return { stroke, cost: cost(stroke), length };
  });
  const worth = c => c.length > .0001 && (c.stroke.category !== 'effets' || c.length > (c.stroke.kind ? .012 : .025)) && (c.stroke.envelope || c.stroke.cable ||
    c.length >= .055*(1-c.stroke.weight)**2);
  // A far craft has only tiny lines: its longest one stays, or a visible craft would vanish.
  const largest = new Map();
  for (const c of measured) if (c.stroke.category === 'véhicule' && c.length > .0001) {
    const best = largest.get(c.stroke.group);
    if (!best || Number(!!c.stroke.envelope) - Number(!!best.stroke.envelope) > 0 || !!c.stroke.envelope === !!best.stroke.envelope && c.length > best.length) largest.set(c.stroke.group, c);
  }
  const speck = new Set(largest.values());
  const candidates = measured.filter(c => worth(c) || speck.has(c));
  const selected = [], used = new Set();
  let left = points;
  const take = (candidate, allowance) => {
    if (used.has(candidate) || candidate.cost > left || candidate.cost > allowance) return 0;
    selected.push(candidate.stroke);
    used.add(candidate);
    left -= candidate.cost;
    return candidate.cost;
  };
  // The boost and the engines, when they are shown: some twenty points that must never come and go.
  for (const c of candidates) if (c.stroke.gauge) take(c, left);
  // Both shores receive points before vehicle details or surface cross sections.
  const shores = candidates.filter(c=>c.stroke.group==='rive');
  const sides = ['gauche','droite'].map(side=>shores.filter(c=>(c.stroke.side || (c.stroke.p[0][0]<0?'gauche':'droite'))===side).sort((a,b)=>(a.stroke.d||0)-(b.stroke.d||0)));
  let shoreRoom = Math.floor(points*.42);
  for(let i=0;sides.some(side=>i<side.length);i++) for(const side of sides) if(side[i]) shoreRoom-=take(side[i],shoreRoom);
  // Visible edges of other road surfaces provide context on an unbounded side.
  // Keep their original group: they do not claim to be the current lane's rims.
  let contextRoom = Math.min(shoreRoom, Math.floor(points * .14));
  for (let side = 0; side < sides.length; side++) {
    if (sides[side].some(c => used.has(c))) continue;
    const name = side === 0 ? 'gauche' : 'droite';
    const edges = candidates.filter(c => c.stroke.group === 'route' && c.stroke.roadEdge &&
      (c.stroke.side || (c.stroke.p[0][0] < 0 ? 'gauche' : 'droite')) === name)
      .sort((a, b) => (a.stroke.d || 0) - (b.stroke.d || 0) ||
        Number(previous.has(b.stroke.id)) - Number(previous.has(a.stroke.id)));
    for (const edge of edges.slice(0, 2)) contextRoom -= take(edge, contextRoom);
  }
  // Keep nearby walls and terrain readable before spending points on craft details.
  // Alternate sides so a long wall cannot consume the entire allowance.
  const landmarks = ['gauche', 'droite'].map(side => candidates.filter(c =>
    (c.stroke.wall || c.stroke.danger || c.stroke.rib !== undefined) &&
    (c.stroke.p.reduce((sum, p) => sum + p[0], 0) < 0 ? 'gauche' : 'droite') === side
  ).sort((a, b) => Number(!!previous.has(b.stroke.id)) - Number(!!previous.has(a.stroke.id)) ||
    (a.stroke.d || 0) - (b.stroke.d || 0) || b.length - a.length));
  let landmarkRoom = Math.floor(points * .16);
  for (let i = 0; landmarks.some(side => i < side.length); i++)
    for (const side of landmarks) if (side[i]) landmarkRoom -= take(side[i], landmarkRoom);
  // Things that stand there, whole outlines: first those on the way, then the largest to the eye. One already shown keeps its place.
  const things = new Map(); for (const c of candidates) if (c.stroke.thing !== undefined) (things.get(c.stroke.thing) || things.set(c.stroke.thing, []).get(c.stroke.thing)).push(c);
  const thingBefore = new Set((options.previous || []).map(s=>s.thing)), rankThing = ([id, l]) => (l[0].stroke.hot ? 3 : 1) / (.5 + (l[0].stroke.d || 0)/500) * /* the one met first comes first */ Math.min(.6, l[0].stroke.size + .03) * (thingBefore.has(id) ? 1.8 : 1);
  const thingList = [...things].sort((a,b)=>rankThing(b)-rankThing(a)), whole = (list, room) => { for (const [id, l] of list) { if (l.every(c=>used.has(c))) continue; const price = l.reduce((t,c)=>t+c.cost,0); if (price > room || price > left) continue; for (const c of l) room -= take(c, left); } return room; };
  whole(thingList.filter(([,l])=>l[0].stroke.hot), Math.floor(points*.3)); // on the way: before everything but the borders of the road
  // Then one contour for each visible craft, the nearest first.
  for (const c of [...speck].sort((a,b)=>(a.stroke.d||0)-(b.stroke.d||0))) take(c, left);
  const vehicle = candidates.filter(c => c.stroke.category === 'véhicule');
  // Each anatomical part gets a first pass. The engines cannot consume the seat's share.
  const order = [];
  for (const candidate of vehicle.filter(c => c.stroke.cable)) order.push(candidate);
  const parts = new Map();
  for (const candidate of vehicle.filter(c => !c.stroke.cable)) {
    const key = (candidate.stroke.group || 'pod/0') + '/' + (candidate.stroke.component || 'body/0');
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(candidate);
  }
  const lists = [...parts.values()];
  for (const list of lists) list.sort((a, b) => Number(!!b.stroke.envelope) - Number(!!a.stroke.envelope) || Number(!!b.stroke.outline) - Number(!!a.stroke.outline) || b.length - a.length);
  for (let i = 0; lists.some(list => i < list.length); i++) for (const list of lists) if (list[i]) order.push(list[i]);
  // Reserve the largest contour of each component before secondary details.
  const primary = new Set(lists.map(list=>list[0]));
  const rank = c => primary.has(c) && c.stroke.envelope ? 5 : c.stroke.cable ? 4 :
    c.stroke.envelope ? 3 : (c.stroke.outline ? 1 : 0) + c.stroke.weight;
  order.sort((a,b)=>rank(b)-rank(a) || Number(previous.has(b.stroke.id))-Number(previous.has(a.stroke.id)) || b.length-a.length || String(a.stroke.id).localeCompare(String(b.stroke.id)));
  // Where the way goes: the marks across the road, the nearest first. A craft may cut a mark in two: both sides are kept, or none. The first two and the next door come before the craft, the others after.
  const marks = new Map();
  for (const c of candidates) if (c.stroke.mark !== undefined) (marks.get(c.stroke.mark) || marks.set(c.stroke.mark, []).get(c.stroke.mark)).push(c);
  const before = new Set((options.previous || []).map(s=>s.mark)), markList = [...marks].sort((a,b)=>(a[1][0].stroke.d||0)-(b[1][0].stroke.d||0)); let markAt = 0;
  const crossings = (count, share) => { let room = Math.floor(points*share); for (; markAt < markList.length && count > 0; markAt++, count--) { const [mark, parts] = markList[markAt], price = parts.reduce((sum,c)=>sum+c.cost,0); if (price > left || price > room + (before.has(mark) ? points*.03 : 0)) break; for (const c of parts) room -= take(c, left); } }; // no far mark without the nearer ones
  crossings(2, .12);
  { const sign = candidates.filter(c => c.stroke.sign), price = sign.reduce((sum,c)=>sum+c.cost,0); if (sign.length && price <= points*.15 && price <= left) for (const c of sign) take(c, left); }
  // A craft one sees well is a whole body: its cockpit, its two engines and the cables between them, before anything that only stands around. The closer to the camera the more it gets; what was there a sweep ago comes first, so that no part blinks.
  const crafts = [...boxes].map(([id,[x,y,X,Y]]) => ({ id, size: Math.max(X-x,Y-y)/2 })).filter(c => c.size > .045).sort((a,b)=>b.size*(b.id==='pod/0'?1.6:1)-a.size*(a.id==='pod/0'?1.6:1)), close = Math.max(0, ...crafts.map(c => Math.min(1, (c.size-.05)/.3)));
  // The action: what blows up, what burns, then the jets, the boost and the current of one's own craft. It lasts a moment and says what happens: it has its own share, right after one's own craft, and never lives on leftovers.
  const fires = candidates.filter(c => c.stroke.category === 'effets'), blazing = fires.some(c => c.stroke.kind === 'explosion' || c.stroke.kind === 'incendie');
  const urgent = ({ stroke: q, length: l }) => q.kind === 'explosion' ? 9 + Math.min(.9, l) : q.kind === 'incendie' && !q.second ? (q.mine ? 8 : (q.d || 0) < 300 ? 5.5 : 3) : q.mine && !q.second ? 7 : q.kind === 'incendie' && q.mine ? 5 : q.kind === 'flamme' && !q.second && (q.d || 0) < 150 ? 4.5 : q.mine ? 4 : q.kind === 'fumée' ? 2.5 : 2;
  // A fire is made of rolling balls: each fire first shows the edge of its finest, then one's own jets and current, then the rest of the balls and their flecks, fire after fire.
  const sources = new Map(); for (const c of fires) if (c.stroke.src !== undefined) (sources.get(c.stroke.src) || sources.set(c.stroke.src, []).get(c.stroke.src)).push(c);
  const heat = c => Math.min(.8, c.length) * (.12 + (c.stroke.i ?? c.stroke.intensity ?? 1) * Math.max(...(c.stroke.c || [1]))); // the brightest balls before the widest, which are the coldest
  const hearths = [...sources.values()].map(l => l.sort((a,b)=>Number(!!a.stroke.second)-Number(!!b.stroke.second) || heat(b)-heat(a))).map(l => [l, urgent(l[0])]).sort((a,b)=>b[1]-a[1] || (a[0][0].stroke.d||0)-(b[0][0].stroke.d||0)).map(q => q[0]).slice(0, 5);
  const action = () => { let room = Math.floor(points*(blazing ? .26 : .12)); const ring = (from, to) => { for (let k = from; k < to; k++) for (const l of hearths) if (l[k]) room -= take(l[k], room); };
    ring(0, 1); for (const c of fires.filter(c => c.stroke.src === undefined && c.stroke.kind !== 'étoile').map(c => [c, urgent(c)]).filter(q => q[1] >= 4).sort((a,b)=>b[1]-a[1] || (a[0].stroke.d||0)-(b[0].stroke.d||0)).map(q => q[0])) room -= take(c, room); ring(1, 2);
    // The stars and the fireworks have a share of their own; one already lit goes on burning before a new one starts.
    const root = id => String(id).split('.')[0], lit = new Set((options.previous || []).filter(s => s.kind === 'étoile').map(s => root(s.id))), on = c => Number(lit.has(root(c.stroke.id))); // its sticks, once it has broken, are still the same star
    const feast = fires.some(c => /^fx\/e[scg]/.test(c.stroke.id)); /* a true explosion or a firework; the sparks of a scrape have but a few points, or they would eat those of the race all the time */
    let sky = Math.floor(points*(feast ? options.sky ?? .36 : .06)); for (const c of fires.filter(c => c.stroke.kind === 'étoile').sort((a,b)=>on(b)-on(a) || (b.stroke.i ?? 1)-(a.stroke.i ?? 1))) { if (left - c.cost < points*(on(c) ? .1 : .17)) continue; /* the walls and the outlines of the ground keep a part: one must still see where one flies */ sky -= take(c, sky); } ring(2, 9); /* the smaller balls and the flecks of the fires come after the stars */ }; let acted = false;
  const rooms = { mine: Math.floor(points*.24), rivals: Math.floor(points*(.18 + .16*close)) }; // Keep more of the sweep for the approaching road.
  for (const craft of crafts) { if (!acted && craft.id !== 'pod/0' && (blazing || craft.size < .09)) { acted = true; action(); } const own = vehicle.filter(c => c.stroke.group === craft.id), lead = new Map(); for (const c of own) if (c.stroke.envelope) { const k = c.stroke.component, o = lead.get(k); if (!o || c.length*(previous.has(c.stroke.id)?1.3:1) > o.length*(previous.has(o.stroke.id)?1.3:1)) lead.set(k, c); }
    for (const c of [...lead.values()].sort((a,b)=>Number(!!b.stroke.cockpit)-Number(!!a.stroke.cockpit) || b.length-a.length).concat(own.filter(c => c.stroke.cable).sort((a,b)=>b.length-a.length).slice(0, 3))) rooms[craft.id === 'pod/0' ? 'mine' : 'rivals'] -= take(c, rooms[craft.id === 'pod/0' ? 'mine' : 'rivals']);
    // What this craft has not used goes to its own finer lines first, before anyone else has it.
    const k = craft.id === 'pod/0' ? 'mine' : 'rivals'; if (alone.has(craft.id) || k === 'mine') for (const c of own.map(c => [c, Math.min(.3, c.length) * (c.stroke.envelope ? 2 : c.stroke.outline ? 1.3 : 1) * (previous.has(c.stroke.id) ? 1.7 : 1)]).sort((a,b)=>b[1]-a[1]).map(q => q[0])) rooms[k] -= take(c, rooms[k]); }
  // And what the craft one races against have left goes to their details, the largest first; only then to the rest of the picture.
  for (const craft of crafts) if (craft.id !== 'pod/0' && craft.size > .08) for (const c of order.filter(c => c.stroke.group === craft.id)) rooms.rivals -= take(c, rooms.rivals);
  if (!acted) action();
  crossings(9, .14);
  // What one can run into comes before the fire, the door and above all the horizon: first what stands on the way, then the walls beside it, the nearest and largest first.
  const bare = true; /* the near ground has its full share, whether a background is asked for or not */ let dangerRoom = Math.floor(points*(bare ? .26 : .2)); const dangerFull = dangerRoom;
  whole(thingList, Math.floor(points*(.2 - .08*close - (blazing ? .05 : 0) - (fires.some(c => /^fx\/e[scg]/.test(c.stroke.id)) ? .06 : 0))));
  // The walls themselves first, whole lines, the nearest first; their feet last.
  const wallBefore = new Set((options.previous || []).filter(s=>s.wall).map(s=>s.id)), rankWall = c => (c.stroke.wall === 'haut' ? 1 : c.stroke.wall === 'bout' ? .75 : .45) * Math.min(1, c.length + .15) * (wallBefore.has(c.stroke.id) ? 1.6 : 1) / (.25 + (c.stroke.d || 0) / 300);
  let wallRoom = Math.floor(points*(bare ? boxes.has('pod/0') ? .28 : .36 : .2)); const wallFull = wallRoom;
  // One from the left, one from the right: a side never takes the points of the other.
  const wallSides = [[],[]]; for (const c of candidates.filter(c => c.stroke.wall && c.length > .03).sort((a,b)=>rankWall(b)-rankWall(a))) wallSides[c.stroke.p.reduce((t,p)=>t+p[0],0) < 0 ? 0 : 1].push(c);
  const wallList = []; for (let i = 0; i < Math.max(wallSides[0].length, wallSides[1].length); i++) for (const side of wallSides) if (side[i]) wallList.push(side[i]);
  for (const c of wallList) wallRoom -= take(c, wallRoom);
  // Then the finer lines of the craft close to the camera: more of them than of any background. The outlines of the ground keep their part all the same, for they tell where the way goes.
  { const size = new Map(crafts.map(c => [c.id, c.size])); let fine = Math.min(Math.floor(points*(.05 + .27*close)), left - Math.floor(points*(.2 - .08*close))); for (const c of order.filter(c => size.get(c.stroke.group) > .12 || alone.has(c.stroke.group)).map(c => [c, size.get(c.stroke.group) * (c.stroke.envelope ? 2 : c.stroke.outline ? 1.3 : 1) * Math.min(.3, c.length) * (previous.has(c.stroke.id) ? 1.7 : 1)]).sort((a,b)=>b[1]-a[1]).map(q => q[0])) fine -= take(c, fine); }
  dangerRoom = Math.max(Math.floor(points*.08), dangerRoom - Math.floor((wallFull - wallRoom)*.6));
  // A line keeps its place from one sweep to the next by where it stands in the picture: outlines read from the depth picture have no lasting name.
  const middle = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]); let s = l/2; for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]); if (s <= d) { const u = d ? s/d : 0; return [p[i-1][0]+(p[i][0]-p[i-1][0])*u, p[i-1][1]+(p[i][1]-p[i-1][1])*u, l]; } s -= d; } return [...p[0], l]; };
  const shownBefore = (options.previous || []).filter(s=>s.danger || s.crest).map(s=>middle(s.p)), lasting = c => { if (previous.has(c.stroke.id)) return true; const m = middle(c.stroke.p); return shownBefore.some(q => Math.hypot(q[0]-m[0], q[1]-m[1]) < .09 && q[2] < m[2]*2.2 && m[2] < q[2]*2.2); };
  const threat = c => (c.stroke.danger === 2 ? 4 : 1) * Math.min(1, c.length + .1) * (lasting(c) ? 2.2 : 1) / (.3 + (c.stroke.d || 0) / 300);
  for (const c of candidates.filter(c => c.stroke.danger && c.length > .05).sort((a,b)=>threat(b)-threat(a))) dangerRoom -= take(c, dangerRoom);
    // The ribs of the ground: whole ones, the nearest first, for a seventh of the points.
    const ribs = new Map(); for (const c of candidates) if (c.stroke.rib !== undefined) (ribs.get(c.stroke.rib) || ribs.set(c.stroke.rib, []).get(c.stroke.rib)).push(c);
    const ribBefore = new Set((options.previous || []).map(s=>s.rib)); let ribRoom = Math.floor(points*(bare ? .24 : .15)) - Math.floor((wallFull - wallRoom)*.4);
    for (const [id, parts] of [...ribs].sort((a,b)=>(a[1][0].stroke.d||0)-(b[1][0].stroke.d||0))) { const cost_ = parts.reduce((sum,c)=>sum+c.cost,0); if (cost_ > left || cost_ > ribRoom + (ribBefore.has(id) ? points*.03 : 0)) continue; for (const c of parts) ribRoom -= take(c, left); }
  // Room still free, as in the views without one's own craft: what is left of the walls and things, before any fire or ornament. A part is kept for the action and the craft.
  let backRoom = Math.min(Math.floor(points*.15), Math.max(0, left - Math.floor(points*(boxes.has('pod/0') ? .2 : .06)))); for (const c of candidates.filter(c => c.stroke.crest && c.length > .07 && (c.stroke.intensity ?? 1) > .02).sort((a,b)=>Math.min(1,b.length)*(lasting(b)?3:1)-Math.min(1,a.length)*(lasting(a)?3:1))) { if (lasting(c) || backRoom >= c.cost + points*.06 && left >= c.cost + points*(boxes.has('pod/0') ? .34 : .2)) backRoom -= take(c, backRoom); } /* it comes in only with room to spare, and then stays while it fits: no coming and going */ // the background: one or two lines, once the near ground has had its shares
  const keep = Math.floor(points*(boxes.has('pod/0') ? .3 : .12)), rest = () => Math.max(0, left - keep);
  whole(thingList, rest()); for (const c of wallList) take(c, rest()); for (const c of candidates.filter(c => c.stroke.danger && c.length > .05).sort((a,b)=>threat(b)-threat(a))) take(c, rest());
  const groups = [['effets', lines.some(s => s.kind === 'incendie' || s.kind === 'explosion') ? .22 : .16], ['véhicule', boxes.size>1 ? .65 : .60], ['débris', boxes.size ? .10 : .60], ['décor', boxes.size>1 ? .09 : .23], ['interface', .12]];
  for (const [category, share] of groups) {
    // The place comes after the action and before the details of the craft. Far away a door takes some twenty points; close by it fills the picture, and may have a quarter of them.
    if (category === 'véhicule') {
      const sign = candidates.filter(c => c.stroke.sign), price = sign.reduce((sum,c)=>sum+c.cost,0);
      if (price <= points*.25 && price <= left) for (const c of sign) take(c, left);
      // The silhouette of the place: the longest pieces first, a little less beside a door.
      // Alone on the road there is room for several ranges; in a pack for one or two. A line already there keeps its place against one hardly longer.
      let crestRoom = Math.min(Math.floor(points*Math.max(.1, .22 - .02*boxes.size)), Math.max(0, left - Math.floor(points*(boxes.has('pod/0') ? .16 : .04)))); // the background has only what the road, the walls and the obstacles leave
      const peaks = new Set((options.previous || []).flatMap(s => { const [name, at] = String(s.peak ?? '').split('@'); return at === undefined ? [s.peak] : [-1,0,1].map(k => name + '@' + ((+at + k + 36) % 24 - 12)); })), weightOf = c => Math.min(1, c.length) * (peaks.has(c.stroke.peak) || lasting(c) ? 2 : 1) * (.4 + (c.stroke.i ?? 1));
      for (const c of candidates.filter(c => c.stroke.crest && c.length > .07 && (c.stroke.intensity ?? 1) > .02).sort((a,b)=>weightOf(b)-weightOf(a))) { if (lasting(c)) crestRoom -= take(c, crestRoom); }
    }
    let allowance = Math.floor(points * share);
    const list = category === 'véhicule' ? order : candidates.filter(c => c.stroke.category === category && !/^fx\/e[dh]/.test(c.stroke.id) && c.stroke.mark === undefined && !c.stroke.sign && !c.stroke.crest && c.stroke.rib === undefined && !c.stroke.danger && !c.stroke.wall && c.stroke.thing === undefined).sort((a, b) => (b.stroke.priority || 0) - (a.stroke.priority || 0) || Number(!!a.stroke.second) - Number(!!b.stroke.second) || Number(b.stroke.kind==='électricité' && !!b.stroke.mine) - Number(a.stroke.kind==='électricité' && !!a.stroke.mine) || Number(!!b.stroke.mine) - Number(!!a.stroke.mine) || (a.stroke.d || 0) - (b.stroke.d || 0));
    for (const candidate of list) allowance -= take(candidate, allowance);
  }
  for (const candidate of order) take(candidate, left);
  for (const candidate of candidates) if(candidate.stroke.category!=='effets' && candidate.stroke.mark===undefined && !candidate.stroke.sign && !candidate.stroke.crest && candidate.stroke.rib === undefined && !candidate.stroke.danger && !candidate.stroke.wall && candidate.stroke.thing === undefined) take(candidate, left);
  const round = {...settings, order: options.order, pace: options.pace}; let sweep = turn(selected, points, round);
  // Each jump was counted at its longest. What is really left goes to more details, a few at a time, as long as everything fits.
  const spare = candidates.filter(c => !used.has(c) && (c.stroke.wall || c.stroke.danger))
    .sort((a, b) => Number(previous.has(b.stroke.id)) - Number(previous.has(a.stroke.id)) ||
      (a.stroke.d || 0) - (b.stroke.d || 0))
    .concat(order.filter(c => !used.has(c)), candidates.filter(c => !used.has(c) && c.stroke.category === 'effets' && !/^fx\/e[dh]/.test(c.stroke.id)));
  for (let pass = 0, size = 6; pass < 6 && spare.length && size; pass++) {
    const more = spare.slice(0, size), next = turn(selected.concat(more.map(c => c.stroke)), points, round);
    if (next.lines === selected.length + more.length) { for (const c of more) { selected.push(c.stroke); used.add(c); } spare.splice(0, more.length); sweep = next; }
    else if (size > 1) size >>= 1;
    else spare.shift(); // One expensive contour must not block shorter useful strokes.
  }
  if (settings.real) while (sweep.lines !== selected.length && selected.length > 1) { selected.splice(-Math.max(1, Math.ceil((selected.length - sweep.lines) * .5))); sweep = turn(selected, points, round); } // what came last goes first
  if (sweep.lines !== selected.length) throw new Error('Le trajet dépasse le budget de points.');
  sweep.selected = selected;
  sweep.offered = candidates.length;
  sweep.groups = ['véhicule', 'décor', 'effets', 'interface'].map(category => `${category} ${selected.filter(s => s.category === category).length}`);
  return sweep;
}
