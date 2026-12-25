"""Offline edit for the pump station. Sources and build notes in art/station/audio/README.md."""
from pathlib import Path
import base64
import json
import subprocess
import zipfile
from functools import lru_cache

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt, iirpeak, lfilter

root = Path(__file__).resolve().parents[1]
src = root / 'dist/lab/sfx'
out = root / 'art/station/audio'
out.mkdir(parents=True, exist_ok=True)
sr = 32000
sounds = {}
archive = zipfile.ZipFile(src / 'source.zip')
kenney = {Path(k).stem: k for k in archive.namelist()
          if '/impact-sounds/' in k or '/rpg-audio/' in k or '/oga-zombies/' in k}


@lru_cache(None)
def read(name):
    if isinstance(name, int):
        file = src / f'{name}.mp3'
    else:
        file = src / Path(kenney[name]).name
        file.write_bytes(archive.read(kenney[name]))
    raw = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', str(file),
                                   '-ar', str(sr), '-ac', '1', '-f', 'f32le', '-'])
    return np.frombuffer(raw, dtype='<f4').astype(float)


def filt(x, freq, kind='low'):
    return sosfilt(butter(2, freq, kind, fs=sr, output='sos'), x)


def layer(name, gain, at=0, speed=1, start=0, end=None, lo=40, hi=14300,
          fade=.001, tail=.045, reverse=False):
    x = read(name)[round(sr*start):None if end is None else round(sr*end)]
    if reverse:
        x = x[::-1]
    if speed != 1:
        x = resample_poly(x, 100, round(100*speed))
    x = filt(filt(x, lo, 'high'), hi)
    time = np.arange(len(x))/sr
    x *= np.minimum(time/fade, 1)*np.minimum(time[::-1]/tail, 1)
    # Preserve the attack but avoid gain differences from isolated hot samples.
    x = np.tanh(x * .85 / max(np.percentile(abs(x), 99.8), .0001))
    return round(at*sr), x*gain


def bake(name, peak, *layers):
    x = np.zeros(max(t+len(y) for t,y in layers))
    for t,y in layers:
        x[t:t+len(y)] += y
    x = filt(np.tanh(x), 34, 'high')
    x *= peak/max(abs(x))
    sounds.setdefault(name, []).append(base64.b64encode((x*32767).astype('<i2')).decode())


# A hard close report and a slower, low-passed copy of the same muzzle blast.
# The return of the action falls just before the next possible trigger pull.
for i, rate in enumerate([.91, .97, .88]):
    bake('shot', .95,
         layer(683175, 1.31, .006, rate, .074, 1.29, hi=12000, tail=.34),
         layer(687398, .57, .008, .82+i*.045, .009, .137, lo=350, hi=9500),
         layer(683175, 1.08, .008, .48+.03*i, .075, .25, hi=221),
         layer('impactSoft_heavy_001', .51, .013, 1.24),
         layer(240698, .36, 0, 1.17, .348, .428),
         layer(760469, .25, .177, .81, 7.246, 7.473, hi=8500))

for i,(snap,wet) in enumerate(zip([.684,2.664,5.99],[.429,1.341,6.79])):
    bake('plate', .78,
         layer('impactPlate_heavy_000', .49, 0, .86+i*.05, hi=5500),
         layer(594382, 1, .005, 1.07-i*.09, snap, snap+.178),
         layer(621977, .73, .072, .83, .005, .426),
         layer(453362, .21, .092, 1.15, 16.84, 17.28, lo=400))
    bake('flesh', [.56,.52,.61][i],
         layer(500912,[.72,.57,.88][i],0,[.76,1.08,.92][i],0,[.393,.264,.423][i],hi=7600),
         layer(621977,[.18,.67,.34][i],.012,.74+i*.23,0,.19),
         layer(328816,1.04,.039,.73+i*.065,wet,wet+.29,hi=8200),
         layer('impactPunch_heavy_002', .78, 0, .8+i*.09),
         layer(222523,.18,.043,.98,.44+i*.41,.74+i*.41,fade=.025,tail=.16))
bake('break', .78, layer(594382,1,0,.71,.68,1.15),layer(621977,.69,.03,.56,0,.5),
     layer('impactWood_heavy_001',.64,0,.8))
bake('rupture', .76, layer(621977,.79,0,.59,0,.416),layer(500912,1.13,.035,.7,0,.88),
     layer(328816,.76,.148,.61,.45,1.02),layer(621660,.41,.066,.85,.58,1.25,tail=.28))
bake('shatter', .73,layer(594382,1,0,.62,2.68,3.31),layer(621977,.9,.062,.53,0,.54),
     layer(621660,.56,.041,.98,1.02,2.19,fade=.03,hi=5500,tail=.72),
     layer(500912,.74,.025,.84,0,.58),layer(453362,.27,.108,.81,16.52,17.41))

# The resonator excites several closely spaced modes of one glass body.
# The breath and the upper resonance resolve only on a successful extraction.
rng = np.random.default_rng(754)
def normalized(x):
    return x / np.sqrt(np.mean(x*x))


