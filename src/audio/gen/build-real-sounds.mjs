// Reconstruit les sons « réels » de public/sounds à partir des packs OpenGameArt listés dans
// public/sounds/CREDITS.md. Étapes : télécharger et extraire les packs dans un dossier raw/ (un
// sous-dossier x_<nom de l'archive> par pack), puis :
//   node decode-downloads.mjs raw wav     (décode tout en WAV mono 32 kHz, nécessite
//                                           npm i @wasm-audio-decoders/ogg-vorbis et macOS afconvert)
//   node build-real-sounds.mjs <sortie>   (à lancer depuis un dossier voisin de wav/)
// Outil de préparation seulement : le jeu ne l'utilise pas.
// Assemble les bruitages du jeu à partir des enregistrements décodés (../wav).
import fs from 'node:fs'; import path from 'node:path';
const W = path.resolve('../wav'); const OUT = path.resolve(process.argv[2]); fs.mkdirSync(OUT,{recursive:true});
const SR = 32000;
function readWav(f){ const b=fs.readFileSync(f); let o=12, fmt, data; while(o<b.length){ const id=b.toString('ascii',o,o+4), sz=b.readUInt32LE(o+4); if(id==='fmt ') fmt={ch:b.readUInt16LE(o+10)}; if(id==='data'){ data=b.subarray(o+8,o+8+sz); break;} o+=8+sz+(sz&1);} const n=data.length/2/fmt.ch; const x=new Float32Array(n); for(let i=0;i<n;i++){ let s=0; for(let c=0;c<fmt.ch;c++) s+=data.readInt16LE((i*fmt.ch+c)*2); x[i]=s/fmt.ch/32768;} return x; }
function writeWav(f,x){ const b=Buffer.alloc(44+x.length*2); b.write('RIFF',0); b.writeUInt32LE(36+x.length*2,4); b.write('WAVEfmt ',8); b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22); b.writeUInt32LE(SR,24); b.writeUInt32LE(SR*2,28); b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write('data',36); b.writeUInt32LE(x.length*2,40); for(let i=0;i<x.length;i++) b.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(x[i]*32767))),44+i*2); fs.writeFileSync(f,b); return b.length; }
const src = (name) => readWav(path.join(W, name + '.wav'));
const peak = (x) => x.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
/** Retire le silence du début (seuil relatif au pic). */
function trimStart(x, rel=0.03){ const p=peak(x); let i=0; while(i<x.length && Math.abs(x[i])<p*rel) i++; return x.subarray(Math.max(0,i-Math.round(SR*0.002))); }
function seg(x, start=0, dur){ const a=Math.round(start*SR); const b= dur? Math.min(x.length, a+Math.round(dur*SR)) : x.length; return x.slice(a,b); }
function fade(x, inS=0.003, outS){ const y=Float32Array.from(x); const ni=Math.round(inS*SR), no=Math.round((outS ?? Math.min(0.25, x.length/SR*0.3))*SR); for(let i=0;i<ni&&i<y.length;i++) y[i]*=i/ni; for(let i=0;i<no&&i<y.length;i++) y[y.length-1-i]*= (i/no)**1.5; return y; }
function norm(x, db=-1){ const p=peak(x)||1; const g=10**(db/20)/p; return x.map(v=>v*g); }
function mix(layers){ const n=Math.max(...layers.map(l=>Math.round((l.delay??0)*SR)+l.x.length)); const y=new Float32Array(n); for(const l of layers){ const d=Math.round((l.delay??0)*SR); const g=l.gain??1; for(let i=0;i<l.x.length;i++) y[d+i]+=l.x[i]*g; } return y; }
/** Passe-bas simple (pour un « thump » grave). */
function lowpass(x, hz){ const a=Math.exp(-2*Math.PI*hz/SR); const y=new Float32Array(x.length); let s=0; for(let i=0;i<x.length;i++){ s=(1-a)*x[i]+a*s; y[i]=s;} return y; }
/** Boucle sans clic : fondu enchaîné de la fin sur le début. */
function loopify(x, xf=1.0){ const n=Math.round(xf*SR); const y=x.slice(0, x.length-n); for(let i=0;i<n;i++){ const t=i/n; y[i]=y[i]*Math.sqrt(t)+x[x.length-n+i]*Math.sqrt(1-t);} return y; }
const shape = (x, dur, db=-1, out) => norm(fade(seg(trimStart(x),0,dur),0.002,out), db);

