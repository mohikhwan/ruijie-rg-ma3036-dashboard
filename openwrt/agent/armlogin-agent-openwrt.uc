#!/usr/bin/ucode
'use strict';

import { readfile, writefile, popen, stat } from 'fs';

const CPU_STATE = '/tmp/armlogin-agent-cpu.json';
const DOCKER_CACHE = '/tmp/armlogin-agent-docker.json';

function run_cmd(cmd) {
	let p = popen(cmd, 'r');
	if (!p) return '';
	let out = p.read('all') || '';
	p.close();
	return trim(out);
}

function round_int(v) {
	return int((+v) + 0.5);
}

function read_json(path) {
	let raw = readfile(path);
	if (!raw) return null;
	try { return json(raw); } catch (e) { return null; }
}

function read_cpu_percent() {
	let line = split(readfile('/proc/stat') || '', '\n')[0] || '';
	let p = filter(split(line, /\s+/), (x) => length(x) > 0);
	if (length(p) < 5) return 0;
	let total = 0;
	for (let i = 1; i < length(p); i++) total += +p[i];
	let idle = +p[4] + (length(p) > 5 ? +p[5] : 0);

	let prev = read_json(CPU_STATE);
	writefile(CPU_STATE, sprintf('%J', { total: total, idle: idle }));
	if (!prev || total <= prev.total) return 0;
	let dt = total - prev.total;
	let pct = round_int(((dt - (idle - prev.idle)) * 100.0) / dt);
	return pct < 0 ? 0 : (pct > 100 ? 100 : pct);
}

function read_mem_mb() {
	let raw = readfile('/proc/meminfo') || '';
	let info = {};
	for (let line in split(raw, '\n')) {
		let m = match(line, /^([^:]+):\s+(\d+)/);
		if (m) info[m[1]] = +m[2];
	}
	let total = round_int((info.MemTotal || 0) / 1024.0);
	let avail = round_int((info.MemAvailable != null ? info.MemAvailable : (info.MemFree || 0)) / 1024.0);
	let used = total - avail;
	return [used < 0 ? 0 : used, total];
}

function read_temp_c() {
	let paths = [
		'/sys/class/thermal/thermal_zone0/temp',
		'/sys/class/thermal/thermal_zone1/temp',
	];
	for (let p in paths) {
		let raw = trim(readfile(p) || '');
		if (length(raw) > 0) {
			let n = +raw;
			return n > 1000 ? round_int(n / 1000.0) : round_int(n);
		}
	}
	return 0;
}

function read_disk_gb() {
	let out = run_cmd('df -kP / 2>/dev/null');
	let lines = split(out, '\n');
	if (length(lines) >= 2) {
		let cols = filter(split(lines[1], /\s+/), (x) => length(x) > 0);
		if (length(cols) >= 3) {
			let totalGb = +sprintf('%.1f', (+cols[1]) / 1048576.0);
			let usedGb = +sprintf('%.1f', (+cols[2]) / 1048576.0);
			return [usedGb, totalGb];
		}
	}
	return [0, 0];
}

function read_os_name() {
	let raw = readfile('/etc/os-release') || '';
	let m = match(raw, /PRETTY_NAME="([^"]+)"/);
	if (m) return m[1];
	let rel = readfile('/etc/openwrt_release') || '';
	let m2 = match(rel, /DISTRIB_DESCRIPTION='([^']+)'/);
	return m2 ? m2[1] : 'OpenWrt';
}

function read_docker_counts() {
	let st = stat(DOCKER_CACHE);
	let now = time();
	if (st && (now - st.mtime) < 10) {
		let cached = read_json(DOCKER_CACHE);
		if (cached) return [cached.running || 0, cached.total || 0];
	}
	let out = run_cmd('command -v docker >/dev/null 2>&1 && docker ps -a --format "{{.State}}" 2>/dev/null');
	let running = 0;
	let total = 0;
	if (length(out)) {
		let lines = filter(split(out, '\n'), (x) => length(trim(x)) > 0);
		running = length(filter(lines, (x) => trim(x) == 'running'));
		total = length(lines);
	}
	writefile(DOCKER_CACHE, sprintf('%J', { running: running, total: total }));
	return [running, total];
}

let mem = read_mem_mb();
let disk = read_disk_gb();
let dock = read_docker_counts();
let upRaw = split(trim(readfile('/proc/uptime') || '0'), ' ')[0] || '0';
let loadRaw = split(trim(readfile('/proc/loadavg') || '0'), ' ')[0] || '0';
let cores = +(run_cmd('nproc 2>/dev/null') || '4');

let payload = {
	hostname: trim(readfile('/proc/sys/kernel/hostname') || run_cmd('uname -n') || 'openwrt'),
	os: read_os_name(),
	kernel: run_cmd('uname -r'),
	arch: run_cmd('uname -m'),
	cpuCores: cores,
	cpuPercent: read_cpu_percent(),
	memUsedMb: mem[0],
	memTotalMb: mem[1],
	diskUsedGb: disk[0],
	diskTotalGb: disk[1],
	tempC: read_temp_c(),
	load1m: +sprintf('%.2f', +loadRaw),
	uptimeSeconds: int(+upRaw),
	containersRunning: dock[0],
	containersTotal: dock[1],
	latencyMs: 1.0,
};

print('Status: 200 OK\r\n');
print('Content-Type: application/json; charset=utf-8\r\n');
print('Cache-Control: no-store\r\n');
print('Access-Control-Allow-Origin: *\r\n\r\n');
print(sprintf('%J', payload));
