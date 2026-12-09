import cluster from 'cluster';
import os from 'os';
import { logger, errorLogger } from '../middlewares/logger.middleware';
import colors from 'colors';

/**
 * Cluster configuration and management
 */
export class ClusterManager {
  private static numCPUs = os.cpus().length;
  private static workerRestarts = new Map<number, number>();

  /**
   * Check if clustering is enabled
   */
  static isClusterEnabled(): boolean {
    return process.env.ENABLE_CLUSTER === 'true' || process.env.NODE_ENV === 'production';
  }

  /**
   * Start cluster in primary mode
   */
  static startPrimary(): void {
    logger.info(colors.cyan(`🚀 Primary cluster process ${process.pid} is running`));
    logger.info(colors.cyan(`📊 Starting ${this.numCPUs} workers (one per CPU core)...`));

    // Fork workers for each CPU core
    for (let i = 0; i < this.numCPUs; i++) {
      const worker = cluster.fork();
      logger.info(colors.green(`✅ Worker ${worker.process.pid} started`));
    }

    // Handle worker online event
    cluster.on('online', (worker) => {
      logger.info(colors.green(`✅ Worker ${worker.process.pid} is online`));
    });

    // Handle worker listening event
    cluster.on('listening', (worker, address) => {
      logger.info(
        colors.green(
          `✅ Worker ${worker.process.pid} listening on ${address.address}:${address.port}`
        )
      );
    });

    // Handle worker exit and restart
    cluster.on('exit', (worker, code, signal) => {
      this.handleWorkerExit(worker, code, signal);
    });

    // Graceful shutdown
    this.setupGracefulShutdown();
  }

  /**
   * Handle worker exit and restart logic
   */
  private static handleWorkerExit(worker: cluster.Worker, code: number, signal: string): void {
    const pid = worker.process.pid!;
    const restartCount = this.workerRestarts.get(pid) || 0;

    if (signal) {
      logger.warn(colors.yellow(`⚠️  Worker ${pid} was killed by signal: ${signal}`));
    } else if (code !== 0) {
      errorLogger.error(colors.red(`❌ Worker ${pid} exited with error code: ${code}`));
    } else {
      logger.info(colors.blue(`Worker ${pid} exited successfully`));
    }

    // Restart worker with exponential backoff
    if (restartCount < 5) {
      const delay = Math.min(1000 * Math.pow(2, restartCount), 30000);
      logger.info(colors.cyan(`🔄 Restarting worker in ${delay}ms...`));

      setTimeout(() => {
        const newWorker = cluster.fork();
        this.workerRestarts.set(newWorker.process.pid!, restartCount + 1);
        logger.info(
          colors.green(`✅ New worker ${newWorker.process.pid} started (restart #${restartCount + 1})`)
        );
      }, delay);
    } else {
      errorLogger.error(
        colors.red(`❌ Worker ${pid} has restarted too many times. Not restarting.`)
      );
    }
  }

  /**
   * Setup graceful shutdown for all workers
   */
  private static setupGracefulShutdown(): void {
    const gracefulShutdown = (signal: string) => {
      logger.info(colors.yellow(`⚠️  ${signal} received. Shutting down all workers...`));

      for (const id in cluster.workers) {
        const worker = cluster.workers[id];
        if (worker) {
          worker.process.kill(signal);
        }
      }

      setTimeout(() => {
        logger.info(colors.cyan('All workers shut down. Exiting primary process.'));
        process.exit(0);
      }, 10000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  }

  /**
   * Get number of CPUs
   */
  static getCPUCount(): number {
    return this.numCPUs;
  }
}

export default ClusterManager;
