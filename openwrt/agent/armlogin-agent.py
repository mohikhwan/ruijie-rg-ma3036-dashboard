#!/usr/bin/env python3
"""
ArmLogin Mini Server Telemetry Agent (Zero External Dependencies)
Runs on Armbian / Debian / Ubuntu Amlogic STBs (HG680P, B860H, X96 Max+, etc.)
Exposes GET /metrics JSON on port 9109 for OpenWrt Dashboard.
"""

from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
import platform
import shutil
import socket
import subprocess
import time

PORT = int(os.environ.get("ARMLOGIN_AGENT_PORT", "9109"))


def read_cpu_percent():
    def read_stat():
        with open("/proc/stat", "r") as f:
            parts = f.readline().split()[1:]
        vals = [int(x) for x in parts]
        idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
        return sum(vals), idle

    t1, i1 = read_stat()
    time.sleep(0.15)
    t2, i2 = read_stat()
    dt = max(t2 - t1, 1)
    return max(0, min(100, round(((dt - (i2 - i1)) * 100) / dt)))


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
    if not shutil.which("docker"):
        return 0, 0
    try:
        out = subprocess.check_output(
            ["docker", "ps", "-a", "--format", "{{.State}}"],
            stderr=subprocess.DEVNULL,
            timeout=1.5,
        ).decode()
        lines = [l.strip() for l in out.splitlines() if l.strip()]
        running = sum(1 for l in lines if l == "running")
        return running, len(lines)
    except Exception:
        return 0, 0


def collect_metrics():
    t0 = time.monotonic()
    mem_used, mem_total = read_mem_mb()
    disk = shutil.disk_usage("/")
    uptime = int(float(open("/proc/uptime").read().split()[0]))
    load1 = round(os.getloadavg()[0], 2)
    running, total_c = read_docker_counts()

    return {
        "hostname": socket.gethostname(),
        "os": read_os_name(),
        "kernel": platform.release(),
        "arch": platform.machine(),
        "cpuCores": os.cpu_count() or 4,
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
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        return


if __name__ == "__main__":
    HTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
