import type { EventId } from './events'

// Only the built-in Node surfaces used by the desktop host are needed at build time.
declare function require(name: string): any
const fs = require('node:fs').promises
const spawn = require('node:child_process').spawn
const {platform, env} = require('node:process')
const path = require('node:path')

export function localWav(file: string, os = platform) {
  return /\.wav$/i.test(file) && !/[\x00-\x1f]/.test(file) &&
    (os === 'win32' ? /^[A-Za-z]:[\\/][^:]*$/.test(file) : /^\/[^/]/.test(file))
}

// Accept PCM16, 1–2 channels. Walk chunks to allow metadata from WAV editors.
interface PCM { samples: Uint8Array; rate: number; stride: number }
export function scale(bytes: Uint8Array, gain: number, inspect?: (pcm: PCM) => void) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const word = (i: number) => data.getUint16(i, true)
  const size = (i: number) => data.getUint32(i, true)
  if (data.getUint32(0) !== 0x52494646 || data.getUint32(8) !== 0x57415645 ||
      size(4) + 8 !== bytes.length) throw Error('Invalid RIFF')
  let stride = 0, rate = 0
  for (let i = 12; i + 8 <= bytes.length;) {
    const tag = data.getUint32(i), n = size(i + 4), start = i + 8
    if (start+n > bytes.length) break
    if (tag === 0x666d7420) {
      stride = word(start + 2) * 2
      rate = size(start + 4)
      if (n < 16 || word(start) !== 1 || ![2,4].includes(stride) || word(start+14) !== 16 ||
          rate < 8000 || rate > 96000 || size(start+8) !== stride*rate || word(start+12) !== stride) break
    } else if (tag === 0x64617461) {
      if (!stride || !n || n % stride || n > stride * rate * 5) break
      for (let j = start; j < start+n; j += 2)
        data.setInt16(j, Math.round(data.getInt16(j,true) * gain), true)
      inspect?.({samples: bytes.subarray(start,start+n),rate,stride})
      return bytes
    }
    i = start + n + n % 2
  }
  throw Error('Unsupported WAV')
}

async function load(file: string, gain: number, inspect?: (pcm: PCM) => void) {
  if (!localWav(file)) throw Error('Local WAV required')
  const info = await fs.lstat(file)
  if (!info.isFile() || info.size < 44 || info.size > 2_000_000) throw Error('Unsupported file')
  const handle = await fs.open(file, 'r')
  try {
    const bytes = new Uint8Array(info.size)
    await handle.read(bytes,0,bytes.length,0).then(({bytesRead}: {bytesRead:number}) => {
      if (bytesRead !== bytes.length) throw Error('Incomplete WAV')
    })
    return scale(bytes, gain, inspect)
  } finally { await handle.close() }
}

const script = '$ErrorActionPreference="Stop"; $m=New-Object IO.MemoryStream; [Console]::OpenStandardInput().CopyTo($m); $m.Position=0; $p=New-Object System.Media.SoundPlayer; $p.Stream=$m; $p.PlaySync(); $p.Dispose(); $m.Dispose()'

export function backend(file: string, gain: number, os = platform) {
  switch (os) {
    case 'win32': return [path.win32.join(env.SystemRoot || 'C:\\Windows','System32/WindowsPowerShell/v1.0/powershell.exe'),
      '-NoProfile','-NonInteractive','-Command',script]
    case 'darwin': return ['/usr/bin/afplay','-v',String(gain),file]
    case 'linux': return ['/usr/bin/paplay']
    default: throw Error('Unsupported platform')
  }
}