const K = 'kenney_interfaceSounds_Audio_';
const RW = '100-CC0-wood-metal-SFX_'; const RS = '100-CC0-SFX_0_';
const HP = 'independent_nu_ljudbank-hits_and_punches_hits_';
const G = 'gregor_quendel_-_free_crowd_cheering_sounds_-_mp3_Gregor_Quendel_-_Free_Crowd_Cheering_Sounds_-_MP3_Gregor_Quendel_-_Crowd_Cheering_Sounds_-_';
const thump = () => lowpass(trimStart(src('qubodupImpact_qubodupImpact_qubodupImpactWood')), 300);

const out = {
  // Tirs : claquement de bois sec + coup grave
  shot_1: norm(fade(mix([{x:seg(trimStart(src(RW+'wood_hit_02')),0,0.3)},{x:seg(thump(),0,0.25),gain:1.4}]),0.002,0.12),-1),
  shot_2: norm(fade(mix([{x:seg(trimStart(src(RS+'hit_01')),0,0.3)},{x:seg(thump(),0,0.25),gain:1.4}]),0.002,0.12),-1),
  shot_3: norm(fade(mix([{x:seg(trimStart(src(RW+'wood_hit_06')),0,0.3)},{x:seg(thump(),0,0.25),gain:1.4}]),0.002,0.12),-1),
  shot_charged: norm(fade(mix([{x:seg(trimStart(src(RW+'wood_misc_02')),0,0.4)},{x:seg(trimStart(src(RW+'wood_hit_02')),0,0.3),gain:0.8},{x:seg(thump(),0,0.4),gain:1.8}]),0.002,0.2),-1),
  pass_1: shape(src(RW+'wood_hit_04'), 0.2, -3),
  pass_2: shape(src(RW+'wood_hit_03'), 0.2, -3),
  stick_1: shape(src(RW+'wood_misc_01'), 0.22, -2),
  stick_2: shape(src(RW+'wood_misc_05'), 0.22, -2),
  post_1: shape(src(RW+'metal_hit_02'), 0.45, -1, 0.2),
  post_2: norm(fade(mix([{x:seg(trimStart(src(RW+'metal_hit_04')),0,0.4)},{x:seg(trimStart(src('pings_and_scrapes_pings_and_scrapes_pings_and_scrapes_-_Marker_11')),0,1.2),gain:0.7}]),0.002,0.6),-1),
  board_1: shape(src(RS+'slam_04'), 0.35, -1),
  board_2: shape(src(RW+'wood_slam_02'), 0.4, -1),
  board_3: shape(src(RS+'slam_05'), 0.36, -1),
  check_1: norm(fade(mix([{x:seg(trimStart(src(HP+'hit37.mp3')),0,0.7)},{x:seg(trimStart(src(RS+'slam_02')),0,0.6),gain:0.6,delay:0.01}]),0.002,0.3),-1),
  check_2: norm(fade(mix([{x:seg(trimStart(src(HP+'hit21.mp3')),0,0.7)},{x:seg(trimStart(src(RW+'wood_slam_02')),0,0.45),gain:0.6,delay:0.01}]),0.002,0.3),-1),
  check_light: shape(src(HP+'hit09.mp3'), 0.35, -3, 0.15),
  skate_1: shape(src('scrapes_scrape-4'), 0.32, -3, 0.18),
  skate_2: shape(src('scrapes_scrape-7'), 0.32, -3, 0.18),
  skate_3: shape(src('scrapes_scrape-8'), 0.32, -3, 0.18),
  skate_stop: shape(src('scrapes_scrape-6'), 0.75, -2, 0.4),
  faceoff_drop: shape(src(RW+'wood_hit_09'), 0.25, -3),
  crowd_loop: norm(loopify(seg(src(G+'10_-_Ambience'), 8, 13), 1.5), -3),
  crowd_cheer: norm(fade(seg(src(G+'04_-_Strong_cheering_-_II_-_Short'), 3.6, 5.5), 0.25, 2.2), -1),
  crowd_ooh: norm(fade(seg(src(G+'05_-_Soft_cheering_-_I'), 7.4, 2.2), 0.15, 1.0), -2),
  ui_move: shape(src(K+'select_002'), 0.1, -6),
  ui_select: shape(src(K+'confirmation_001'), 0.35, -5),
  ui_back: shape(src(K+'back_004'), 0.12, -6),
};
let total=0;
for (const [k,x] of Object.entries(out)) { const b=writeWav(path.join(OUT,k+'.wav'), x); total+=b; console.log(k.padEnd(14), (x.length/SR).toFixed(2)+'s', (b/1024).toFixed(0)+'KB'); }
console.log('total', (total/1024/1024).toFixed(2),'MB');
