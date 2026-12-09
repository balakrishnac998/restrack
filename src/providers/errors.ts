import { AppError, ErrorCode } from '@/shared/errors';

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY = 429;
const HTTP_SERVER_ERROR_MIN = 500;

export const appErrorFromStatus = (status: number | undefined, detail: string): AppError => {
  if (status === HTTP_UNAUTHORIZED || status === HTTP_FORBIDDEN)
    return new AppError(ErrorCode.ProviderAuth, detail);
  if (status === HTTP_NOT_FOUND) return new AppError(ErrorCode.ProviderNotFound, detail);
  if (status === HTTP_TOO_MANY) return new AppError(ErrorCode.ProviderRateLimit, detail);
  if (status === HTTP_BAD_REQUEST) return new AppError(ErrorCode.ProviderBadRequest, detail);
  if (status !== undefined && status >= HTTP_SERVER_ERROR_MIN)
    return new AppError(ErrorCode.ProviderUnavailable, detail);
  return new AppError(ErrorCode.ProviderNetwork, detail);
};

export const parseJsonOutput = (text: string): unknown => {
  const trimmed = text.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end < start)
    throw new AppError(ErrorCode.ProviderInvalidOutput, 'No JSON object in model output');
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    throw new AppError(ErrorCode.ProviderInvalidOutput, 'Model output was not valid JSON');
  }
};
