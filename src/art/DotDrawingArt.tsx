import type { CSSProperties, ReactNode } from 'react';
import { DOT_ARCHIVED_STICKERS, DOT_DRAWINGS, DOT_PAPER, DOT_WEATHER_PATHS, type DotDrawingId, type DotOrnament, type DotSoundId, type DotStickerId } from '../content/dotDrawings';
import { useArtIds } from './a11y';
import './dotDrawingArt.css';

type Props = ({ id: DotDrawingId; mode: 'hint' | 'reveal' | 'sticker' } | { id: DotStickerId; mode: 'sticker' }) & { reducedMotion?: boolean };
type Paint = { body: string; accent: string; ink: string; outline: string; clip: string; ornaments: readonly DotOrnament[]; archived: boolean };
const paints = {
  fish: ['#ffdc75', '#ff9e43', '#e46e46', '#ce6442'],
  sailboat: ['#fff0c1', '#ffcf7e', '#eaa769', '#655069'],
  duck: ['#fff3a7', '#ffdf67', '#e8a947', '#927147'],
  teddy: ['#f6c996', '#d99968', '#b77659', '#885447'],
  airplane: ['#ffecb4', '#f9c975', '#e39962', '#725a62'],
  butterfly: ['#fbad92', '#e87991', '#b55c91', '#73486c'],
  car: ['#ffa897', '#ee7969', '#ce555b', '#874956'],
  tractor: ['#b8e4a0', '#78ba80', '#539a79', '#486755'],
  house: ['#fff0af', '#ffd58e', '#edb076', '#8b6557'],
  elephant: ['#c5d9fa', '#9cb7ed', '#8494d2', '#61658f'],
  dinosaur: ['#bcdf95', '#83c69b', '#55a899', '#396d66'],
  train: ['#a4e1d7', '#64b9b8', '#448e9e', '#3d6175'],
  spaceship: ['#fff0d3', '#f6d5aa', '#d6ad98', '#6c5871'],
  weather: ['#d3eef0', '#92c9dc', '#73a6c1', '#467587'],
  lion: ['#f8cb78', '#e79154', '#ca6948', '#915642'],
  snail: ['#e7e8a4', '#bdd48e', '#81b38a', '#536e58'],
  turtle: ['#c5df96', '#8cc58c', '#66a590', '#456e68'],
  balloon: ['#ffda9d', '#f7a173', '#e77b68', '#865969'],
} satisfies Record<DotSoundId, [string, string, string, string]>;

function Part({ name, children, motion = 'swing', pivot = '0px 0px', amount = 12, duration = 580, times = 3 }:
  { name: string; children: ReactNode; motion?: 'swing' | 'spin' | 'flap' | 'lift' | 'puff' | 'rain' | 'swell';
    pivot?: string; amount?: number; duration?: number; times?: number }) {
  return <g data-part={name} className={`dot-part dot-${motion}`} style={{
    transformOrigin: pivot, '--dot-angle': `${amount}deg`, '--dot-distance': `${amount}px`,
    '--dot-tempo': `${duration}ms`, '--dot-times': times,
  } as CSSProperties}>{children}</g>;
}

function Line({ d, ink = '#514750', w = 1.4 }: { d: string; ink?: string; w?: number }) {
  return <path d={d} fill="none" stroke={ink} strokeWidth={w} />;
}

function Eye({ x, y, r = 2.4 }: { x: number; y: number; r?: number }) {
  return <g transform={`translate(${x} ${y})`} stroke="none">
    <ellipse rx={r * 1.22} ry={r * 1.45} fill="#fff9e9" />
    <ellipse cx={r * 0.26} rx={r * .73} ry={r} fill="#293f4b" />
    <circle cx={r * .46} cy={-r * .47} r={r * .28} fill="white" />
  </g>;
}

function Skin({ p, d = p.outline }: { p: Paint; d?: string }) {
  return <path d={d} fill={p.body} stroke={p.ink} strokeWidth={1.35} />;
}

function Details({ p, place }: { p: Paint; place: DotOrnament['place'] }) {
  return p.ornaments.filter(o => o.place === place).map(o =>
    <path key={o.path} d={o.path} fill={o.fill} stroke={o.ink} strokeWidth={1.2} />);
}

function CompanionMarks({ id }: { id: DotStickerId }) {
  switch (id) {
    case 'fish-shell': return <g>
      <Line d="M27 91 Q23 82 18 78 M29 90 Q28 78 30 73 M31 90 Q34 82 40 77" ink="#ca7776" w={1.1} />
      <path d="M24 91 q5 1 10 -3 l-1 4 -6 3Z" fill="#e69a88" />
    </g>;
    case 'duck-lilypad': return <><Line d="M16 87 q10 -2 17 1 M26 83 l5 4 M22 93 l8 -3" ink="#609d7c" w={.95} />
      <path d="M26 82 Q19 79 21 75 Q25 75 28 79 Q28 72 32 72 Q35 76 31 80 Q36 77 39 80 Q35 85 28 84Z" fill="#f3acac" stroke="#ae7980" strokeWidth={.85} /><circle cx="29" cy="81" r="1.7" fill="#ffe397" /></>;
    case 'airplane-cloud': return <Line d="M49 22 q2 -4 5 -4 M58 16 q3 -4 7 -2" ink="#f2faf1" w={1.4} />;
    case 'tractor-furrows': return <g fill="#88ad74"><path d="M75 91 q-5 -7 -12 -6 q3 6 12 6 q2 -8 9 -9 q-1 7 -9 9Z" /><path d="M21 92 q-3 -5 -8 -4 q2 4 8 4 q1 -6 6 -7 q0 5 -6 7Z" /></g>;
    case 'elephant-water': return <><Line d="M138 40 q4 -7 0 -12 M139 45 q1 -2 1 -3" ink="#e1f4ec" w={1.4} />
      <path d="M129 11 q-6 7 -1 8 q5 -2 1 -8Z M121 18 q-4 5 -1 6 q4 0 1 -6Z" fill="#8fcbd5" /></>;
    case 'dinosaur-egg': return <g>
      <path d="M21 44 q9 0 9 2 q13 3 26 -6 l-4 6 q-17 8 -31 -2Z" fill="#87b69a" />
      <g fill="#d2a27a"><ellipse cx="33" cy="28" rx="3.1" ry="3.5" /><ellipse cx="45" cy="37" rx="3.8" ry="2.7" /><circle cx="42" cy="24" r="1.7" /></g>
      <Line d="M30 22 q2 -4 6 -5" ink="#fff1cd" />
    </g>;
    case 'train-hills': return <><path d="M16 16 l4 -6 5 5 -4 -1 -2 2 -1 -2Z M30 15 l6 -8 5 9 -5 -3 -2 3 -1 -2Z" fill="#eff4da" />
      <Line d="M13 24 l8 -3 M32 22 l8 -2" ink="#79aa9c" w={1} /></>;
    case 'spaceship-moon': return <g fill="#eab678"><circle cx="24" cy="21" r="2" /><circle cx="23" cy="31" r="1.3" /><circle cx="30" cy="37" r="2.4" /></g>;
    case 'dinosaur-volcano': return <><path d="M33 15 l11 2 6 9 -7 -2 -4 4 -3 -7 -6 2Z" fill="#e8b28a" />
      <Line d="M18 37 l11 -8 M47 31 l6 6" ink="#af817b" w={1.1} />
      <g fill="#bd925e"><ellipse cx="28" cy="87" rx="2.1" ry="3" /><circle cx="23" cy="84" r="1.2" /><circle cx="25.5" cy="82" r="1.2" /></g></>;
    default: return null;
  }
}

