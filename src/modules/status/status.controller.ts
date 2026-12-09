import crypto from 'crypto';
import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import { renderStatusPage } from './status.page';
import { StatusService } from './status.service';

/**
 * GET /test
 * - Browser            -> live HTML dashboard
 * - API / curl / fetch -> JSON  (or force it with ?format=json)
 */
const getStatus = catchAsync(async (req: Request, res: Response) => {
  const wantsJson = req.query.format === 'json' || req.accepts(['json', 'html']) === 'json';

  if (wantsJson) {
    const status = await StatusService.getServerStatus();
    res.status(200).json(status);
    return;
  }

  // Page-specific CSP: only our own inline script (with this nonce) may run.
  const nonce = crypto.randomBytes(16).toString('base64');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      `script-src 'nonce-${nonce}'`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "connect-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  );
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).type('html').send(renderStatusPage(nonce));
});

export const StatusController = { getStatus };
