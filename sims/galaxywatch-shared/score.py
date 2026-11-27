"""Score for the Galaxy Watch9 Classic film: a clean bed (Emaj9 chords, 100 bpm) at one level the whole way, a crisp
metal tick on every bezel detent (two edges of the Hall signal, one click), a soft low heartbeat on every systolic peak
while the heart-rate sensor runs, a faint coil hum under the charging, an air swell as the layers open and close and a
quiet click on every button the operator presses.

    python run_sfx.py sims/galaxywatch-shared/score.py

Every time comes from ../galaxywatch-film/timeline.json (the film's SCRIPT); the beat times use the same closed-form
heart rate as kin.js (beatPhase).
"""

import math
import os

from sfx.score_kit import airy, bed, chords, hz, motor, thud
from sfx.synth import click

TIMELINE = "../galaxywatch-film/timeline.json"
OUT = os.path.join(os.environ.get("TEARDOWN_OUT", "teardown-out"), "galaxywatch-score.wav")
TARGET_LUFS = -14.0
SEED = 9

CHORDS = chords("Emaj9:E2 B2 D#3 F#3 G#3/E1", "C#m9:C#2 G#2 B2 D#3 E3/C#1", "Amaj7:A2 E3 G#3 C#4/A1", "B6sus:B2 E3 F#3 G#3 C#4/B1")
MOTIF = [(0.5, hz("G#5")), (1.5, hz("B5")), (2.5, hz("F#5"))]


def beat_phase(t):
    """kin.js beatPhase: 72 bpm with two slow sways, integrated in closed form."""
    return (72 * t + (3 / 0.21) * (1 - math.cos(t * 0.21)) + (1.5 / 0.73) * (1 - math.cos(t * 0.73))) / 60


def beats(t0, t1, at=0.16):
    """Times in [t0, t1) where the pulse peaks (phase fraction `at`)."""
    out = []
    t = t0
    last = beat_phase(t0)
    while t < t1:
        t += 0.002
        p = beat_phase(t)
        if math.floor(last - at) != math.floor(p - at):
            out.append(t)
        last = p
    return out


def score(mix, tl):
    dur = tl["duration"]
    left, right, low, drums = bed(dur, 100, CHORDS, MOTIF, motif_voice="epiano", kicks=(0, 2.5), snares=(), hats=8, swing=0.0, keys_vel=0.68, keys_lp=3800)
    mix.put_stereo(0, left, right, 0.11)
    mix.put(0, low, 0.11)
    mix.put(0, drums, 0.04)
    # UI presses
    turn_times = {round(t, 2) for t, _ in tl["turns"]}
    for t in tl["clicks"]:
        if round(t, 2) not in turn_times:
            mix.put(t, click(2400, 0.025), 0.05)
    # the bezel: a detent snaps about 0.2 s into each eased step; right turns pan right, left turns left
    for t, d in tl["turns"]:
        mix.put(t + 0.2, click(5200, 0.03), 0.11, pan=0.35 * d)
        mix.put(t + 0.205, click(3100, 0.02), 0.05, pan=0.35 * d)
    # heartbeat: lub on the peak, a softer dub after it
    h0, h1 = tl["heart"]
    for t in beats(h0 + 0.6, h1 - 0.2):
        mix.put(t, thud(62, 0.07, 0.35), 0.14)
        mix.put(t + 0.17, thud(74, 0.05, 0.3), 0.07)
    # charging: the coil's hum, low and steady
    c0, c1 = tl["charge"]
    mix.put(c0 + 0.4, motor(c1 - c0 - 0.6, 100, 600, 0.5), 0.012)
    # the layers opening and closing
    for t in tl["explode"]:
        mix.put(t, airy(1.1, 400, 1800, 0.6), 0.035)