function Wheel({ x, y, r, warm = false }: { x: number; y: number; r: number; warm?: boolean }) {
  return <g transform={`translate(${x} ${y})`}>
    <circle r={r} fill="#354d5b" stroke="#304451" />
    <circle r={r * .72} fill={warm ? '#ed9374' : '#bad8cf'} stroke="#48606a" />
    <Part name="spokes" motion="spin" duration={840} times={2}>
      <path d={`M0 ${-r * .59} V${r * .59} M${-r * .51} ${r * .29} L${r * .51} ${-r * .29} M${-r * .51} ${-r * .29} L${r * .51} ${r * .29}`}
        stroke={warm ? '#fff1bb' : '#eef8da'} strokeWidth={r * .18} />
    </Part>
    <circle r={r * .22} fill={warm ? '#ac6262' : '#63868a'} />
  </g>;
}

const duckWing = 'M88 51 C80 43 63 48 52 59 Q46 65 39 66 Q43 72 52 71 Q49 76 60 74 Q81 76 88 60 Q92 55 88 51Z';
const duckBill = 'M113 23 Q119 21 124 26 Q131 30 138 27 Q140 34 130 37 Q119 39 113 34 Q110 29 113 23Z';
function DuckFeet() {
  return <g fill="#ee9c54" stroke="#ad7443" strokeWidth={1.5}>
    <Part name="far-paddle" pivot="85px 77px" amount={-20} duration={660}>
      <path d="M85 76 L86 86 Q94 86 100 90 L93 91 L90 94 L80 90 L78 79" />
    </Part>
    <Part name="near-paddle" pivot="58px 79px" amount={18} duration={660}>
      <path d="M57 77 L57 89 Q68 89 73 94 L65 94 L62 97 L50 93 L50 80" />
    </Part>
  </g>;
}

const dinoMouth = 'M109 33 Q124 41 143 32 Q138 48 120 44 Q112 42 109 33Z';
const dinoArm = 'M91 53 Q97 53 102 59 Q109 56 113 58 Q116 61 111 63 Q114 66 109 67 Q102 66 99 68 Q91 64 89 60';
const cloudEyes = (x: number, y: number, gap: number) => <g>
  <Eye x={x} y={y} r={1.65} /><Eye x={x + gap} y={y} r={1.65} />
  <Line d={`M${x + 4} ${y + 3} q3 3 6 0`} ink="#436675" w={1} />
</g>;

const lionFace = 'M46 46 Q45 34 56 33 Q64 24 80 28 Q97 24 105 33 Q118 36 114 50 Q119 68 96 76 Q80 91 64 76 Q44 67 46 46Z';
const lionMuzzle = 'M63 63 Q62 55 74 53 Q81 51 84 54 Q98 53 98 62 Q97 70 88 69 Q83 69 80 65 Q75 71 68 68 Q63 67 63 63Z';
const snailShell = 'M40 65 Q32 46 45 30 Q58 13 78 18 Q101 20 104 46 Q105 57 100 64 Q75 79 48 70Z';
const spiral = 'M51 62 C39 45 53 24 73 26 C93 27 100 46 88 57 C77 70 57 61 57 48 C57 36 74 32 80 42 C86 52 72 57 69 49';
const stalks = 'M122 47 Q121 39 116 33 M132 45 Q135 35 140 32';
const turtleShell = 'M29 59 Q31 40 47 29 Q64 17 83 23 Q106 28 114 52 L118 61 Q78 82 29 65Z';
const plates = 'M33 53 Q66 70 111 53 M40 42 L54 43 L64 32 L61 24 M54 43 L55 58 M64 32 L81 33 L87 25 M81 33 L90 44 L108 42 M90 44 L87 58';
const balloonPanels = 'M78 10 C52 22 51 45 72 71 M82 10 C108 24 109 45 88 71';
const balloonBasket = 'M68 79 Q80 81 92 79 L90 91 Q80 94 70 91Z';
const houseDoor = 'M70 92 V70 Q70 58 80 58 Q90 58 90 70 V92Z';
const turtlePaws = 'M38 77 q4 3 10 1 l-3 6 q-6 4 -8 -2Z M104 77 q5 3 11 0 l2 6 q-8 7 -13 -1Z';
const butterflySpot = 'M65 49 Q40 29 33 32 Q29 40 42 44Z';
const cabinWindows = [54,65,76,87,98];
const cluePaper = '#f6f5e6';

