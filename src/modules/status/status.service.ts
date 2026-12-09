import cluster from 'cluster';
import mongoose from 'mongoose';
import os from 'os';
import { redisClient } from '../../config/redis';

/**
 * Collects live server metrics for the /test status dashboard.
 */

const APP_STARTED_AT = new Date();

// ---------- helpers ----------

const round = (value: number, digits = 1): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/** Runs a promise but gives up after `ms` milliseconds. */
const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms)),
  ]);

/** Measures how long an async check takes. */
const timed = async (fn: () => Promise<unknown>): Promise<number> => {
  const start = process.hrtime.bigint();
  await withTimeout(fn(), 2000);
  return round(Number(process.hrtime.bigint() - start) / 1e6, 2);
};

// ---------- CPU ----------

const readCpuTimes = () =>
  os.cpus().reduce(
    (acc, cpu) => {
      const { user, nice, sys, idle, irq } = cpu.times;
      acc.idle += idle;
      acc.total += user + nice + sys + idle + irq;
      return acc;
    },
    { idle: 0, total: 0 },
  );

let lastSystemCpu = readCpuTimes();
let lastProcessCpu = { usage: process.cpuUsage(), at: process.hrtime.bigint() };

/** System-wide CPU usage (%) since the previous call. */
const getSystemCpuPercent = (): number => {
  const now = readCpuTimes();
  const idle = now.idle - lastSystemCpu.idle;
  const total = now.total - lastSystemCpu.total;
  lastSystemCpu = now;
  return total > 0 ? round((1 - idle / total) * 100) : 0;
};

/** CPU used by this Node.js process (%) since the previous call. */
const getProcessCpuPercent = (): number => {
  const usage = process.cpuUsage(lastProcessCpu.usage);
  const at = process.hrtime.bigint();
  const elapsedMicros = Number(at - lastProcessCpu.at) / 1000;
  lastProcessCpu = { usage: process.cpuUsage(), at };
  if (elapsedMicros <= 0) return 0;
  return round(((usage.user + usage.system) / elapsedMicros / os.cpus().length) * 100);
};

// ---------- services ----------

const MONGO_STATES: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const getMongoStatus = async () => {
  const { connection } = mongoose;
  const status = MONGO_STATES[connection.readyState] ?? 'unknown';
  const base = { status, host: connection.host ?? null, database: connection.name ?? null };

  if (connection.readyState !== 1 || !connection.db) {
    return { ok: false, latencyMs: null, ...base };
  }
  try {
    const latencyMs = await timed(() => connection.db!.admin().ping());
    return { ok: true, latencyMs, ...base };
  } catch (error) {
    return { ok: false, latencyMs: null, ...base, error: (error as Error).message };
  }
};

/** Reads "key:value" lines from the Redis INFO command. */
const parseRedisInfo = (info: string): Record<string, string> =>
  info.split(/\r?\n/).reduce<Record<string, string>>((acc, line) => {
    const index = line.indexOf(':');
    if (index > 0 && !line.startsWith('#')) {
      acc[line.slice(0, index)] = line.slice(index + 1).trim();
    }
    return acc;
  }, {});

const getRedisStatus = async () => {
  const base = {
    status: redisClient.status,
    host: `${redisClient.options.host}:${redisClient.options.port}`,
    db: redisClient.options.db ?? 0,
  };

  if (redisClient.status !== 'ready') {
    return { ok: false, latencyMs: null, version: null, usedMemory: null, connectedClients: null, keys: null, ...base };
  }
  try {
    const latencyMs = await timed(() => redisClient.ping());
    const [info, keys] = await withTimeout(Promise.all([redisClient.info(), redisClient.dbsize()]), 2000);
    const parsed = parseRedisInfo(info);
    return {
      ok: true,
      latencyMs,
      version: parsed.redis_version ?? null,
      usedMemory: parsed.used_memory_human ?? null,
      connectedClients: parsed.connected_clients ? Number(parsed.connected_clients) : null,
      keys,
      ...base,
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: null,
      version: null,
      usedMemory: null,
      connectedClients: null,
      keys: null,
      ...base,
      error: (error as Error).message,
    };
  }
};

const getSocketStatus = () => {
  const io = global.io;
  return {
    ok: Boolean(io),
    status: io ? 'running' : 'not started',
    connectedClients: io ? io.engine.clientsCount : 0,
  };
};

// ---------- main ----------

const getServerStatus = async () => {
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  const usedMemory = totalMemory - freeMemory;
  const processMemory = process.memoryUsage();
  const cpus = os.cpus();

  const [mongodb, redis] = await Promise.all([getMongoStatus(), getRedisStatus()]);
  const socket = getSocketStatus();

  const allHealthy = mongodb.ok && redis.ok && socket.ok;

  return {
    status: allHealthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    app: {
      name: process.env.APP_NAME || 'New Project System',
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      startedAt: APP_STARTED_AT.toISOString(),
      pid: process.pid,
      mode: cluster.isWorker ? `cluster worker #${cluster.worker?.id}` : 'single process',
      node: process.version,
      platform: `${os.type()} ${os.release()} (${process.arch})`,
      hostname: os.hostname(),
    },
    uptime: {
      process: Math.floor(process.uptime()),
      system: Math.floor(os.uptime()),
    },
    cpu: {
      cores: cpus.length,
      model: cpus[0]?.model.trim() ?? 'unknown',
      systemPercent: getSystemCpuPercent(),
      processPercent: getProcessCpuPercent(),
      loadAverage: os.loadavg().map((load) => round(load, 2)), // always [0,0,0] on Windows
    },
    memory: {
      total: totalMemory,
      used: usedMemory,
      free: freeMemory,
      usedPercent: round((usedMemory / totalMemory) * 100),
      process: {
        rss: processMemory.rss,
        heapUsed: processMemory.heapUsed,
        heapTotal: processMemory.heapTotal,
      },
    },
    services: { mongodb, redis, socket },
    links: {
      dashboard: '/test',
      swagger: process.env.NODE_ENV !== 'production' ? '/api-docs' : null,
      health: '/health',
      api: '/api/v1',
    },
  };
};

export type TServerStatus = Awaited<ReturnType<typeof getServerStatus>>;

export const StatusService = { getServerStatus };
