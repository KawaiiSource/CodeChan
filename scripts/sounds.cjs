const fs = require('node:fs')
const path = require('node:path')
const rate = 24000
// start and duration (ms), initial frequency and glide (Hz), peak gain.
const cues = {
  startup: [[0,280,490,120,.38],[136,410,845,65,.31],[201,350,1300,-120,.1]],
  'editor.enter': [[0,92,710,420,.32],[35,75,1400,-210,.10]],
  'build.started': [[0,138,360,135,.35],[115,171,540,185,.32]],
  'build.succeeded': [[0,240,420,230,.38],[85,290,727,165,.29],[184,483,1080,60,.32],[295,445,1650,-46,.13],[427,290,2111,58,.09]],
  'build.failed': [[0,165,530,175,.35],[130,402,593,-298,.35],[180,325,780,-383,.12]],
  'build.cancelled': [[0,256,435,-59,.28],[47,250,870,-118,.09]]
}
function synth(notes) {
  const frames = Math.max(...notes.map(([at,d]) => at+d))*rate/1000
  const wav = Buffer.alloc(44+2*frames)
  wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(rate,24); wav.writeUInt32LE(2*rate,28)
  wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34); wav.write('data',36)
  wav.writeUInt32LE(2*frames,40)
  for(let i=0;i<frames;i++) {
    let sample=0
    for(const [at,d,f,glide,gain] of notes) {
      const t=i/rate-at/1000, u=t*1000/d
      if(u<0 || u>=1) continue
      const phase=2*Math.PI*t*(f+glide*u/2)
      sample+=gain*Math.min(1,t/.008)*(1-u)**2*(Math.sin(phase)+.13*Math.sin(2.02*phase))
    }
    wav.writeInt16LE(Math.round(sample*32767),44+2*i)
  }
  return wav
}
if(require.main===module) {
  const root=path.join(__dirname,'../assets')
  fs.mkdirSync(root,{recursive:true})
  for(const [id,notes] of Object.entries(cues)) fs.writeFileSync(path.join(root,id+'.wav'),synth(notes))
}
module.exports={synth,cues}
