#!/usr/bin/env python3
"""
ArmLogin Mini Server Telemetry Agent (Zero External Dependencies)
Runs on Armbian / Debian / Ubuntu Amlogic STBs (HG680P, B860H, X96 Max+, etc.)
Exposes GET /metrics JSON on port 9109 for Ruijie RG-MA3036 OpenWrt Dashboard.
"""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import platform
import shutil
import socket
import subprocess
import threading
import time

PORT = int(os.environ.get("ARMLOGIN_AGENT_PORT", "9109"))
DOCKER_CACHE_TTL = 10.0

_state_lock = threading.Lock()
_prev_cpu = None
_docker_cache = (0.0, 0, 0)
_has_docker = shutil.which("docker") is not None


def _read_proc_stat():
    with open("/proc/stat", "r") as f:
        parts = f.readline().split()[1:]
    vals = [int(x) for x in parts]
    idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
    return sum(vals), idle


def read_cpu_percent():
    global _prev_cpu
    curr = _read_proc_stat()
    with _state_lock:
        prev = _prev_cpu
        _prev_cpu = curr

    if prev is None:
        time.sleep(0.05)
        curr2 = _read_proc_stat()
        with _state_lock:
            _prev_cpu = curr2
        dt = max(curr2[0] - curr[0], 1)
        di = curr2[1] - curr[1]
        return max(0, min(100, round(((dt - di) * 100) / dt)))

    dt = curr[0] - prev[0]
    if dt <= 0:
        return 0
    di = curr[1] - prev[1]
    return max(0, min(100, round(((dt - di) * 100) / dt)))


def read_mem_mb():
    info = {}
    with open("/proc/meminfo", "r") as f:
        for line in f:
            if ":" in line:
                k, v = line.split(":", 1)
                info[k.strip()] = int(v.strip().split()[0])
    total = round(info.get("MemTotal", 0) / 1024)
    avail = round(info.get("MemAvailable", info.get("MemFree", 0)) / 1024)
    return max(0, total - avail), total


def read_temp_c():
    paths = [
        "/sys/class/thermal/thermal_zone0/temp",
        "/sys/class/thermal/thermal_zone1/temp",
    ]
    for p in paths:
        if os.path.exists(p):
            try:
                raw = int(open(p).read().strip())
                return round(raw / 1000) if raw > 1000 else raw
            except Exception:
                pass
    return 0


def read_os_name():
    if os.path.exists("/etc/os-release"):
        for line in open("/etc/os-release"):
            if line.startswith("PRETTY_NAME="):
                return line.split("=", 1)[1].strip().strip('"')
    return platform.platform()


def read_docker_counts():
    global _docker_cache
    if not _has_docker:
        return 0, 0
    now = time.monotonic()
    with _state_lock:
        ts, running, total = _docker_cache
        if now - ts < DOCKER_CACHE_TTL:
            return running, total
    try:
        out = subprocess.check_output(
            ["docker", "ps", "-a", "--format", "{{.State}}"],
            stderr=subprocess.DEVNULL,
            timeout=1.5,
        ).decode()
        lines = [l.strip() for l in out.splitlines() if l.strip()]
        running = sum(1 for l in lines if l == "running")
        total = len(lines)
    except Exception:
        running, total = 0, 0

    with _state_lock:
        _docker_cache = (time.monotonic(), running, total)
    return running, total


_OS_NAME = read_os_name()
_KERNEL = platform.release()
_ARCH = platform.machine()
_CPU_CORES = os.cpu_count() or 4


def collect_metrics():
    t0 = time.monotonic()
    mem_used, mem_total = read_mem_mb()
    disk = shutil.disk_usage("/")
    uptime = int(float(open("/proc/uptime").read().split()[0]))
    load1 = round(os.getloadavg()[0], 2)
    running, total_c = read_docker_counts()

    return {
        "hostname": socket.gethostname(),
        "os": _OS_NAME,
        "kernel": _KERNEL,
        "arch": _ARCH,
        "cpuCores": _CPU_CORES,
        "cpuPercent": read_cpu_percent(),
        "memUsedMb": mem_used,
        "memTotalMb": mem_total,
        "diskUsedGb": round(disk.used / (1024 ** 3), 1),
        "diskTotalGb": round(disk.total / (1024 ** 3), 1),
        "tempC": read_temp_c(),
        "load1m": load1,
        "uptimeSeconds": uptime,
        "containersRunning": running,
        "containersTotal": total_c,
        "latencyMs": round((time.monotonic() - t0) * 1000, 1),
    }


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path not in ("/metrics", "/"):
            self.send_response(404)
            self.end_headers()
            return
        body = json.dumps(collect_metrics()).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        return


if __name__ == "__main__":
    _prev_cpu = _read_proc_stat()
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
