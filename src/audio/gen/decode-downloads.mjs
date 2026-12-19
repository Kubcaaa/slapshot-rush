import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { OggVorbisDecoder } from '@wasm-audio-decoders/ogg-vorbis';
const RAW = path.resolve(process.argv[2]); const OUT = path.resolve(process.argv[3]);
fs.mkdirSync(OUT, { recursive: true });
const SR = 32000;
function walk(d){ return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]); }
export function readWav(f){ const b=fs.readFileSync(f); let o=12, fmt, data; while(o<b.length){ const id=b.toString('ascii',o,o+4), sz=b.readUInt32LE(o+4); if(id==='fmt ') fmt={ch:b.readUInt16LE(o+10), sr:b.readUInt32LE(o+12), bits:b.readUInt16LE(o+22)}; if(id==='data'){ data=b.subarray(o+8,o+8+sz); break;} o+=8+sz+(sz&1);} const n=data.length/2/fmt.ch; const x=new Float32Array(n); for(let i=0;i<n;i++){ let s=0; for(let c=0;c<fmt.ch;c++) s+=data.readInt16LE((i*fmt.ch+c)*2); x[i]=s/fmt.ch/32768;} return {x, sr:fmt.sr}; }
function writeWav(f,x,sr){ const b=Buffer.alloc(44+x.length*2); b.write('RIFF',0); b.writeUInt32LE(36+x.length*2,4); b.write('WAVEfmt ',8); b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22); b.writeUInt32LE(sr,24); b.writeUInt32LE(sr*2,28); b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write('data',36); b.writeUInt32LE(x.length*2,40); for(let i=0;i<x.length;i++) b.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(x[i]*32767))),44+i*2); fs.writeFileSync(f,b); }
function resample(x,from,to){ if(from===to) return x; const n=Math.floor(x.length*to/from), y=new Float32Array(n); for(let i=0;i<n;i++){ const t=i*from/to, j=Math.floor(t), f=t-j; y[i]=(x[j]??0)*(1-f)+(x[j+1]??0)*f;} return y; }
const dec = new OggVorbisDecoder(); await dec.ready;
const files = walk(RAW).filter(f=>/\.(ogg|wav|flac|mp3)$/i.test(f) && f.includes('/x_') || /\.(ogg|wav)$/i.test(f) && path.dirname(f)===RAW);
const stats=[];
for (const f of files){
  if (/scrapes\/.*\.ogg$/.test(f)) continue; // wav dupes exist
  const rel = path.relative(RAW,f).replace(/^x_/,'').replace(/[\/ #]+/g,'_').replace(/\.(ogg|wav|flac|mp3)$/i,'');
  const out = path.join(OUT, rel + '.wav');
  try {
    let x, sr;
    if (/\.ogg$/i.test(f)) { const r = await dec.decodeFile(new Uint8Array(fs.readFileSync(f))); await dec.reset(); const ch=r.channelData; x=new Float32Array(ch[0].length); for(let c=0;c<ch.length;c++) for(let i=0;i<x.length;i++) x[i]+=ch[c][i]/ch.length; sr=r.sampleRate; x=resample(x,sr,SR); writeWav(out,x,SR); }
    else { execFileSync('afconvert',['-f','WAVE','-d',`LEI16@${SR}`,'-c','1',f,out]); }
    const w = readWav(out); x=w.x;
    let pk=0, ss=0, zc=0; for(let i=0;i<x.length;i++){ const a=Math.abs(x[i]); if(a>pk) pk=a; ss+=x[i]*x[i]; if(i&&((x[i]>=0)!==(x[i-1]>=0))) zc++; }
    let ai=0; for(;ai<x.length;ai++) if(Math.abs(x[ai])>pk*0.5) break;
    stats.push({ name: rel, dur: +(x.length/SR).toFixed(2), peakDb: +(20*Math.log10(pk||1e-9)).toFixed(1), rmsDb:+(10*Math.log10(ss/x.length||1e-12)).toFixed(1), zcr: Math.round(zc/(x.length/SR)), attackMs: Math.round(ai/SR*1000) });
  } catch(e){ console.error('FAIL', f, e.message); }
}
fs.writeFileSync(path.join(OUT,'_stats.json'), JSON.stringify(stats,null,1));
console.log(stats.length, 'decoded');