function Clues({ subject }: { subject: DotSoundId }) {
  switch (subject) {
    case 'fish': return <>
      <path d="M105 35 Q94 48 101 62 Q112 67 125 61" fill={cluePaper} />
      <path d="M117 55 q5 5 11 0 M23 40 L37 47 M23 64 L37 57" />
      <path d="M92 55 Q76 48 66 66 Q80 74 92 59Z" fill={cluePaper} />
      <path d="M72 64 l12 -6 M58 42 q7 3 0 8 M66 38 q7 3 0 8 M66 47 q7 3 0 8" />
      <Eye x={114} y={46} r={4.5} />
    </>;
    case 'sailboat': return <><path d="M76 25 V65 M28 69 L120 69 M67 40 L44 62 L67 62" /><circle cx="72" cy="79" r="3" /><circle cx="90" cy="79" r="3" /></>;
    case 'duck': return <><path d={duckWing} fill={cluePaper} /><Eye x={104} y={22} />
      <path d="M117 25 Q111 28 117 34 Q126 36 134 31 Q124 32 117 25Z M56 65 q9 2 17 -6" /></>;
    case 'teddy': return <><ellipse cx="77" cy="48" rx="15" ry="9" fill={cluePaper} />
      <Eye x={60} y={38} /><Eye x={94} y={38} /><path d="M70 46 Q76 42 82 46 Q79 53 76 52 Q72 51 70 46Z M76 52 q-3 6 -8 2 M76 52 q3 6 8 2" />
      <path d="M77 61 Q62 51 64 66 Q71 67 77 63 Q90 70 91 56 Q85 54 77 61Z" fill={cluePaper} />
      <ellipse cx="45" cy="23" rx="6" ry="5" /><ellipse cx="114" cy="22" rx="6" ry="5" />
    </>;
    case 'airplane': return <>
      <path d="M109 46 Q119 42 130 46 L135 50 L111 51Z" fill={cluePaper} />
      {cabinWindows.map(x => <circle key={x} cx={x} cy={50-(x-54)/28} r="2.2" fill="currentColor" />)}
      <path d="M95 54 Q83 55 74 63 L56 83 Q74 72 92 60Z" fill={cluePaper} />
    </>;
    case 'butterfly': return <>
      {[false,true].map(flip => <g key={String(flip)} transform={flip ? 'translate(160 0) scale(-1 1)' : undefined}>
        <path d={butterflySpot} fill={cluePaper} />
        <path d="M77 52 Q70 51 65 49 M77 57 Q63 58 51 66" />
        <ellipse cx="43" cy="69" rx="7" ry="5" /><circle cx="43" cy="69" r="2.5" fill="currentColor" />
      </g>)}
      <path d="M78 46 Q75 32 65 29 M82 46 Q85 32 95 29" />
      <ellipse cx="80" cy="57" rx="3.8" ry="12" fill={cluePaper} /><circle cx="80" cy="46" r="4" fill={cluePaper} />
      <path d="M77 55 h6 M77 61 h6" />
    </>;
    case 'car': return <><path d="M52 43 Q61 28 75 28 L79 28 L79 43Z M85 28 Q100 27 109 42 L85 43Z M82 48 v15 M87 49 h6" />
      {[42,116].map(x => <g key={x}><circle cx={x} cy="72" r="8" /><circle cx={x} cy="72" r="3" /></g>)}</>;
    case 'tractor': return <><path d="M44 21 H74 L80 43 H40Z M64 21 v20 M118 52 v9 M124 52 v9 M130 52 v9" />
      <path d="M23 58 Q42 34 65 57 M36 62 l14 14 M36 76 l14 -14" /><circle cx="43" cy="69" r="12" /><circle cx="126" cy="74" r="7" /></>;
    case 'house': return <><path d="M31 49 H129 M43 60 h15 v16 H43Z M43 68 h15 M50 60 v16 M102 60 h15 v16 h-15Z M102 68 h15 M109 60 v16" />
      <path d="M70 87 V70 Q70 58 80 58 Q90 58 90 70 V87" /><circle cx="85" cy="77" r="1.6" /><circle cx="80" cy="35" r="5" /></>;
    case 'elephant': return <>
      <path d="M90 26 C80 15 60 17 58 36 C55 52 68 66 79 63 Q91 59 94 40 Q97 30 90 26Z" fill={cluePaper} />
      <path d="M85 31 Q66 23 65 39 Q65 53 79 56 M110 49 q5 4 9 0 M116 63 q1 25 15 22 q10 -2 12 -12 M117 67 l5 -1 M121 74 l4 -2" />
      <Eye x={106} y={35} r={3.3} />
    </>;
    case 'dinosaur': return <><Eye x={103} y={24} r={3.5} /><path d={dinoMouth} /><path d="M116 36 l2 4 3 -3 M127 38 l2 4 3 -5" /><path d={dinoArm} /><ellipse cx="73" cy="56" rx="4" ry="2.6" /><ellipse cx="62" cy="64" rx="3" ry="2" /></>;
    case 'train': return <><path d="M31 28 H58 V48 H31Z M43 28 V48 M72 49 H97 M74 55 H96 M26 63 H133" />
      <circle cx="46" cy="71" r="9" /><circle cx="117" cy="71" r="9" /><path d="M45 71 H117" /></>;
    case 'spaceship': return <><circle cx="80" cy="48" r="13" /><circle cx="80" cy="48" r="9.5" fill={cluePaper} />
      <path d="M73 46 q2 -5 7 -6 M58 71 q22 7 44 0 M68 76 h24 M74 80 q0 8 6 12 q6 -5 6 -12" /></>;
    case 'lion': return <><path d={lionFace} /><path d={lionMuzzle} /><path d="M74 54 Q80 51 86 54 L80 60Z M80 59 v6 M66 60 l-10 -2 M94 60 l10 -2" /><Eye x={64} y={46} /><Eye x={96} y={46} /></>;
    case 'snail': return <><path d={spiral} /><path d="M41 65 Q68 82 101 64 M134 60 q5 4 9 -1" /><path d={stalks} /><Eye x={116} y={32} r={2.2} /><Eye x={140} y={31} r={2.4} /></>;
    case 'turtle': return <>
      <path d={plates} /><path d="M31 64 Q73 82 116 61" />
      <path d={turtlePaws} fill={cluePaper} />
      <path d="M116 56 Q124 44 134 46 Q142 47 143 54 Q145 62 136 64 Q128 66 120 62 L114 64"
        fill={cluePaper} />
      <Eye x={133} y={51} r={2.8} /><path d="M129 58 q5 4 11 0" />
    </>;
    case 'balloon': return <><path d={balloonPanels} /><path d="M48 44 Q80 56 113 44 M72 73 Q80 76 88 73" />
      <path d="M73 80 Q80 82 87 80 L86 88 H74Z M77 83 l4 4 M83 83 l-4 4" /></>;
    case 'weather': return <>{cloudEyes(36, 34, 17)}{cloudEyes(104, 35, 18)}{cloudEyes(64, 64, 18)}
      <path d="M44 85 q-6 7 -2 9 q6 2 2 -9Z M99 85 q-6 7 -2 9 q6 2 2 -9Z" /></>;
  }
}

function Fish({ p }: { p: Paint }) {
  if (!p.archived) return <>
    <Skin p={p} />
    <g clipPath={`url(#${p.clip})`}>
      <path d="M8 24 Q34 30 48 42 Q42 52 47 64 L8 84Z" fill="#ed9561" />
      <Line d="M22 37 L39 46 M21 68 L39 58" ink="#ffdf95" w={2} />
      <path d="M59 22 Q79 48 61 80 L68 85 Q90 54 68 20Z" fill="#fff1b2" />
      <Line d="M81 28 Q95 24 105 29" ink="#ffedb5" w={2.2} />
    </g>
    <Part name="pectoral-fin" pivot="90px 57px" amount={-17} duration={570} times={4}>
      <path d="M92 55 Q76 48 66 66 Q80 74 92 59Z" fill="#4aaba9" stroke="#387f88" />
      <Line d="M72 64 l12 -6" ink="#9cdec5" />
    </Part>
    <Eye x={114} y={46} r={4.5} />
    <ellipse cx="115" cy="56" rx="4" ry="2" fill="#e88f77" />
    <Line d="M127 55 q4 5 10 0" ink="#995e4a" />
  </>;
  return <g transform="scale(.25)" strokeWidth={5}>
    <path d="M210 148 Q234 61 306 34 Q325 29 330 46 Q318 71 332 82 Q367 43 390 49 Q402 51 386 101Z" fill="#39adae" stroke="#247b86" />
    <path d="M267 287 Q272 352 319 364 Q336 365 331 347 L363 312Z" fill="#30999f" />
    <Part name="tail-fan" pivot="162px 215px" amount={13} duration={440} times={5}>
      <path d="M174 192 C132 175 99 124 53 119 Q40 120 44 138 Q44 169 62 206 Q46 238 40 270 Q38 291 54 293 C99 292 147 255 173 246Z" fill={p.accent} stroke={p.ink} />
      <Line d="M65 143 Q113 175 146 205 M61 270 Q108 246 141 227" ink="#ffe595" w={6} />
    </Part>
    <Skin p={p} d="M156 181 C208 109 268 83 337 84 C425 85 505 143 556 199 Q564 208 556 218 C495 283 436 317 359 323 C275 334 207 299 156 255 Q143 222 156 181Z" />
    <path d="M201 132 Q221 115 231 111 Q272 173 240 247 Q224 278 251 309 L229 300 Q206 274 222 238 Q246 178 201 132Z" fill="#fff1bc" />
    <Line d="M250 115 Q279 98 324 100 M198 268 Q257 314 317 315" ink="#ffe094" w={7} />
    <Part name="pectoral-fin" pivot="361px 231px" amount={-17} duration={570} times={4}>
      <path d="M360 223 C332 215 301 224 279 253 Q268 267 285 270 C331 278 360 258 370 234Z" fill="#2aabb0" stroke="#24818a" strokeWidth={4} />
      <Line d="M294 256 Q318 244 346 237" ink="#9be5d2" w={4.5} />
    </Part>
    <Eye x={457} y={199} r={18} />
    <Line d="M435 173 Q448 161 466 169 M503 227 Q513 238 528 226" ink="#84523f" w={5} />
    <ellipse cx="457" cy="235" rx="16" ry="7" fill="#ef8771" />
    <path d="M373 146 l2 4 5 1 -4 3 1 4 -4 -2 -5 2 1 -5 -3 -2 5 -1Z" fill="#ffe4a0" />
  </g>;
}