def glass(duration, modes, attack, decay, brightness=1):
    t = np.arange(round(duration*sr))/sr
    bow = rng.normal(size=len(t))
    cloud = np.zeros_like(t)
    for hz, level, q in modes:
        pair = np.zeros_like(t)
        for ratio in [1., 1.006]:
            b, a = iirpeak(hz*ratio, q, fs=sr)
            pair += normalized(lfilter(b, a, bow))
        cloud += pair*level*np.exp(-t*decay*(1+hz/4800))
    air = normalized(filt(filt(bow, 380, 'high'), 5100))
    return normalized(cloud + brightness*.48*air*np.exp(-t*decay*1.47))*np.minimum(1,t/attack)**1.2*np.minimum(1,(duration-t)/.18)


modes = [(182, .36, 11), (366,.48,74), (552,.42,79), (1096,.32,116), (1582,.11,96)]
pull = glass(1.21, modes, 1.11, .21)
bake('charge', .29, (0, .44*pull),
     layer(222523,.24,0,1.3,3.87,5.42,lo=720,hi=5300,fade=.16,reverse=True),
     layer('impactBell_heavy_000',.13,.05,.75,.1,.95,fade=.27,tail=.05,reverse=True))
bake('ready', .23, (0, .18*glass(.69,modes,.006,6.4,.075)),
     layer(402790,.57,0,1.23,.76,.96,hi=4800))
bake('release', .47, (0,.4*glass(1.38,modes,.038,4.8, .31)),
     layer('impactSoft_heavy_001',.81,0,.97,hi=275),
     layer(222523,.18,.008,1.35,4.06,5.307,lo=600,hi=4200,fade=.041,tail=.5),
     layer('impactBell_heavy_000',.084,.014,.78,hi=2300))
bake('save', .39, (0,.147*glass(1.85,[(369,.6,82),(551,.78,145),(736,.55,156),(1471,.16,93)],.15,1.76,.09)),
     layer('zombie-19',.78,.086,1.84,.02,.82,lo=780,hi=5300,fade=.051,tail=.151,reverse=True),
     layer(222523,.25,.186,1.82,4.05,5.394,lo=800,hi=3700,fade=.024,tail=.21))
bake('lock', .31, layer(760469,.42,0,1.29,2,2.37),
     layer(240698,.91,.094,.83,.334,.67))
bake('click', .31,layer(402790,1,0,1.2,.76,.94))
bake('reload', .43,layer(240698,.85,0,.78,1.388,1.98),
     layer(453362,.38,.308,1.53,16.52,17.1,lo=360),
     layer(760469,.84,.612,1.07,8.674,9.362))
bake('latch', .48,layer('metalLatch',.64,0,.78,.036),layer(240698,.84,0,.64,.326,.715))


for i,start in enumerate([.429,1.701,2.428,3.362]):
    bake('step', .196,layer(265582,.82,0,.83+.04*i,start,start+.535,lo=150,hi=7200),
         layer('impactSoft_heavy_001',.23,.041,1.65))
bake('splash',.44,layer(404829,.68,0,.83,.03),layer(861370,.59,.037,.96,.162,.964))
bake('sink',.47,layer(583348,.95,0,.89,.245,1.81,hi=6200,tail=.62),
     layer('impactSoft_heavy_001',.79,.017,.85))
bake('valve',.42,layer('impactPlate_medium_003',.74,0,.65),
     layer(453362,.89,.01,.91,14.95,16.041,hi=6700),
     layer('creak1',.19,.218,.51,.13,.59,hi=2600),
     layer('impactPlate_heavy_000',.78,1.11,.62),layer(185515,.54,1.15,.52))
# A sleeve catches, fingers slide down the damp shell, then a muffled intake of air.
# Use different lengths of continuous friction so the signal has no regular beat.
for cloth, speed, start, end, gasp in [
        ('cloth3', .83, .49, 1.25, .52),
        ('cloth2', .71, 1.37, 1.94, .31),
        ('cloth3', .6, 6.93, 7.48, .67)]:
    bake('struggle',.223,
         layer(cloth,.31,0,.63,.036,.38,lo=171,hi=2450,fade=.11,tail=.18),
         layer(328816,.5,.085,speed,start,end,lo=430,hi=2900,fade=.17,tail=.32),
         layer('handleSmallLeather2',.4,.14,.53,lo=335,hi=3000,fade=.08,tail=.19),
         layer('zombie-19',.39,gasp,1.63+gasp*.31,.04,.83,lo=710,hi=3200,
               fade=.082,tail=.17,reverse=True))
for i in range(2):
    bake('growl',.4,layer(621660,.86,0,.87+i*.2,.62,2.11,hi=4800,tail=.6),
         layer(222523,.65,.058,1.17,.15,2.14,tail=.69))
