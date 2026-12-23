import type { Response } from 'express';

// No timestamp in here: the same answer has to look the same twice for the browser's copy to count
// as unchanged. The Date header says when it was sent.
export interface ApiResponse<TData = unknown> {
  success: boolean;
  message: string;
  data: TData | null;
  errors: unknown[] | null;
}

const createResponse = <TData>(
  success: boolean,
  message: string,
  data: TData | null,
  errors: unknown[] | null,
): ApiResponse<TData> => ({
  success,
  message,
  data,
  errors,
});

export const sendSuccess = <TData>(
  response: Response,
  statusCode: number,
  message: string,
  data: TData | null = null,
): Response => response.status(statusCode).json(createResponse(true, message, data, null));

export const sendError = (
  response: Response,
  statusCode: number,
  message: string,
  errors: unknown[] | null = null,
): Response => response.status(statusCode).json(createResponse(false, message, null, errors));