function Sailboat({ p }: { p: Paint }) {
  if (!p.archived) return <>
    <Skin p={p} />
    <path d="M76 10 L18 68 L73 66Z" fill="#77c1bb" stroke="#538c91" />
    <path d="M81 25 L98 41 L82 41Z M83 48 H105 L116 59 L84 61Z" fill="#e88c70" />
    <Line d="M65 34 L42 58 L64 56" ink="#cdebe1" />
    <path d="M18 68 H143 L120 89 H42Z" fill="#458997" stroke={p.ink} strokeWidth={1.2} />
    <path d="M22 71 Q79 74 138 71 L133 76 Q79 80 28 76Z" fill="#ffe2a2" />
    <Part name="swinging-lifebuoy" pivot="80px 77px" amount={8} duration={680}>
      <circle cx="80" cy="82" r="4" fill="none" stroke="#f8eaca" strokeWidth={2.3} />
      <path d="M77 79 l1 1 M82 84 l1 1" stroke="#d57b64" strokeWidth={2} />
    </Part>
    <Line d="M76 14 V66" ink="#7b6661" w={1.8} />
  </>;
  return <>
    <Part name="sails" pivot="76px 67px" amount={-4} duration={840} times={2}>
      <path d="M76 10 L126 62 Q104 66 79 65Z" fill={p.body} stroke={p.ink} strokeWidth={1.3} />
      <path d="M84 23 L101 41 Q91 43 83 42Z M86 49 Q99 50 108 48 L118 58 Q108 61 88 61Z" fill="#e78069" />
      <polygon data-part="foresail" points="76,10 18,68 69,64" fill="#76c1c0" stroke="#4c8291" strokeWidth={1.2} />
      <Line d="M65 33 L40 56 L64 55" ink="#cdebe1" w={1.5} />
    </Part>
    <Line d="M76 10 V69" ink="#785a59" w={2.5} />
    <Part name="mast-pennant" pivot="77px 11px" amount={12}><path d="M77 9 Q88 4 96 10 L86 14 L77 14Z" fill="#ed9364" /></Part>
    <polygon data-part="hull" points="18,68 143,68 120,89 42,89" fill="#438998" stroke={p.ink} strokeWidth={1.5} />
    <path d="M21 70 Q81 74 139 70 L133 75 Q78 80 26 75Z" fill="#ffe9ad" />
    {[55,74,93,112].map(x => <circle key={x} cx={x} cy="82" r="2.7" fill="#c6ede1" stroke="#365d75" />)}
  </>;
}

function Duck({ p }: { p: Paint }) {
  return <>
    {p.archived && <><Part name="water-rings" motion="swell" pivot="78px 87px" duration={850} times={2}>
      <Line d="M12 82 Q23 86 35 82 M85 92 Q108 97 128 90 M111 80 Q126 83 140 78" ink="#79bebd" w={1.3} />
    </Part>
    <DuckFeet /></>}
    <Skin p={p} d={p.archived ? `${p.outline} C125 43 105 41 115 35 Q125 30 119 23 Q117 10 103 10 C90 8 83 18 87 30Z` : p.outline} />
    <Part name="fluttering-wing" pivot="87px 56px" amount={19} duration={410} times={5}>
      <path d={duckWing} fill="#f3bd55" stroke="#bb8a4c" strokeWidth={1.2} />
      <Line d="M51 66 q12 1 20 -9 M60 68 q13 -2 17 -10" ink="#ffe694" />
    </Part>
    <Part name="bill" pivot="113px 29px" amount={7} duration={400} times={2}>
      <path d={duckBill} fill="#ec965b" stroke="#a56849" /><Line d="M116 31 Q126 34 136 30" ink="#b7694b" w={1} />
    </Part>
    <Eye x={105} y={23} r={3} /><ellipse cx="105" cy="30" rx="3" ry="1.5" fill="#f7ad78" />
    <Line d="M93 17 Q98 12 104 14 M32 63 Q36 72 45 74" ink="#fff6c1" />
  </>;
}

function Teddy({ p }: { p: Paint }) {
  return <>
    <Skin p={p} />
    <ellipse cx="45" cy="23" rx="7" ry="6.8" fill="#eeb79b" /><ellipse cx="114" cy="22" rx="7" ry="6.5" fill="#eeb79b" />
    <ellipse cx="78" cy="73" rx="21" ry="15" fill="#f0c298" />
    <path d="M48 51 Q35 38 51 25 Q61 16 79 17 Q104 16 114 33 Q123 54 95 60 Q64 65 48 51Z" fill={p.body} stroke="#b57b5c" />
    <ellipse cx="77" cy="48" rx="15" ry="9" fill="#ffdbad" /><Eye x={61} y={38} /><Eye x={94} y={38} />
    <path d="M71 45 Q77 42 83 45 Q81 51 77 51 Q73 50 71 45Z" fill="#684c48" />
    <Line d="M77 51 q-3 5 -8 2 M77 51 q3 5 8 2" ink="#815347" w={1.2} />
    <Part name="waving-paw" pivot="113px 65px" amount={-21} duration={590}>
      <ellipse cx="127" cy="62" rx="11" ry="8" fill="#d79a73" stroke="#a36d53" />
      <ellipse cx="129" cy="63" rx="4.3" ry="3" fill="#f7cfad" />
      {[124,129,134].map((x,i) => <circle key={x} cx={x} cy={i===1?57:58.5} r="1.4" fill="#f7cfad" />)}
    </Part>
    <g fill="#eab399"><ellipse cx="47" cy="86" rx="10" ry="5.6" /><ellipse cx="113" cy="86" rx="10" ry="5.6" /></g>
    <Part name="bow" pivot="78px 61px" amount={10} duration={720}><path d="M77 61 Q62 51 64 66 Q71 67 77 63 Q90 70 91 56 Q85 54 77 61Z" fill="#4a9ea2" stroke="#427d87" /><circle cx="77" cy="62" r="2.2" fill="#8bcfc5" /></Part>
  </>;
}

