from dataclasses import dataclass
import math
from pathlib import Path
from typing import Dict, List

import numpy as np

from app.core.config import settings


@dataclass
class VmgTarget:
    twa: float
    bsp: float
    vmg: float


class PolarTable:
    """Sailing polar table with bilinear interpolation, no-go zone attenuation, and VMG solver."""

    def __init__(self, boat_class: str, twas: np.ndarray, twss: np.ndarray, speeds: np.ndarray, min_twa: float = 32.0):
        self.boat_class = boat_class
        self.twas = twas
        self.twss = twss
        self.speeds = speeds  # shape (len(twas), len(twss))
        self.min_twa = min_twa

    @classmethod
    def from_csv(cls, boat_class: str, csv_path: Path) -> "PolarTable":
        lines = [line.strip() for line in csv_path.read_text(encoding="utf-8").splitlines() if line.strip()]
        sep = ";" if ";" in lines[0] else ","
        header = lines[0].split(sep)
        twss = np.array([float(x) for x in header[1:]], dtype=np.float64)

        twa_list: List[float] = []
        speed_rows: List[List[float]] = []
        for line in lines[1:]:
            parts = line.split(sep)
            twa_list.append(float(parts[0]))
            speed_rows.append([float(x) for x in parts[1:]])

        return cls(
            boat_class=boat_class,
            twas=np.array(twa_list, dtype=np.float64),
            twss=twss,
            speeds=np.array(speed_rows, dtype=np.float64),
        )

    def _raw_bilinear(self, abs_twa: float, tws_kt: float) -> float:
        twa = max(float(self.twas[0]), min(float(self.twas[-1]), abs(abs_twa)))
        tws = max(float(self.twss[0]), min(float(self.twss[-1]), max(0.0, tws_kt)))

        i1 = int(np.searchsorted(self.twas, twa, side="right"))
        if i1 <= 0:
            i0, i1, fy = 0, 0, 0.0
        elif i1 >= len(self.twas):
            i0, i1, fy = len(self.twas) - 1, len(self.twas) - 1, 0.0
        else:
            i0 = i1 - 1
            fy = (twa - self.twas[i0]) / max(self.twas[i1] - self.twas[i0], 1e-9)

        j1 = int(np.searchsorted(self.twss, tws, side="right"))
        if j1 <= 0:
            j0, j1, fx = 0, 0, 0.0
        elif j1 >= len(self.twss):
            j0, j1, fx = len(self.twss) - 1, len(self.twss) - 1, 0.0
        else:
            j0 = j1 - 1
            fx = (tws - self.twss[j0]) / max(self.twss[j1] - self.twss[j0], 1e-9)

        q00 = float(self.speeds[i0, j0])
        q01 = float(self.speeds[i0, j1])
        q10 = float(self.speeds[i1, j0])
        q11 = float(self.speeds[i1, j1])
        r0 = q00 + (q01 - q00) * fx
        r1 = q10 + (q11 - q10) * fx
        return float(r0 + (r1 - r0) * fy)

    def speed_knots(self, abs_twa: float, tws_kt: float) -> float:
        """Interpolate boat speed (BSP in knots) including no-go zone penalty below min_twa."""
        abs_twa = max(0.0, min(180.0, abs(abs_twa)))
        if tws_kt <= 0.1:
            return 0.0
        base = self._raw_bilinear(abs_twa, tws_kt)
        if abs_twa < self.min_twa:
            # Smoothly crush boat speed in the no-go zone (irons)
            ratio = (abs_twa / self.min_twa) ** 2
            return max(0.0, base * 0.25 * ratio)
        return max(0.0, base)

    def compute_vmg_targets(self, tws_kt: float) -> Dict[str, VmgTarget]:
        best_up = VmgTarget(twa=45.0, bsp=0.0, vmg=-1e9)
        best_down = VmgTarget(twa=145.0, bsp=0.0, vmg=-1e9)

        for twa_int in range(25, 90):
            bsp = self.speed_knots(float(twa_int), tws_kt)
            vmg = bsp * math.cos(math.radians(twa_int))
            if vmg > best_up.vmg:
                best_up = VmgTarget(twa=float(twa_int), bsp=round(bsp, 2), vmg=round(vmg, 2))

        for twa_int in range(95, 181):
            bsp = self.speed_knots(float(twa_int), tws_kt)
            vmg_down = -bsp * math.cos(math.radians(twa_int))
            if vmg_down > best_down.vmg:
                best_down = VmgTarget(twa=float(twa_int), bsp=round(bsp, 2), vmg=round(vmg_down, 2))

        return {"upwind": best_up, "downwind": best_down}

    def polar_curve(self, tws_kt: float, step_deg: int = 5) -> List[Dict[str, float]]:
        pts = []
        for twa in range(0, 181, step_deg):
            bsp = self.speed_knots(float(twa), tws_kt)
            pts.append({"twa": float(twa), "bsp": round(bsp, 2)})
        return pts


class PolarRegistry:
    def __init__(self):
        self._tables: Dict[str, PolarTable] = {}

    def get(self, boat_class: str) -> PolarTable:
        key = boat_class.lower().strip()
        if key not in self._tables:
            csv_path = settings.data_dir / "polars" / f"{key}.csv"
            if not csv_path.exists():
                csv_path = settings.data_dir / "polars" / "imoca.csv"
            self._tables[key] = PolarTable.from_csv(key, csv_path)
        return self._tables[key]


polar_registry = PolarRegistry()
