import { StatusCodes } from 'http-status-codes';
import { PrivacyPolicyService } from './privacyPolicy.service';
import catchAsync from '../../../utils/catchAsync';
import { NextFunction, Request, Response } from 'express';
import sendResponse from '../../../utils/response';

const createOrUpdatePrivacyPolicy = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await PrivacyPolicyService.createOrUpdatePrivacyPolicy(
      req.body
    );
    sendResponse(res, {
      code: StatusCodes.OK,
      message: 'Privacy Policy updated successfully',
      data: result,
    });
  }
);

const getPrivacyPolicy = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await PrivacyPolicyService.getPrivacyPolicy();
    sendResponse(res, {
      code: StatusCodes.OK,
      message: 'Privacy Policy fetched successfully',
      data: result,
    });
  }
);

export const PrivacyPolicyController = {
  createOrUpdatePrivacyPolicy,
  getPrivacyPolicy,
};