// Small PCM sink for Windows PowerShell. Each slot remains pinned until WinMM
// returns WHDR_DONE. The completion thread grants the writer one more block.
const windowsEnter = `
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
using System.Threading;
public static class CodeChanOutput {
  [StructLayout(LayoutKind.Sequential,Pack=2)]
  struct Format {
    public ushort tag,channels;
    public int rate,bytesPerSec;
    public ushort stride,bits,extra;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct Header {
    public IntPtr data;
    public int length,recorded;
    public IntPtr user;
    public int flags,loops;
    public IntPtr next,reserved;
  }
  [DllImport("winmm.dll")] static extern int waveOutOpen(out IntPtr device,int id,ref Format format,IntPtr signal,IntPtr instance,int flags);
  [DllImport("winmm.dll")] static extern int waveOutPrepareHeader(IntPtr device,IntPtr header,int size);
  [DllImport("winmm.dll")] static extern int waveOutWrite(IntPtr device,IntPtr header,int size);
  [DllImport("winmm.dll")] static extern int waveOutReset(IntPtr device);
  [DllImport("winmm.dll")] static extern int waveOutUnprepareHeader(IntPtr device,IntPtr header,int size);
  [DllImport("winmm.dll")] static extern int waveOutClose(IntPtr device);
  static void Check(int result) { if(result!=0) throw new InvalidOperationException(result.ToString()); }
  public static void Run() {
    var input = new System.IO.BinaryReader(Console.OpenStandardInput());
    int rate=input.ReadInt32(), stride=input.ReadInt32(), length=input.ReadInt32();
    if(rate<8000 || rate>96000 || (stride!=2 && stride!=4) || length<stride || length>8192 || length%stride!=0) return;
    var format=new Format{tag=1,channels=(ushort)(stride/2),rate=rate,bytesPerSec=rate*stride,stride=(ushort)stride,bits=16};
    var signal=new AutoResetEvent(false);
    IntPtr device;
    Check(waveOutOpen(out device,-1,ref format,signal.SafeWaitHandle.DangerousGetHandle(),IntPtr.Zero,0x50000));
    var pending=new BlockingCollection<IntPtr>(3);
    var output=Console.OpenStandardOutput();
    int size=Marshal.SizeOf(typeof(Header)), offset=Marshal.OffsetOf(typeof(Header),"flags").ToInt32();
    var buffers=new IntPtr[3];
    var headers=new IntPtr[3];
    int prepared=0;
    var reader=new Thread(delegate() {
      try {
        foreach(var header in pending.GetConsumingEnumerable()) {
          while((Marshal.ReadInt32(header,offset)&1)==0) signal.WaitOne(100);
          output.WriteByte(1);
          output.Flush();
        }
      } catch(System.IO.IOException) { }
    });
    reader.IsBackground=true;
    reader.Start();
    try {
      for(int i=0;i<3;i++){
        buffers[i]=Marshal.AllocHGlobal(length);
        headers[i]=Marshal.AllocHGlobal(size);
        Marshal.StructureToPtr(new Header{data=buffers[i],length=length},headers[i],false);
        Check(waveOutPrepareHeader(device,headers[i],size));
        prepared++;
      }
      output.WriteByte(0);
      output.Flush();
      for(int slot=0;;slot=(slot+1)%3){
        byte[] block=input.ReadBytes(length);
        if(block.Length!=length) break;
        Marshal.Copy(block,0,buffers[slot],length);
        Check(waveOutWrite(device,headers[slot],size));
        pending.Add(headers[slot]);
      }
    } finally {
      waveOutReset(device);
      pending.CompleteAdding();
      reader.Join();
      for(int i=0;i<3;i++){
        if(i<prepared) waveOutUnprepareHeader(device,headers[i],size);
        Marshal.FreeHGlobal(headers[i]);
        Marshal.FreeHGlobal(buffers[i]);
      }
      waveOutClose(device);
      signal.Dispose();
    }
  }
}
'@
[CodeChanOutput]::Run()`

