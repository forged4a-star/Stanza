"""Builds src/audio/samples/*.ts: recorded notes, tuned to within a cent, evened out in loudness, one MP3 per instrument."""
import sys,json,base64,subprocess,numpy as np,soundfile as sf
from scipy.signal import resample,butter,sosfilt
from measure_notes import files,load,cents,onset
SR=44100; GAP=.1
PICK=dict(electric=('clean',[36,40,43,45,48,50,52,55,57,59,62,64,67,69,72,74,77,80,83,85],5.0,55),
          acoustic=('guitar-acoustic',[38,40,43,45,47,50,52,55,57,59,62,64,67,69,71,74],5.0,60),
          bass=('bass-electric',[28,31,34,37,40,43,46,49,52,55,58],4.5,30))
def best(cands,midi):
    """of several takes: the one nearest in tune whose ring is longest"""
    r=[]
    for p in cands:
        x,sr=load(p); c=cents(x,sr,midi); c2=cents(x,sr,midi,1.2,2.4)
        if c is None: continue
        r.append((abs(c-(c2 if c2 is not None else c))+abs(c)*.1,p))
    return min(r)[1]
def tuned(x,sr,midi):
    for _ in range(3):
        c=cents(x,sr,midi,.15,1.3)
        if abs(c)<.15: break
        x=resample(x,round(len(x)*2**(c/1200)))   # longer = lower
    return x
def one(p,midi,secs,hp):
    x,sr=load(p); o=onset(x); a=max(0,o-int(.004*sr)); x=x[a:a+int((secs+1)*sr)]
    # pad to a length the FFT likes and to keep the ends apart
    n=1<<int(np.ceil(np.log2(len(x)+sr//2))); x=np.pad(x,(0,n-len(x)))
    if sr!=SR: x=resample(x,round(len(x)*SR/sr))
    x=tuned(x,SR,midi)[:int(secs*SR)]
    x=sosfilt(butter(2,hp,'hp',fs=SR,output='sos'),x)
    x[:40]*=np.linspace(0,1,40); f=int(.5*SR); x[-f:]*=np.cos(np.linspace(0,np.pi/2,f))**2
    # same loudness for every note, then only the very tip of the pick attack is rounded off
    r=np.sqrt(np.mean(x[int(.02*SR):int(.42*SR)]**2)); x=x/r*.24
    k=.7; h=np.abs(x)>k; x[h]=np.sign(x[h])*(k+.25*np.tanh((np.abs(x[h])-k)/.25))
    return x
for name in sys.argv[1:] or PICK:
    k,want,secs,hp=PICK[name]; F=files(k); have=sorted({m for _,m in F}); marks=[]; out=[np.zeros(int(.1*SR))]; at=len(out[0])
    for m in want:
        if m not in have: m=min(have,key=lambda q:abs(q-m))
        if m in[q[0] for q in marks]: continue
        c=[p for p,q in F if q==m and 'soft' not in p]; x=one(best(c,m),m,min(secs,secs if m<64 else 3.4),hp)
        marks.append([m,at,len(x)]); out+=[x,np.zeros(int(GAP*SR))]; at+=len(x)+int(GAP*SR)
    y=np.concatenate(out); sf.write(f'{name}.wav',y,SR,subtype='PCM_24')
    subprocess.run(['ffmpeg','-v','error','-y','-i',f'{name}.wav','-c:a','libmp3lame','-b:a','128k','-ac','1','-map_metadata','-1',f'{name}.mp3'],check=True)
    b=open(f'{name}.mp3','rb').read(); z=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f"{name}.mp3","-f","f32le","-ac","1","-ar",str(SR),"-"],capture_output=True).stdout,"f4").astype(float)
    a0,n0=marks[0][1:]; first=int(np.argmax(np.abs(z[:a0+n0])>.3*np.abs(z[a0:a0+n0]).max()))
    e=[cents(z[a:a+n],SR,m,.15,1.3) for m,a,n in marks]; pk=[np.abs(z[a:a+n]).max() for _,a,n in marks]
    print(name,len(marks),'notes',round(len(y)/SR),'s',len(b)//1024,'KB; worst tuning after mp3 %.2f cents'%max(map(abs,e)),'peak %.2f-%.2f'%(min(pk),max(pk)),'len diff',len(z)-len(y),[m[0] for m in marks])
    open(f'{name}.ts','w').write(f"/** Made by scripts/raw/build-instruments.py. Where it was recorded: docs/SOUNDS.md. */\nexport const notes = {json.dumps(marks)};\n/** the first pick, in samples: a decoder that adds silence in front shows itself here */\nexport const first = {first};\nexport const mp3 =\n  '{base64.b64encode(b).decode()}';\n")
