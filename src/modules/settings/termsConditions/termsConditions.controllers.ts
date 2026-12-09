import { StatusCodes } from 'http-status-codes';
import { TermsConditionsService } from './termsConditions.service';
import { NextFunction, Request, Response } from 'express';
import sendResponse from '../../../utils/response';
import catchAsync from '../../../utils/catchAsync';

const createOrUpdateTermsConditions = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await TermsConditionsService.createOrUpdateTermsConditions(
      req.body
    );
    sendResponse(res, {
      code: StatusCodes.OK,
      message: 'TermsConditions updated successfully',
      data: result,
    });
  }
);

const getTermsConditions = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await TermsConditionsService.getTermsConditions();
    sendResponse(res, {
      code: StatusCodes.OK,
      message: 'TermsConditions fetched successfully',
      data: result,
    });
  }
);

export const TermsConditionsController = {
  createOrUpdateTermsConditions,
  getTermsConditions,
};
