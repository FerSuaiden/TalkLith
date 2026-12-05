"""Exp 7 (feasibility only): can MediaPipe Face Landmarker (iris + head pose) separate 'looking at the camera' from
'looking elsewhere'? Data: synthetic MetaHuman webcam-style images (single identity) labeled with the gaze target
(x, y in cm on a screen plane; (0,0) appears to be the camera). Real-user validation is still required."""
import math
import random
import urllib.request

import mediapipe as mp
import numpy as np
from huggingface_hub import HfApi, hf_hub_download
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision
from sklearn.metrics import roc_auc_score

from common import DATA, RESULTS, save_json

random.seed(11)
MODEL = DATA / "face_landmarker.task"
if not MODEL.exists():
    urllib.request.urlretrieve(
        "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task", MODEL)
info = HfApi().dataset_info("goatman/metahuman-gaze-prediction")
files = [s.rfilename for s in info.siblings if s.rfilename.endswith(".jpg")]


def target(f):
    p = f[:-4].split("_")
    return float(p[2]), float(p[3])


near = [f for f in files if math.hypot(*target(f)) < 4]
mid = [f for f in files if 8 <= math.hypot(*target(f)) < 16]
far = [f for f in files if math.hypot(*target(f)) >= 16]
sample = random.sample(near, min(150, len(near))) + random.sample(mid, min(150, len(mid))) + random.sample(far, min(150, len(far)))
opts = vision.FaceLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=str(MODEL)),
                                    output_facial_transformation_matrixes=True, num_faces=1)
det = vision.FaceLandmarker.create_from_options(opts)


def eye_ratio(lm, iris, outer, inner, top, bottom):
    ix, iy = lm[iris].x, lm[iris].y
    w = lm[inner].x - lm[outer].x
    h = lm[bottom].y - lm[top].y
    hx = (ix - (lm[outer].x + lm[inner].x) / 2) / (w if abs(w) > 1e-6 else 1e-6)
    vy = (iy - (lm[top].y + lm[bottom].y) / 2) / (h if abs(h) > 1e-6 else 1e-6)
    return hx, vy


rows = []
for f in sample:
    p = hf_hub_download("goatman/metahuman-gaze-prediction", f, repo_type="dataset", local_dir=str(DATA / "metahuman"))
    r = det.detect(mp.Image.create_from_file(p))
    tx, ty = target(f)
    if not r.face_landmarks:
        rows.append({"f": f, "tx": tx, "ty": ty, "detected": False})
        continue
    lm = r.face_landmarks[0]
    M = np.array(r.facial_transformation_matrixes[0])
    yaw = math.degrees(math.atan2(-M[2, 0], math.hypot(M[2, 1], M[2, 2])))
    pitch = math.degrees(math.atan2(M[2, 1], M[2, 2]))
    lh, lv = eye_ratio(lm, 468, 33, 133, 159, 145)
    rh, rv = eye_ratio(lm, 473, 362, 263, 386, 374)
    rows.append({"f": f, "tx": tx, "ty": ty, "detected": True, "yaw": yaw, "pitch": pitch,
                 "iris_h": (lh + rh) / 2, "iris_v": (lv + rv) / 2})

ok = [r for r in rows if r["detected"]]
R = np.array([[r["tx"], r["ty"], r["yaw"], r["pitch"], r["iris_h"], r["iris_v"]] for r in ok])
dist = np.hypot(R[:, 0], R[:, 1])
# calibration: use the median of 'near' images as the per-user baseline (what a 2-second "look at the camera" step would give)
base = np.median(R[dist < 4], axis=0)
head = np.hypot(R[:, 2] - base[2], R[:, 3] - base[3])
iris = np.hypot((R[:, 4] - base[4]) / R[:, 4].std(), (R[:, 5] - base[5]) / R[:, 5].std())
comb = head / head.std() + iris
summary = {"n": len(rows), "detected": len(ok)}
for name, score in [("head_pose_only", head), ("iris_only", iris), ("head+iris", comb)]:
    for lab, mask in [("near_vs_mid(8-16cm)", (dist < 4) | ((dist >= 8) & (dist < 16))), ("near_vs_far(>=16cm)", (dist < 4) | (dist >= 16))]:
        y = (dist[mask] >= 4).astype(int)
        summary[f"{name}|{lab}|AUC"] = round(float(roc_auc_score(y, score[mask])), 3)
summary["corr_iris_h_vs_target_x"] = round(float(np.corrcoef(R[:, 4], R[:, 0])[0, 1]), 3)
summary["corr_yaw_vs_target_x"] = round(float(np.corrcoef(R[:, 2], R[:, 0])[0, 1]), 3)
summary["corr_iris_v_vs_target_y"] = round(float(np.corrcoef(R[:, 5], R[:, 1])[0, 1]), 3)
summary["corr_pitch_vs_target_y"] = round(float(np.corrcoef(R[:, 3], R[:, 1])[0, 1]), 3)
save_json(RESULTS / "exp7_gaze.json", {"summary": summary, "rows": rows})
for k, v in summary.items():
    print(k, v)