function Airplane({ p }: { p: Paint }) {
  return <>
    {p.archived && <Part name="far-wing" pivot="91px 46px" amount={4} duration={780} times={2}><path d="M80 48 L55 17 L66 15 L117 43Z" fill="#76bbb9" stroke="#487e89" /></Part>}
    <Skin p={p} />
    {!p.archived && <path d="M79 44 L55 17 L66 15 L117 41Z" fill="#76bbb9" stroke="#487e89" />}
    <path d="M20 53 Q58 56 139 52 L132 59 L96 61 L62 62 L36 60Z" fill="#e49a65" />
    <path d="M63 63 L87 51 Q98 47 103 52 L96 65 L60 92 L44 91Z" fill="#5facae" stroke="#407b8a" strokeWidth={1.2} />
    <path d="M51 84 L66 84 L58 90 L47 90Z M15 35 L25 35 L34 43 L20 42Z" fill="#f6ad71" />
    <path d="M110 46 Q122 41 131 46 L135 50 L110 51Z" fill="#476f81" /><Line d="M116 46 l7 -1" ink="#c6e8df" w={1.4} />
    {cabinWindows.map(x => <circle key={x} cx={x} cy={50-(x-54)/28} r="2.2" fill="#47778a" stroke="#ffdfa1" strokeWidth={.7} />)}
    <Part name="rudder" pivot="29px 44px" amount={8} duration={680}><path d="M18 38 L24 38 L32 44 L24 44Z" fill="#82bec1" /></Part>
  </>;
}

function Butterfly({ p }: { p: Paint }) {
  const leftWing = 'M80 38 Q70 19 54 13 Q32 3 18 17 Q9 29 17 43 Q23 52 36 55 Q11 72 30 85 Q49 99 65 81 Q75 70 80 61Z';
  const rightWingMirrored = 'M80 38 Q77 36 72 30 Q68 23 53 15 Q39 5 24 15 Q9 22 15 39 Q21 52 35 55 Q16 71 27 83 Q43 98 63 82 Q74 74 80 61Z';
  return <>
    {[false,true].map(flip => <g key={String(flip)} transform={flip?'translate(160 0) scale(-1 1)':undefined}>
      <Part name={flip?'right-wing':'left-wing'} motion="flap" pivot="80px 51px" duration={620} times={3}>
        <Skin p={p} d={flip ? rightWingMirrored : leftWing} />
        <path d="M71 46 Q47 14 29 20 Q16 28 27 42 Q41 50 71 46Z" fill="#ffcd88" />
        <path d={`${butterflySpot} M66 59 Q32 53 31 71 Q34 84 47 79 Q61 70 66 59Z`} fill="#aa6090" />
        <ellipse cx="43" cy="69" rx="6" ry="5" fill="#ffe3a2" /><circle cx="43" cy="69" r="2.8" fill="#577c88" />
        <g fill="#ffedca"><circle cx="24" cy="30" r="2" /><circle cx="27" cy="38" r="1.6" /><circle cx="35" cy="44" r="1.4" /></g>
        <g transform={flip?'translate(160 0) scale(-1 1)':undefined}><Details p={p} place={flip?'rightWing':'leftWing'} /></g>
      </Part>
    </g>)}
    <Line d="M78 42 Q76 31 67 29 M82 42 Q85 31 93 29" ink="#5c4a60" />
    <ellipse cx="80" cy="54" rx="3.6" ry="13" fill="#66516e" /><circle cx="80" cy="42" r="4" fill="#80627d" />
    <Line d="M78 51 h4 M78 57 h4" ink="#b793a6" w={1} />
  </>;
}

function Car({ p }: { p: Paint }) {
  return <>
    <Skin p={p} /><path d="M17 59 Q57 66 139 54 L143 63 Q93 74 19 68Z" fill="#dc6a62" />
    <path d="M51 43 Q59 27 74 27 L79 27 L79 43Z M85 27 Q100 26 111 42 L85 43Z" fill="#568798" stroke="#985e63" />
    <Line d="M58 39 Q64 31 71 31 M90 31 q6 0 11 4" ink="#bde3dd" w={2} />
    <Line d="M82 48 v15 M87 49 h6 M21 56 q8 -4 16 -4" ink="#ad5559" w={1} />
    <path d="M134 48 Q140 49 143 54 L133 56 L130 52Z" fill="#fff1bc" />
    <path d="M13 57 h8 l-1 6 h-7Z" fill="#f3a277" />
    <Wheel x={42} y={72} r={13.5} /><Wheel x={116} y={72} r={13.5} />
    <Line d="M61 69 h34" ink="#ffe0a6" w={2} />
  </>;
}

function Tractor({ p }: { p: Paint }) {
  return <>
    {p.archived && <Part name="exhaust" motion="puff" pivot="107px 24px" duration={800} times={3}>
      <path d="M104 19 Q99 17 103 13 Q106 8 111 12 Q118 16 111 19Z" fill="#a2c6bd" />
    </Part>}
    <Skin p={p} />
    <path d="M42 20 H76 L82 43 H38Z" fill="#accfc8" stroke="#4d827b" strokeWidth={1.4} />
    <Line d="M64 21 v20 M47 26 l6 -4" ink="#f2f8d5" w={2} />
    <path d="M34 12 H79 L85 19 H31Z" fill="#e5a56f" stroke={p.ink} />
    <path d="M85 47 Q109 45 136 48 L140 55 L86 55Z" fill="#ebcf7a" />
    <path d="M102 25 h8 l2 18 h-9Z" fill="#686c6c" />
    <Line d="M118 57 v7 M124 57 v7 M130 57 v6" ink="#47796e" w={1.8} />
    <Wheel x={43} y={69} r={23} warm /><Wheel x={126} y={74} r={15} warm />
    <path d="M17 61 Q21 42 43 41 Q60 40 71 56 L67 59 Q57 47 43 47 Q27 46 20 64Z" fill="#a3d494" stroke="#5b876c" />
  </>;
}

function House({ p }: { p: Paint }) {
  if (!p.archived) return <>
    <Skin p={p} />
    <path d="M29 49 L80 10 L131 49Z" fill="#cc7875" stroke="#925f60" strokeWidth={1.4} />
    <Line d="M41 45 L80 16 L118 45" ink="#edaa8d" w={1.6} />
    <circle cx="80" cy="35" r="6" fill="#81b5b7" stroke="#95675d" strokeWidth={1.4} />
    {[43,102].map(x => <g key={x}>
      <rect x={x} y="60" width="15" height="16" rx=".7" fill="#87c2ba" stroke="#ad8064" />
      <Line d={`M${x+7.5} 60 v16 M${x} 68 h15`} ink="#fff0bd" />
      <path d={`M${x-2} 76 h19 l-2 3 h-15Z`} fill="#bc816b" />
    </g>)}
    <path d={houseDoor} fill="#3e6173" />
    <Part name="opening-door" motion="flap" pivot="70px 75px" duration={880} times={2}>
      <path d={houseDoor} fill="#69a6aa" stroke="#537880" /><circle cx="85" cy="77" r="1.6" fill="#ffe39a" />
    </Part>
  </>;
  const door = p.ornaments.find(o => o.place === 'door');
  const doorShape = door?.path ?? 'M65 92 V70 Q64 57 77 57 Q91 57 90 70 V92Z';
  return <>
    <Skin p={p} />
    <path d="M25 51 L65 19 L128 59 V92 H34 L25 79Z" fill={p.body} />
    <path d="M96 35 V15 H109 L110 44Z" fill="#c48772" stroke="#94665e" />
    <path d="M11 48 L65 8 L143 60 L128 62 L65 22 L25 56Z" fill="#cc7875" stroke="#8c5c61" strokeWidth={1.4} />
    <Line d="M26 44 L64 16 M86 27 L117 47" ink="#f3b39a" w={1.6} />
    <circle cx="74" cy="40" r="6.8" fill="#6ba6ad" stroke="#b37e62" strokeWidth={2} />
    <Line d="M70 39 q2 -3 5 -3" ink="#c7e9d8" w={1.3} />
    {door && <path d="M60 88 H97 L100 92 H58Z" fill="#caa287" stroke="#95796b" strokeWidth={.8} />}
    <path d={doorShape} fill="#395d71" />
    <Part name="opening-door" motion="flap" pivot="65px 76px" duration={950} times={2}>
      <path d={doorShape} fill={door?.fill ?? '#69a6aa'} stroke={door?.ink ?? '#4d777f'} />
      {door && <Line d="M68 73 v10 M73 62 q6 -5 12 0" ink="#80b5b8" w={1.2} />}
      <circle cx="85" cy="77" r="1.6" fill="#ffda87" />
    </Part>
    {[40,100].map(x => <g key={x} transform={`translate(${x} 60)`}>
      <path d="M0 0 H15 V17 H0Z" fill="#8bc1bd" stroke="#b08064" strokeWidth={1.6} />
      <Line d="M7.5 0 v17 M0 8 h15" ink="#fff1c1" />
      <path d="M-2 17 h19 l-2 5 H0Z" fill="#ae7467" />
      {[1,7,13].map((cx,i) => <g key={cx}><circle cx={cx} cy={15+i%2} r="2" fill="#e78276" /><path d={`M${cx} 17 q-3 -1 -3 -3`} fill="none" stroke="#629572" /></g>)}
    </g>)}
    <Part name="chimney-smoke" motion="puff" pivot="102px 13px" duration={950} times={2}>
      <path d="M99 10 Q93 6 99 3 Q101 1 105 3 Q112 4 110 8 Q108 11 104 9Z" fill="#b9cfbd" />
    </Part>
  </>;
}