// All voices share immutable samples. Each cursor advances independently.
export class EnterMixer {
  private cursors: number[] = []
  private source: DataView
  constructor(samples: Uint8Array) {
    this.source = new DataView(samples.buffer,samples.byteOffset,samples.byteLength)
  }
  get active() { return this.cursors.length }
  hit(delayBytes = 0) { if (this.active < 128) this.cursors.push(-delayBytes) }
  read(size: number) {
    const output = new Uint8Array(size)
    const view = new DataView(output.buffer)
    for (let i=0;i<size && this.active;i+=2) {
      let sum=0, alive=0
      for (let j=0;j<this.cursors.length;j++) {
        const offset=this.cursors[j]
        if (offset>=0) sum+=this.source.getInt16(offset,true)
        if (offset+2<this.source.byteLength) this.cursors[alive++]=offset+2
      }
      this.cursors.length=alive
      // Linear for ordinary cues, soft knee for overlapping peaks.
      if (Math.abs(sum)>26000)
        sum=Math.sign(sum)*(26000+6767*Math.tanh((Math.abs(sum)-26000)/6767))
      view.setInt16(i,Math.round(sum),true)
    }
    return output
  }
}

const macEnter = `
ObjC.import('AppKit')
function run(args) {
  const input = $.NSFileHandle.fileHandleWithStandardInput
  const data = $.NSMutableData.data
  const size = Number(args[0])
  while (data.length < size) {
    const part = input.readDataOfLength(size-data.length)
    if (!part.length) return
    data.appendData(part)
  }
  let voices = []
  while (input.readDataOfLength(1).length) {
    voices = voices.filter(sound => sound.isPlaying)
    if (voices.length < 128) {
      const sound = $.NSSound.alloc.initWithData(data)
      if (sound.play) voices.push(sound)
    }
  }
}`

class EnterSession {
  private idle?: ReturnType<typeof setTimeout>
  private pump?: ReturnType<typeof setTimeout>
  private child: any
  private pending: number[] = []
  private trigger?: (at: number) => void
  private closed = false

  constructor(readonly file: string, readonly gain: number, private launch: typeof spawn,
    private done: (failed: boolean) => void) {
    this.touch()
  }

  touch() {
    clearTimeout(this.idle)
    this.idle = setTimeout(() => this.close(), 30000)
  }

  hit() {
    if (this.closed) return
    if (!this.trigger) {
      if (this.pending.length<128) this.pending.push(Date.now())
      return
    }
    try { this.trigger(Date.now()) } catch { this.close(true) }
  }

  start(bytes: Uint8Array, pcm: PCM) {
    if (this.closed) return
    const [cmd,...args] = platform === 'win32'
      ? [...backend('',1).slice(0,-1),windowsEnter]
      : platform === 'darwin'
        ? ['/usr/bin/osascript','-l','JavaScript','-e',macEnter,String(bytes.length)]
        : ['/usr/bin/paplay','--raw','--format=s16le','--rate='+pcm.rate,
            '--channels='+pcm.stride/2,'--latency-msec=25']
    const child = this.child = this.launch(cmd,args,{shell:false,windowsHide:true,
      stdio:['pipe',platform==='win32'?'pipe':'ignore','ignore']})
    const fail = () => this.close(true)
    child.once('error',fail)
    child.once('close',fail)
    child.stdin.on('error',fail)
    if (platform === 'darwin') {
      child.stdin.write(bytes)
      this.trigger = () => {
        if (child.stdin.writableLength < bytes.length+128) child.stdin.write(Uint8Array.of(1))
      }
    } else {
      const mixer = new EnterMixer(pcm.samples)
      const size = Math.ceil(pcm.rate/100)*pcm.stride
      if (platform === 'win32') {
        const config = new Uint8Array(12)
        const header = new DataView(config.buffer)
        header.setUint32(0,pcm.rate,true)
        header.setUint32(4,pcm.stride,true)
        header.setUint32(8,size,true)
        let free = 0
        const fill = () => {
          while (!this.closed && free>0 && mixer.active) {
            free--
            child.stdin.write(mixer.read(size))
          }
        }
        child.stdout.on('error',fail)
        child.stdout.on('data',(acks: Uint8Array) => {
          try {
            for (const ack of acks) {
              if (ack===0) {
                free=3
                // Keep the rhythm of hits received during a cold player start.
                const first=this.pending[0]
                for (const at of this.pending) {
                  const delay=Math.max(0,Math.min(at-first,1500))
                  mixer.hit(Math.round(delay*pcm.rate/1000)*pcm.stride)
                }
                this.pending=[]
                this.trigger = () => { mixer.hit(); fill() }
              } else free=Math.min(3,free+1)
            }
            fill()
          } catch { fail() }
        })
        child.stdin.write(config)
        return
      } else {
        const write = () => {
          this.pump = undefined
          if (this.closed) return
          try {
            if (!child.stdin.writableNeedDrain) child.stdin.write(mixer.read(size))
            if (mixer.active) this.pump=setTimeout(write,10)
          } catch { fail() }
        }
        this.trigger = () => { mixer.hit(); if (!this.pump) write() }
      }
    }
    for (const at of this.pending) this.trigger(at)
    this.pending = []
  }