# A broad pass of the hook, followed by the scrape of its returning edge.
sweep_t=np.arange(round(sr*.62))/sr
rush=normalized(filt(filt(rng.normal(size=len(sweep_t)),115,'high'),1470))
rush*=np.exp(-((sweep_t-.145)/.081)**2)
bake('swing',.59,(0,rush*.46),layer(760469,.38,.062,.97,3.213,3.53,hi=5000),
     layer(683175,.89,.012,1.14,.118,.4,hi=780,reverse=True,tail=.046),
     layer(594382,.29,.172,.67,.687,1.02),
     layer(453362,.38,.146,1.13,16.84,17.39,lo=450,hi=6100,tail=.21))
bake('hurt',.61,layer('impactPunch_heavy_002',.92,0,.64),
     layer(500912,.58,.036,.93,0,.48,hi=4600),layer(328816,.4,0,.9,6.77,7.36,hi=2800))


# Two independent crossfaded layers: ventilation prop wash and the flooded intake.
def bed(name, samples, rms):
    n = sr
    phase = np.linspace(0, np.pi/2, n)
    samples[:n] = samples[-n:]*np.cos(phase) + samples[:n]*np.sin(phase)
    x = rms*normalized(samples[:-n])
    assert max(abs(x)) < .95
    sounds[name] = [base64.b64encode((x*32767).astype('<i2')).decode()]


def band(x, low, high):
    return normalized(filt(filt(x,low,'high'),high))


def wind(duration):
    return rng.normal(size=int(duration*sr))


t = np.arange(11*sr)/sr
air = .69*band(wind(11),44,161)+.34*band(wind(11),178,515)+.072*band(wind(11),620,2100)
buffet = np.interp(t, np.arange(0,11.6,.4),rng.uniform(.82,1.03,29))
metal = band(read(453362)[sr*21:sr*32],56,235)
bed('vent',air*buffet*(1+.059*np.sin(2*np.pi*6.1*t))+.14*np.clip(metal,-4,4), .042)
stream = .45*band(wind(14),164,1350)+.22*band(wind(14),1120,4100)
for start in np.arange(0,13,.54):
    speed = rng.uniform(.54,1.42)
    _, water = layer(583348,rng.uniform(.64,1.3),0,speed,1.58,3.17,lo=280,hi=4400,fade=.34,tail=.6,
                     reverse=rng.random()<.22)
    i = round(start*sr)
    stream[i:i+len(water)] += water[:len(stream)-i]
bed('intake',stream,.034)

for i,offset in enumerate([.162,2.91,5.587]):
    drop_time = np.arange(5000)/sr
    bubble = np.sin(2*np.pi*(848+185*i)*drop_time*(1+drop_time*.96))
    bubble *= np.exp(-drop_time*69)*np.minimum(1,drop_time*640)
    bake('drip',.107, (530,bubble),layer(861370,.45,0,1.12+i*.16,offset+.151,offset+.484,lo=740,hi=5900),
         layer(404829,.17,.044,1.22+i*.12,.26,.41,lo=880))
    bake('crawl',[.176,.147,.208][i],
         layer(861370,.55,.018,.65+i*.12,offset,offset+.34,lo=93,hi=3400,fade=.027,tail=.124),
         layer(621977,[.11,.21,.17][i],.058+i*.031,.62+i*.14,.01,.23,hi=4100),
         layer('impactSoft_heavy_001',.54,0,.92+i*.1,hi=550),
         layer(265582,.51,.052,.68+i*.089,[.43,1.72,2.43][i],[.85,2.15,2.82][i],hi=3700,tail=.19),
         layer(453362,.19,.082,.86,15+.4*i,15.27+.4*i,lo=360,hi=3200,fade=.061,tail=.14))
for speed in [.57,.79]:
    bake('pipe',.134,layer(453362,.61,0,speed,28.91,29.99,lo=115,hi=2200,fade=.078,tail=.28),
         layer('impactPlate_medium_003',.24,.36,speed,hi=950))

for i,speed in enumerate([.86,1.12,.96]):
    bake('breath',.345,layer(222523,.55,0,speed,3.81,5.617,lo=98,hi=2800,fade=.12,tail=.42),
         layer('zombie-19',.34,.18,.57+i*.055,lo=128,hi=1120,fade=.26,tail=.34,reverse=i==1),
         layer(328816,.11,.21+i*.12,.64,6.485,6.97,lo=260,hi=3400,fade=.097,tail=.35))
    bake('snarl',.356,layer(621660,.57,0,.9+i*.12,.635,1.405,hi=3900,tail=.24),
         layer(222523,.61,.103,1+i*.1,1.12,1.99,fade=.042,tail=.34))
    bake('recoil', .38,layer('zombie-20',.41,0,.88+i*.16,.07,.65,lo=125,hi=1470,fade=.03,tail=.14),
         layer(222523,.49,0,1.36,1.1+i*.42,1.674+i*.42,fade=.024,tail=.21))

(out/'bank.json').write_text(json.dumps(dict(rate=sr,cues=sounds),separators=(',',':')))
print('Cues',len(sounds),'Clips',sum(map(len,sounds.values())))

