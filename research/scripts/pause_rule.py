"""Hesitation-pause rule v2: a silent pause is a hesitation when it splits a phrase.
v1 (Exp 4): no punctuation before the pause -> hesitation. It flagged clause boundaries Whisper left unpunctuated
("agency [pause] where", "decisions [pause] and"). v2 also treats a pause before a clause starter as natural."""
import re

STARTERS = set("""and but or so because where which that who whom whose when while if then i we you he she they it this these those
there as after before since although though now also yeah well okay ok right um uh what how why my our""".split())
FUNCTION = set("""a an the to of in on at for from with about into over by my our your their his her its is are was were be been being
have has had will would could should can do does did very really""".split())


def clean(w):
    return re.sub(r"[^\w'-]", "", w).lower()


def is_hesitation(prev, nxt):
    if not prev:
        return False
    if prev[-1:] in ".?!":
        return False
    if clean(nxt) in STARTERS:
        return False
    if prev[-1:] in ",;:":
        return clean(prev) in FUNCTION
    return True