  close(failed = false) {
    if (this.closed) return
    this.closed = true
    clearTimeout(this.idle)
    clearTimeout(this.pump)
    try { this.child?.kill('SIGKILL') } catch {}
    this.done(failed)
  }
}

export class AudioEngine {
  private warned = false
  private enter?: EnterSession
  private retryAt = 0
  constructor(private root: string, private launch = spawn) {}

  private warn() {
    if (this.warned) return
    this.warned = true
    console.warn('CodeChan: audio unavailable or invalid. Check local PCM16 WAV (up to 5s) and system player.')
  }

  stopEnter() { this.enter?.close() }

  prepareEnter(file: string, gain: number) {
    if (Date.now() < this.retryAt) return
    if (this.enter?.file === file && this.enter.gain === gain) return this.enter.touch()
    this.stopEnter()
    const session = this.enter = new EnterSession(file,gain,this.launch,failed => {
      this.enter = undefined
      if (failed) { this.retryAt = Date.now()+10000; this.warn() }
    })
    let pcm: PCM
    const inspect = (value: PCM) => { pcm = value }
    const bundled = () => load(path.join(this.root,'assets','editor.enter.wav'),gain,inspect)
    const source = file ? load(file,gain,inspect).catch(() => { this.warn(); return bundled() }) : bundled()
    void source.then(bytes => session.start(bytes,pcm)).catch(() => session.close(true))
  }

  async play(id: EventId, custom: string, gain: number, signal: AbortSignal) {
    try {
      if (id === 'editor.enter') {
        if (!signal.aborted) {
          this.prepareEnter(custom,gain)
          this.enter?.hit()
        }
        return
      }
      let file = custom, bytes: Uint8Array | undefined
      if (custom) {
        try { bytes = await load(custom, gain) } catch { this.warn() }
      }
      if (signal.aborted) return
      if (!bytes) {
        file = path.join(this.root,'assets',id+'.wav')
        bytes = await load(file, gain)
      }
      if (signal.aborted) return
      const [command, ...args] = backend(file, gain)
      const pipe = platform !== 'darwin'
      const child = this.launch(command, args, {shell:false, windowsHide:true,
        stdio:[pipe ? 'pipe' : 'ignore','ignore','ignore']})
      await new Promise<void>(resolve => {
        const stop = () => { try { child.kill('SIGKILL') } catch {} }
        const timeout = setTimeout(stop, 7000)
        signal.addEventListener('abort', stop, {once:true})
        const finish = (code: number | null) => {
          clearTimeout(timeout)
          signal.removeEventListener('abort', stop)
          if (code !== 0 && !signal.aborted) this.warn()
          resolve()
        }
        child.once('error', () => finish(null))
        child.once('close', finish)
        if (pipe) {
          child.stdin.on('error', stop)
          child.stdin.end(bytes)
        }
      })
    } catch { this.warn() }
  }
}