function Elephant({ p }: { p: Paint }) {
  return <>
    <Skin p={p} />
    <g clipPath={`url(#${p.clip})`}>
      <path d="M17 51 Q33 68 64 63 Q83 73 107 52 Q111 64 115 68 L104 99 H31Z" fill="#8fa3dc" />
      <path d="M28 34 Q45 20 58 26" fill="none" stroke="#d7e5fc" strokeWidth={2.2} />
      <path d="M39 88 q4 -7 7 0 q4 -7 8 0 M85 88 q4 -7 7 0 q4 -7 8 0" fill="#d9c9e6" />
    </g>
    <Part name="fan-ear" pivot="91px 30px" amount={-16} duration={680}>
      <path d="M90 26 C80 15 60 17 58 36 C55 52 68 66 79 63 Q91 59 94 40 Q97 30 90 26Z" fill="#9eaee1" stroke="#7779a6" strokeWidth={1.35} />
      <path d="M85 31 Q66 23 65 39 Q65 53 79 56 Q85 53 87 46 Q76 50 74 41 Q73 33 85 31Z" fill="#d6badb" />
    </Part>
    <Eye x={106} y={35} r={3.3} /><ellipse cx="104" cy="43" rx="4" ry="1.9" fill="#c29dc5" />
    <Line d="M102 27 q4 -2 7 0 M110 49 q5 4 9 0 M117 64 l5 -1 M119 71 l4 -2 M138 63 l6 2" ink="#77749a" w={1.25} />
    <Part name="tail-tuft" pivot="24px 64px" amount={9} duration={710}><path d="M23 67 Q23 79 19 82 Q11 87 17 91 Q27 88 26 70Z" fill="#8c91c5" stroke="#757ba4" /></Part>
  </>;
}

function Dinosaur({ p }: { p: Paint }) {
  return <>
    <Part name="far-arm" pivot="106px 52px" amount={-17} duration={770}>
      <path d="M104 49 Q113 48 116 54 Q124 49 127 52 Q130 57 123 58 Q127 63 121 62 Q108 66 102 56Z" fill="#6fab8f" stroke="#537f72" />
    </Part>
    <Skin p={p} />
    <g clipPath={`url(#${p.clip})`}>
      <path d="M112 42 Q102 50 104 62 Q111 76 94 81 Q77 83 63 74 Q89 74 93 58 Q95 47 103 40Z" fill="#d4dda0" />
      <path d="M8 52 Q30 74 54 65 Q65 60 75 40 Q64 69 51 71 Q25 78 8 56Z" fill="#91cd9a" />
      <path d="M83 31 Q78 22 90 17 M112 17 q3 3 7 5" fill="none" stroke="#d5eab3" strokeWidth={2} />
      <g fill="#529c86">
        <ellipse cx="76" cy="49" rx="3.3" ry="2.6" /><ellipse cx="70" cy="56" rx="4.3" ry="3" />
        <ellipse cx="61" cy="64" rx="3.4" ry="2.2" /><circle cx="79" cy="57" r="1.4" /><circle cx="66" cy="64" r="1.5" />
      </g>
      <path d="M51 95 q1 -6 5 -4 l2 5 M60 97 q1 -6 5 -4 l2 5 M105 96 q2 -6 6 -4 l2 5 M116 95 q1 -6 5 -4 l2 3" fill="#e6d9aa" />
    </g>
    <Part name="laughing-jaw" pivot="109px 34px" amount={6} duration={520}>
      <path d={dinoMouth} fill="#7e5759" stroke="#476e63" strokeWidth={1.2} />
      <path d="M118 41 Q126 40 132 43 Q123 46 118 41Z" fill="#e69b87" />
      <path d="M114 35.6 l2.6 4.3 2.4 -3.2 M121 37.2 l3.2 4.6 2.6 -4.5 M130 37 l2.8 3.6 2.6 -4.9" fill="#fff1cf" />
    </Part>
    <Part name="tiny-waving-arm" pivot="92px 54px" amount={-23} duration={630}>
      <path d={dinoArm} fill="#88c39a" stroke="#558673" strokeWidth={1.3} /><Line d="M107 61 l2 -1" ink="#d5e9b5" w={1.1} />
    </Part>
    <Eye x={102} y={25} r={4.2} /><ellipse cx="105" cy="33" rx="3.8" ry="1.8" fill="#e4b491" />
    <Line d="M97 18 Q101 15 105 17 M136 26 q1 -2 3 0" ink="#4d7563" w={1.5} />
  </>;
}

