import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
});

// Crawl-specific logger that includes crawl metadata
export function createCrawlLogger(taskId, scope, targetUrl) {
  return logger.child({
    context: 'crawl',
    taskId,
    scope,
    targetUrl,
  });
}

// Scan-specific logger
export function createScanLogger(scanId, userId) {
  return logger.child({
    context: 'scan',
    scanId,
    userId,
  });
}
