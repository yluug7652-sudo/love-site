// Some mobile encoders ignore audioBitsPerSecond. Fit a minute in one 450 KiB media record.
export async function compactVoice(blob) {
  if (blob.size && blob.size<=450*1024) return blob;
  const rate=7500;
  const ctx=new OfflineAudioContext(1,1,16000);
  const decoded=await ctx.decodeAudioData(await blob.arrayBuffer());
  const frames=Math.min(Math.floor(decoded.duration*rate),rate*60);
  if (!frames) throw new Error('Empty recording');
  const bytes=new Uint8Array(44+frames), view=new DataView(bytes.buffer);
  const ascii=(offset,s)=>bytes.set(new TextEncoder().encode(s),offset);
  const word=(offset,n)=>view.setUint16(offset,n,true);
  const size=(offset,n)=>view.setUint32(offset,n,true);
  ascii(0,'RIFF');size(4,36+frames);ascii(8,'WAVEfmt ');size(16,16);
  word(20,1);word(22,1);size(24,rate);size(28,rate);word(32,1);word(34,8);
  ascii(36,'data');size(40,frames);
  const samples=decoded.getChannelData(0);
  for(let i=0;i<frames;i++) bytes[i+44]=Math.round(127.5*(1+Math.max(-1,Math.min(1,samples[Math.floor(i*decoded.sampleRate/rate)]))));
  return new Blob([bytes],{type:'audio/wav'});
}