function Train({ p }: { p: Paint }) {
  if (!p.archived) return <>
    <Skin p={p} />
    <path d="M22 19 H69 V24 H22Z M98 23 H119 V29 H99Z" fill="#e89c70" stroke="#9e7165" />
    <path d="M31 28 H58 V48 H31Z" fill="#508491" stroke="#e8e7ae" strokeWidth={1.7} />
    <Line d="M43 28 V48 M33 37 l6 -5" ink="#ace0d7" />
    <path d="M75 44 H82 V63 H75Z M104 44 H111 V63 H104Z" fill="#f3c77e" />
    <circle cx="130" cy="52" r="3.5" fill="#ffdd87" stroke="#a08a69" />
    <path d="M22 63 H136 L143 68 H21Z" fill="#547682" />
    <Wheel x={46} y={71} r={13.5} warm /><Wheel x={117} y={71} r={14.5} warm />
    <Part name="coupling-rod" motion="lift" amount={-2} duration={420} times={5}>
      <path d="M45 71 Q45 69 48 69 H117 Q121 71 117 74 H48Z" fill="#f3d9a8" stroke="#906f61" />
    </Part>
  </>;
  return <>
    <Part name="steam-plume" motion="puff" pivot="120px 22px" duration={790}>
      <path d="M114 16 Q106 14 111 10 Q105 6 112 4 Q119 1 123 7 Q133 5 134 11 Q134 16 127 15 Q122 21 117 18Z" fill="#abcac0" />
    </Part>
    <Skin p={p} />
    <path d="M12 38 Q13 32 19 32 H49 L54 39Z M57 20 L60 13 H91 L98 21Z" fill="#efaa79" stroke="#926b60" />
    <path d="M14 54 H51 V62 H14Z M63 48 H89 V62 H63Z" fill="#e9ba78" />
    <path d="M20 40 H45 V51 H20Z M69 25 H86 V44 H69Z" fill="#517884" stroke="#d3e6bc" strokeWidth={1.6} />
    <Line d="M32 40 v10 M73 30 l4 -3" ink="#a3d5d1" />
    <path d="M108 43 h6 v22 h-6Z M126 43 h5 l3 20 h-6Z" fill="#edb978" />
    <path d="M111 23 h17 v5 h-17Z M13 63 H137 L144 69 H12Z" fill="#5c7480" />
    <circle cx="136" cy="50" r="4" fill="#ffdb88" stroke="#9e8b6a" />
    <Wheel x={31} y={71} r={11.5} warm /><Wheel x={75} y={71} r={13} warm /><Wheel x={119} y={71} r={13.5} warm />
    <Part name="coupling-rod" motion="lift" amount={-3} duration={420} times={5}>
      <path d="M73 72 Q72 69 76 69 L121 69 Q125 71 121 74 L76 74Z" fill="#f3d9a8" stroke="#906f61" />
    </Part>
  </>;
}

function Spaceship({ p }: { p: Paint }) {
  return <>
    <Part name="jet-plume" motion="flap" pivot="80px 84px" duration={325} times={7}>
      <path d="M66 81 Q66 92 71 96 L75 92 L79 102 Q89 97 92 82Z" fill="#ef9867" />
      <path d="M74 83 Q74 91 80 95 Q86 89 86 83Z" fill="#ffe59a" />
    </Part>
    <Skin p={p} />
    <g clipPath={`url(#${p.clip})`}>
      <path d="M23 92 Q36 59 53 49 L62 61 L56 77Z M107 49 Q129 57 139 92 L104 77 L98 60Z" fill="#6cb2b3" stroke="#527c8e" />
      <path d="M52 34 Q79 44 108 33 L80 3Z" fill="#df8778" />
      <path d="M56 72 Q79 79 103 72 L101 85 Q79 92 60 85Z" fill="#d88777" />
      <Line d="M61 35 Q56 47 57 57 M69 24 q5 -6 10 -9" ink="#fff1be" w={2.1} />
    </g>
    <circle cx="80" cy="48" r="13" fill="#dfae7f" stroke="#9f7b76" />
    <circle cx="80" cy="48" r="9.5" fill="#597c9a" stroke="#f8d69b" strokeWidth={1.5} />
    <Part name="window-glint" motion="swell" pivot="79px 46px" duration={850} times={2}>
      <path d="M73 45 Q74 40 80 40 L76 46Z M84 45 l1 1.8 2 .3 -1.7 1.1 .4 2 -1.7 -1 -1.8 1 .5 -2 -1.8 -1.1 2.2 -.3Z" fill="#c9ede4" />
    </Part>
    <path d="M75 71 Q80 56 85 70 L82 86 L78 92 L75 85Z" fill="#7cbfc0" stroke="#5f8a98" />
  </>;
}

function Lion({ p }: { p: Paint }) {
  return <>
    <Skin p={p} />
    <g fill="#e99c59" stroke="#ae694e" strokeWidth={1.1}>
      <path d="M42 35 Q43 19 55 26 Q64 31 60 39Z" />
      <path d="M100 39 Q96 30 106 26 Q119 20 119 35Z" />
    </g>
    <path d="M46 32 Q48 26 54 30 L57 35Z M104 35 Q110 26 115 31 L109 36Z" fill="#d98777" />
    <path d={lionFace} fill="#f3bf70" stroke="#bb7d50" strokeWidth={1.3} />
    <path d="M67 28 Q76 18 86 23 L82 28 L93 27 Q87 34 78 35 L80 30 L72 33Z" fill="#c47b4e" />
    <Line d="M38 43 l-6 7 M40 63 l-7 3 M51 77 l-4 5 M122 43 l6 7 M120 63 l7 3 M109 77 l4 5" ink="#f4b770" w={2.2} />
    <Eye x={64} y={46} r={3.2} /><Eye x={96} y={46} r={3.2} />
    <Line d="M59 40 q4 -3 8 -1 M93 39 q4 -2 8 1" ink="#9d694a" />
    <Part name="whiskered-muzzle" motion="lift" amount={-1.6} duration={560} times={3}>
      <path d={lionMuzzle} fill="#ffe2a5" stroke="#c79260" />
      <path d="M73 54 Q79 50 87 54 Q85 59 80 61 Q75 59 73 54Z" fill="#704e49" />
      <Line d="M80 60 v4 q-4 5 -9 1 M80 64 q4 5 9 1 M66 60 l-12 -2 M67 63 l-12 2 M94 60 l12 -2 M93 63 l12 2" ink="#8b644e" w={1} />
    </Part>
  </>;
}

function Snail({ p }: { p: Paint }) {
  return <>
    <Skin p={p} />
    <Line d="M24 80 Q48 85 69 83 T115 80" ink="#e5e3a9" w={2} />
    <Part name="spiral-shell" pivot="70px 67px" amount={-4} duration={720} times={2}>
      <path d={snailShell} fill="#e6ab8d" stroke="#976c66" strokeWidth={1.5} />
      <path d="M42 51 Q47 71 69 71 Q87 72 100 63 Q75 81 48 69Z" fill="#c68577" />
      <path d={spiral} fill="none" stroke="#9e686a" strokeWidth={3} />
      <Line d="M50 35 q7 -9 18 -10 M63 54 q3 5 9 6" ink="#ffdbad" w={1.9} />
    </Part>
    <Part name="feelers" pivot="127px 47px" amount={7} duration={680}>
      <Line d={stalks} ink={p.ink} w={2.3} />
      <Eye x={116} y={32} r={3} /><Eye x={140} y={31} r={3.2} />
    </Part>
    <ellipse cx="132" cy="57" rx="3.8" ry="2" fill="#e6ae86" />
    <Line d="M134 60 q5 4 9 -1" ink={p.ink} />
  </>;
}

function Turtle({ p }: { p: Paint }) {
  return <>
    <Skin p={p} />
    <path d={turtlePaws} fill="#72aa8c" />
    <Part name="plated-shell" pivot="75px 65px" amount={2.7} duration={780} times={2}>
      <path d={turtleShell} fill="#769d74" stroke="#4d7563" strokeWidth={1.4} />
      <path d="M54 43 L64 32 L81 33 L90 44 L87 58 Q69 63 55 58Z" fill="#a2bc79" />
      <path d="M42 42 Q48 31 61 26 L64 32 L54 43Z M91 43 L106 43 L112 53 L88 58Z" fill="#97b587" />
      <path d={plates} fill="none" stroke="#507763" strokeWidth={1.5} />
      <Line d="M33 62 Q71 78 112 61" ink="#e6d389" w={2.4} />
      <Line d="M63 40 l4 -3 8 1" ink="#cadd95" w={1.6} />
    </Part>
    <Eye x={133} y={51} r={3.2} /><ellipse cx="129" cy="58" rx="3" ry="1.7" fill="#e4b18e" />
    <Line d="M128 59 q6 5 13 0" ink={p.ink} />
  </>;
}

