import sys,glob,os,re,numpy as np,soundfile as sf
from multiprocessing import Pool
N={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def load(p):
    x,sr=sf.read(p,dtype='float64',always_2d=True); return x.mean(1),sr
def onset(x):
    m=np.abs(x).max(); return int(np.argmax(np.abs(x)>m*.05))
def cents(x,sr,midi,a=.25,b=1.1,stretch=True):
    """offset in cents, from partials 1..5 by zero-padded FFT; median, weighted by level"""
    f0=440*2**((midi-69)/12); o=onset(x); s=x[o+int(a*sr):o+int(b*sr)]
    if len(s)<sr*.25: return None
    n=1<<19; S=np.abs(np.fft.rfft(s*np.hanning(len(s)),n)); r=[]
    for h in range(1,6):
        lo,hi=[int(f0*h*2**(c/1200)*n/sr) for c in(-70,70)]
        if hi>=len(S)-1: break
        k=lo+np.argmax(S[lo:hi]); 
        if k in(lo,hi-1): continue
        l,c,u=np.log(S[k-1:k+2]+1e-12); k2=k+.5*(l-u)/(l-2*c+u)
        r.append((1200*np.log2(k2*sr/n/(f0*h)),S[k]))
    if not r: return None
    r=np.array(r); keep=r[:,1]>r[:,1].max()*.05
    return float(np.average(r[keep,0],weights=r[keep,1]))
def stat(a):
    p,midi=a; x,sr=load(p); o=onset(x); pk=np.abs(x).max()
    e=lambda t:20*np.log10(np.sqrt(np.mean(x[o+int(t*sr):o+int((t+.1)*sr)]**2))/pk+1e-9) if o+(t+.1)*sr<len(x) else None
    return (os.path.basename(p),midi,sr,round(len(x)/sr,2),cents(x,sr,midi),cents(x,sr,midi,1.5,3),round(20*np.log10(pk),1),[None if e(t) is None else round(e(t)) for t in(.1,.5,1,2,3,4)],round(o/sr*1000))
def files(k):
    out=[]
    if k in('clean','jazz','nylon'):
        for p in glob.glob(f'x/{k}/**/*.flac',recursive=True):
            m=re.match(r'([A-G])(#?)(\d)',os.path.basename(p)); out.append((p,N[m[1]]+(m[2]=='#')+12*(int(m[3])+1)))
    elif k in('pick','finger'):
        s=open(glob.glob(f'x/{k}/*/*.sfz')[0]).read(); d=os.path.dirname(glob.glob(f'x/{k}/*/*.sfz')[0])
        for r in s.split('<region>')[1:]:
            m=re.search(r'(?:pitch_keycenter|[^o]key)=(\d+)',r); out.append((f"{d}/{re.search(r'sample=(.+)',r)[1].strip()}",int(m[1])))
    else:
        for p in glob.glob(f'x/tonejs-instrument-{k}*/package/*.wav'):
            m=re.match(r'([A-G])(s?)(\d)',os.path.basename(p)); out.append((p,N[m[1]]+(m[2]=='s')+12*(int(m[3])+1)))
    return sorted(out,key=lambda q:(q[1],q[0]))
if __name__=='__main__':
    for k in sys.argv[1:]:
        with Pool(4) as P: R=P.map(stat,files(k))
        c=np.array([r[4] for r in R if r[4] is not None]); print('==',k,len(R),'notes',R[0][1],R[-1][1],'cents median %.1f max %.1f'%(np.median(np.abs(c)),np.abs(c).max()))
        for r in R[::max(1,len(R)//14)]: print(r[0],r[1],r[2],r[3],'c',None if r[4] is None else round(r[4],1),None if r[5] is None else round(r[5],1),'pk',r[6],'env',r[7],'on',r[8])
