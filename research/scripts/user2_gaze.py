"""User validation 2: eye contact on the user's real webcam video (part 1).
Blocks are located from the counting word timestamps: camera / screen / camera / keyboard / camera / side."""
import math
import subprocess

import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision
from sklearn.metrics import roc_auc_score

from common import DATA, RESULTS, load_json, save_json

tr = load_json(RESULTS / "user_transcripts.json")["part1"]
words = [w for w in tr["words"] if w["w"].strip(".,").isdigit()]
# split into blocks at each "10"
blocks, cur = [], []
for w in words:
    cur.append(w)
    if w["w"].strip(".,") == "10":
        blocks.append((cur[0]["t0"], cur[-1]["t1"]))
        cur = []
LABELS = ["camera", "screen", "camera", "keyboard", "camera", "side"]
assert len(blocks) == 6, blocks
video = DATA / "user_videos" / tr["video"]
fdir = DATA / "user_frames"
fdir.mkdir(exist_ok=True)
FPS = 10
if not any(fdir.iterdir()):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(video), "-vf", f"fps={FPS}", str(fdir / "f%05d.jpg")], check=True)
frames = sorted(fdir.glob("f*.jpg"))
opts = vision.FaceLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=str(DATA / "face_landmarker.task")),
                                    output_facial_transformation_matrixes=True, num_faces=1)
det = vision.FaceLandmarker.create_from_options(opts)


def eye(lm, iris, outer, inner, top, bottom):
    w = lm[inner].x - lm[outer].x
    h = lm[bottom].y - lm[top].y
    return ((lm[iris].x - (lm[outer].x + lm[inner].x) / 2) / w, (lm[iris].y - (lm[top].y + lm[bottom].y) / 2) / h, h / abs(w))


rows = []
for i, f in enumerate(frames):
    t = (i + 0.5) / FPS
    lab = None
    for (a, b), l in zip(blocks, LABELS):
        if a + 0.5 <= t <= b - 0.3:  # skip transition moments
            lab = l
    if lab is None:
        continue
    r = det.detect(mp.Image.create_from_file(str(f)))
    if not r.face_landmarks:
        rows.append({"t": t, "label": lab, "detected": False})
        continue
    lm = r.face_landmarks[0]
    M = np.array(r.facial_transformation_matrixes[0])
    yaw = math.degrees(math.atan2(-M[2, 0], math.hypot(M[2, 1], M[2, 2])))
    pitch = math.degrees(math.atan2(M[2, 1], M[2, 2]))
    l, rr = eye(lm, 468, 33, 133, 159, 145), eye(lm, 473, 362, 263, 386, 374)
    rows.append({"t": t, "label": lab, "detected": True, "yaw": yaw, "pitch": pitch,
                 "iris_h": (l[0] + rr[0]) / 2, "iris_v": (l[1] + rr[1]) / 2, "eye_open": (l[2] + rr[2]) / 2})

ok = [r for r in rows if r["detected"]]
X = np.array([[r["yaw"], r["pitch"], r["iris_h"], r["iris_v"], r["eye_open"]] for r in ok])
lab = np.array([r["label"] for r in ok])
blk = np.array([next(k for k, (a, b) in enumerate(blocks) if a <= r["t"] <= b) for r in ok])
summary = {"frames_used": len(rows), "face_detected": len(ok), "blocks_s": [(round(a, 1), round(b, 1)) for a, b in blocks]}
summary["means_by_label"] = {l: dict(zip(["yaw", "pitch", "iris_h", "iris_v", "eye_open"], np.round(X[lab == l].mean(0), 3).tolist())) for l in set(LABELS)}

# one-point calibration: block 0 (first 'camera' block) is the baseline; test on blocks 1..5
calib = blk == 0
base, sd = X[calib].mean(0), X.std(0)
z = (X - base) / sd
scores = {"head_pose": np.hypot(z[:, 0], z[:, 1]), "iris": np.hypot(z[:, 2], z[:, 3]),
          "iris+eyelid": np.hypot(np.hypot(z[:, 2], z[:, 3]), z[:, 4]),
          "all": np.sqrt((z[:, :5] ** 2).sum(1))}
test = ~calib
for name, s in scores.items():
    for other in ["screen", "keyboard", "side"]:
        m = test & ((lab == "camera") | (lab == other))
        summary[f"{name}|camera_vs_{other}|AUC"] = round(float(roc_auc_score((lab[m] != "camera").astype(int), s[m])), 3)

# two-point calibration (camera block 0 + screen block 1, first half of each); nearest-centroid on z-features
half1 = {0: blocks[0][0] + (blocks[0][1] - blocks[0][0]) / 2, 1: blocks[1][0] + (blocks[1][1] - blocks[1][0]) / 2}
tvals = np.array([r["t"] for r in ok])
cal_cam = (blk == 0) & (tvals < half1[0])
cal_scr = (blk == 1) & (tvals < half1[1])
cc, cs = X[cal_cam].mean(0), X[cal_scr].mean(0)
feat = [1, 3, 4]  # pitch, iris_v, eye_open: the vertical cues
d_cam = np.sqrt((((X - cc) / sd)[:, feat] ** 2).sum(1))
d_scr = np.sqrt((((X - cs) / sd)[:, feat] ** 2).sum(1))
pred_cam = d_cam < d_scr
evalm = ~(cal_cam | cal_scr) & np.isin(lab, ["camera", "screen"])
acc = float((pred_cam[evalm] == (lab[evalm] == "camera")).mean())
summary["two_point_vertical|camera_vs_screen|frame_accuracy"] = round(acc, 3)
summary["two_point_vertical|share_predicted_camera_by_label"] = {l: round(float(pred_cam[~(cal_cam | cal_scr) & (lab == l)].mean()), 2) for l in ["camera", "screen", "keyboard", "side"]}
save_json(RESULTS / "user_gaze.json", {"summary": summary, "rows": rows})
for k, v in summary.items():
    print(k, v)