function Balloon({ p }: { p: Paint }) {
  return <>
    <path d={`${p.outline} M69 74 Q80 77 91 74 L90 79 Q80 81 70 79Z`} fill={p.body} fillRule="evenodd" stroke={p.ink} strokeWidth={1.3} />
    <path d="M80 9 C58 19 51 46 72 71 Q80 74 88 71 C109 45 102 20 80 9Z" fill="#f9d287" />
    <path d={balloonPanels} fill="none" stroke="#bc8276" strokeWidth={1.1} />
    <g clipPath={`url(#${p.clip})`}>
      <path d="M36 40 Q80 59 124 40 L121 50 Q80 68 39 50Z" fill="#71b4b1" />
      <Line d="M38 44 Q80 61 121 44" ink="#c5e1cb" />
    </g>
    <path d="M67 71 Q80 74 93 71 L92 75 Q80 78 68 75Z" fill="#a66c60" />
    <Part name="woven-basket" pivot="80px 75px" amount={5} duration={840} times={2}>
      <path d={balloonBasket} fill="#c49369" stroke="#856558" strokeWidth={1.2} />
      <Line d="M71 83 l7 7 M77 83 l8 8 M84 83 l5 5 M87 83 l-7 8 M80 83 l-7 7" ink="#9e735b" w={.85} />
      <Line d="M69 80 Q80 82 91 80" ink="#f3c28d" w={1.6} />
    </Part>
  </>;
}

function Weather({ p }: { p: Paint }) {
  return <>
    <Part name="emerging-sun" motion="lift" amount={-5} duration={2000} times={1}>
      <path d="M92 26 Q83 20 80 28 Q78 34 85 39 Q75 43 79 50 Q82 56 93 52 Q86 62 94 66 Q102 68 108 57 L119 56 L117 27Z" fill="#ffc36d" stroke="#ad7447" strokeWidth={1.3} />
      <path d={DOT_WEATHER_PATHS.sun} fill="#ffbb62" stroke="#ad7447" strokeWidth={1.4} />
      <ellipse cx="117" cy="35" rx="20" ry="19" fill="#ffdf81" /><Line d="M103 27 q4 -6 10 -6" ink="#fff1ad" />
      {cloudEyes(108,35,18)}<g fill="#f4ad76"><ellipse cx="105" cy="40" rx="3" ry="1.5" /><ellipse cx="129" cy="40" rx="3" ry="1.5" /></g>
    </Part>
    <Part name="passing-high-cloud" motion="swing" pivot="70px 95px" amount={-8} duration={2200} times={1}>
      <path d={DOT_WEATHER_PATHS.cloud} fill="#b1ddd6" stroke="#4a8791" strokeWidth={1.3} />
      <Line d="M21 29 q3 -8 12 -5 M39 21 q6 -8 14 -6" ink="#e7f2dc" w={2} />{cloudEyes(36,34,17)}
    </Part>
    {[...DOT_WEATHER_PATHS.drops, 'M28 80 q-6 10 -1 11 q6 1 1 -11Z', 'M62 84 q-6 11 -1 12 q6 0 1 -12Z',
      'M79 81 q-6 9 -1 10 q5 1 1 -10Z'].map((d,i) =>
      <Part key={d} name={`raindrop-${i+1}`} motion="rain" amount={3+i%2*2} duration={475+i*64} times={3}>
        <path d={d} fill={i%2?'#7fb9ce':'#96ccdb'} stroke="#568fa7" strokeWidth={.85} />
      </Part>)}
    <Part name="passing-rain-cloud" pivot="75px 7px" amount={5} duration={2100} times={1}>
      <path d={DOT_WEATHER_PATHS.rain} fill={p.body} stroke={p.ink} strokeWidth={1.5} />
      <Line d="M28 59 q4 -5 10 -3 M51 56 q7 -7 14 -4 M89 59 q5 -6 10 -2" ink="#cbe9df" w={2} />
      {cloudEyes(64,64,18)}<g fill="#a8afc2"><ellipse cx="60" cy="70" rx="3.5" ry="1.6" /><ellipse cx="85" cy="70" rx="3.5" ry="1.6" /></g>
    </Part>
  </>;
}

const subjects = { fish: Fish, sailboat: Sailboat, duck: Duck, teddy: Teddy, airplane: Airplane, butterfly: Butterfly,
  car: Car, tractor: Tractor, house: House, elephant: Elephant, dinosaur: Dinosaur, train: Train, spaceship: Spaceship,
  lion: Lion, snail: Snail, turtle: Turtle, balloon: Balloon, weather: Weather };

/** Mount inside the board SVG. The board owns the accessible name, pens and targets. */
export function DotDrawingArt({ id, mode, reducedMotion = false }: Props) {
  const ids = useArtIds('paint', 'accent', 'silhouette');
  const entry = DOT_DRAWINGS.find(d => d.id === id) ?? (mode === 'sticker' && DOT_ARCHIVED_STICKERS.find(d => d.id === id));
  if (!entry) throw new RangeError(`Unknown dot drawing: ${id}`);
  const [light, mid, shade, ink] = paints[entry.soundId];
  const Subject = subjects[entry.soundId];
  const p: Paint = { body: `url(#${ids.paint})`, accent: `url(#${ids.accent})`, clip: ids.silhouette, ink,
    outline: entry.outline, ornaments: entry.ornaments, archived: 'replayId' in entry };
  return <g className="dot-art" data-dot-art={id} data-mode={mode} data-subject={entry.soundId}
    data-motion={mode === 'reveal' && !reducedMotion ? 'on' : 'off'} aria-hidden="true" pointerEvents="none"
    transform={`scale(${100 / DOT_PAPER.width} ${100 / DOT_PAPER.height})`} strokeLinejoin="round" strokeLinecap="round">
    {mode === 'hint'
      ? <g className="dot-clues" fill="none" color="#597c80" stroke="currentColor" strokeWidth={1.2}>
          <Clues subject={entry.soundId} />
        </g>
      : <>
        <defs>
          <linearGradient id={ids.paint} x1="13%" y1="0%" x2="53%" y2="100%"><stop stopColor={light} /><stop offset=".54" stopColor={mid} /><stop offset="1" stopColor={shade} /></linearGradient>
          <linearGradient id={ids.accent} x2="75%" y2="100%"><stop stopColor={mid} /><stop offset="1" stopColor={shade} /></linearGradient>
          <clipPath id={ids.silhouette}><path d={entry.outline} /></clipPath>
        </defs>
        <g className="dot-paint-in">
          <g className={`dot-character dot-character--${entry.soundId}`}><Subject p={p} /><Details p={p} place="body" /></g>
          <Details p={p} place="scene" /><CompanionMarks id={id} />
        </g>
      </>}
  </g>;
}
